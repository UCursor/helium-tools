import { describe, expect, it } from 'vitest';
import { createProject, groupWords } from './project.ts';
import {
  formatTimestamp,
  serializeJSON,
  serializeSRT,
  serializeVTT,
} from './serialize.ts';
import type { Project, Word } from './types.ts';

function fixtureWords(): Word[] {
  return [
    { id: 'w1', text: 'hello', start: 0, end: 0.5, kind: 'word', styleId: null, trigger: false },
    { id: 'w2', text: 'brave', start: 0.5, end: 1.0, kind: 'word', styleId: null, trigger: false },
    { id: 'w3', text: 'world', start: 1.0, end: 1.5, kind: 'word', styleId: null, trigger: false },
  ];
}

function fixtureProject(): Project {
  return { ...createProject(), words: fixtureWords() };
}

describe('formatTimestamp', () => {
  it('formats with comma (SRT) and dot (VTT) separators', () => {
    expect(formatTimestamp(0, ',')).toBe('00:00:00,000');
    expect(formatTimestamp(3661.5, '.')).toBe('01:01:01.500');
    expect(formatTimestamp(83.25, ',')).toBe('00:01:23,250');
  });

  it('rounds to milliseconds, rolling over seconds', () => {
    expect(formatTimestamp(59.9996, ',')).toBe('00:01:00,000');
  });

  it('clamps negative times to zero', () => {
    expect(formatTimestamp(-5, '.')).toBe('00:00:00.000');
  });
});

describe('serializeSRT', () => {
  it('produces the exact SRT string for a 3-word fixture', () => {
    const project = fixtureProject();
    const captions = groupWords(project.words, 3);
    const wordsById = new Map(project.words.map((w) => [w.id, w]));
    expect(serializeSRT(captions, wordsById)).toBe(
      '1\n00:00:00,000 --> 00:00:01,500\nhello brave world\n',
    );
  });

  it('numbers multiple captions sequentially', () => {
    const project = fixtureProject();
    const captions = groupWords(project.words, 2);
    const wordsById = new Map(project.words.map((w) => [w.id, w]));
    expect(serializeSRT(captions, wordsById)).toBe(
      '1\n00:00:00,000 --> 00:00:01,000\nhello brave\n' +
        '\n' +
        '2\n00:00:01,000 --> 00:00:01,500\nworld\n',
    );
  });

  it('returns an empty string for no captions', () => {
    expect(serializeSRT([], new Map())).toBe('');
  });

  it('skips word ids missing from wordsById', () => {
    const words = fixtureWords();
    const wordsById = new Map([[words[0]!.id, words[0]!]]);
    const captions = groupWords(words, 3);
    expect(serializeSRT(captions, wordsById)).toBe(
      '1\n00:00:00,000 --> 00:00:01,500\nhello\n',
    );
  });
});

describe('serializeVTT', () => {
  it('produces the exact WebVTT string for a 3-word fixture', () => {
    const project = fixtureProject();
    const captions = groupWords(project.words, 3);
    const wordsById = new Map(project.words.map((w) => [w.id, w]));
    expect(serializeVTT(captions, wordsById)).toBe(
      'WEBVTT\n\n1\n00:00:00.000 --> 00:00:01.500\nhello brave world\n',
    );
  });

  it('still emits the header for no captions', () => {
    expect(serializeVTT([], new Map())).toBe('WEBVTT\n');
  });
});

describe('serializeJSON', () => {
  it('round-trips the project shape through JSON', () => {
    const project = fixtureProject();
    const parsed = JSON.parse(serializeJSON(project)) as Project;
    expect(parsed).toEqual(JSON.parse(JSON.stringify(project)) as Project);
    expect(parsed.wordsPerCaption).toBe(2);
    expect(parsed.words.map((w) => w.text)).toEqual(['hello', 'brave', 'world']);
  });

  it('never serializes transient captions or their styleId', () => {
    const project = fixtureProject();
    const withCaptions = {
      ...project,
      captions: [{ id: 'c1', wordIds: ['w1'], start: 0, end: 0.5, styleId: 'warning-red' }],
    } as unknown as Project;
    const parsed = JSON.parse(serializeJSON(withCaptions)) as Record<string, unknown>;
    expect(parsed).not.toHaveProperty('captions');
  });
});
