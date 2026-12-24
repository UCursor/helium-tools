import { serializeJSON } from '../model/serialize.ts';
import type { AnimId, FontSpec, Position, Project, Word } from '../model/types.ts';
import type { AppState, Store } from '../state.ts';

export const AUTOSAVE_KEY = 'helium-tools-project-v1';
export const AUTOSAVE_DEBOUNCE_MS = 400;

const VALID_ANIMS: readonly AnimId[] = [
  'pop-in',
  'fade-up',
  'mask-slide-up',
  'slam',
  'typewriter',
  'soft-scale',
];
const VALID_POSITIONS: readonly Position[] = ['bottom', 'center', 'top'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFontSpec(value: unknown): value is FontSpec {
  if (!isRecord(value)) return false;
  if (typeof value.family !== 'string' || typeof value.size !== 'number' || !Number.isFinite(value.size)) {
    return false;
  }
  if (value.fill !== undefined && typeof value.fill !== 'string') return false;
  if (value.stroke !== undefined && typeof value.stroke !== 'string') return false;
  if (value.background !== undefined && typeof value.background !== 'string') return false;
  return true;
}

function isWord(value: unknown): value is Word {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.text === 'string' &&
    typeof value.start === 'number' &&
    Number.isFinite(value.start) &&
    typeof value.end === 'number' &&
    Number.isFinite(value.end) &&
    (value.kind === 'word' || value.kind === 'sound') &&
    (value.styleId === null || typeof value.styleId === 'string') &&
    typeof value.trigger === 'boolean' &&
    (value.font === undefined || isRecord(value.font))
  );
}

function isValidProject(value: unknown): value is Project {
  if (!isRecord(value)) return false;
  if (!Array.isArray(value.words) || !value.words.every(isWord)) return false;
  if (typeof value.wordsPerCaption !== 'number' || !Number.isFinite(value.wordsPerCaption)) return false;
  if (typeof value.defaultStyleId !== 'string' || typeof value.specialStyleId !== 'string') return false;
  if (!isFontSpec(value.font)) return false;
  if (value.specialFont !== undefined && !isRecord(value.specialFont)) return false;
  if (!VALID_ANIMS.includes(value.inAnim as AnimId)) return false;
  if (!VALID_ANIMS.includes(value.outAnim as AnimId)) return false;
  if (typeof value.animMs !== 'number' || !Number.isFinite(value.animMs)) return false;
  if (!Array.isArray(value.triggerWords) || !value.triggerWords.every((t) => typeof t === 'string')) {
    return false;
  }
  if (!VALID_POSITIONS.includes(value.position as Position)) return false;
  return true;
}

export interface AutosaveHandle {
  flush(): void;
  cancel(): void;
  destroy(): void;
}

export function createAutosave(
  store: Store<AppState>,
  key = AUTOSAVE_KEY,
  delayMs = AUTOSAVE_DEBOUNCE_MS,
): AutosaveHandle {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastSavedProject: Project = store.get().project;

  const write = () => {
    timer = null;
    try {
      const project = store.get().project;
      lastSavedProject = project;
      globalThis.localStorage?.setItem(key, serializeJSON(project));
    } catch {
      // Storage quota/privacy mode failures must not break editing.
    }
  };

  const unsubscribe = store.subscribe((state) => {
    if (state.project === lastSavedProject) return;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(write, delayMs);
  });

  return {
    flush() {
      if (timer !== null) {
        clearTimeout(timer);
        write();
      }
    },
    cancel() {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    },
    destroy() {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      unsubscribe();
    },
  };
}

export function loadAutosave(key = AUTOSAVE_KEY): Project | null {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValidProject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
