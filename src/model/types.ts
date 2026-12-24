export interface FontSpec {
  family: string;
  /** Intended px at 720p stage height; renderers scale to the actual stage. */
  size: number;
  fill?: string;
  stroke?: string;
  background?: string;
}

export type AnimId =
  | 'pop-in'
  | 'fade-up'
  | 'mask-slide-up'
  | 'slam'
  | 'typewriter'
  | 'soft-scale';

export type Position = 'bottom' | 'center' | 'top';

export interface Word {
  id: string;
  text: string;
  start: number;
  end: number;
  kind: 'word' | 'sound';
  /** Per-word style override; null means inherit. */
  styleId: string | null;
  /** Derived (cached) trigger flag; see isTrigger. */
  trigger: boolean;
  /** Per-word font override (Selected scope), layered over project fonts. */
  font?: Partial<FontSpec>;
}

/**
 * Derived view over a run of words. Captions are never persisted:
 * styleId here is a transient render convenience only and is excluded
 * from serialization/autosave.
 */
export interface Caption {
  id: string;
  wordIds: string[];
  start: number;
  end: number;
  styleId: string | null;
}

export interface Project {
  words: Word[];
  /** 1..9, default 2. */
  wordsPerCaption: number;
  defaultStyleId: string;
  specialStyleId: string;
  /** Default-scope font. */
  font: FontSpec;
  /** Special-scope font overrides, layered over the special style. */
  specialFont?: Partial<FontSpec>;
  inAnim: AnimId;
  outAnim: AnimId;
  animMs: number;
  triggerWords: string[];
  position: Position;
}
