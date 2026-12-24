// Thresholds: 100 ms frames; RMS >= 0.35 is loud, RMS 0.05-0.35 is mid-energy,
// high-frequency spectral centroid proxy (zero-crossing rate) >= 300 Hz is high,
// screaming lasts >= 400 ms, laughing needs >= 3 bursts with <= 1200 ms gaps,
// and music lasts >= 2000 ms continuously.

export type SoundSuggestion = {
  start: number;
  end: number;
  label: "*laughing*" | "*screaming*" | "*music*";
};

type Frame = {
  start: number;
  end: number;
  rms: number;
  centroid: number;
};

const FRAME_SECONDS = 0.1;
const LOUD_RMS = 0.35;
const MID_RMS_MIN = 0.05;
const HIGH_CENTROID_HZ = 300;
const SCREAM_MIN_SECONDS = 0.4;
const MUSIC_MIN_SECONDS = 2;
const LAUGH_MAX_GAP_SECONDS = 1.2;
const MAX_SUGGESTIONS = 50;

function analyzeFrames(samples: Float32Array, sampleRate: number): Frame[] {
  if (samples.length === 0 || !Number.isFinite(sampleRate) || sampleRate <= 0) return [];

  const frameSize = Math.max(1, Math.round(sampleRate * FRAME_SECONDS));
  const frames: Frame[] = [];

  for (let offset = 0; offset < samples.length; offset += frameSize) {
    const endOffset = Math.min(offset + frameSize, samples.length);
    let sumSquares = 0;
    let crossings = 0;
    let previousSign = (samples[offset] ?? 0) >= 0 ? 1 : -1;

    for (let i = offset; i < endOffset; i++) {
      const sample = samples[i] ?? 0;
      sumSquares += sample * sample;
      const sign = sample >= 0 ? 1 : -1;
      if (sign !== previousSign) crossings++;
      previousSign = sign;
    }

    const frameLength = endOffset - offset;
    const rms = Math.sqrt(sumSquares / frameLength);
    const centroid = frameLength > 1
      ? (crossings * sampleRate) / (2 * (frameLength - 1))
      : 0;

    frames.push({
      start: offset / sampleRate,
      end: endOffset / sampleRate,
      rms,
      centroid,
    });
  }

  return frames;
}

function mergeSameLabel(events: SoundSuggestion[]): SoundSuggestion[] {
  const sorted = [...events].sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: SoundSuggestion[] = [];

  for (const event of sorted) {
    const previous = merged[merged.length - 1];
    if (previous && previous.label === event.label && event.start <= previous.end) {
      previous.end = Math.max(previous.end, event.end);
    } else {
      merged.push({ ...event });
    }
  }

  return merged;
}

function sustainedRuns(
  frames: Frame[],
  predicate: (frame: Frame) => boolean,
  minimumSeconds: number,
  label: "*screaming*",
): SoundSuggestion[] {
  const events: SoundSuggestion[] = [];
  let runStart: Frame | undefined;
  let runEnd: Frame | undefined;

  for (const frame of frames) {
    if (predicate(frame)) {
      runStart ??= frame;
      runEnd = frame;
    } else if (runStart && runEnd) {
      if (runEnd.end - runStart.start >= minimumSeconds) {
        events.push({ start: runStart.start, end: runEnd.end, label });
      }
      runStart = undefined;
      runEnd = undefined;
    }
  }

  if (runStart && runEnd && runEnd.end - runStart.start >= minimumSeconds) {
    events.push({ start: runStart.start, end: runEnd.end, label });
  }

  return events;
}

function laughingEvents(frames: Frame[]): SoundSuggestion[] {
  const burstRuns: Array<{ start: number; end: number }> = [];
  let burstStart: number | undefined;
  let burstEnd: number | undefined;

  for (const frame of frames) {
    if (frame.rms >= LOUD_RMS) {
      burstStart ??= frame.start;
      burstEnd = frame.end;
    } else if (burstStart !== undefined && burstEnd !== undefined) {
      burstRuns.push({ start: burstStart, end: burstEnd });
      burstStart = undefined;
      burstEnd = undefined;
    }
  }

  if (burstStart !== undefined && burstEnd !== undefined) {
    burstRuns.push({ start: burstStart, end: burstEnd });
  }

  if (burstRuns.length < 3) return [];

  const events: SoundSuggestion[] = [];
  let sequenceStart = burstRuns[0].start;
  let sequenceEnd = burstRuns[0].end;
  let sequenceBursts = 1;

  for (let i = 1; i < burstRuns.length; i++) {
    const burst = burstRuns[i];
    if (burst.start - sequenceEnd <= LAUGH_MAX_GAP_SECONDS) {
      sequenceEnd = burst.end;
      sequenceBursts++;
    } else {
      if (sequenceBursts >= 3) {
        events.push({ start: sequenceStart, end: sequenceEnd, label: "*laughing*" });
      }
      sequenceStart = burst.start;
      sequenceEnd = burst.end;
      sequenceBursts = 1;
    }
  }

  if (sequenceBursts >= 3) {
    events.push({ start: sequenceStart, end: sequenceEnd, label: "*laughing*" });
  }

  return events;
}

function musicEvents(frames: Frame[]): SoundSuggestion[] {
  const events: SoundSuggestion[] = [];
  let runStart: Frame | undefined;
  let runEnd: Frame | undefined;

  for (const frame of frames) {
    const isMidEnergy = frame.rms >= MID_RMS_MIN
      && frame.rms < LOUD_RMS;

    if (isMidEnergy) {
      runStart ??= frame;
      runEnd = frame;
    } else if (runStart && runEnd) {
      if (runEnd.end - runStart.start >= MUSIC_MIN_SECONDS) {
        events.push({ start: runStart.start, end: runEnd.end, label: "*music*" });
      }
      runStart = undefined;
      runEnd = undefined;
    }
  }

  if (runStart && runEnd && runEnd.end - runStart.start >= MUSIC_MIN_SECONDS) {
    events.push({ start: runStart.start, end: runEnd.end, label: "*music*" });
  }

  return events;
}

export function detectSoundEvents(
  samples: Float32Array,
  sampleRate: number,
): SoundSuggestion[] {
  const frames = analyzeFrames(samples, sampleRate);
  if (frames.length === 0) return [];

  const screaming = sustainedRuns(
    frames,
    (frame) => frame.rms >= LOUD_RMS && frame.centroid >= HIGH_CENTROID_HZ,
    SCREAM_MIN_SECONDS,
    "*screaming*",
  );
  const laughing = laughingEvents(frames);
  const music = musicEvents(frames);

  return mergeSameLabel([...screaming, ...laughing, ...music]).slice(0, MAX_SUGGESTIONS);
}
