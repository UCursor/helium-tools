import { groupWords } from '../model/project.ts';
import { serializeJSON, serializeSRT, serializeVTT } from '../model/serialize.ts';
import type { Project, Word } from '../model/types.ts';
import { activeCaptionAt } from '../overlay/render.ts';
import { drawCaption } from './canvasCaption.ts';

export type ExportPresetId = '480p' | '720p' | '1080p' | '1440p' | 'source';

export interface ExportPreset {
  id: ExportPresetId;
  label: string;
  width: number;
  height: number;
  videoBitsPerSecond: number;
}

export const PRESETS: ExportPreset[] = [
  { id: '480p', label: '480p (854×480)', width: 854, height: 480, videoBitsPerSecond: 2_500_000 },
  { id: '720p', label: '720p (1280×720)', width: 1280, height: 720, videoBitsPerSecond: 5_000_000 },
  { id: '1080p', label: '1080p (1920×1080)', width: 1920, height: 1080, videoBitsPerSecond: 10_000_000 },
  { id: '1440p', label: '1440p (2560×1440)', width: 2560, height: 1440, videoBitsPerSecond: 18_000_000 },
  { id: 'source', label: 'Source (native)', width: 0, height: 0, videoBitsPerSecond: 12_000_000 },
];

export const SILENT_AUDIO_NOTICE =
  "Sound can't be recorded in this browser, so the exported video will be silent. You can continue, or try Chrome, Edge, or Firefox for sound.";

export interface MimeChoice {
  mime: string;
  ext: 'mp4' | 'webm';
}

export type IsMimeSupportedFn = (mime: string) => boolean;

