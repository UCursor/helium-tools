import type { TranscribeProgress } from './whisper.ts';
import type { WhisperChunk } from './audio.ts';

/**
 * Whisper runs in this Web Worker so inference never blocks the UI.
 *
 * `@huggingface/transformers` is only ever reached via the dynamic import in
 * `createPipeline` below — a static import would pull the library (and its
 * Node native deps) into every bundle and into Vitest. For Vite localhost
 * nothing else is configured: `env.allowLocalModels = false` stops the
 * library probing `/models/...` (which the SPA fallback would answer with
 * index.html), and WASM binaries load from the jsDelivr CDN at runtime.
 */

interface WorkerRequest {
  type: 'transcribe';
  modelId: string;
  samples: Float32Array;
}

type WorkerResponse =
  | { type: 'progress'; progress: TranscribeProgress }
  | { type: 'done'; chunks: WhisperChunk[] }
  | { type: 'error'; message: string };

interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: WorkerResponse): void;
}

const scope = self as unknown as WorkerScope;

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
  dispose?: () => Promise<void> | void;
}

// One pipeline is cached per worker; switching models disposes the old one.
// (The main thread currently spawns a worker per transcribe call, so this
// mainly guards a future pooled worker.)
let cached: { modelId: string; pipe: WhisperPipeline } | null = null;

async function getPipeline(
  modelId: string,
  progressCallback: (info: { status: string; file?: string; progress?: number }) => void,
): Promise<WhisperPipeline> {
  if (cached?.modelId === modelId) return cached.pipe;
  if (cached) {
    try {
      await cached.pipe.dispose?.();
    } catch {
      // Disposal failures must not block loading the requested model.
    }
    cached = null;
  }
  const pipe = await createPipeline(modelId, progressCallback);
  cached = { modelId, pipe };
  return pipe;
}

async function createPipeline(
  modelId: string,
  progressCallback: (info: { status: string; file?: string; progress?: number }) => void,
): Promise<WhisperPipeline> {
  const { pipeline, env } = await import('@huggingface/transformers');
  env.allowLocalModels = false;

  // WebGPU is widely but not universally available (~85%, spotty in
  // Safari/Firefox): probe for it, try it, and fall back to WASM q8 on any
  // failure. WebGPU must pass dtype fp16 or it downloads the full fp32 model.
  const wantWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
  if (wantWebGpu) {
    try {
      const pipe = await pipeline('automatic-speech-recognition', modelId, {
        device: 'webgpu',
        dtype: 'fp16',
        progress_callback: progressCallback,
      });
      return pipe as unknown as WhisperPipeline;
    } catch {
      // Unsupported device throws; fall through to WASM below.
    }
  }
  const pipe = await pipeline('automatic-speech-recognition', modelId, {
    device: 'wasm',
    dtype: 'q8',
    progress_callback: progressCallback,
  });
  return pipe as unknown as WhisperPipeline;
}

function postProgress(progress: TranscribeProgress): void {
  scope.postMessage({ type: 'progress', progress });
}

scope.onmessage = async (event) => {
  const request = event.data;
  if (!request || request.type !== 'transcribe') return;

  try {
    // Model-download callbacks are per-file with no aggregate, so relay them
    // as determinate loading-model progress; transcription itself has no
    // per-chunk progress under built-in chunking and is reported as an
    // indeterminate "transcribing" phase.
    const pipe = await getPipeline(request.modelId, (info) => {
      if (info.status === 'progress') {
        postProgress({
          phase: 'loading-model',
          file: info.file ?? '',
          progress: Math.min(100, Math.max(0, info.progress ?? 0)),
        });
      } else if (info.status === 'initiate' || info.status === 'download') {
        postProgress({ phase: 'loading-model', file: info.file ?? '', progress: 0 });
      }
    });

    postProgress({ phase: 'transcribing' });

    // One call on the whole 16 kHz mono buffer with built-in chunking:
    // stride-aware offsetting plus token-level overlap dedupe are handled by
    // the library. Do NOT hand-window the audio or text-dedupe the results,
    // and leave `force_full_sequences` at its default false.
    const out = await pipe(request.samples, {
      return_timestamps: 'word',
      chunk_length_s: 30,
      stride_length_s: 5,
    });
    const chunks = (Array.isArray(out) ? out[0]?.chunks : out.chunks) ?? [];
    scope.postMessage({ type: 'done', chunks });
  } catch (error) {
    scope.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
