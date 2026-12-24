import { describe, expect, it } from 'vitest';
import { createStore } from './state.ts';
import { createProject } from './model/project.ts';

describe('createStore', () => {
  it('returns immutable snapshots and notifies subscribers after set', () => {
    const initial = { project: createProject(), selectedWordId: null };
    const store = createStore(initial);
    let notifications = 0;
    const unsubscribe = store.subscribe(() => {
      notifications += 1;
    });

    const before = store.get();
    store.set({ project: { ...before.project, wordsPerCaption: 9 } });

    expect(store.get()).not.toBe(before);
    expect(store.get().project.wordsPerCaption).toBe(9);
    expect(notifications).toBe(1);
    expect(before.project.wordsPerCaption).toBe(2);

    unsubscribe();
    store.set({ project: { ...store.get().project, wordsPerCaption: 4 } });
    expect(notifications).toBe(1);
  });
});
