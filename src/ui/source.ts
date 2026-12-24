import { decodeTo16kMono } from '../transcribe/audio.ts';
import { DEFAULT_MODEL_ID, transcribeAudio } from '../transcribe/whisper.ts';
import { startLiveMic } from '../transcribe/live.ts';
import { detectSoundEvents } from '../soundevents/detect.ts';
import { sortWordsByTime } from '../model/project.ts';
import type { AppState, Store } from '../state.ts';

export interface SourceCallbacks {
  onMediaUrl?: (url: string, name: string) => void;
  onStatus?: (text: string) => void;
  getTime?: () => number;
}

export function mountSource(
  el: HTMLElement,
  store: Store<AppState>,
  callbacks: SourceCallbacks = {},
): void {
  const fileInput = el.querySelector<HTMLInputElement>('#file-input');
  const controls = document.createElement('div');
  controls.className = 'source-controls';

  const modelLabel = document.createElement('label');
  modelLabel.textContent = 'Model';
  const modelSelect = document.createElement('select');
  modelSelect.setAttribute('aria-label', 'Transcription model');
  for (const model of [
    [DEFAULT_MODEL_ID, 'Tiny (fast)'],
    ['Xenova/whisper-base.en', 'Base (English)'],
  ] as const) {
    const option = document.createElement('option');
    option.value = model[0];
    option.textContent = model[1];
    modelSelect.append(option);
  }

  const liveButton = document.createElement('button');
  liveButton.type = 'button';
  liveButton.textContent = 'Live mic';
  let micStop: { stop(): void } | null = null;

  const cancelButton = document.createElement('button');
  cancelButton.type = 'button';
  cancelButton.textContent = 'Cancel transcription';
  cancelButton.disabled = true;
  let abortController: AbortController | null = null;

  const progress = document.createElement('div');
  progress.className = 'source-progress';
  progress.setAttribute('role', 'status');
  progress.setAttribute('aria-live', 'polite');
  const setStatus = (text: string) => {
    progress.textContent = text;
    callbacks.onStatus?.(text);
  };

  liveButton.addEventListener('click', () => {
    if (micStop) {
      micStop.stop();
      micStop = null;
      liveButton.textContent = 'Live mic';
      setStatus('Live mic stopped.');
      return;
    }
    const speechScope = globalThis as {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    if (!speechScope.SpeechRecognition && !speechScope.webkitSpeechRecognition) {
      setStatus('Live mic needs speech recognition, which this browser does not support (try Chrome or Edge), or use file transcription instead.');
      return;
    }

    let micFailed = false;
    const handle = startLiveMic(
      (word) => {
        const current = store.get();
        store.set({
          project: { ...current.project, words: sortWordsByTime([...current.project.words, word]) },
          selectedWordId: word.id,
        });
      },
      (error) => {
        micFailed = true;
        micStop = null;
        liveButton.textContent = 'Live mic';
        const message = error.message;
        if (message.includes('not-allowed') || message.includes('service-not-allowed')) {
          setStatus('Microphone permission was denied. Allow mic access in browser settings, then try Live mic again.');
        } else if (message.includes('audio-capture')) {
          setStatus('No usable microphone was found. Connect a microphone, then try Live mic again.');
        } else if (message.includes('does not support')) {
          setStatus(message);
        } else {
          setStatus(`${message} Live mic is recoverable; try again or use file transcription.`);
        }
      },
    );
    micStop = micFailed ? null : handle;
    if (!micFailed) {
      liveButton.textContent = 'Stop mic';
      setStatus('Listening from mic start (timestamps are approximate, not tied to video).');
    }
  });

  cancelButton.addEventListener('click', () => {
    abortController?.abort();
    abortController = null;
    cancelButton.disabled = true;
    setStatus('Transcription cancelled. The partial work will not replace your transcript.');
  });

  controls.append(modelLabel, modelSelect, liveButton, cancelButton, progress);
  el.append(controls);

  const loadFile = (file: File): void => {
    if (micStop) {
      micStop.stop();
      micStop = null;
      liveButton.textContent = 'Live mic';
    }
    if (!file.type.startsWith('video/') && !file.type.startsWith('audio/')) {
      setStatus('Choose a video or audio file. Nothing was uploaded.');
      return;
    }

    const url = URL.createObjectURL(file);
    callbacks.onMediaUrl?.(url, file.name);
    setStatus(`Loaded ${file.name}. Decoding audio locally...`);

    abortController?.abort();
    abortController = new AbortController();
    const controller = abortController;
    cancelButton.disabled = false;

    void (async () => {
      try {
        const samples = await decodeTo16kMono(file);
        if (controller.signal.aborted) return;

        const suggestions = detectSoundEvents(samples, 16000);
        store.set({ suggestions });

        setStatus(`Transcribing locally with ${modelSelect.value === DEFAULT_MODEL_ID ? 'tiny' : 'base'}...`);
        const words = await transcribeAudio(samples, {
          modelId: modelSelect.value,
          signal: controller.signal,
          onProgress(progressUpdate) {
            if (progressUpdate.phase === 'loading-model') {
              setStatus(`Loading ${progressUpdate.file || 'model'}: ${progressUpdate.progress.toFixed(0)}%`);
            } else if (progressUpdate.phase === 'transcribing') {
              setStatus('Transcribing locally (one 16 kHz mono sample buffer)...');
            } else {
              setStatus('Transcription complete.');
            }
          },
        });
        if (controller.signal.aborted) return;
        const current = store.get();
        store.set({
          project: { ...current.project, words: sortWordsByTime(words) },
          selectedWordId: null,
          selectedCaptionId: null,
        });
        setStatus(`Transcription complete: ${words.length} words.`);
      } catch (error) {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : String(error);
        setStatus(`Could not transcribe this file: ${message}. Manual editing remains available.`);
      } finally {
        if (abortController === controller) {
          abortController = null;
          cancelButton.disabled = true;
        }
      }
    })();
  };

  if (fileInput) {
    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (file) loadFile(file);
    });
  }

  el.addEventListener('dragenter', (event) => {
    event.preventDefault();
    el.classList.add('is-dragging');
  });
  el.addEventListener('dragover', (event) => {
    event.preventDefault();
  });
  el.addEventListener('dragleave', () => el.classList.remove('is-dragging'));
  el.addEventListener('drop', (event) => {
    event.preventDefault();
    el.classList.remove('is-dragging');
    const file = event.dataTransfer?.files[0];
    if (file) loadFile(file);
  });
}
