import './styles/app.css';
import './styles/caption-styles.css';

const dropzone = document.querySelector<HTMLDivElement>('#dropzone');
const fileInput = document.querySelector<HTMLInputElement>('#file-input');
const exportDialog = document.querySelector<HTMLDialogElement>('#export-dialog');
const exportButton = document.querySelector<HTMLButtonElement>('.header-action');
const statusBar = document.querySelector<HTMLDivElement>('#status-bar');

const setDragging = (isDragging: boolean) => {
  dropzone?.classList.toggle('is-dragging', isDragging);
};

dropzone?.addEventListener('dragenter', (event) => {
  event.preventDefault();
  setDragging(true);
});

dropzone?.addEventListener('dragover', (event) => {
  event.preventDefault();
  setDragging(true);
});

dropzone?.addEventListener('dragleave', () => setDragging(false));

dropzone?.addEventListener('drop', (event) => {
  event.preventDefault();
  setDragging(false);
});

dropzone?.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    fileInput?.click();
  }
});

let transcribePreloaded = false;

fileInput?.addEventListener('change', () => {
  // Preload the lazy transcription chunk (worker + Whisper) as soon as a
  // file is chosen, so the first transcribe does not stall on code download.
  // Loaded once; failures are ignored here and surface on actual use.
  if (!transcribePreloaded) {
    transcribePreloaded = true;
    void import('./transcribe/whisper.ts').catch(() => undefined);
  }
  const fileName = fileInput.files?.[0]?.name;
  if (fileName && statusBar) {
    statusBar.replaceChildren();

    const sessionLabel = document.createElement('span');
    sessionLabel.textContent = 'Local session';

    const fileLabel = document.createElement('span');
    fileLabel.textContent = fileName;

    statusBar.append(sessionLabel, fileLabel);
  }
});

exportButton?.addEventListener('click', () => exportDialog?.showModal());