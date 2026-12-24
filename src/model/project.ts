import type { Caption, Project, Word } from './types.ts';

export const DEFAULT_TRIGGERS: string[] = [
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
];

export function newId(): string {
  return crypto.randomUUID();
}

export function createProject(): Project {
  return {
    words: [],
    wordsPerCaption: 2,
    defaultStyleId: 'murdered',
    specialStyleId: 'warning-red',
    font: {
      family: 'Inter, ui-sans-serif, system-ui, sans-serif',
      size: 44,
    },
    inAnim: 'pop-in',
    outAnim: 'pop-in',
    animMs: 220,
    triggerWords: [...DEFAULT_TRIGGERS],
    position: 'bottom',
  };
}

const EDGE_PUNCTUATION = '.,!?;:"()[]';

export function normalizeWordText(t: string): string {
  const trimmed = t.trim().toLowerCase();
  let start = 0;
  let end = trimmed.length;
  while (start < end && EDGE_PUNCTUATION.includes(trimmed[start]!)) start += 1;
  while (end > start && EDGE_PUNCTUATION.includes(trimmed[end - 1]!)) end -= 1;
  return trimmed.slice(start, end);
}

export function isTrigger(word: Word | string, triggers: readonly string[]): boolean {
  const text = typeof word === 'string' ? word : word.text;
  // Sound words are written *like this*; asterisks are decoration, not text.
  const normalized = normalizeWordText(text.trim().replace(/^\*+/, '').replace(/\*+$/, ''));
  if (normalized === '') return false;
  return triggers.some((trigger) => normalizeWordText(trigger) === normalized);
}

export function sortWordsByTime(words: readonly Word[]): Word[] {
  return [...words].sort((a, b) => {
    const startDelta = a.start - b.start;
    return startDelta !== 0 ? startDelta : a.end - b.end;
  });
}

function clampPerCaption(perCaption: number): number {
  if (!Number.isFinite(perCaption)) return 2;
  return Math.min(9, Math.max(1, Math.trunc(perCaption)));
}

export function groupWords(words: readonly Word[], perCaption: number): Caption[] {
  const size = clampPerCaption(perCaption);
  const captions: Caption[] = [];
  let bucket: Word[] = [];
  const orderedWords = sortWordsByTime(words);

  const flush = () => {
    if (bucket.length === 0) return;
    captions.push({
      id: newId(),
      wordIds: bucket.map((w) => w.id),
      start: Math.min(...bucket.map((w) => w.start)),
      end: Math.max(...bucket.map((w) => w.end)),
      styleId: null,
    });
    bucket = [];
  };

  for (const word of orderedWords) {
    if (word.kind === 'sound') {
      flush();
      bucket = [word];
      flush();
      continue;
    }
    bucket.push(word);
    if (bucket.length >= size) flush();
  }
  flush();
  return captions;
}

export function resolveStyleId(
  word: Word,
  caption: Caption | null | undefined,
  project: Project,
): string {
  if (word.styleId !== null && word.styleId !== undefined) return word.styleId;
  if (caption?.styleId !== null && caption?.styleId !== undefined) return caption.styleId;
  // Derive solely from current text vs the project's (user-editable)
  // trigger list; the cached `word.trigger` flag may be stale after edits.
  const trigger = isTrigger(word, project.triggerWords);
  return trigger ? project.specialStyleId : project.defaultStyleId;
}
