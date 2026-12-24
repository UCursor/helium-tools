import { describe, expect, it } from 'vitest';
import { mapWhisperChunks } from './audio.ts';

describe('mapWhisperChunks', () => {
  it('trims the leading space Whisper puts on each word chunk', () => {
    const words = mapWhisperChunks([
      { text: ' Hello', timestamp: [0.12, 0.5] },
      { text: ' world', timestamp: [0.52, 1.05] },
    ]);
    expect(words.map((w) => w.text)).toEqual(['Hello', 'world']);
  });

  it('drops empty and whitespace-only chunks', () => {
    const words = mapWhisperChunks([
      { text: '', timestamp: [0, 0.1] },
      { text: '   ', timestamp: [0.1, 0.2] },
      { text: ' kept ', timestamp: [0.2, 0.6] },
      { text: ' ', timestamp: [0.6, 0.7] },
    ]);
    expect(words.map((w) => w.text)).toEqual(['kept']);
  });

  it('clamps end up to start when end < start', () => {
    const words = mapWhisperChunks([{ text: 'oops', timestamp: [2.5, 1.25] }]);
    expect(words).toHaveLength(1);
    expect(words[0]!.start).toBe(2.5);
    expect(words[0]!.end).toBe(2.5);
  });

  it('preserves order and 2dp timestamps', () => {
    const words = mapWhisperChunks([
      { text: ' first', timestamp: [0.12, 0.48] },
      { text: ' second', timestamp: [0.5, 1.05] },
      { text: ' third', timestamp: [12.34, 12.99] },
    ]);
    expect(words.map((w) => [w.text, w.start, w.end])).toEqual([
      ['first', 0.12, 0.48],
      ['second', 0.5, 1.05],
      ['third', 12.34, 12.99],
    ]);
  });

  it('returns model Word shape: kind word, trigger false, styleId null, unique ids', () => {
    const words = mapWhisperChunks([
      { text: ' murder', timestamp: [0, 0.4] },
      { text: ' tonight', timestamp: [0.4, 0.9] },
    ]);
    for (const word of words) {
      expect(word.kind).toBe('word');
      // Trigger is derived later by the model layer, never here.
      expect(word.trigger).toBe(false);
      expect(word.styleId).toBeNull();
      expect(word.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    }
    expect(words[0]!.id).not.toBe(words[1]!.id);
  });

  it('returns [] for no chunks', () => {
    expect(mapWhisperChunks([])).toEqual([]);
  });
});
