import { isTrigger, resolveStyleId } from '../model/project.ts';
import type {
  AnimId,
  Caption,
  FontSpec,
  Position,
  Project,
  Word,
} from '../model/types.ts';
import { getStyle } from '../styles/registry.ts';
import './animations.css';

/**
 * Caption animation registry + DOM overlay renderer.
 *
 * Preview font scaling: `FontSpec.size` is px at a 720p stage height.
 * The renderer sets `--cap-font-size` (unitless number) on the caption
 * line / words, and `animations.css` sizes words with
 * `calc(var(--cap-font-size) * 1cqh / 7.2)` where `.stage` is a size
 * container — i.e. `size * stageHeight / 720`, the same token the canvas
 * exporter uses. Captions therefore track export proportions at any
 * stage size (including portrait), instead of stretching a bitmap.
 */

export interface AnimDef {
  id: AnimId;
  name: string;
  inClass: string;
  outClass: string;
}

export const ANIMATIONS: AnimDef[] = [
  { id: 'pop-in', name: 'Pop In', inClass: 'anim-in-pop-in', outClass: 'anim-out-pop-in' },
  { id: 'fade-up', name: 'Fade Up', inClass: 'anim-in-fade-up', outClass: 'anim-out-fade-up' },
  {
    id: 'mask-slide-up',
    name: 'Mask Slide Up',
    inClass: 'anim-in-mask-slide-up',
    outClass: 'anim-out-mask-slide-up',
  },
  { id: 'slam', name: 'Slam', inClass: 'anim-in-slam', outClass: 'anim-out-slam' },
  {
    id: 'typewriter',
    name: 'Typewriter',
    inClass: 'anim-in-typewriter',
    outClass: 'anim-out-typewriter',
  },
  {
    id: 'soft-scale',
    name: 'Soft Scale',
    inClass: 'anim-in-soft-scale',
    outClass: 'anim-out-soft-scale',
  },
];

export function getAnimation(id: string): AnimDef {
  return ANIMATIONS.find((anim) => anim.id === id) ?? ANIMATIONS[0]!;
}

export const ANIM_MS_MIN = 120;
export const ANIM_MS_MAX = 600;
export const ANIM_MS_DEFAULT = 220;
/** Per-word in-animation stagger step (ms); word i waits i * this. */
export const WORD_STAGGER_MS = 30;

export function clampAnimMs(ms: number): number {
  if (!Number.isFinite(ms)) return ANIM_MS_DEFAULT;
  return Math.min(ANIM_MS_MAX, Math.max(ANIM_MS_MIN, Math.round(ms)));
}

/**
 * Binary search for the caption active at `t` (seconds).
 * Precondition: `captions` sorted by `start` ascending and non-overlapping
 * (as produced by `groupWords`). Start is inclusive, end is exclusive, so
 * contiguous captions hand over cleanly at the shared instant; gaps and
 * times outside any caption return null.
 */
export function activeCaptionAt(
  captions: readonly Caption[],
  t: number,
): Caption | null {
  if (!Number.isFinite(t)) return null;
  let lo = 0;
  let hi = captions.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (captions[mid]!.start <= t) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (found < 0) return null;
  const caption = captions[found]!;
  return t < caption.end ? caption : null;
}

/** Word lookup accepted by the descriptor builder and renderer. */
export type WordLookup =
  | ReadonlyMap<string, Word>
  | Readonly<Record<string, Word>>
  | readonly Word[];

function lookupWord(words: WordLookup, id: string): Word | undefined {
  if (words instanceof Map) return words.get(id);
  if (Array.isArray(words)) return words.find((word) => word.id === id);
  return (words as Readonly<Record<string, Word>>)[id];
}

export interface CaptionWordDescriptor {
  wordId: string;
  text: string;
  kind: Word['kind'];
  /** Style id from `resolveStyleId` (per-word > caption > trigger > default). */
  styleId: string;
  /** Registry css class (`cap-<id>`) for `styleId`. */
  cssClass: string;
  isActive: boolean;
  isTrigger: boolean;
  /** In-animation delay: `WORD_STAGGER_MS * index` within the caption. */
  delayMs: number;
  /** Effective font: project font <- special font (triggers) <- per-word font. */
  font: FontSpec;
}

