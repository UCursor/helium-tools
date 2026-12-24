import { ANIMATIONS, ANIM_MS_MIN, ANIM_MS_MAX } from '../overlay/render.ts';
import { groupWords } from '../model/project.ts';
import { STYLES } from '../styles/registry.ts';
import type { AnimId, FontSpec, Position } from '../model/types.ts';
import type { AppState, Store } from '../state.ts';

type Scope = 'default' | 'special' | 'selected';

export function mountInspector(el: HTMLElement, store: Store<AppState>): void {
  let scope: Scope = 'default';
  let dom: HTMLElement;

  const render = (): void => {
    const state = store.get();
    el.replaceChildren();
    dom = document.createElement('div');
    dom.className = 'inspector-content';

    const tabs = document.createElement('div');
    tabs.className = 'scope-tabs';
    for (const item of [
      ['default', 'Default'],
      ['special', 'Special'],
      ['selected', 'Selected'],
    ] as const) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = item[1];
      button.classList.toggle('is-active', scope === item[0]);
      button.addEventListener('click', () => {
        scope = item[0];
        render();
      });
      tabs.append(button);
    }
    dom.append(tabs);

    const grouping = document.createElement('fieldset');
    grouping.className = 'inspector-section';
    grouping.innerHTML = '<legend>Grouping</legend>';
    const stepper = document.createElement('div');
    stepper.className = 'stepper';
    const minus = document.createElement('button');
    minus.type = 'button';
    minus.textContent = '−';
    const output = document.createElement('output');
    output.textContent = `${state.project.wordsPerCaption} words`;
    const plus = document.createElement('button');
    plus.type = 'button';
    plus.textContent = '+';
    const changeGrouping = (delta: number) => {
      const current = store.get();
      const size = Math.min(9, Math.max(1, current.project.wordsPerCaption + delta));
      store.set({ project: { ...current.project, wordsPerCaption: size } });
    };
    minus.addEventListener('click', () => changeGrouping(-1));
    plus.addEventListener('click', () => changeGrouping(1));
    stepper.append(minus, output, plus);
    grouping.append(stepper);
    dom.append(grouping);

    const styleSection = document.createElement('fieldset');
    styleSection.className = 'inspector-section';
    styleSection.innerHTML = '<legend>Style</legend>';
    const grid = document.createElement('div');
    grid.className = 'style-grid';
    const currentStyle = scope === 'special'
      ? state.project.specialStyleId
      : scope === 'default'
        ? state.project.defaultStyleId
        : state.selectedWordId
          ? state.project.words.find((word) => word.id === state.selectedWordId)?.styleId
          : null;
    for (const style of STYLES) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `style-button ${style.cssClass}`;
      button.dataset.styleId = style.id;
      button.setAttribute('aria-label', style.name);
      const preview = document.createElement('span');
      preview.className = 'style-preview';
      preview.textContent = 'murder';
      button.append(preview);
      if (currentStyle === style.id) button.classList.add('is-active');
      button.addEventListener('click', () => {
        const current = store.get();
        if (scope === 'default') {
          store.set({ project: { ...current.project, defaultStyleId: style.id } });
        } else if (scope === 'special') {
          store.set({ project: { ...current.project, specialStyleId: style.id } });
        } else if (current.selectedWordId) {
          store.set({
            project: {
              ...current.project,
              words: current.project.words.map((word) =>
                word.id === current.selectedWordId ? { ...word, styleId: style.id } : word,
              ),
            },
          });
        } else if (current.selectedCaptionId) {
          const caption = groupCaptionIds(current);
          store.set({
            project: {
              ...current.project,
              words: current.project.words.map((word) =>
                caption.includes(word.id) ? { ...word, styleId: style.id } : word,
              ),
            },
          });
        }
      });
      grid.append(button);
    }
    styleSection.append(grid);
    dom.append(styleSection);

    const fontSection = document.createElement('fieldset');
    fontSection.className = 'inspector-section';
    fontSection.innerHTML = '<legend>Typography</legend>';

    const familyLabel = document.createElement('label');
    familyLabel.textContent = 'Font family';
    const family = document.createElement('select');
    for (const value of [
      'Inter, ui-sans-serif, system-ui, sans-serif',
      'Arial, sans-serif',
      'Georgia, serif',
      'Impact, sans-serif',
      'Courier New, monospace',
    ]) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = value.split(',')[0];
      family.append(option);
    }

    const sizeLabel = document.createElement('label');
    sizeLabel.textContent = 'Font size';
    const size = document.createElement('input');
    size.type = 'range';
    size.min = '18';
    size.max = '96';
    size.value = String(state.project.font.size);

    const setFont = (patch: Partial<FontSpec>) => {
      const current = store.get();
      if (scope === 'default') {
        store.set({ project: { ...current.project, font: { ...current.project.font, ...patch } } });
      } else if (scope === 'special') {
        store.set({
          project: {
            ...current.project,
            specialFont: { ...current.project.specialFont, ...patch },
          },
        });
      } else if (current.selectedWordId) {
        store.set({
          project: {
            ...current.project,
            words: current.project.words.map((word) =>
              word.id === current.selectedWordId
                ? { ...word, font: { ...word.font, ...patch } }
                : word,
            ),
          },
        });
      } else if (current.selectedCaptionId) {
        const caption = groupCaptionIds(current);
        store.set({
          project: {
            ...current.project,
            words: current.project.words.map((word) =>
              caption.includes(word.id)
                ? { ...word, font: { ...word.font, ...patch } }
                : word,
            ),
          },
        });
      }
    };
    family.addEventListener('change', () => setFont({ family: family.value }));
    size.addEventListener('input', () => setFont({ size: Number(size.value) }));
    fontSection.append(familyLabel, family, sizeLabel, size);

    const colors = document.createElement('div');
    colors.className = 'color-controls';
    for (const [name, key] of [
      ['Fill', 'fill'],
      ['Stroke', 'stroke'],
      ['Background', 'background'],
    ] as const) {
      const label = document.createElement('label');
      label.textContent = name;
      const input = document.createElement('input');
      input.type = 'color';
      input.value = key === 'fill' ? '#ffffff' : key === 'stroke' ? '#111111' : '#171514';
      input.addEventListener('input', () => setFont({ [key]: input.value } as Partial<FontSpec>));
      colors.append(label, input);
    }
    fontSection.append(colors);
    dom.append(fontSection);

    const motion = document.createElement('fieldset');
    motion.className = 'inspector-section';
    motion.innerHTML = '<legend>Animation</legend>';
    for (const direction of ['inAnim', 'outAnim'] as const) {
      const label = document.createElement('label');
      label.textContent = direction === 'inAnim' ? 'In animation' : 'Out animation';
      const select = document.createElement('select');
      for (const animation of ANIMATIONS) {
        const option = document.createElement('option');
        option.value = animation.id;
        option.textContent = animation.name;
        option.selected = state.project[direction] === animation.id;
        select.append(option);
      }
      select.addEventListener('change', () => {
        const current = store.get();
        store.set({
          project: { ...current.project, [direction]: select.value as AnimId },
        });
      });
      motion.append(label, select);
    }
    const durationLabel = document.createElement('label');
    durationLabel.textContent = 'Duration';
    const duration = document.createElement('input');
    duration.type = 'range';
    duration.min = String(ANIM_MS_MIN);
    duration.max = String(ANIM_MS_MAX);
    duration.value = String(state.project.animMs);
    duration.addEventListener('input', () => {
      const current = store.get();
      store.set({
        project: { ...current.project, animMs: Number(duration.value) },
      });
    });
    motion.append(durationLabel, duration);
    dom.append(motion);

    const layout = document.createElement('fieldset');
    layout.className = 'inspector-section';
    layout.innerHTML = '<legend>Position & triggers</legend>';
    const positionLabel = document.createElement('label');
    positionLabel.textContent = 'Position';
    const position = document.createElement('select');
    for (const value of ['bottom', 'center', 'top'] as const) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = value[0]!.toUpperCase() + value.slice(1);
      option.selected = state.project.position === value;
      position.append(option);
    }
    position.addEventListener('change', () => {
      const current = store.get();
      store.set({ project: { ...current.project, position: position.value as Position } });
    });
    layout.append(positionLabel, position);

    const triggerInput = document.createElement('input');
    triggerInput.type = 'text';
    triggerInput.placeholder = 'Add trigger word';
    triggerInput.setAttribute('aria-label', 'Add trigger word');
    const triggerAdd = document.createElement('button');
    triggerAdd.type = 'button';
    triggerAdd.textContent = 'Add';
    triggerAdd.addEventListener('click', () => {
      const value = triggerInput.value.trim();
      if (!value) return;
      const current = store.get();
      if (!current.project.triggerWords.includes(value.toLowerCase())) {
        store.set({
          project: {
            ...current.project,
            triggerWords: [...current.project.triggerWords, value.toLowerCase()],
          },
        });
      }
      triggerInput.value = '';
    });
    const triggerRow = document.createElement('div');
    triggerRow.className = 'trigger-row';
    triggerRow.append(triggerInput, triggerAdd);
    layout.append(triggerRow);
    const triggerChips = document.createElement('div');
    triggerChips.className = 'trigger-chips';
    for (const trigger of state.project.triggerWords) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = `${trigger} ×`;
      chip.addEventListener('click', () => {
        const current = store.get();
        store.set({
          project: {
            ...current.project,
            triggerWords: current.project.triggerWords.filter((item) => item !== trigger),
          },
        });
      });
      triggerChips.append(chip);
    }
    layout.append(triggerChips);
    dom.append(layout);

    el.append(dom);
  };

  const groupCaptionIds = (state: AppState): string[] => {
    if (!state.selectedCaptionId) return [];
    const caption = groupWords(state.project.words, state.project.wordsPerCaption)
      .find((item) => item.wordIds.includes(state.selectedCaptionId!));
    return caption?.wordIds ?? [];
  };

  store.subscribe(render);
  render();
}
