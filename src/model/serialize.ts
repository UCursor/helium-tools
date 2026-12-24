import type { Caption, Project, Word } from './types.ts';

export type WordsById =
  | ReadonlyMap<string, Word>
  | Readonly<Record<string, Word>>;

export function formatTimestamp(seconds: number, sep: string): string {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const ms = totalMs % 1000;
  const totalSeconds = Math.floor(totalMs / 1000);
  const s = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const m = totalMinutes % 60;
  const h = Math.floor(totalMinutes / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}${sep}${String(ms).padStart(3, '0')}`;
}

function lookup(wordsById: WordsById, id: string): Word | undefined {
  if (wordsById instanceof Map) return wordsById.get(id);
  return (wordsById as Readonly<Record<string, Word>>)[id];
}

function captionText(caption: Caption, wordsById: WordsById): string {
  return caption.wordIds
    .map((id) => lookup(wordsById, id)?.text)
    .filter((text): text is string => text !== undefined)
    .join(' ');
}

function serializeCaptions(
  captions: readonly Caption[],
  wordsById: WordsById,
  sep: string,
): string {
  return captions
    .map((caption, index) =>
      [
        String(index + 1),
        `${formatTimestamp(caption.start, sep)} --> ${formatTimestamp(caption.end, sep)}`,
        captionText(caption, wordsById),
      ].join('\n'),
    )
    .join('\n\n');
}

export function serializeSRT(
  captions: readonly Caption[],
  wordsById: WordsById,
): string {
  const body = serializeCaptions(captions, wordsById, ',');
  return body === '' ? '' : `${body}\n`;
}

export function serializeVTT(
  captions: readonly Caption[],
  wordsById: WordsById,
): string {
  const body = serializeCaptions(captions, wordsById, '.');
  return body === '' ? 'WEBVTT\n' : `WEBVTT\n\n${body}\n`;
}

export function serializeJSON(project: Project): string {
  // Pick known Project fields explicitly: captions are derived views and
  // their transient styleId must never reach serialized/autosaved output.
  const persisted: Project = {
    words: project.words.map((w) => ({ ...w })),
    wordsPerCaption: project.wordsPerCaption,
    defaultStyleId: project.defaultStyleId,
    specialStyleId: project.specialStyleId,
    font: { ...project.font },
    ...(project.specialFont !== undefined ? { specialFont: { ...project.specialFont } } : {}),
    inAnim: project.inAnim,
    outAnim: project.outAnim,
    animMs: project.animMs,
    triggerWords: [...project.triggerWords],
    position: project.position,
  };
  return JSON.stringify(persisted, null, 2);
}
