import { groupWords } from '../model/project.ts';
import type { Project } from '../model/types.ts';
import { activeCaptionAt, renderCaptionOverlay } from '../overlay/render.ts';

export interface PlayerHandle {
  video: HTMLVideoElement;
  play(): Promise<void>;
  pause(): void;
  seek(t: number): void;
  refresh(): void;
  destroy(): void;
}

function formatClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const minutes = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return false;
}

export function mountPlayer(
  stageEl: HTMLElement,
  getProject: () => Project,
  onTime?: (t: number) => void,
): PlayerHandle {
  let video = stageEl.querySelector<HTMLVideoElement>('video');
  if (!video) {
    video = document.createElement('video');
    video.className = 'source-video';
    video.preload = 'metadata';
    video.playsInline = true;
    video.setAttribute('aria-label', 'Loaded source video');
    stageEl.prepend(video);
  }

  let overlayEl = stageEl.querySelector<HTMLElement>('#overlay');
  if (!overlayEl) {
    overlayEl = document.createElement('div');
    overlayEl.id = 'overlay';
    overlayEl.className = 'overlay';
    overlayEl.setAttribute('aria-label', 'Caption overlay');
    stageEl.append(overlayEl);
  }

  const transport = document.querySelector<HTMLElement>('#transport');
  let prevBtn: HTMLButtonElement | null = null;
  let playBtn: HTMLButtonElement | null = null;
  let nextBtn: HTMLButtonElement | null = null;
  let progressFill: HTMLElement | null = null;
  let timeEl: HTMLElement | null = null;

  if (transport) {
    transport.replaceChildren();

    prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.setAttribute('aria-label', 'Skip back 5 seconds');
    prevBtn.textContent = '−5s';

    playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'play-button';
    playBtn.setAttribute('aria-label', 'Play');
    playBtn.textContent = 'Play';

    nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.setAttribute('aria-label', 'Skip forward 5 seconds');
    nextBtn.textContent = '+5s';

    const timeline = document.createElement('div');
    timeline.className = 'timeline';
    timeline.setAttribute('aria-label', 'Timeline');

    const track = document.createElement('div');
    track.className = 'timeline-track';
    track.style.cursor = 'pointer';
    progressFill = document.createElement('span');
    track.append(progressFill);

    timeEl = document.createElement('time');
    timeEl.textContent = '0:00 / 0:00';
    timeline.append(track, timeEl);

    transport.append(prevBtn, playBtn, nextBtn, timeline);

    track.addEventListener('click', (event) => {
      if (!Number.isFinite(video!.duration) || video!.duration <= 0) return;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      seek(ratio * video!.duration);
    });
  }

  let rafId: number | null = null;
  let destroyed = false;
  let lastProject: Project | null = null;
  let lastCaptionKey = '';
  let cachedCaptions = groupWords([], 2);

  const syncTransport = (time: number): void => {
    const duration = Number.isFinite(video!.duration) ? video!.duration : 0;
    const hasSrc = Boolean(video!.currentSrc || video!.src);
    if (prevBtn) prevBtn.disabled = !hasSrc;
    if (nextBtn) nextBtn.disabled = !hasSrc;
    if (playBtn) {
      playBtn.disabled = !hasSrc;
      const playing = !video!.paused && !video!.ended;
      playBtn.textContent = playing ? 'Pause' : 'Play';
      playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    }
    if (progressFill) {
      const pct = duration > 0 ? Math.min(100, Math.max(0, (time / duration) * 100)) : 0;
      progressFill.style.width = `${pct}%`;
    }
    if (timeEl) {
      timeEl.textContent = `${formatClock(time)} / ${formatClock(duration)}`;
    }
  };

  const renderAt = (time: number, force = false): void => {
    if (destroyed) return;
    const project = getProject();
    if (project !== lastProject) {
      lastProject = project;
      cachedCaptions = groupWords(project.words, project.wordsPerCaption);
      force = true;
    }

    const caption = activeCaptionAt(cachedCaptions, time);
    let activeWordId: string | null = null;
    if (caption) {
      for (const wordId of caption.wordIds) {
        const word = project.words.find((item) => item.id === wordId);
        if (word && time >= word.start && time < word.end) {
          activeWordId = word.id;
          break;
        }
      }
    }

    const key = `${caption?.id ?? 'none'}::${activeWordId ?? 'none'}`;
    if (force || key !== lastCaptionKey) {
      lastCaptionKey = key;
      // Important: pass `null` directly to renderCaptionOverlay so its out-animation
      // timer self-clears cleanly; never call clearOverlay() here on exit.
      renderCaptionOverlay(
        overlayEl!,
        caption,
        project.words,
        activeWordId,
        project,
      );
    }

    syncTransport(time);
    onTime?.(time);
  };

  const stopLoop = (): void => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const tick = (): void => {
    if (destroyed) return;
    renderAt(Number.isFinite(video!.currentTime) ? video!.currentTime : 0);
    if (!video!.paused && !video!.ended) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = null;
    }
  };

  const startLoop = (): void => {
    if (rafId !== null || destroyed) return;
    rafId = requestAnimationFrame(tick);
  };

  const play = async (): Promise<void> => {
    try {
      await video!.play();
    } catch {
      // Autoplay/media errors are handled gracefully without throwing.
      syncTransport(Number.isFinite(video!.currentTime) ? video!.currentTime : 0);
    }
  };

  const pause = (): void => {
    video!.pause();
    stopLoop();
    renderAt(Number.isFinite(video!.currentTime) ? video!.currentTime : 0);
  };

  const seek = (t: number): void => {
    if (!Number.isFinite(t)) return;
    const duration = Number.isFinite(video!.duration) && video!.duration > 0 ? video!.duration : Infinity;
    const next = Math.min(duration, Math.max(0, t));
    video!.currentTime = next;
    renderAt(next, false);
  };

  const onPlay = () => {
    syncTransport(video!.currentTime);
    startLoop();
  };
  const onPauseOrEnd = () => {
    stopLoop();
    renderAt(Number.isFinite(video!.currentTime) ? video!.currentTime : 0);
  };
  const onTimeUpdate = () => {
    if (video!.paused || rafId === null) {
      renderAt(Number.isFinite(video!.currentTime) ? video!.currentTime : 0);
    }
  };
  const onMetadata = () => {
    renderAt(Number.isFinite(video!.currentTime) ? video!.currentTime : 0, true);
  };

  const onPrevClick = () => seek((Number.isFinite(video!.currentTime) ? video!.currentTime : 0) - 5);
  const onNextClick = () => seek((Number.isFinite(video!.currentTime) ? video!.currentTime : 0) + 5);
  const onPlayClick = () => {
    if (video!.paused || video!.ended) void play();
    else pause();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (isEditableTarget(event.target)) return;
    const hasSrc = Boolean(video!.currentSrc || video!.src);
    if (!hasSrc) return;

    if (event.key === ' ') {
      if (event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      if (video!.paused || video!.ended) void play();
      else pause();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      seek((Number.isFinite(video!.currentTime) ? video!.currentTime : 0) - 5);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      seek((Number.isFinite(video!.currentTime) ? video!.currentTime : 0) + 5);
    }
  };

  video.addEventListener('play', onPlay);
  video.addEventListener('pause', onPauseOrEnd);
  video.addEventListener('ended', onPauseOrEnd);
  video.addEventListener('timeupdate', onTimeUpdate);
  video.addEventListener('seeked', onTimeUpdate);
  video.addEventListener('loadedmetadata', onMetadata);
  video.addEventListener('durationchange', onMetadata);
  prevBtn?.addEventListener('click', onPrevClick);
  nextBtn?.addEventListener('click', onNextClick);
  playBtn?.addEventListener('click', onPlayClick);
  document.addEventListener('keydown', onKeyDown);

  renderAt(0, true);

  return {
    video,
    play,
    pause,
    seek,
    refresh: () => renderAt(Number.isFinite(video!.currentTime) ? video!.currentTime : 0, true),
    destroy() {
      destroyed = true;
      stopLoop();
      video!.removeEventListener('play', onPlay);
      video!.removeEventListener('pause', onPauseOrEnd);
      video!.removeEventListener('ended', onPauseOrEnd);
      video!.removeEventListener('timeupdate', onTimeUpdate);
      video!.removeEventListener('seeked', onTimeUpdate);
      video!.removeEventListener('loadedmetadata', onMetadata);
      video!.removeEventListener('durationchange', onMetadata);
      prevBtn?.removeEventListener('click', onPrevClick);
      nextBtn?.removeEventListener('click', onNextClick);
      playBtn?.removeEventListener('click', onPlayClick);
      document.removeEventListener('keydown', onKeyDown);
    },
  };
}
