import { describe, expect, it } from 'vitest';
import { createProject, groupWords } from '../model/project.ts';
import type { Word } from '../model/types.ts';
import { getStyle } from '../styles/registry.ts';
import { captionAnimProgress, measureCaptionLayout } from './canvasCaption.ts';

function makeWord(id: string, text: string, start: number, end: number): Word {
  return {
    id,
    text,
    start,
    end,
    kind: 'word',
    styleId: null,
    trigger: false,
  };
}

describe('measureCaptionLayout', () => {
  it('wraps words onto multiple lines when width exceeds canvasW', () => {
    const words = [
      { wordId: '1', text: 'hello', fontSize: 44 },
      { wordId: '2', text: 'world', fontSize: 44 },
      { wordId: '3', text: 'again', fontSize: 44 },
    ];
    const measure = (text: string) => text.length * 20;
    const layout = measureCaptionLayout(words, getStyle('normal'), 260, measure);

    expect(layout.lines).toHaveLength(2);
    expect(layout.lines[0]!.map((item) => item.text)).toEqual(['hello', 'world']);
    expect(layout.lines[1]!.map((item) => item.text)).toEqual(['again']);
  });

  it('places a single word wider than canvasW on its own line without looping forever', () => {
    const words = [
      { wordId: '1', text: 'supercalifragilisticexpialidocious', fontSize: 44 },
      { wordId: '2', text: 'next', fontSize: 44 },
    ];
    const measure = (text: string) => text.length * 20;
    const layout = measureCaptionLayout(words, getStyle('normal'), 120, measure);

    expect(layout.lines).toHaveLength(2);
    expect(layout.lines[0]!.map((item) => item.text)).toEqual([
      'supercalifragilisticexpialidocious',
    ]);
    expect(layout.lines[1]!.map((item) => item.text)).toEqual(['next']);
  });

  it('preserves karaoke active word index across wrapped lines', () => {
    const words = [
      { wordId: 'w1', text: 'alpha', fontSize: 44, isActive: false },
      { wordId: 'w2', text: 'beta', fontSize: 44, isActive: true },
      { wordId: 'w3', text: 'gamma', fontSize: 44, isActive: false },
    ];
    const measure = (text: string) => text.length * 20;
    const layout = measureCaptionLayout(words, getStyle('murdered'), 200, measure);

    expect(layout.activeWordIndex).toBe(1);
    const flat = layout.lines.flat();
    expect(flat.find((w) => w.isActive)?.wordId).toBe('w2');
  });

  it('returns empty layout when given no words', () => {
    const layout = measureCaptionLayout([], getStyle('normal'), 1280, () => 0);
    expect(layout.lines).toEqual([]);
    expect(layout.activeWordIndex).toBe(-1);
  });
});

describe('captionAnimProgress', () => {
  it('computes pop-in enter and mirrored exit progress', () => {
    const project = { ...createProject(), inAnim: 'pop-in' as const, outAnim: 'pop-in' as const, animMs: 200 };
    const [caption] = groupWords([makeWord('1', 'boom', 1, 3)], 2);

    const start = captionAnimProgress(caption!, 1.0, project);
    expect(start.alpha).toBeCloseTo(0, 2);
    expect(start.scale).toBeLessThan(1);

    const mid = captionAnimProgress(caption!, 2.0, project);
    expect(mid.alpha).toBe(1);
    expect(mid.scale).toBe(1);
    expect(mid.clipReveal).toBe(1);

    const nearEnd = captionAnimProgress(caption!, 2.95, project);
    expect(nearEnd.alpha).toBeLessThan(1);
    expect(nearEnd.scale).toBeLessThan(1);
  });

  it('uses clipReveal for mask-slide-up and typewriter', () => {
    const [caption] = groupWords([makeWord('1', 'hello', 0, 2)], 2);

    const maskProject = {
      ...createProject(),
      inAnim: 'mask-slide-up' as const,
      outAnim: 'mask-slide-up' as const,
      animMs: 400,
    };
    const maskStart = captionAnimProgress(caption!, 0.1, maskProject);
    expect(maskStart.clipReveal).toBeGreaterThan(0);
    expect(maskStart.clipReveal).toBeLessThan(1);

    const typeProject = {
      ...createProject(),
      inAnim: 'typewriter' as const,
      outAnim: 'typewriter' as const,
      animMs: 400,
    };
    const typeMid = captionAnimProgress(caption!, 0.2, typeProject);
    expect(typeMid.clipReveal).toBeCloseTo(0.5, 2);
    expect(typeMid.alpha).toBe(1);
  });

  it('handles slam and soft-scale enter scales and mirrors out', () => {
    const [caption] = groupWords([makeWord('1', 'pow', 0, 2)], 2);

    const slamProject = {
      ...createProject(),
      inAnim: 'slam' as const,
      outAnim: 'soft-scale' as const,
      animMs: 200,
    };
    const slamIn = captionAnimProgress(caption!, 0.0, slamProject);
    expect(slamIn.scale).toBeGreaterThan(1);

    const softOut = captionAnimProgress(caption!, 2.0, slamProject);
    expect(softOut.scale).toBeLessThan(1);
    expect(softOut.alpha).toBeCloseTo(0, 2);
  });

  it('clamps progress cleanly for short captions where in+out would overlap', () => {
    const [caption] = groupWords([makeWord('1', 'hi', 0, 0.2)], 2);
    const project = { ...createProject(), inAnim: 'fade-up' as const, outAnim: 'fade-up' as const, animMs: 400 };

    const mid = captionAnimProgress(caption!, 0.1, project);
    expect(mid.alpha).toBeGreaterThan(0);
    expect(mid.alpha).toBeLessThanOrEqual(1);
    expect(mid.clipReveal).toBe(1);
  });
});
