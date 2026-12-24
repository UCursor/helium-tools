import { DEFAULT_TRIGGERS, isTrigger, newId } from './project.ts';
import type { Word } from './types.ts';

const DEMO_SEQUENCE: ReadonlyArray<{
  text: string;
  duration: number;
  kind: Word['kind'];
}> = [
  { text: 'This', duration: 0.35, kind: 'word' },
  { text: 'crazy', duration: 0.45, kind: 'word' },
  { text: 'story', duration: 0.4, kind: 'word' },
  { text: 'starts', duration: 0.4, kind: 'word' },
  { text: 'with', duration: 0.3, kind: 'word' },
  { text: 'a', duration: 0.2, kind: 'word' },
  { text: 'murder', duration: 0.5, kind: 'word' },
  { text: 'mystery', duration: 0.5, kind: 'word' },
  { text: '*laughing*', duration: 1.0, kind: 'sound' },
  { text: 'Wait', duration: 0.35, kind: 'word' },
  { text: 'thats', duration: 0.35, kind: 'word' },
  { text: 'special', duration: 0.55, kind: 'word' },
];

/**
 * Generates 12 chronological sample words including trigger words and a
 * standalone `*laughing*` sound caption so users can try styling without a file.
 */
export function seedDemoWords(startAt = 0): Word[] {
  const base = Number.isFinite(startAt) ? Math.max(0, startAt) : 0;
  let cursor = base;
  return DEMO_SEQUENCE.map((item) => {
    const start = Number(cursor.toFixed(3));
    const end = Number((cursor + item.duration).toFixed(3));
    cursor = end;
    return {
      id: newId(),
      text: item.text,
      start,
      end,
      kind: item.kind,
      styleId: null,
      trigger: isTrigger(item.text, DEFAULT_TRIGGERS),
    };
  });
}
