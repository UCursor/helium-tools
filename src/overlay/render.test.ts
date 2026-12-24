import { describe, expect, it } from 'vitest';
import { createProject, groupWords } from '../model/project.ts';
import type { Caption, Project, Word } from '../model/types.ts';
import {
  ANIMATIONS,
  activeCaptionAt,
  buildCaptionDescriptor,
  clampAnimMs,
  getAnimation,
} from './render.ts';

let seq = 0;
function makeWord(partial: Partial<Word> = {}): Word {
  seq += 1;
  return {
    id: `w${seq}`,
    text: `word${seq}`,
    start: seq,
    end: seq + 0.5,
    kind: 'word',
    styleId: null,
    trigger: false,
    ...partial,
  };
}

function makeCaption(partial: Partial<Caption> = {}): Caption {
  return {
    id: 'cap-fixed',
    wordIds: [],
    start: 2,
    end: 4,
    styleId: null,
    ...partial,
  };
}

describe('ANIMATIONS', () => {
  it('contains exactly the 6 approved animation ids in order', () => {
    expect(ANIMATIONS.map((a) => a.id)).toEqual([
      'pop-in',
      'fade-up',
      'mask-slide-up',
      'slam',
      'typewriter',
      'soft-scale',
    ]);
  });

  it('gives every animation matching in/out classes', () => {
    for (const anim of ANIMATIONS) {
      expect(anim.name.length).toBeGreaterThan(0);
      expect(anim.inClass).toBe(`anim-in-${anim.id}`);
      expect(anim.outClass).toBe(`anim-out-${anim.id}`);
    }
    expect(new Set(ANIMATIONS.map((a) => a.inClass)).size).toBe(ANIMATIONS.length);
    expect(new Set(ANIMATIONS.map((a) => a.outClass)).size).toBe(ANIMATIONS.length);
  });

  it('looks up animations by id and falls back to pop-in', () => {
    expect(getAnimation('slam').id).toBe('slam');
    expect(getAnimation('fade-up')).toBe(ANIMATIONS[1]);
    expect(getAnimation('nope').id).toBe('pop-in');
  });
});

describe('clampAnimMs', () => {
  it('clamps to 120–600ms with a 220ms fallback', () => {
    expect(clampAnimMs(50)).toBe(120);
    expect(clampAnimMs(900)).toBe(600);
    expect(clampAnimMs(220)).toBe(220);
    expect(clampAnimMs(Number.NaN)).toBe(220);
  });
});

describe('activeCaptionAt', () => {
  const captions: Caption[] = [
    makeCaption({ id: 'c1', start: 1, end: 2 }),
    makeCaption({ id: 'c2', start: 3, end: 5 }),
    makeCaption({ id: 'c3', start: 5, end: 6 }),
  ];

  it('returns null before the first caption', () => {
    expect(activeCaptionAt(captions, 0)).toBeNull();
    expect(activeCaptionAt(captions, 0.999)).toBeNull();
  });

  it('returns null in a gap between captions', () => {
    expect(activeCaptionAt(captions, 2)).toBeNull();
    expect(activeCaptionAt(captions, 2.5)).toBeNull();
  });

  it('includes the exact start instant', () => {
    expect(activeCaptionAt(captions, 1)?.id).toBe('c1');
    expect(activeCaptionAt(captions, 3)?.id).toBe('c2');
  });

  it('excludes the exact end instant, handing over to a contiguous caption', () => {
    expect(activeCaptionAt(captions, 5)?.id).toBe('c3');
    expect(activeCaptionAt(captions, 4.999)?.id).toBe('c2');
  });

  it('returns the caption containing t', () => {
    expect(activeCaptionAt(captions, 1.5)?.id).toBe('c1');
    expect(activeCaptionAt(captions, 4.5)?.id).toBe('c2');
  });

  it('returns null at/after the last end and for degenerate input', () => {
    expect(activeCaptionAt(captions, 6)).toBeNull();
    expect(activeCaptionAt(captions, 99)).toBeNull();
    expect(activeCaptionAt([], 1)).toBeNull();
    expect(activeCaptionAt(captions, Number.NaN)).toBeNull();
  });

  it('works over captions produced by groupWords (1–9 words per caption)', () => {
    const words = Array.from({ length: 4 }, () => makeWord());
    const grouped = groupWords(words, 2);
    expect(activeCaptionAt(grouped, words[0]!.start)?.wordIds).toEqual(grouped[0]!.wordIds);
    expect(activeCaptionAt(grouped, words[2]!.start)?.wordIds).toEqual(grouped[1]!.wordIds);
  });
});

