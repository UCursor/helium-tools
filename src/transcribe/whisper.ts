import { mapWhisperChunks } from './audio.ts';
import type { WhisperChunk } from './audio.ts';
import type { Word } from '../model/types.ts';

/**
 * Local Whisper transcription.
 *
 * Primary path is a Web Worker (`./worker.ts`); if Worker construction
 * fails, the same pipeline is loaded on the main thread instead. The
 * `@huggingface/transformers` package is only reached through dynamic
 * `import()` in those two places — never statically — so it stays out of
 * the initial bundle and out of Vitest/Node (its native deps break tooling).
 *
 * Cancellation: `signal` rejects with an AbortError and the result is
 * discarded via a settle token, so a late worker reply can never resolve a
 * cancelled call. Terminating the worker stops its in-flight inference; on
 * the main-thread fallback the awaited pipeline call itself cannot be
 * interrupted, so only the token discard applies there. UI copy for cancel
 * should therefore promise "result discarded", not instant CPU stop.
 */

export type TranscribeProgress =
  | { phase: 'loading-model'; file: string; progress: number }
  | { phase: 'transcribing' }
  | { phase: 'done' };

export interface TranscribeOptions {
  modelId?: string;
  onProgress?: (progress: TranscribeProgress) => void;
  signal?: AbortSignal;
}

/** Default transcription model; `Xenova/whisper-base.en` is selectable. */
export const DEFAULT_MODEL_ID = 'Xenova/whisper-tiny.en';

type WorkerResponse =
  | { type: 'progress'; progress: TranscribeProgress }
  | { type: 'done'; chunks: WhisperChunk[] }
  | { type: 'error'; message: string };

/** Minimal structural view of the ASR pipeline returned by transformers.js. */
interface WhisperPipeline {
  (
    samples: Float32Array,
    options: {
      return_timestamps: 'word';
      chunk_length_s: number;
      stride_length_s: number;
    },
  ): Promise<
    | { text: string; chunks?: WhisperChunk[] }
    | { text: string; chunks?: WhisperChunk[] }[]
  >;
}

function abortError(): Error {
  const error = new Error('Transcription cancelled.');
  error.name = 'AbortError';
  return error;
}

/**
 * Transcribe 16 kHz mono samples (see `decodeTo16kMono`) to timed words.
 *
 * Model-download progress is determinate (`loading-model`, per-file percent
 * 0–100 relayed from the library); once the model is loaded, progress is a
 * single indeterminate `transcribing` phase, then `done`.
 */
export async function transcribeAudio(
  samples: Float32Array,
  opts: TranscribeOptions = {},
): Promise<Word[]> {
  const modelId = opts.modelId ?? DEFAULT_MODEL_ID;
  const { onProgress, signal } = opts;
  if (signal?.aborted) throw abortError();

  let worker: Worker;
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  } catch {
    // Worker construction failed (unsupported environment): run the same
    // pipeline on the main thread rather than failing the transcription.
    return transcribeOnMainThread(samples, modelId, onProgress, signal);
  }
  return transcribeInWorker(worker, samples, modelId, onProgress, signal);
}

function transcribeInWorker(
  worker: Worker,
  samples: Float32Array,
  modelId: string,
  onProgress: ((progress: TranscribeProgress) => void) | undefined,
  signal: AbortSignal | undefined,
): Promise<Word[]> {
  return new Promise<Word[]>((resolve, reject) => {
    // Settle token: once aborted or finished, any late worker message is
    // discarded instead of resolving/rejecting a second time.
    let settled = false;

    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onWorkerError);
    };
    const succeed = (words: Word[]) => {
      if (settled) return;
      settled = true;
      cleanup();
      worker.terminate();
      onProgress?.({ phase: 'done' });
      resolve(words);
    };
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      worker.terminate();
      reject(error);
    };
    const onAbort = () => fail(abortError());
    const onMessage = (event: MessageEvent<WorkerResponse>) => {
      if (settled) return;
      const data = event.data;
      if (data.type === 'progress') {
        if (!signal?.aborted) onProgress?.(data.progress);
      } else if (data.type === 'done') {
        succeed(mapWhisperChunks(data.chunks ?? []));
      } else if (data.type === 'error') {
        fail(new Error(data.message || 'Transcription failed in worker.'));
      }
    };
    const onWorkerError = (event: ErrorEvent) => {
      fail(new Error(event.message || 'Transcription worker failed.'));
    };

    signal?.addEventListener('abort', onAbort, { once: true });
    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onWorkerError);

    if (signal?.aborted) {
      onAbort();
      return;
    }
    try {
      // Transfer a copy so the caller's buffer survives (and stays usable
      // if anything goes wrong before the transfer).
      const copy = samples.slice();
      worker.postMessage({ type: 'transcribe', modelId, samples: copy }, [copy.buffer]);
    } catch (error) {
      fail(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

/**
 * Main-thread fallback, used only when Worker construction fails. Mirrors the
 * worker: lazy transformers import, `env.allowLocalModels = false`, WebGPU
 * (fp16) probe with WASM (q8) fallback, and one built-in-chunked call.
 */
async function transcribeOnMainThread(
  samples: Float32Array,
  modelId: string,
  onProgress: ((progress: TranscribeProgress) => void) | undefined,
  signal: AbortSignal | undefined,
): Promise<Word[]> {
  const { pipeline, env } = await import('@huggingface/transformers');
  env.allowLocalModels = false;

  const progressCallback = (info: { status: string; file?: string; progress?: number }) => {
    if (signal?.aborted) return;
    if (info.status === 'progress') {
      onProgress?.({
        phase: 'loading-model',
        file: info.file ?? '',
        progress: Math.min(100, Math.max(0, info.progress ?? 0)),
      });
    } else if (info.status === 'initiate' || info.status === 'download') {
      onProgress?.({ phase: 'loading-model', file: info.file ?? '', progress: 0 });
    }
  };

  let pipe: WhisperPipeline | undefined;
  const wantWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
  if (wantWebGpu) {
    try {
      const created = await pipeline('automatic-speech-recognition', modelId, {
        device: 'webgpu',
        dtype: 'fp16',
        progress_callback: progressCallback,
      });
      pipe = created as unknown as WhisperPipeline;
    } catch {
      // Unsupported device throws; load the WASM pipeline below.
    }
  }
  if (!pipe) {
    const created = await pipeline('automatic-speech-recognition', modelId, {
      device: 'wasm',
      dtype: 'q8',
      progress_callback: progressCallback,
    });
    pipe = created as unknown as WhisperPipeline;
  }

  if (signal?.aborted) throw abortError();
  onProgress?.({ phase: 'transcribing' });
  const out = await pipe(samples, {
    return_timestamps: 'word',
    chunk_length_s: 30,
    stride_length_s: 5,
  });
  // The in-flight call above cannot be interrupted on this path; discard its
  // result via the token check instead of returning words for a cancelled run.
  if (signal?.aborted) throw abortError();
  onProgress?.({ phase: 'done' });
  const chunks = (Array.isArray(out) ? out[0]?.chunks : out.chunks) ?? [];
  return mapWhisperChunks(chunks);
}
