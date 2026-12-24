import { newId } from '../model/project.ts';
import type { Word } from '../model/types.ts';

/** One `return_timestamps: "word"` chunk from the Whisper pipeline. */
export interface WhisperChunk {
  text: string;
  timestamp: [number, number];
}

/**
 * Map raw Whisper word chunks to model Words.
 *
 * Whisper prefixes most chunks with a space and stamps them at 2dp seconds.
 * Whitespace-only chunks are dropped, `end` is clamped to at least `start`,
 * and order is preserved. No dedupe happens here: with built-in chunking
 * (`chunk_length_s`/`stride_length_s`) the pipeline already dedupes overlap
 * at token level, and text-deduping results would drop legitimate repeats.
 * `trigger` stays false — the model layer derives it from the editable
 * trigger list.
 */
export function mapWhisperChunks(chunks: readonly WhisperChunk[]): Word[] {
  const words: Word[] = [];
  for (const chunk of chunks) {
    const text = chunk.text.trim();
    if (text === '') continue;
    const start = round2(chunk.timestamp[0]);
    const end = Math.max(start, round2(chunk.timestamp[1]));
    words.push({
      id: newId(),
      text,
      start,
      end,
      kind: 'word',
      styleId: null,
      trigger: false,
    });
  }
  return words;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  // `+ 0` folds -0 into 0 so timestamps never surface a negative zero.
  return Math.round(value * 100) / 100 + 0;
}

/**
 * Decode an audio/video Blob to a mono 16 kHz Float32Array.
 *
 * The Whisper model does not check the sample rate, so a wrong rate yields
 * silent garbage; the rate is therefore guaranteed here by rendering through
 * an OfflineAudioContext at exactly 16000 Hz with one channel (which also
 * downmixes stereo to mono). Not unit-tested: it needs a real AudioContext.
 */
export async function decodeTo16kMono(file: Blob): Promise<Float32Array> {
  const AudioContextCtor =
    globalThis.AudioContext ??
    (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) {
    throw new Error('Web Audio is not available in this browser, so the file cannot be decoded.');
  }

  const bytes = await file.arrayBuffer();
  const decodeCtx = new AudioContextCtor();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeCtx.decodeAudioData(bytes);
  } finally {
    // Fire-and-forget: closing releases the hardware context slot.
    void decodeCtx.close().catch(() => undefined);
  }

  const length = Math.max(1, Math.ceil(decoded.duration * 16000));
  const offline = new OfflineAudioContext(1, length, 16000);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start(0);
  const rendered = await offline.startRendering();
  // Copy out of the AudioBuffer so callers own a plain, transferable buffer.
  return rendered.getChannelData(0).slice();
}
