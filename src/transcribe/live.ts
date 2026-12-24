import { newId } from '../model/project.ts';
import type { Word } from '../model/types.ts';

/**
 * Live microphone captions via the Web Speech API.
 *
 * Recognition runs continuously with interim results on. Interim hypotheses
 * are *replaced*, never emitted: only final results become words, so the
 * transcript never accumulates half-heard duplicates. Web Speech provides
 * no per-word timestamps, so every word of a final segment shares that
 * segment's window — from when its interim first appeared (or the previous
 * segment's end) to when the final arrived — measured in seconds from
 * capture start. Callers needing finer timing should treat these as
 * approximate and let the user nudge them.
 *
 * Feature-detected: where neither `SpeechRecognition` nor
 * `webkitSpeechRecognition` exists (e.g. Firefox), `onError` fires once with
 * an honest unsupported message and `stop()` is a no-op.
 */

export type LiveMicWordHandler = (word: Word) => void;
export type LiveMicErrorHandler = (error: Error) => void;

// Minimal structural types: TS's DOM lib has no SpeechRecognition.
interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort?: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function speechRecognitionCtor(): SpeechRecognitionCtor | null {
  const scope = globalThis as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

const FATAL_ERRORS = new Set(['not-allowed', 'service-not-allowed', 'audio-capture']);

export function startLiveMic(
  onWord: LiveMicWordHandler,
  onError?: LiveMicErrorHandler,
): { stop(): void } {
  const Ctor = speechRecognitionCtor();
  if (!Ctor) {
    onError?.(
      new Error(
        'Live mic needs speech recognition, which this browser does not support (try Chrome or Edge), or use file transcription instead.',
      ),
    );
    return { stop: () => undefined };
  }

  const recognition = new Ctor();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = 'en-US';

  const captureStartSec = performance.now() / 1000;
  const elapsed = () => performance.now() / 1000 - captureStartSec;
  // Index -> elapsed time its current interim hypothesis first appeared.
  const interimStartByIndex = new Map<number, number>();
  let lastFinalEnd = 0;
  let userStopped = false;
  let fatal = false;

  recognition.onresult = (event) => {
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      if (!result) continue;
      const best = result[0];
      const transcript = best?.transcript ?? '';
      if (!result.isFinal) {
        if (!interimStartByIndex.has(i)) interimStartByIndex.set(i, elapsed());
        continue;
      }
      const segStart = interimStartByIndex.get(i) ?? lastFinalEnd;
      interimStartByIndex.delete(i);
      const segEnd = Math.max(segStart, elapsed());
      lastFinalEnd = segEnd;
      for (const token of transcript.trim().split(/\s+/).filter(Boolean)) {
        onWord({
          id: newId(),
          text: token,
          start: segStart,
          end: segEnd,
          kind: 'word',
          styleId: null,
          trigger: false,
        });
      }
    }
  };

  recognition.onerror = (event) => {
    const code = event.error ?? 'unknown';
    if (code === 'aborted' && userStopped) return;
    if (FATAL_ERRORS.has(code)) fatal = true;
    onError?.(new Error(`Live mic speech recognition error: ${code}`));
  };

  recognition.onend = () => {
    // Continuous mode still ends on silence/network hiccups in some
    // browsers; restart unless the user stopped or the error is fatal
    // (restarting after a denied mic would just loop permission errors).
    if (userStopped || fatal) return;
    try {
      recognition.start();
    } catch {
      // Already started or starting failed; the next onend/error decides.
    }
  };

  try {
    recognition.start();
  } catch (error) {
    onError?.(
      error instanceof Error
        ? error
        : new Error('Live mic could not start speech recognition.'),
    );
  }

  return {
    stop() {
      userStopped = true;
      try {
        recognition.stop();
      } catch {
        // Recognition may already have ended; nothing to clean up.
      }
    },
  };
}