export interface CaptionDescriptor {
  captionId: string;
  position: Position;
  positionClass: string;
  inAnim: AnimDef;
  outAnim: AnimDef;
  inClass: string;
  outClass: string;
  /** Clamped animation duration (120–600ms). */
  animMs: number;
  /** CSS custom properties for the caption line (`--cap-font-size`, …). */
  vars: Record<string, string>;
  words: CaptionWordDescriptor[];
}

function resolveFont(word: Word, trigger: boolean, project: Project): FontSpec {
  const font: FontSpec = { family: project.font.family, size: project.font.size };
  const layers: Array<Partial<FontSpec> | undefined> = [
    project.font,
    trigger ? project.specialFont : undefined,
    word.font,
  ];
  for (const layer of layers) {
    if (!layer) continue;
    if (layer.family !== undefined) font.family = layer.family;
    if (layer.size !== undefined) font.size = layer.size;
    if (layer.fill !== undefined) font.fill = layer.fill;
    if (layer.stroke !== undefined) font.stroke = layer.stroke;
    if (layer.background !== undefined) font.background = layer.background;
  }
  return font;
}

/**
 * Pure descriptor builder: everything the DOM renderer (and tests) need to
 * paint one caption, with no DOM access. Word ids missing from the lookup
 * are skipped (the word list may be edited under the player).
 */
export function buildCaptionDescriptor(
  caption: Caption | null,
  words: WordLookup,
  activeWordId: string | null,
  project: Project,
): CaptionDescriptor | null {
  if (!caption) return null;
  const inAnim = getAnimation(project.inAnim);
  const outAnim = getAnimation(project.outAnim);
  const animMs = clampAnimMs(project.animMs);

  const vars: Record<string, string> = {
    '--cap-font-size': String(project.font.size),
    '--cap-font-family': project.font.family,
    '--anim-ms': `${animMs}ms`,
  };
  if (project.font.fill !== undefined) vars['--cap-fill'] = project.font.fill;
  if (project.font.stroke !== undefined) vars['--cap-stroke'] = project.font.stroke;
  if (project.font.background !== undefined) vars['--cap-background'] = project.font.background;

  const wordDescriptors: CaptionWordDescriptor[] = [];
  caption.wordIds.forEach((wordId, index) => {
    const word = lookupWord(words, wordId);
    if (!word) return;
    const styleId = resolveStyleId(word, caption, project);
    const trigger = isTrigger(word, project.triggerWords);
    wordDescriptors.push({
      wordId: word.id,
      text: word.text,
      kind: word.kind,
      styleId,
      cssClass: getStyle(styleId).cssClass,
      isActive: word.id === activeWordId,
      isTrigger: trigger,
      delayMs: index * WORD_STAGGER_MS,
      font: resolveFont(word, trigger, project),
    });
  });

  return {
    captionId: caption.id,
    position: project.position,
    positionClass: `caption-pos-${project.position}`,
    inAnim,
    outAnim,
    inClass: inAnim.inClass,
    outClass: outAnim.outClass,
    animMs,
    vars,
    words: wordDescriptors,
  };
}

/**
 * Brief-named alias for {@link buildCaptionDescriptor}. Returns descriptors,
 * not an HTML string: word text is untrusted and must never be parsed as
 * markup, so the renderer applies descriptors with `textContent` only.
 */
export const buildCaptionHTML = buildCaptionDescriptor;

interface OverlayState {
  captionId: string;
  /** Content signature excluding the karaoke-active word. */
  signature: string;
  activeWordId: string | null;
  descriptor: CaptionDescriptor;
  spans: Map<string, HTMLSpanElement>;
  outPending: boolean;
  outTimer: ReturnType<typeof setTimeout> | null;
}

const overlayState = new WeakMap<Element, OverlayState>();

function contentSignature(descriptor: CaptionDescriptor): string {
  return JSON.stringify([
    descriptor.positionClass,
    descriptor.inClass,
    descriptor.outClass,
    descriptor.animMs,
    descriptor.vars,
    descriptor.words.map((w) => [w.wordId, w.text, w.cssClass, w.kind, w.delayMs, w.font]),
  ]);
}

