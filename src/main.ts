import './styles/app.css';
import './styles/caption-styles.css';
import { seedDemoWords } from './model/demo.ts';
import { createProject, groupWords } from './model/project.ts';
import { downloadBlob, exportCaptions, exportVideo, PRESETS } from './export/exporter.ts';
import { activeCaptionAt, renderCaptionOverlay } from './overlay/render.ts';
import { mountPlayer } from './player/player.ts';
import { createAutosave, loadAutosave } from './project/autosave.ts';
import { createStore } from './state.ts';
import type { AppState } from './state.ts';
import { mountEditor } from './ui/editor.ts';
import { mountInspector } from './ui/inspector.ts';
import { mountSource } from './ui/source.ts';

const mediaBar = document.querySelector<HTMLDivElement>('#media-bar');
const mediaBadge = document.querySelector<HTMLSpanElement>('#media-badge');
const playerWrap = document.querySelector<HTMLDivElement>('#player-wrap');
const dropzone = document.querySelector<HTMLDivElement>('#dropzone');
const fileInput = document.querySelector<HTMLInputElement>('#file-input');
const loadDemoBtn = document.querySelector<HTMLButtonElement>('#load-demo-btn');
const dropzoneDemoBtn = document.querySelector<HTMLButtonElement>('#dropzone-demo-btn');
const exportDialog = document.querySelector<HTMLDialogElement>('#export-dialog');
const exportButton = document.querySelector<HTMLButtonElement>('#export-open-btn');
const exportPreset = document.querySelector<HTMLSelectElement>('#export-preset');
const exportVideoBtn = document.querySelector<HTMLButtonElement>('#export-video-btn');
const exportCancelBtn = document.querySelector<HTMLButtonElement>('#export-cancel-btn');
const exportProgress = document.querySelector<HTMLProgressElement>('#export-progress');
const exportAudioNotice = document.querySelector<HTMLParagraphElement>('#export-audio-notice');
const exportStatus = document.querySelector<HTMLParagraphElement>('#export-status');
const exportSrtBtn = document.querySelector<HTMLButtonElement>('#export-srt-btn');
const exportVttBtn = document.querySelector<HTMLButtonElement>('#export-vtt-btn');
const exportJsonBtn = document.querySelector<HTMLButtonElement>('#export-json-btn');
const toastRegion = document.querySelector<HTMLDivElement>('#toast-region');
const statusBar = document.querySelector<HTMLDivElement>('#status-bar');
const transcriptEl = document.querySelector<HTMLElement>('#transcript-strip');
const inspectorEl = document.querySelector<HTMLElement>('#inspector');
const stage = document.querySelector<HTMLDivElement>('#stage');
const overlayEl = document.querySelector<HTMLDivElement>('#overlay');

const restoredProject = loadAutosave();
const store = createStore<AppState>({
  project: restoredProject ?? createProject(),
  selectedWordId: null,
  selectedCaptionId: null,
  mediaUrl: null,
  mediaName: null,
  suggestions: [],
});

createAutosave(store);

const showToast = (message: string, onRetry?: () => void): void => {
  if (!toastRegion) return;
  toastRegion.replaceChildren();
  const text = document.createElement('span');
  text.textContent = message;
  toastRegion.append(text);

  if (onRetry) {
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.textContent = 'Retry';
    retryBtn.addEventListener('click', () => {
      toastRegion.hidden = true;
      onRetry();
    });
    toastRegion.append(retryBtn);
  }

  const dismissBtn = document.createElement('button');
  dismissBtn.type = 'button';
  dismissBtn.setAttribute('aria-label', 'Dismiss notice');
  dismissBtn.textContent = 'Dismiss';
  dismissBtn.addEventListener('click', () => {
    toastRegion.hidden = true;
  });
  toastRegion.append(dismissBtn);
  toastRegion.hidden = false;
};

