import './styles/app.css';
import './styles/caption-styles.css';
import { createProject } from './model/project.ts';
import { downloadBlob, exportCaptions, exportVideo, PRESETS } from './export/exporter.ts';
import { mountPlayer } from './player/player.ts';
import { createAutosave, loadAutosave } from './project/autosave.ts';
import { createStore } from './state.ts';
import type { AppState } from './state.ts';
import { mountEditor } from './ui/editor.ts';
import { mountInspector } from './ui/inspector.ts';
import { mountSource } from './ui/source.ts';

const dropzone = document.querySelector<HTMLDivElement>('#dropzone');
const fileInput = document.querySelector<HTMLInputElement>('#file-input');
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
const statusBar = document.querySelector<HTMLDivElement>('#status-bar');
const transcriptEl = document.querySelector<HTMLElement>('#transcript-strip');
const inspectorEl = document.querySelector<HTMLElement>('#inspector');
const stage = document.querySelector<HTMLDivElement>('#stage');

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

const setStatus = (text: string): void => {
  if (!statusBar) return;
  statusBar.replaceChildren();
  const session = document.createElement('span');
  session.textContent = 'Local session';
  const message = document.createElement('span');
  message.textContent = text;
  statusBar.append(session, message);
};

if (restoredProject) {
  setStatus(
    restoredProject.words.length > 0
      ? `Restored ${restoredProject.words.length} saved words. Reattach your video file to preview or export.`
      : 'Restored saved project settings.',
  );
}

const player = mountPlayer(stage!, () => store.get().project);
const video = player.video;

const getTime = () => (Number.isFinite(video.currentTime) ? video.currentTime : 0);
const seekTo = (seconds: number) => player.seek(seconds);

let previousMediaUrl: string | null = null;
mountSource(dropzone!, store, {
  getTime,
  onMediaUrl: (url, name) => {
    if (previousMediaUrl) URL.revokeObjectURL(previousMediaUrl);
    previousMediaUrl = url;
    video.src = url;
    video.load();
    store.set({ mediaUrl: url, mediaName: name });
    player.refresh();
  },
  onStatus: setStatus,
});

mountEditor(transcriptEl!, store, { getTime, seekTo });
mountInspector(inspectorEl!, store);

store.subscribe(() => player.refresh());

dropzone?.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    fileInput?.click();
  }
});

let exportAbort: AbortController | null = null;

const setExportStatus = (text: string): void => {
  if (exportStatus) exportStatus.textContent = text;
};

const syncExportControls = (): void => {
  const hasVideo = Boolean(video.currentSrc || video.src);
  const busy = exportAbort !== null;
  if (exportVideoBtn) exportVideoBtn.disabled = !hasVideo || busy;
  if (exportCancelBtn) exportCancelBtn.disabled = !busy;
  if (exportPreset) exportPreset.disabled = busy;
};

exportButton?.addEventListener('click', () => {
  if (exportAudioNotice) {
    exportAudioNotice.hidden = true;
    exportAudioNotice.textContent = '';
  }
  if (!video.currentSrc && !video.src) {
    setExportStatus('Load a video file to export burned-in video. SRT, VTT, and JSON work anytime.');
  } else if (!exportAbort) {
    setExportStatus('');
  }
  syncExportControls();
  exportDialog?.showModal();
});

exportVideoBtn?.addEventListener('click', () => {
  const presetId = exportPreset?.value ?? '1080p';
  const preset = PRESETS.find((item) => item.id === presetId) ?? PRESETS[2]!;
  if (exportAbort) return;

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
      const baseName = (store.get().mediaName ?? 'helium-export').replace(/\.[^.]+$/, '') || 'helium-export';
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
      setExportStatus(`Export failed: ${message}`);
      setStatus(`Export failed: ${message}`);
    })
    .finally(() => {
      if (exportAbort === controller) {
        exportAbort = null;
        if (exportProgress) exportProgress.hidden = true;
        syncExportControls();
      }
    });
});

exportCancelBtn?.addEventListener('click', () => {
  exportAbort?.abort();
});

exportDialog?.addEventListener('close', () => {
  exportAbort?.abort();
});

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