export function probeMime(
  hasAudio: boolean,
  isSupported?: IsMimeSupportedFn,
): MimeChoice | null {
  const check: IsMimeSupportedFn =
    isSupported ??
    ((mime: string) =>
      typeof MediaRecorder !== 'undefined' &&
      typeof MediaRecorder.isTypeSupported === 'function' &&
      MediaRecorder.isTypeSupported(mime));

  const candidates: MimeChoice[] = hasAudio
    ? [
        { mime: 'video/mp4;codecs=avc1.64003E,mp4a.40.2', ext: 'mp4' },
        { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
        { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
        { mime: 'video/mp4', ext: 'mp4' },
        { mime: 'video/webm', ext: 'webm' },
      ]
    : [
        { mime: 'video/mp4;codecs=avc1.64003E', ext: 'mp4' },
        { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
        { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
        { mime: 'video/mp4', ext: 'mp4' },
        { mime: 'video/webm', ext: 'webm' },
      ];

  for (const candidate of candidates) {
    try {
      if (check(candidate.mime)) return candidate;
    } catch {
      // Ignore browser throwing on unrecognized codec string.
    }
  }
  return null;
}

export function extFromMime(mime: string, fallback: 'mp4' | 'webm'): 'mp4' | 'webm' {
  const lower = mime.toLowerCase();
  if (lower.includes('mp4')) return 'mp4';
  if (lower.includes('webm')) return 'webm';
  return fallback;
}

export function computeOutputSize(
  preset: ExportPreset,
  sourceWidth: number,
  sourceHeight: number,
): { width: number; height: number } {
  if (preset.id !== 'source') {
    return { width: preset.width, height: preset.height };
  }
  const safeW = Math.max(2, Math.round(sourceWidth || 1280));
  const safeH = Math.max(2, Math.round(sourceHeight || 720));
  const maxDim = Math.max(safeW, safeH);
  if (maxDim <= 2560) {
    return { width: safeW, height: safeH };
  }
  const scale = 2560 / maxDim;
  return {
    width: Math.max(2, Math.round(safeW * scale)),
    height: Math.max(2, Math.round(safeH * scale)),
  };
}

export interface LetterboxRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function computeLetterboxRect(
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
): LetterboxRect {
  const sw = Math.max(1, sourceWidth);
  const sh = Math.max(1, sourceHeight);
  const scale = Math.min(targetWidth / sw, targetHeight / sh);
  const width = sw * scale;
  const height = sh * scale;
  return {
    x: (targetWidth - width) / 2,
    y: (targetHeight - height) / 2,
    width,
    height,
  };
}

export interface ExportVideoOptions {
  videoEl: HTMLVideoElement;
  project: Project;
  preset: ExportPreset;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

export interface ExportVideoResult {
  blob: Blob;
  ext: 'mp4' | 'webm';
  audioNotice?: string;
}

type CapturableVideo = HTMLVideoElement & {
  captureStream?: () => MediaStream;
  mozCaptureStream?: () => MediaStream;
  requestVideoFrameCallback?: (
    callback: (now: number, metadata: { mediaTime: number }) => void,
  ) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

interface AudioBundle {
  ctx: AudioContext;
  destination: MediaStreamAudioDestinationNode;
  cleanup: () => void;
}

const audioBundles = new WeakMap<HTMLVideoElement, AudioBundle>();

function waitForEvent(
  target: EventTarget,
  event: string,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Export cancelled', 'AbortError'));
      return;
    }
    const onDone = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error(`Media error while waiting for ${event}.`));
    };
    const onAbort = () => {
      cleanup();
      reject(new DOMException('Export cancelled', 'AbortError'));
    };
    const cleanup = () => {
      target.removeEventListener(event, onDone);
      target.removeEventListener('error', onError);
      signal?.removeEventListener('abort', onAbort);
    };
    target.addEventListener(event, onDone, { once: true });
    target.addEventListener('error', onError, { once: true });
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function activeWordInCaption(
  words: readonly Word[],
  wordIds: readonly string[],
  time: number,
): string | null {
  for (const id of wordIds) {
    const word = words.find((w) => w.id === id);
    if (word && time >= word.start && time < word.end) return word.id;
  }
  return null;
}

function captureAudioTracks(exportVideo: CapturableVideo): {
  tracks: MediaStreamTrack[];
  audioNotice?: string;
  cleanup: () => void;
} {
  // Strategy A: HTMLMediaElement.captureStream()/mozCaptureStream()
  const captureFn = exportVideo.captureStream ?? exportVideo.mozCaptureStream;
  if (typeof captureFn === 'function') {
    try {
      const captured = captureFn.call(exportVideo);
      const tracks = captured.getAudioTracks();
      if (tracks.length > 0) {
        return {
          tracks,
          cleanup: () => {
            for (const track of captured.getTracks()) track.stop();
          },
        };
      }
    } catch {
      // Fall through to Strategy B.
    }
  }

  // Strategy B: AudioContext.createMediaElementSource (cached once per element).
  const AudioCtx =
    globalThis.AudioContext ??
    (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (AudioCtx) {
    try {
      let bundle = audioBundles.get(exportVideo);
      if (!bundle) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaElementSource(exportVideo);
        const destination = ctx.createMediaStreamDestination();
        const monitorGain = ctx.createGain();
        monitorGain.gain.value = 0;
        source.connect(destination);
        source.connect(monitorGain);
        monitorGain.connect(ctx.destination);
        bundle = {
          ctx,
          destination,
          cleanup: () => {
            void ctx.close().catch(() => undefined);
          },
        };
        audioBundles.set(exportVideo, bundle);
      }
      if (bundle.ctx.state === 'suspended') {
        void bundle.ctx.resume().catch(() => undefined);
      }
      const tracks = bundle.destination.stream.getAudioTracks();
      if (tracks.length > 0) {
        return {
          tracks,
          cleanup: () => {
            // Keep cached context reusable per element; stop cloned track references only.
            for (const track of tracks) track.stop();
          },
        };
      }
    } catch {
      // Fall through to silent export notice.
    }
  }

  return {
    tracks: [],
    audioNotice: SILENT_AUDIO_NOTICE,
    cleanup: () => undefined,
  };
}

export async function exportVideo(opts: ExportVideoOptions): Promise<ExportVideoResult> {
  const { videoEl, project, preset, onProgress, signal } = opts;
  const src = videoEl.currentSrc || videoEl.src;
  if (!src) {
    throw new Error('Load a video before exporting a burned-in file.');
  }
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported in this browser. Try Chrome, Edge, or Firefox.');
  }
  if (signal?.aborted) {
    throw new DOMException('Export cancelled', 'AbortError');
  }

  // Dedicated export element avoids double-routing the preview element through WebAudio.
  const exportVideoEl = document.createElement('video') as CapturableVideo;
  exportVideoEl.src = src;
  exportVideoEl.playsInline = true;
  exportVideoEl.preload = 'auto';
  exportVideoEl.crossOrigin = 'anonymous';
  exportVideoEl.style.position = 'fixed';
  exportVideoEl.style.left = '-9999px';
  exportVideoEl.style.width = '1px';
  exportVideoEl.style.height = '1px';
  exportVideoEl.style.opacity = '0';
  exportVideoEl.style.pointerEvents = 'none';
  document.body.append(exportVideoEl);

  let cleanupAudio: () => void = () => {};
  let canvasStream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let frameHandle: number | null = null;
  let useRvfc = false;
  let cancelled = false;

  const stopCallbacks = () => {
    if (frameHandle !== null) {
      if (useRvfc && typeof exportVideoEl.cancelVideoFrameCallback === 'function') {
        exportVideoEl.cancelVideoFrameCallback(frameHandle);
      } else {
        cancelAnimationFrame(frameHandle);
      }
      frameHandle = null;
    }
  };

  const cleanup = () => {
    stopCallbacks();
    exportVideoEl.pause();
    cleanupAudio();
    if (canvasStream) {
      for (const track of canvasStream.getTracks()) track.stop();
      canvasStream = null;
    }
    exportVideoEl.removeAttribute('src');
    exportVideoEl.load();
    exportVideoEl.remove();
  };

  try {
    if (exportVideoEl.readyState < 1) {
      await waitForEvent(exportVideoEl, 'loadedmetadata', signal);
    }

    const duration = Number.isFinite(exportVideoEl.duration) ? exportVideoEl.duration : 0;
    if (duration <= 0) {
      throw new Error('Could not read video duration for export.');
    }

    const { width, height } = computeOutputSize(
      preset,
      exportVideoEl.videoWidth,
      exportVideoEl.videoHeight,
    );
    const letterbox = computeLetterboxRect(
      exportVideoEl.videoWidth || width,
      exportVideoEl.videoHeight || height,
      width,
      height,
    );

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context for export.');
    }

    const captions = groupWords(project.words, project.wordsPerCaption);

    const drawFrame = (mediaTime: number) => {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(exportVideoEl, letterbox.x, letterbox.y, letterbox.width, letterbox.height);
      const caption = activeCaptionAt(captions, mediaTime);
      const activeWordId = caption
        ? activeWordInCaption(project.words, caption.wordIds, mediaTime)
        : null;
      drawCaption(ctx, caption, project.words, activeWordId, project, width, height, mediaTime);
    };

    // Order per research brief: seek 0 -> await seeked -> draw first frame -> build stream -> start -> play.
    exportVideoEl.currentTime = 0;
    await waitForEvent(exportVideoEl, 'seeked', signal);
    drawFrame(0);
    onProgress?.(0);

    canvasStream = canvas.captureStream(30);
    const audioResult = captureAudioTracks(exportVideoEl);
    cleanupAudio = audioResult.cleanup;

    const combinedStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...audioResult.tracks,
    ]);

    const mimeChoice = probeMime(audioResult.tracks.length > 0);
    const recorderOptions: MediaRecorderOptions = {
      videoBitsPerSecond: preset.videoBitsPerSecond,
      audioBitsPerSecond: 192_000,
    };
    if (mimeChoice) recorderOptions.mimeType = mimeChoice.mime;

    recorder = new MediaRecorder(combinedStream, recorderOptions);
    const chunks: Blob[] = [];
    const fallbackExt = mimeChoice?.ext ?? 'webm';

    const recordedPromise = new Promise<ExportVideoResult>((resolve, reject) => {
      const activeRecorder = recorder!;
      activeRecorder.addEventListener('dataavailable', (event) => {
        if (!cancelled && event.data && event.data.size > 0) {
          chunks.push(event.data);
        }
      });
      activeRecorder.addEventListener('error', () => {
        reject(new Error('Recording failed during export. Try a lower preset or another browser.'));
      });
      activeRecorder.addEventListener('stop', () => {
        if (cancelled) {
          chunks.length = 0;
          reject(new DOMException('Export cancelled', 'AbortError'));
          return;
        }
        const finalMime = activeRecorder.mimeType || mimeChoice?.mime || 'video/webm';
        const ext = extFromMime(finalMime, fallbackExt);
        const blob = new Blob(chunks, { type: finalMime });
        resolve({
          blob,
          ext,
          ...(audioResult.audioNotice ? { audioNotice: audioResult.audioNotice } : {}),
        });
      });
    });

    const finishRecording = () => {
      stopCallbacks();
      drawFrame(duration);
      onProgress?.(1);
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      }
    };

    const onAbort = () => {
      cancelled = true;
      chunks.length = 0;
      stopCallbacks();
      exportVideoEl.pause();
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      }
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    exportVideoEl.addEventListener('ended', finishRecording, { once: true });

    // Start recorder before play to avoid black head frames.
    recorder.start(1000);
    await exportVideoEl.play();

    useRvfc = typeof exportVideoEl.requestVideoFrameCallback === 'function';
    if (useRvfc) {
      const onVideoFrame = (_now: number, metadata: { mediaTime: number }) => {
        if (cancelled || exportVideoEl.ended) return;
        const mediaTime = Number.isFinite(metadata.mediaTime)
          ? metadata.mediaTime
          : exportVideoEl.currentTime;
        drawFrame(mediaTime);
        onProgress?.(Math.min(1, Math.max(0, mediaTime / duration)));
        frameHandle = exportVideoEl.requestVideoFrameCallback!(onVideoFrame);
      };
      frameHandle = exportVideoEl.requestVideoFrameCallback!(onVideoFrame);
    } else {
      let lastTime = -1;
      const onRaf = () => {
        if (cancelled || exportVideoEl.ended) return;
        const mediaTime = exportVideoEl.currentTime;
        if (mediaTime !== lastTime) {
          lastTime = mediaTime;
          drawFrame(mediaTime);
          onProgress?.(Math.min(1, Math.max(0, mediaTime / duration)));
        }
        frameHandle = requestAnimationFrame(onRaf);
      };
      frameHandle = requestAnimationFrame(onRaf);
    }

    const result = await recordedPromise;
    signal?.removeEventListener('abort', onAbort);
    exportVideoEl.removeEventListener('ended', finishRecording);
    return result;
  } finally {
    cleanup();
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportCaptions(
  project: Project,
  kind: 'srt' | 'vtt' | 'json',
  baseName = 'helium-captions',
): void {
  const cleanBase = baseName.replace(/\.[^.]+$/, '') || 'helium-captions';
  if (kind === 'json') {
    const content = serializeJSON(project);
    downloadBlob(new Blob([content], { type: 'application/json;charset=utf-8' }), `${cleanBase}.json`);
    return;
  }
  const captions = groupWords(project.words, project.wordsPerCaption);
  const wordsById = new Map(project.words.map((word) => [word.id, word]));
  if (kind === 'srt') {
    const content = serializeSRT(captions, wordsById);
    downloadBlob(new Blob([content], { type: 'application/x-subrip;charset=utf-8' }), `${cleanBase}.srt`);
    return;
  }
  const content = serializeVTT(captions, wordsById);
  downloadBlob(new Blob([content], { type: 'text/vtt;charset=utf-8' }), `${cleanBase}.vtt`);
}
