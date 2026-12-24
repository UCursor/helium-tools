import { groupWords, isTrigger, newId, sortWordsByTime } from '../model/project.ts';
import type { Word } from '../model/types.ts';
import type { AppState, Store } from '../state.ts';

export interface EditorCallbacks {
  seekTo?: (seconds: number) => void;
  getTime?: () => number;
}

function formatShortTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function mountEditor(
  el: HTMLElement,
  store: Store<AppState>,
  callbacks: EditorCallbacks = {},
): void {
  const getTime = callbacks.getTime ?? (() => 0);

  const commitWordText = (word: Word, input: HTMLInputElement): void => {
    const text = input.value.trim();
    if (!text) return;
    const state = store.get();
    store.set({
      project: {
        ...state.project,
        words: state.project.words.map((item) =>
          item.id === word.id ? { ...item, text, trigger: false } : item,
        ),
      },
    });
  };

  const render = (): void => {
    const prevList = el.querySelector<HTMLElement>('.caption-chips');
    const prevScrollTop = prevList?.scrollTop ?? 0;

    const state = store.get();
    const project = state.project;
    const captions = groupWords(project.words, project.wordsPerCaption);

    const header = document.createElement('div');
    header.className = 'editor-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'editor-title-group';
    const heading = document.createElement('h2');
    heading.id = 'transcript-heading';
    heading.textContent = 'Transcript';
    const meta = document.createElement('span');
    meta.className = 'editor-meta';
    meta.textContent =
      project.words.length === 0
        ? 'Empty'
        : `${project.words.length} words · ${captions.length} captions`;
    titleGroup.append(heading, meta);

    const toolbar = document.createElement('div');
    toolbar.className = 'editor-toolbar';
    const addWord = document.createElement('button');
    addWord.type = 'button';
    addWord.textContent = '+ Word';
    addWord.addEventListener('click', () => {
      const current = store.get();
      const time = Math.max(0, getTime());
      const word: Word = {
        id: newId(),
        text: 'word',
        start: time,
        end: time + 0.5,
        kind: 'word',
        styleId: null,
        trigger: false,
      };
      store.set({
        project: { ...current.project, words: sortWordsByTime([...current.project.words, word]) },
        selectedWordId: word.id,
      });
    });

    const soundSelect = document.createElement('select');
    soundSelect.setAttribute('aria-label', 'Sound caption label');
    for (const label of ['laughing', 'screaming', 'music', 'custom']) {
      const option = document.createElement('option');
      option.value = label;
      option.textContent = label;
      soundSelect.append(option);
    }
    const addSound = document.createElement('button');
    addSound.type = 'button';
    addSound.textContent = '+ Sound';
    addSound.addEventListener('click', () => {
      let label = soundSelect.value;
      if (label === 'custom') {
        const entered = window.prompt('Sound caption label', 'applause');
        if (!entered?.trim()) return;
        label = entered.trim();
      }
      const current = store.get();
      const time = Math.max(0, getTime());
      const word: Word = {
        id: newId(),
        text: `*${label}*`,
        start: time,
        end: time + 1,
        kind: 'sound',
        styleId: null,
        trigger: false,
      };
      store.set({
        project: { ...current.project, words: sortWordsByTime([...current.project.words, word]) },
        selectedWordId: word.id,
        selectedCaptionId: null,
      });
    });
    toolbar.append(addWord, soundSelect, addSound);
    header.append(titleGroup, toolbar);

    const suggestions = document.createElement('div');
    suggestions.className = 'sound-suggestions';
    for (const suggestion of state.suggestions) {
      const chip = document.createElement('div');
      chip.className = 'suggestion-chip';
      const label = document.createElement('span');
      label.textContent = `${suggestion.label} ${suggestion.start.toFixed(1)}–${suggestion.end.toFixed(1)}s`;
      const accept = document.createElement('button');
      accept.type = 'button';
      accept.textContent = 'Accept';
      accept.addEventListener('click', () => {
        const current = store.get();
        const sound: Word = {
          id: newId(),
          text: suggestion.label,
          start: suggestion.start,
          end: suggestion.end,
          kind: 'sound',
          styleId: null,
          trigger: false,
        };
        store.set({
          project: { ...current.project, words: sortWordsByTime([...current.project.words, sound]) },
          suggestions: current.suggestions.filter((item) => item !== suggestion),
          selectedWordId: sound.id,
        });
      });
      const dismiss = document.createElement('button');
      dismiss.type = 'button';
      dismiss.className = 'btn-ghost';
      dismiss.textContent = 'Dismiss';
      dismiss.addEventListener('click', () => {
        const current = store.get();
        store.set({
          suggestions: current.suggestions.filter((item) => item !== suggestion),
        });
      });
      chip.append(label, accept, dismiss);
      suggestions.append(chip);
    }

    const captionHost = document.createElement('div');
    captionHost.className = 'caption-chips';
    if (project.words.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'empty-state';
      empty.textContent =
        'No captions yet — upload a video to transcribe, click Load demo, or add a word above.';
      captionHost.append(empty);
    }

    for (const caption of captions) {
      const line = document.createElement('div');
      line.className = 'caption-chip-line';
      line.dataset.captionId = caption.id;
      const isSoundLine =
        caption.wordIds.length === 1 &&
        project.words.find((w) => w.id === caption.wordIds[0])?.kind === 'sound';
      if (isSoundLine) line.classList.add('is-sound-line');

      const time = document.createElement('span');
      time.className = 'caption-time';
      time.textContent = formatShortTime(caption.start);
      line.append(time);

      line.addEventListener('click', () => {
        store.set({ selectedCaptionId: caption.wordIds[0] ?? null, selectedWordId: null });
        callbacks.seekTo?.(caption.start);
      });

      for (const wordId of caption.wordIds) {
        const word = project.words.find((item) => item.id === wordId);
        if (!word) continue;
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'word-chip';
        chip.dataset.wordId = word.id;
        chip.textContent = word.text;
        chip.title = 'Click to seek · Double-click or press Enter to edit · [ / ] to nudge';
        if (state.selectedWordId === word.id) chip.classList.add('is-selected');
        if (word.kind === 'sound') chip.classList.add('is-sound');
        if (isTrigger(word, project.triggerWords)) chip.classList.add('is-trigger');

        chip.addEventListener('click', (event) => {
          event.stopPropagation();
          store.set({ selectedWordId: word.id, selectedCaptionId: caption.wordIds[0] ?? null });
          callbacks.seekTo?.(word.start);
        });
        const beginEdit = () => {
          const input = document.createElement('input');
          input.className = 'word-edit';
          input.value = word.text;
          input.setAttribute('aria-label', `Edit word ${word.text}`);
          chip.replaceWith(input);
          input.focus();
          input.select();
          let done = false;
          const finish = (commit: boolean) => {
            if (done) return;
            done = true;
            if (commit) commitWordText(word, input);
            else render();
          };
          input.addEventListener('keydown', (keyboardEvent) => {
            if (keyboardEvent.key === 'Enter') {
              keyboardEvent.preventDefault();
              finish(true);
            } else if (keyboardEvent.key === 'Escape') {
              keyboardEvent.preventDefault();
              finish(false);
            }
          });
          input.addEventListener('blur', () => finish(true));
        };
        chip.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            beginEdit();
          }
        });
        chip.addEventListener('dblclick', (event) => {
          event.stopPropagation();
          beginEdit();
        });
        line.append(chip);
      }
      captionHost.append(line);
    }

    el.replaceChildren(header, suggestions, captionHost);
    captionHost.scrollTop = prevScrollTop;
  };

  el.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) {
      return;
    }
    const state = store.get();
    if (event.key === 'Delete' && state.selectedWordId) {
      event.preventDefault();
      store.set({
        project: {
          ...state.project,
          words: state.project.words.filter((word) => word.id !== state.selectedWordId),
        },
        selectedWordId: null,
        selectedCaptionId: null,
      });
      return;
    }
    if ((event.key === '[' || event.key === ']') && state.selectedWordId) {
      event.preventDefault();
      const delta = (event.shiftKey ? 500 : 100) * (event.key === '[' ? -1 : 1);
      store.set({
        project: {
          ...state.project,
          words: sortWordsByTime(
            state.project.words.map((word) =>
              word.id === state.selectedWordId
                ? {
                    ...word,
                    start: Math.max(0, word.start + delta / 1000),
                    end: Math.max(0, word.end + delta / 1000),
                  }
                : word,
            ),
          ),
        },
      });
    }
  });

  store.subscribe(render);
  render();
}
