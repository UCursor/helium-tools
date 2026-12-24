import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TRIGGERS,
  createProject,
  groupWords,
  isTrigger,
  newId,
  normalizeWordText,
  resolveStyleId,
  sortWordsByTime,
} from './project.ts';
import type { Project, Word } from './types.ts';

let seq = 0;
function makeWord(partial: Partial<Word> = {}): Word {
  seq += 1;
  return {
    id: `w${seq}`,
    text: `word${seq}`,
    start: seq * 0.5,
    end: seq * 0.5 + 0.4,
    kind: 'word',
    styleId: null,
    trigger: false,
    ...partial,
  };
}

describe('DEFAULT_TRIGGERS', () => {
  it('is the exact approved default list', () => {
    expect(DEFAULT_TRIGGERS).toEqual([
      'murder',
      'murdered',
      'kill',
      'killer',
      'crazy',
      'special',
      'scream',
      'screaming',
      'blood',
      'death',
      'dead',
    ]);
  });
});

describe('normalizeWordText', () => {
  it('strips edge punctuation from .,!?;:"()[] and lowercases', () => {
    expect(normalizeWordText('"Hello,"')).toBe('hello');
    expect(normalizeWordText('(World)!')).toBe('world');
    expect(normalizeWordText('...Wait...')).toBe('wait');
    expect(normalizeWordText('[BLOOD];')).toBe('blood');
  });

  it('keeps interior punctuation untouched', () => {
    expect(normalizeWordText("don't")).toBe("don't");
  });

  it('trims surrounding whitespace first', () => {
    expect(normalizeWordText('  Crazy.  ')).toBe('crazy');
  });
});

describe('isTrigger', () => {
  it('matches case-insensitively with punctuation stripped', () => {
    expect(isTrigger('Murdered!', DEFAULT_TRIGGERS)).toBe(true);
    expect(isTrigger(makeWord({ text: 'BLOOD.' }), DEFAULT_TRIGGERS)).toBe(true);
  });

  it('matches whole words only, not substrings', () => {
    expect(isTrigger('murderer', DEFAULT_TRIGGERS)).toBe(false);
    expect(isTrigger('skill', DEFAULT_TRIGGERS)).toBe(false);
    expect(isTrigger('deadline', DEFAULT_TRIGGERS)).toBe(false);
  });

  it('uses the caller-supplied trigger list', () => {
    expect(isTrigger('hello', ['hello'])).toBe(true);
    expect(isTrigger('murder', ['hello'])).toBe(false);
  });
});

describe('groupWords', () => {
  it('groups at 1 word per caption', () => {
    const words = [makeWord(), makeWord(), makeWord()];
    const captions = groupWords(words, 1);
    expect(captions.map((c) => c.wordIds)).toEqual([
      [words[0]!.id],
      [words[1]!.id],
      [words[2]!.id],
    ]);
  });

  it('groups at the default 2 words per caption', () => {
    const words = Array.from({ length: 5 }, () => makeWord());
    const captions = groupWords(words, 2);
    expect(captions.map((c) => c.wordIds.length)).toEqual([2, 2, 1]);
    // Caption timing spans first word start -> last word end.
    expect(captions[0]).toMatchObject({ start: words[0]!.start, end: words[1]!.end });
    expect(captions[2]).toMatchObject({ start: words[4]!.start, end: words[4]!.end });
    // Captions are derived views: styleId is transient and starts null.
    expect(captions.every((c) => c.styleId === null)).toBe(true);
    expect(new Set(captions.map((c) => c.id)).size).toBe(captions.length);
  });

  it('groups at 9 words per caption with a trigger in the middle staying in one caption', () => {
    const words = Array.from({ length: 9 }, (_, i) =>
      makeWord({ text: i === 4 ? 'murdered' : `w${i}`, trigger: i === 4 }),
    );
    const captions = groupWords(words, 9);
    expect(captions).toHaveLength(1);
    expect(captions[0]!.wordIds).toHaveLength(9);
    expect(captions[0]).toMatchObject({ start: words[0]!.start, end: words[8]!.end });
  });

  it('clamps perCaption to 1..9', () => {
    const words = Array.from({ length: 12 }, () => makeWord());
    expect(groupWords(words, 0).map((c) => c.wordIds.length)).toEqual(Array(12).fill(1));
    expect(groupWords(words, 99).map((c) => c.wordIds.length)).toEqual([9, 3]);
    expect(groupWords(words, -3).map((c) => c.wordIds.length)).toEqual(Array(12).fill(1));
  });

  it('always makes sound words singleton captions, splitting neighbours', () => {
    const a = makeWord({ text: 'hello' });
    const b = makeWord({ text: 'there' });
    const sound = makeWord({ text: '*laughing*', kind: 'sound' });
    const c = makeWord({ text: 'again' });
    const d = makeWord({ text: 'now' });
    const captions = groupWords([a, b, sound, c, d], 2);
    expect(captions.map((cap) => cap.wordIds)).toEqual([
      [a.id, b.id],
      [sound.id],
      [c.id, d.id],
    ]);
    expect(captions[1]).toMatchObject({ start: sound.start, end: sound.end });
  });

  it('makes consecutive sound words each their own caption', () => {
    const s1 = makeWord({ text: '*scream*', kind: 'sound' });
    const s2 = makeWord({ text: '*laughing*', kind: 'sound' });
    const captions = groupWords([s1, s2], 9);
    expect(captions.map((cap) => cap.wordIds)).toEqual([[s1.id], [s2.id]]);
  });

  it('uses min start / max end across the caption words', () => {
    const late = makeWord({ start: 2, end: 3 });
    const early = makeWord({ start: 1, end: 4 });
    const captions = groupWords([late, early], 2);
    expect(captions[0]).toMatchObject({ start: 1, end: 4 });
  });

  it('returns no captions for an empty transcript', () => {
    expect(groupWords([], 2)).toEqual([]);
  });
});

