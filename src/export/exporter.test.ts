import { describe, expect, it } from 'vitest';
import { computeLetterboxRect, computeOutputSize, PRESETS, probeMime } from './exporter.ts';

describe('PRESETS', () => {
  it('defines the exact five export presets and bitrates', () => {
    expect(PRESETS.map((p) => p.id)).toEqual(['480p', '720p', '1080p', '1440p', 'source']);
    expect(PRESETS.find((p) => p.id === '480p')).toMatchObject({ width: 854, height: 480, videoBitsPerSecond: 2_500_000 });
    expect(PRESETS.find((p) => p.id === '720p')).toMatchObject({ width: 1280, height: 720, videoBitsPerSecond: 5_000_000 });
    expect(PRESETS.find((p) => p.id === '1080p')).toMatchObject({ width: 1920, height: 1080, videoBitsPerSecond: 10_000_000 });
    expect(PRESETS.find((p) => p.id === '1440p')).toMatchObject({ width: 2560, height: 1440, videoBitsPerSecond: 18_000_000 });
    expect(PRESETS.find((p) => p.id === 'source')).toMatchObject({ videoBitsPerSecond: 12_000_000 });
  });
});

describe('probeMime', () => {
  it('prefers avc1+aac mp4 when audio is present and supported', () => {
    const result = probeMime(true, (mime) =>
      mime === 'video/mp4;codecs=avc1.64003E,mp4a.40.2' || mime === 'video/webm;codecs=vp9,opus',
    );
    expect(result).toEqual({ mime: 'video/mp4;codecs=avc1.64003E,mp4a.40.2', ext: 'mp4' });
  });

  it('uses video-only avc1 mp4 when hasAudio is false', () => {
    const seen: string[] = [];
    const result = probeMime(false, (mime) => {
      seen.push(mime);
      return mime === 'video/mp4;codecs=avc1.64003E';
    });
    expect(seen).not.toContain('video/mp4;codecs=avc1.64003E,mp4a.40.2');
    expect(result).toEqual({ mime: 'video/mp4;codecs=avc1.64003E', ext: 'mp4' });
  });

  it('falls back through vp9, vp8, mp4, webm in order', () => {
    expect(probeMime(true, (mime) => mime === 'video/webm;codecs=vp9,opus')).toEqual({
      mime: 'video/webm;codecs=vp9,opus',
      ext: 'webm',
    });
    expect(probeMime(true, (mime) => mime === 'video/webm;codecs=vp8,opus')).toEqual({
      mime: 'video/webm;codecs=vp8,opus',
      ext: 'webm',
    });
    expect(probeMime(true, (mime) => mime === 'video/mp4')).toEqual({
      mime: 'video/mp4',
      ext: 'mp4',
    });
    expect(probeMime(true, (mime) => mime === 'video/webm')).toEqual({
      mime: 'video/webm',
      ext: 'webm',
    });
  });

  it('returns null when no mime type is supported', () => {
    expect(probeMime(true, () => false)).toBeNull();
  });
});

describe('output dimensions and letterboxing', () => {
  it('caps source preset proportionally at 2560px', () => {
    const sourcePreset = PRESETS.find((p) => p.id === 'source')!;
    expect(computeOutputSize(sourcePreset, 3840, 2160)).toEqual({ width: 2560, height: 1440 });
    expect(computeOutputSize(sourcePreset, 1080, 1920)).toEqual({ width: 1080, height: 1920 });
  });

  it('letterboxes a portrait 9:16 source inside a 1080p canvas preserving aspect', () => {
    const rect = computeLetterboxRect(1080, 1920, 1920, 1080);
    expect(rect.height).toBeCloseTo(1080, 1);
    expect(rect.width).toBeCloseTo(607.5, 1);
    expect(rect.x).toBeCloseTo((1920 - rect.width) / 2, 1);
    expect(rect.y).toBeCloseTo(0, 1);
  });
});
