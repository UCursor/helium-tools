import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { createProject } from '../model/project.ts';
import { createStore } from '../state.ts';
import type { AppState } from '../state.ts';
import { AUTOSAVE_KEY, createAutosave, loadAutosave } from './autosave.ts';

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key: string) => data.get(key) ?? null,
    key: (index: number) => [...data.keys()][index] ?? null,
    removeItem: (key: string) => {
      data.delete(key);
    },
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

describe('autosave', () => {
  const originalStorage = globalThis.localStorage;

  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: createMemoryStorage(),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: originalStorage,
    });
  });

  it('debounces saves by 400ms and round-trips project state', () => {
    const project = createProject();
    const store = createStore<AppState>({
      project,
      selectedWordId: null,
      selectedCaptionId: null,
      mediaUrl: null,
      mediaName: null,
      suggestions: [],
    });

    const autosave = createAutosave(store, AUTOSAVE_KEY);
    const updated = {
      ...project,
      wordsPerCaption: 4,
      defaultStyleId: 'normal',
      words: [
        {
          id: 'w1',
          text: 'murder',
          start: 0.5,
          end: 1.0,
          kind: 'word' as const,
          styleId: null,
          trigger: true,
        },
      ],
    };

    store.set({ project: updated });
    expect(localStorage.getItem(AUTOSAVE_KEY)).toBeNull();

    vi.advanceTimersByTime(399);
    expect(localStorage.getItem(AUTOSAVE_KEY)).toBeNull();

    vi.advanceTimersByTime(1);
    const restored = loadAutosave(AUTOSAVE_KEY);
    expect(restored).toEqual(updated);

    autosave.destroy();
  });

  it('returns null for corrupt JSON or invalid shapes', () => {
    localStorage.setItem(AUTOSAVE_KEY, '{not valid json');
    expect(loadAutosave(AUTOSAVE_KEY)).toBeNull();

    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ words: 'bad' }));
    expect(loadAutosave(AUTOSAVE_KEY)).toBeNull();

    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ ...createProject(), words: [{ bad: true }] }));
    expect(loadAutosave(AUTOSAVE_KEY)).toBeNull();
  });

  it('returns null when nothing is saved', () => {
    expect(loadAutosave(AUTOSAVE_KEY)).toBeNull();
  });
});
