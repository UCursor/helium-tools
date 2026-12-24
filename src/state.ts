import type { SoundSuggestion } from './soundevents/detect.ts';
import type { Project } from './model/types.ts';

export interface AppState {
  project: Project;
  selectedWordId: string | null;
  selectedCaptionId: string | null;
  mediaUrl: string | null;
  mediaName: string | null;
  suggestions: SoundSuggestion[];
}

export interface Store<T> {
  get(): T;
  set(patch: Partial<T>): void;
  subscribe(listener: (state: T) => void): () => void;
}

export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<(state: T) => void>();

  return {
    get: () => state,
    set(patch) {
      state = { ...state, ...patch };
      for (const listener of [...listeners]) listener(state);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