const clearToast = (): void => {
  if (!toastRegion) return;
  toastRegion.hidden = true;
  toastRegion.replaceChildren();
};

const setStatus = (text: string): void => {
  if (!statusBar) return;
  statusBar.replaceChildren();
  const session = document.createElement('span');
  session.textContent = 'Local only · Audio and video never leave your browser';
  const message = document.createElement('span');
  message.textContent = text;
  statusBar.append(session, message);
};

const hasVideoLoaded = () => Boolean(video.currentSrc || video.src);

let previewTime = 0;

const player = mountPlayer(stage!, () => store.get().project);
const video = player.video;

const syncDropzoneVisibility = (): void => {
  const state = store.get();
  const showEmptyPrompt = !hasVideoLoaded() && state.project.words.length === 0;
  dropzone?.classList.toggle('is-hidden', !showEmptyPrompt);
};

const renderOverlayAtPreviewTime = (): void => {
  if (hasVideoLoaded()) {
    player.refresh();
    return;
  }
  if (!overlayEl) return;
  const state = store.get();
  const captions = groupWords(state.project.words, state.project.wordsPerCaption);
  const caption = activeCaptionAt(captions, previewTime) ?? captions[0] ?? null;
  renderCaptionOverlay(
    overlayEl,
    caption,
    state.project.words,
    state.selectedWordId,
    state.project,
  );
};

const getTime = () =>
  hasVideoLoaded() && Number.isFinite(video.currentTime) ? video.currentTime : previewTime;

const seekTo = (seconds: number) => {
  previewTime = Math.max(0, seconds);
  if (hasVideoLoaded()) {
    player.seek(previewTime);
  } else {
    renderOverlayAtPreviewTime();
  }
};

let previousMediaUrl: string | null = null;
mountSource(mediaBar!, store, {
  dropTarget: playerWrap,
  fileInput,
  getTime,
  onMediaUrl: (url, name) => {
    clearToast();
    if (previousMediaUrl) URL.revokeObjectURL(previousMediaUrl);
    previousMediaUrl = url;
    video.src = url;
    video.load();
    store.set({ mediaUrl: url, mediaName: name });
    if (mediaBadge) {
      mediaBadge.textContent = name;
      mediaBadge.title = name;
      mediaBadge.classList.add('has-media');
    }
    syncDropzoneVisibility();
    player.refresh();
  },
  onStatus: (text, isError) => {
    setStatus(text);
    if (isError) showToast(text);
  },
});

mountEditor(transcriptEl!, store, { getTime, seekTo });
mountInspector(inspectorEl!, store);

store.subscribe(() => {
  syncDropzoneVisibility();
  renderOverlayAtPreviewTime();
});

const loadDemoCaptions = () => {
  clearToast();
  previewTime = 0;
  const current = store.get();
  const words = seedDemoWords(0);
  store.set({
    project: { ...current.project, words },
    selectedWordId: words[1]?.id ?? words[0]?.id ?? null,
    selectedCaptionId: words[0]?.id ?? null,
  });
  setStatus('Loaded 12 demo words — click any word below to preview or change styles.');
};

loadDemoBtn?.addEventListener('click', loadDemoCaptions);
dropzoneDemoBtn?.addEventListener('click', (event) => {
  event.stopPropagation();
  loadDemoCaptions();
});

dropzone?.addEventListener('click', (event) => {
  if (event.target instanceof HTMLElement && event.target.closest('button, label')) return;
  fileInput?.click();
});

dropzone?.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    fileInput?.click();
  }
});

if (restoredProject) {
  setStatus(
    restoredProject.words.length > 0
      ? `Restored ${restoredProject.words.length} saved words. Reattach your video to preview or export.`
      : 'Restored saved project settings.',
  );
}

syncDropzoneVisibility();
renderOverlayAtPreviewTime();

// --- Export dialog wiring ---

let exportAbort: AbortController | null = null;

