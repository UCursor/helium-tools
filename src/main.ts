import './styles/app.css';
import './styles/caption-styles.css';
import { createProject, groupWords } from './model/project.ts';
import { createStore } from './state.ts';
import type { AppState } from './state.ts';
import { mountEditor } from './ui/editor.ts';
import { mountInspector } from './ui/inspector.ts';
import { mountSource } from './ui/source.ts';
import { activeCaptionAt, renderCaptionOverlay } from './overlay/render.ts';

const dropzone = document.querySelector<HTMLDivElement>('#dropzone');
const fileInput = document.querySelector<HTMLInputElement>('#file-input');
const exportDialog = document.querySelector<HTMLDialogElement>('#export-dialog');
const exportButton = document.querySelector<HTMLButtonElement>('.header-action');
const statusBar = document.querySelector<HTMLDivElement>('#status-bar');
const transcriptEl = document.querySelector<HTMLElement>('#transcript-strip');
const inspectorEl = document.querySelector<HTMLElement>('#inspector');
const stage = document.querySelector<HTMLDivElement>('#stage');
const overlayEl = document.querySelector<HTMLDivElement>('#overlay');

const store = createStore<AppState>({
  project: createProject(),
  selectedWordId: null,
  selectedCaptionId: null,
  mediaUrl: null,
  mediaName: null,
  suggestions: [],
});

const video = document.createElement('video');
video.className = 'source-video';
video.preload = 'metadata';
video.playsInline = true;
video.setAttribute('aria-label', 'Loaded source video');
stage?.prepend(video);

const getTime = () => (Number.isFinite(video.currentTime) ? video.currentTime : 0);
const seekTo = (seconds: number) => {
  if (!Number.isFinite(seconds)) return;
  video.currentTime = Math.max(0, seconds);
};

let previousMediaUrl: string | null = null;
mountSource(dropzone!, store, {
  getTime,
  onMediaUrl: (url, name) => {
    if (previousMediaUrl) URL.revokeObjectURL(previousMediaUrl);
    previousMediaUrl = url;
    video.src = url;
    store.set({ mediaUrl: url, mediaName: name });
  },
  onStatus: (text) => {
    if (!statusBar) return;
    statusBar.replaceChildren();
    const session = document.createElement('span');
    session.textContent = 'Local session';
    const message = document.createElement('span');
    message.textContent = text;
    statusBar.append(session, message);
  },
});

mountEditor(transcriptEl!, store, { getTime, seekTo });
mountInspector(inspectorEl!, store);

const renderOverlay = () => {
  if (!overlayEl) return;
  const state = store.get();
  const captions = groupWords(state.project.words, state.project.wordsPerCaption);
  const caption = activeCaptionAt(captions, getTime());
  let activeWordId: string | null = null;
  if (caption) {
    const now = getTime();
    activeWordId =
      caption.wordIds
        .map((id) => state.project.words.find((word) => word.id === id))
        .find((word) => word && now >= word.start && now < word.end)?.id ?? null;
  }
  renderCaptionOverlay(
    overlayEl,
    caption,
    state.project.words,
    activeWordId,
    state.project,
  );
};

store.subscribe(renderOverlay);
video.addEventListener('timeupdate', renderOverlay);
renderOverlay();

dropzone?.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    fileInput?.click();
  }
});

exportButton?.addEventListener('click', () => exportDialog?.showModal());