describe('sortWordsByTime', () => {
  it('orders manual, live, and nudged words without mutating the original array', () => {
    const late = makeWord({ id: 'late', start: 5, end: 5.5 });
    const early = makeWord({ id: 'early', start: 1, end: 1.5 });
    const middle = makeWord({ id: 'middle', start: 3, end: 3.5 });
    const original = [late, early, middle];

    expect(sortWordsByTime(original).map((word) => word.id)).toEqual(['early', 'middle', 'late']);
    expect(original.map((word) => word.id)).toEqual(['late', 'early', 'middle']);
  });
});

describe('resolveStyleId', () => {
  const project: Project = {
    ...createProject(),
    defaultStyleId: 'normal',
    specialStyleId: 'warning-red',
  };

  it('gives the special style to a trigger word mid-caption and default to others', () => {
    const plain = makeWord({ text: 'the' });
    const trigger = makeWord({ text: 'murdered', trigger: true });
    const caption = groupWords([plain, trigger], 2)[0]!;
    expect(resolveStyleId(plain, caption, project)).toBe('normal');
    expect(resolveStyleId(trigger, caption, project)).toBe('warning-red');
  });

  it('per-word override wins over caption override and trigger', () => {
    const word = makeWord({ text: 'murdered', trigger: true, styleId: 'paper-cutout' });
    const caption = { ...groupWords([word], 1)[0]!, styleId: 'bloodline' };
    expect(resolveStyleId(word, caption, project)).toBe('paper-cutout');
  });

  it('caption override wins over trigger when the word has none', () => {
    const word = makeWord({ text: 'murdered', trigger: true });
    const caption = { ...groupWords([word], 1)[0]!, styleId: 'bloodline' };
    expect(resolveStyleId(word, caption, project)).toBe('bloodline');
  });

  it('falls back to default with no overrides and no caption', () => {
    const word = makeWord({ text: 'hello' });
    expect(resolveStyleId(word, null, project)).toBe('normal');
  });

  it('ignores a stale trigger:true flag when the current text is not a trigger', () => {
    const word = makeWord({ text: 'hello', trigger: true });
    expect(resolveStyleId(word, null, project)).toBe('normal');
  });

  it('derives special style from current text even when the cached flag is false', () => {
    const word = makeWord({ text: 'murdered', trigger: false });
    expect(resolveStyleId(word, null, project)).toBe('warning-red');
  });
});

describe('createProject', () => {
  it('has the spec defaults', () => {
    const project = createProject();
    expect(project.words).toEqual([]);
    expect(project.wordsPerCaption).toBe(2);
    expect(project.defaultStyleId).toBe('murdered');
    expect(project.specialStyleId).toBe('warning-red');
    expect(project.animMs).toBe(220);
    expect(project.position).toBe('bottom');
    expect(project.triggerWords).toEqual(DEFAULT_TRIGGERS);
    expect(project.font.family.length).toBeGreaterThan(0);
    expect(project.font.size).toBeGreaterThan(0);
  });

  it('returns a copy of the trigger list, not the shared constant', () => {
    expect(createProject().triggerWords).not.toBe(DEFAULT_TRIGGERS);
  });
});

describe('newId', () => {
  it('returns unique uuid-shaped strings', () => {
    const a = newId();
    const b = newId();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  });
});