const setExportStatus = (text: string): void => {
  if (exportStatus) exportStatus.textContent = text;
};

const syncExportControls = (): void => {
  const hasVideo = hasVideoLoaded();
  const busy = exportAbort !== null;
  if (exportVideoBtn) exportVideoBtn.disabled = !hasVideo || busy;
  if (exportCancelBtn) exportCancelBtn.disabled = !busy;
  if (exportPreset) exportPreset.disabled = busy;
};

const runVideoExport = (): void => {
  const presetId = exportPreset?.value ?? '1080p';
  const preset = PRESETS.find((item) => item.id === presetId) ?? PRESETS[2]!;
  if (exportAbort) return;

  clearToast();
  exportAbort = new AbortController();
  const controller = exportAbort;
  if (exportProgress) {
    exportProgress.hidden = false;
    exportProgress.value = 0;
  }
  if (exportAudioNotice) {
    exportAudioNotice.hidden = true;
    exportAudioNotice.textContent = '';
  }
  setExportStatus(`Exporting ${preset.label}...`);
  syncExportControls();

  void exportVideo({
    videoEl: video,
    project: store.get().project,
    preset,
    signal: controller.signal,
    onProgress: (fraction) => {
      if (exportProgress) exportProgress.value = fraction;
      setExportStatus(`Exporting ${preset.label}: ${Math.round(fraction * 100)}%`);
    },
  })
    .then(({ blob, ext, audioNotice }) => {
      if (audioNotice && exportAudioNotice) {
        exportAudioNotice.textContent = audioNotice;
        exportAudioNotice.hidden = false;
      }
      const baseName =
        (store.get().mediaName ?? 'helium-export').replace(/\.[^.]+$/, '') || 'helium-export';
      downloadBlob(blob, `${baseName}-${preset.id}.${ext}`);
      const doneMessage = `Export complete: ${baseName}-${preset.id}.${ext}`;
      setExportStatus(doneMessage);
      setStatus(doneMessage);
    })
    .catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'AbortError') {
        setExportStatus('Export cancelled.');
        setStatus('Export cancelled.');
        return;
      }
      const message = error instanceof Error ? error.message : String(error);
      const failureText = `Export failed: ${message}`;
      setExportStatus(failureText);
      setStatus(failureText);
      showToast(failureText, () => {
        if (exportDialog && !exportDialog.open) exportDialog.showModal();
        runVideoExport();
      });
    })
    .finally(() => {
      if (exportAbort === controller) {
        exportAbort = null;
        if (exportProgress) exportProgress.hidden = true;
        syncExportControls();
      }
    });
};

exportButton?.addEventListener('click', () => {
  if (exportAudioNotice) {
    exportAudioNotice.hidden = true;
    exportAudioNotice.textContent = '';
  }
  if (!hasVideoLoaded()) {
    setExportStatus('Load a video to export burned-in video. SRT, VTT, and JSON work anytime.');
  } else if (!exportAbort) {
    setExportStatus('');
  }
  syncExportControls();
  exportDialog?.showModal();
});

exportVideoBtn?.addEventListener('click', runVideoExport);
exportCancelBtn?.addEventListener('click', () => exportAbort?.abort());
exportDialog?.addEventListener('close', () => exportAbort?.abort());

exportSrtBtn?.addEventListener('click', () => {
  exportCaptions(store.get().project, 'srt', store.get().mediaName ?? 'helium-captions');
  setExportStatus('Downloaded SRT captions.');
});

exportVttBtn?.addEventListener('click', () => {
  exportCaptions(store.get().project, 'vtt', store.get().mediaName ?? 'helium-captions');
  setExportStatus('Downloaded VTT captions.');
});

exportJsonBtn?.addEventListener('click', () => {
  exportCaptions(store.get().project, 'json', store.get().mediaName ?? 'helium-project');
  setExportStatus('Downloaded JSON project.');
});
