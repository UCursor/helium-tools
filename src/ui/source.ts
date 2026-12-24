import { decodeTo16kMono } from '../transcribe/audio.ts';
import { DEFAULT_MODEL_ID, transcribeAudio } from '../transcribe/whisper.ts';
import { startLiveMic } from '../transcribe/live.ts';
import { detectSoundEvents } from '../soundevents/detect.ts';
import { sortWordsByTime } from '../model/project.ts';
import type { AppState, Store } from '../state.ts';

export interface SourceCallbacks {
  onMediaUrl?: (url: string, name: string) => void;
  onStatus?: (text: string, isError?: boolean) => void;
  getTime?: () => number;
  dropTarget?: HTMLElement | null;
  fileInput?: HTMLInputElement | null;
}

export function mountSource(
  mediaBarEl: HTMLElement,
  store: Store<AppState>,
  callbacks: SourceCallbacks = {},
): void {
  const fileInput = callbacks.fileInput ?? document.querySelector<HTMLInputElement>('#file-input');
  const dropTarget = callbacks.dropTarget ?? mediaBarEl;

  mediaBarEl.replaceChildren();

  const uploadBtn = document.createElement('button');
  uploadBtn.type = 'button';
  uploadBtn.textContent = 'Upload video';
  uploadBtn.addEventListener('click', () => fileInput?.click());

  const divider1 = document.createElement('span');
  divider1.className = 'media-bar-divider';
  divider1.setAttribute('aria-hidden', 'true');

  const modelField = document.createElement('label');
  modelField.className = 'media-field';
  const modelText = document.createElement('span');
  modelText.textContent = 'Model';
  const modelSelect = document.createElement('select');
  modelSelect.setAttribute('aria-label', 'Transcription model');
  for (const model of [
    [DEFAULT_MODEL_ID, 'Whisper Tiny'],
    ['Xenova/whisper-base.en', 'Whisper Base'],
  ] as const) {
    const option = document.createElement('option');
    option.value = model[0];
    option.textContent = model[1];
    modelSelect.append(option);
  }
  modelField.append(modelText, modelSelect);

  const transcribeBtn = document.createElement('button');
  transcribeBtn.type = 'button';
  transcribeBtn.className = 'btn-primary';
  transcribeBtn.textContent = 'Transcribe';
  transcribeBtn.disabled = true;

  const liveButton = document.createElement('button');
  liveButton.type = 'button';
  liveButton.className = 'live-mic-btn';
  liveButton.textContent = 'Live mic';
  let micStop: { stop(): void } | null = null;

  const cancelButton = document.createElement('button');
  cancelButton.type = 'button';
  cancelButton.className = 'btn-danger-outline';
  cancelButton.textContent = 'Cancel';
  cancelButton.hidden = true;

  const progress = document.createElement('span');
  progress.className = 'source-progress';
  progress.setAttribute('role', 'status');
  progress.setAttribute('aria-live', 'polite');
  progress.textContent = 'Upload a video or click Load demo';

  let abortController: AbortController | null = null;
  let lastFile: File | null = null;

  const setStatus = (text: string, isError = false, isActive = false) => {
    progress.textContent = text;
    progress.title = text;
    progress.classList.toggle('is-error', isError);
    progress.classList.toggle('is-active', isActive);
    callbacks.onStatus?.(text, isError);
  };

  const runTranscription = (file: File): void => {
    if (location.protocol === 'file:') {
      setStatus(
        'Loaded video. For local Whisper transcription, serve this app with npm run dev or npx vite preview.',
        false,
      );
      return;
    }

    abortController?.abort();
    abortController = new AbortController();
    const controller = abortController;
    cancelButton.hidden = false;
    transcribeBtn.disabled = true;
    setStatus(`Decoding audio from ${file.name}...`, false, true);

    void (async () => {
      try {
        const samples = await decodeTo16kMono(file);
        if (controller.signal.aborted) return;

        const suggestions = detectSoundEvents(samples, 16000);
        store.set({ suggestions });

        const modelLabel = modelSelect.value === DEFAULT_MODEL_ID ? 'Tiny' : 'Base';
        setStatus(`Transcribing locally (${modelLabel})...`, false, true);
        const words = await transcribeAudio(samples, {
          modelId: modelSelect.value,
          signal: controller.signal,
          onProgress(progressUpdate) {
            if (progressUpdate.phase === 'loading-model') {
              setStatus(
                `Downloading ${progressUpdate.file || 'model'} (${progressUpdate.progress.toFixed(0)}%)`,
                false,
                true,
              );
            } else if (progressUpdate.phase === 'transcribing') {
              setStatus(`Transcribing locally (${modelLabel})...`, false, true);
            } else {
              setStatus('Transcription complete.', false, false);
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
        setStatus(`Transcribed ${words.length} words from ${file.name}.`, false, false);
      } catch (error) {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : String(error);
        setStatus(`Could not transcribe: ${message}`, true, false);
      } finally {
        if (abortController === controller) {
          abortController = null;
          cancelButton.hidden = true;
          transcribeBtn.disabled = !lastFile;
        }
      }
    })();
  };

  transcribeBtn.addEventListener('click', () => {
    if (lastFile) runTranscription(lastFile);
  });

  liveButton.addEventListener('click', () => {
    if (micStop) {
      micStop.stop();
      micStop = null;
      liveButton.textContent = 'Live mic';
      liveButton.classList.remove('is-recording');
      setStatus('Live mic stopped.');
      return;
    }
    const speechScope = globalThis as {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    if (!speechScope.SpeechRecognition && !speechScope.webkitSpeechRecognition) {
      setStatus(
        'Live mic needs Web Speech (try Chrome or Edge). Use file transcription or manual editing instead.',
        true,
      );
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
        liveButton.classList.remove('is-recording');
        const message = error.message;
        if (message.includes('not-allowed') || message.includes('service-not-allowed')) {
          setStatus('Microphone permission denied. Allow mic access, then try Live mic again.', true);
        } else if (message.includes('audio-capture')) {
          setStatus('No usable microphone found. Connect a mic and try again.', true);
        } else {
          setStatus(`${message}`, true);
        }
      },
    );
    micStop = micFailed ? null : handle;
    if (!micFailed) {
      liveButton.textContent = 'Stop mic';
      liveButton.classList.add('is-recording');
      setStatus('Listening from mic start (approximate timestamps).', false, true);
    }
  });

  cancelButton.addEventListener('click', () => {
    abortController?.abort();
    abortController = null;
    cancelButton.hidden = true;
    transcribeBtn.disabled = !lastFile;
    setStatus('Transcription cancelled.');
  });

  mediaBarEl.append(uploadBtn, divider1, modelField, transcribeBtn, liveButton, cancelButton, progress);

  const loadFile = (file: File): void => {
    if (micStop) {
      micStop.stop();
      micStop = null;
      liveButton.textContent = 'Live mic';
      liveButton.classList.remove('is-recording');
    }
    if (!file.type.startsWith('video/') && !file.type.startsWith('audio/')) {
      setStatus('Choose a video or audio file. Nothing was uploaded.', true);
      return;
    }

    lastFile = file;
    transcribeBtn.disabled = false;
    const url = URL.createObjectURL(file);
    callbacks.onMediaUrl?.(url, file.name);
    runTranscription(file);
  };

  if (fileInput) {
    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (file) loadFile(file);
      fileInput.value = '';
    });
  }

  let dragDepth = 0;
  dropTarget.addEventListener('dragenter', (event) => {
    event.preventDefault();
    dragDepth += 1;
    dropTarget.classList.add('is-dragging');
  });
  dropTarget.addEventListener('dragover', (event) => {
    event.preventDefault();
  });
  dropTarget.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropTarget.classList.remove('is-dragging');
  });
  dropTarget.addEventListener('drop', (event) => {
    event.preventDefault();
    dragDepth = 0;
    dropTarget.classList.remove('is-dragging');
    const file = event.dataTransfer?.files[0];
    if (file) loadFile(file);
  });
}
