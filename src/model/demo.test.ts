import { describe, expect, it } from 'vitest';
import { DEFAULT_TRIGGERS, groupWords, isTrigger } from './project.ts';
import { seedDemoWords } from './demo.ts';

describe('seedDemoWords', () => {
  it('returns 12 chronological sample words including trigger words and *laughing*', () => {
    const words = seedDemoWords(0);
    expect(words).toHaveLength(12);

    for (let i = 1; i < words.length; i += 1) {
      expect(words[i]!.start).toBeGreaterThanOrEqual(words[i - 1]!.start);
      expect(words[i]!.end).toBeGreaterThan(words[i]!.start);
    }

    expect(words.some((word) => isTrigger(word, DEFAULT_TRIGGERS))).toBe(true);
    expect(words.some((word) => word.kind === 'sound' && word.text === '*laughing*')).toBe(true);

    const captions = groupWords(words, 2);
    const laughCaption = captions.find((cap) =>
      cap.wordIds.some((id) => words.find((w) => w.id === id)?.kind === 'sound'),
    );
    expect(laughCaption?.wordIds).toHaveLength(1);
  });

  it('offsets all timestamps by the provided start time', () => {
    const words = seedDemoWords(5);
    expect(words[0]!.start).toBeCloseTo(5, 3);
    expect(words[words.length - 1]!.end).toBeGreaterThan(5);
  });
});
