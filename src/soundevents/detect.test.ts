import { describe, expect, it } from "vitest";
import { detectSoundEvents } from "./detect";

function sine(samples: Float32Array, sampleRate: number, frequency: number, startSeconds: number, durationSeconds: number, amplitude: number): void {
  const start = Math.round(startSeconds * sampleRate);
  const count = Math.min(Math.round(durationSeconds * sampleRate), samples.length - start);
  for (let i = 0; i < count; i++) {
    const phase = (i / sampleRate) * frequency * Math.PI * 2;
    samples[start + i] = Math.sin(phase) * amplitude;
  }
}

function silence(seconds: number, sampleRate = 16_000): Float32Array {
  return new Float32Array(Math.round(seconds * sampleRate));
}

describe("detectSoundEvents", () => {
  it("returns no suggestions for silence", () => {
    expect(detectSoundEvents(silence(1), 16_000)).toEqual([]);
  });

  it("labels a sustained loud high-frequency tone as screaming", () => {
    const samples = silence(1);
    sine(samples, 16_000, 440, 0, 1, 0.8);

    expect(detectSoundEvents(samples, 16_000)).toEqual([
      { start: 0, end: 1, label: "*screaming*" },
    ]);
  });

  it("labels a rhythmic burst train as laughing", () => {
    const samples = silence(2);
    sine(samples, 16_000, 440, 0.1, 0.1, 0.7);
    sine(samples, 16_000, 440, 0.5, 0.1, 0.7);
    sine(samples, 16_000, 440, 0.9, 0.1, 0.7);

    expect(detectSoundEvents(samples, 16_000)).toEqual([
      { start: 0.1, end: 1, label: "*laughing*" },
    ]);
  });

  it("does not label bursts separated by exactly 1.2 seconds as laughing", () => {
    const samples = silence(3);
    for (const start of [0, 20800, 40000]) {
      for (let i = start; i < start + 1600; i++) samples[i] = 0.9;
    }

    expect(detectSoundEvents(samples, 16_000)).toEqual([]);
  });

  it("ignores a short loud click", () => {
    const samples = silence(1);
    for (let i = 1600; i < 1700; i++) samples[i] = 0.9;

    expect(detectSoundEvents(samples, 16_000)).toEqual([]);
  });

  it("labels continuous mid-energy audio as music", () => {
    const samples = silence(2.5);
    sine(samples, 16_000, 220, 0, 2.5, 0.25);

    expect(detectSoundEvents(samples, 16_000)).toEqual([
      { start: 0, end: 2.5, label: "*music*" },
    ]);
  });
});