function prefersReducedMotion(): boolean {
  try {
    return (
      typeof globalThis.matchMedia === 'function' &&
      globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
}

function cancelOutTimer(state: OverlayState): void {
  if (state.outTimer !== null) {
    clearTimeout(state.outTimer);
    state.outTimer = null;
  }
}

/** Removes any caption from `el` immediately (no out animation). */
export function clearOverlay(el: Element): void {
  const state = overlayState.get(el);
  if (state) {
    cancelOutTimer(state);
    overlayState.delete(el);
  }
  el.replaceChildren();
}

/**
 * Renders `caption` into `el` (the `#overlay` mount) using
 * `createElement`/`textContent` only — transcript text is untrusted and is
 * never parsed as HTML.
 *
 * Key-based re-entry: while the same caption (and content) stays active,
 * the existing word spans are kept so the in-animation runs exactly once;
 * a change of only the karaoke-active word just toggles `is-active`.
 * Passing `null` (or an empty caption) plays the out animation on the
 * current line and clears it after `animMs` (+ stagger); a new caption
 * cancels that pending clear. Returns true when the line was rebuilt.
 */
export function renderCaptionOverlay(
  el: Element,
  caption: Caption | null,
  wordsById: WordLookup,
  activeWordId: string | null,
  project: Project,
): boolean {
  const descriptor = buildCaptionDescriptor(caption, wordsById, activeWordId, project);

  if (!descriptor || descriptor.words.length === 0) {
    const state = overlayState.get(el);
    if (!state || state.outPending) {
      if (!state) clearOverlay(el);
      return false;
    }
    // Caption ended: swap in-classes for out-classes, then clear on a timer
    // (80ms under reduced motion, matching the CSS fade-out duration).
    for (const span of state.spans.values()) {
      span.classList.remove(state.descriptor.inClass);
      span.classList.add(state.descriptor.outClass);
    }
    state.outPending = true;
    const maxDelay = Math.max(0, ...state.descriptor.words.map((w) => w.delayMs));
    const wait = prefersReducedMotion() ? 80 : state.descriptor.animMs + maxDelay;
    state.outTimer = setTimeout(() => {
      if (overlayState.get(el) === state) {
        overlayState.delete(el);
        el.replaceChildren();
      }
    }, wait);
    return false;
  }

  const existing = overlayState.get(el);
  if (
    existing &&
    !existing.outPending &&
    existing.captionId === descriptor.captionId &&
    existing.signature === contentSignature(descriptor)
  ) {
    if (existing.activeWordId !== activeWordId) {
      for (const [wordId, span] of existing.spans) {
        span.classList.toggle('is-active', wordId === activeWordId);
      }
      existing.activeWordId = activeWordId;
    }
    return false;
  }

  if (existing) cancelOutTimer(existing);

  const line = document.createElement('div');
  line.className = `caption-line ${descriptor.positionClass}`;
  line.dataset.captionId = descriptor.captionId;
  for (const [name, value] of Object.entries(descriptor.vars)) {
    line.style.setProperty(name, value);
  }

  const spans = new Map<string, HTMLSpanElement>();
  for (const word of descriptor.words) {
    const span = document.createElement('span');
    span.className = `w caption-word ${word.cssClass} ${descriptor.inClass}`;
    if (word.kind === 'sound') span.classList.add('is-sound');
    if (word.isTrigger) span.classList.add('is-trigger');
    if (word.isActive) span.classList.add('is-active');
    span.dataset.wid = word.wordId;
    span.textContent = word.text;
    span.style.animationDelay = `${word.delayMs}ms`;
    span.style.setProperty('--cap-font-size', String(word.font.size));
    span.style.setProperty('--cap-font-family', word.font.family);
    if (word.font.fill !== undefined) span.style.color = word.font.fill;
    if (word.font.background !== undefined) span.style.backgroundColor = word.font.background;
    if (word.font.stroke !== undefined) {
      span.style.setProperty('-webkit-text-stroke-color', word.font.stroke);
    }
    spans.set(word.wordId, span);
    line.appendChild(span);
  }

  el.replaceChildren(line);
  overlayState.set(el, {
    captionId: descriptor.captionId,
    signature: contentSignature(descriptor),
    activeWordId,
    descriptor,
    spans,
    outPending: false,
    outTimer: null,
  });
  return true;
}