describe('buildCaptionDescriptor', () => {
  const project: Project = {
    ...createProject(),
    defaultStyleId: 'normal',
    specialStyleId: 'warning-red',
  };

  it('returns null for a null caption', () => {
    expect(buildCaptionDescriptor(null, [], null, project)).toBeNull();
  });

  it('gives a trigger word the special style class and plain words the default', () => {
    const plain = makeWord({ text: 'the' });
    const trigger = makeWord({ text: 'Murdered!' });
    const caption = groupWords([plain, trigger], 2)[0]!;
    const descriptor = buildCaptionDescriptor(caption, [plain, trigger], null, project)!;
    expect(descriptor.words.map((w) => [w.text, w.cssClass, w.styleId])).toEqual([
      ['the', 'cap-normal', 'normal'],
      ['Murdered!', 'cap-warning-red', 'warning-red'],
    ]);
    expect(descriptor.words[1]!.isTrigger).toBe(true);
    expect(descriptor.words[0]!.isTrigger).toBe(false);
  });

  it('lets a per-word style override win over the trigger special style', () => {
    const word = makeWord({ text: 'murdered', styleId: 'paper-cutout' });
    const caption = groupWords([word], 1)[0]!;
    const descriptor = buildCaptionDescriptor(caption, [word], null, project)!;
    expect(descriptor.words[0]).toMatchObject({
      styleId: 'paper-cutout',
      cssClass: 'cap-paper-cutout',
    });
  });

  it('lets a caption style override win when the word has none', () => {
    const word = makeWord({ text: 'hello' });
    const caption = { ...groupWords([word], 1)[0]!, styleId: 'bloodline' };
    const descriptor = buildCaptionDescriptor(caption, new Map([[word.id, word]]), null, project)!;
    expect(descriptor.words[0]).toMatchObject({ styleId: 'bloodline', cssClass: 'cap-bloodline' });
  });

  it('marks only the karaoke-active word as active', () => {
    const a = makeWord({ text: 'one' });
    const b = makeWord({ text: 'two' });
    const c = makeWord({ text: 'three' });
    const caption = groupWords([a, b, c], 3)[0]!;
    const descriptor = buildCaptionDescriptor(caption, { [a.id]: a, [b.id]: b, [c.id]: c }, b.id, project)!;
    expect(descriptor.words.map((w) => w.isActive)).toEqual([false, true, false]);
  });

  it('staggers word delays by 30ms per index', () => {
    const words = [makeWord(), makeWord(), makeWord()];
    const caption = groupWords(words, 3)[0]!;
    const descriptor = buildCaptionDescriptor(caption, words, null, project)!;
    expect(descriptor.words.map((w) => w.delayMs)).toEqual([0, 30, 60]);
  });

  it('carries position, animation classes, clamped duration, and font vars from the project', () => {
    const word = makeWord({ text: 'hi' });
    const caption = groupWords([word], 1)[0]!;
    const styled: Project = {
      ...project,
      position: 'center',
      inAnim: 'slam',
      outAnim: 'fade-up',
      animMs: 900,
      font: { family: 'Arial, sans-serif', size: 36 },
    };
    const descriptor = buildCaptionDescriptor(caption, [word], null, styled)!;
    expect(descriptor.position).toBe('center');
    expect(descriptor.positionClass).toBe('caption-pos-center');
    expect(descriptor.inClass).toBe('anim-in-slam');
    expect(descriptor.outClass).toBe('anim-out-fade-up');
    expect(descriptor.animMs).toBe(600);
    expect(descriptor.vars['--cap-font-size']).toBe('36');
    expect(descriptor.vars['--cap-font-family']).toBe('Arial, sans-serif');
    expect(descriptor.vars['--anim-ms']).toBe('600ms');
  });

  it('layers special-scope then per-word font overrides over the project font', () => {
    const trigger = makeWord({
      text: 'blood',
      font: { fill: '#00ff00' },
    });
    const plain = makeWord({ text: 'the' });
    const caption = groupWords([plain, trigger], 2)[0]!;
    const withSpecial: Project = {
      ...project,
      font: { family: 'Base, sans-serif', size: 40, fill: '#ffffff' },
      specialFont: { size: 52, fill: '#ff0000' },
    };
    const descriptor = buildCaptionDescriptor(caption, [plain, trigger], null, withSpecial)!;
    expect(descriptor.words[0]!.font).toEqual({ family: 'Base, sans-serif', size: 40, fill: '#ffffff' });
    expect(descriptor.words[1]!.font).toEqual({
      family: 'Base, sans-serif',
      size: 52,
      fill: '#00ff00',
    });
  });

  it('skips word ids that are no longer in the lookup', () => {
    const word = makeWord({ text: 'kept' });
    const caption = { ...groupWords([word], 1)[0]!, wordIds: ['missing', word.id] };
    const descriptor = buildCaptionDescriptor(caption, [word], null, project)!;
    expect(descriptor.words.map((w) => w.wordId)).toEqual([word.id]);
  });

  it('preserves sound word text verbatim', () => {
    const sound = makeWord({ text: '*scream*', kind: 'sound' });
    const caption = groupWords([sound], 2)[0]!;
    const descriptor = buildCaptionDescriptor(caption, [sound], null, project)!;
    expect(descriptor.words[0]).toMatchObject({ text: '*scream*', kind: 'sound' });
  });
});
