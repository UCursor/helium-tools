import { ANIMATIONS, ANIM_MS_MIN, ANIM_MS_MAX } from '../overlay/render.ts';
import { groupWords } from '../model/project.ts';
import { STYLES } from '../styles/registry.ts';
import type { AnimId, FontSpec, Position } from '../model/types.ts';
import type { AppState, Store } from '../state.ts';

type Scope = 'default' | 'special' | 'selected';

const FONT_FAMILIES = [
  'Inter, ui-sans-serif, system-ui, sans-serif',
  'Arial, sans-serif',
  'Georgia, serif',
  'Impact, sans-serif',
  'Courier New, monospace',
] as const;

export function mountInspector(el: HTMLElement, store: Store<AppState>): void {
  let scope: Scope = 'default';

  const groupCaptionIds = (state: AppState): string[] => {
    if (!state.selectedCaptionId) return [];
    const caption = groupWords(state.project.words, state.project.wordsPerCaption).find((item) =>
      item.wordIds.includes(state.selectedCaptionId!),
    );
    return caption?.wordIds ?? [];
  };

  const getActiveFont = (state: AppState): FontSpec => {
    const base = state.project.font;
    if (scope === 'default') return base;
    if (scope === 'special') {
      return {
        family: state.project.specialFont?.family ?? base.family,
        size: state.project.specialFont?.size ?? base.size,
        fill: state.project.specialFont?.fill ?? base.fill,
        stroke: state.project.specialFont?.stroke ?? base.stroke,
        background: state.project.specialFont?.background ?? base.background,
      };
    }
    const word = state.selectedWordId
      ? state.project.words.find((item) => item.id === state.selectedWordId)
      : undefined;
    return {
      family: word?.font?.family ?? base.family,
      size: word?.font?.size ?? base.size,
      fill: word?.font?.fill ?? base.fill,
      stroke: word?.font?.stroke ?? base.stroke,
      background: word?.font?.background ?? base.background,
    };
  };

  const render = (): void => {
    const prevInspectorScroll = el.scrollTop;
    const prevGrid = el.querySelector<HTMLElement>('.style-grid');
    const prevGridScroll = prevGrid?.scrollTop ?? 0;

    const state = store.get();
    const activeFont = getActiveFont(state);
    const selectedWord = state.selectedWordId
      ? state.project.words.find((item) => item.id === state.selectedWordId)
      : undefined;

    const dom = document.createElement('div');
    dom.className = 'inspector-content';

    // Scope segmented tabs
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
      button.setAttribute('aria-pressed', String(scope === item[0]));
      button.addEventListener('click', () => {
        scope = item[0];
        render();
      });
      tabs.append(button);
    }
    dom.append(tabs);

    if (scope === 'selected') {
      const hint = document.createElement('div');
      hint.className = 'scope-hint';
      if (selectedWord) {
        const row = document.createElement('div');
        row.className = 'scope-hint-row';
        const label = document.createElement('span');
        label.textContent = `Editing "${selectedWord.text}"`;
        const reset = document.createElement('button');
        reset.type = 'button';
        reset.className = 'btn-ghost';
        reset.style.minHeight = '22px';
        reset.style.padding = '0 7px';
        reset.style.fontSize = '11px';
        reset.textContent = 'Reset';
        reset.addEventListener('click', () => {
          const current = store.get();
          store.set({
            project: {
              ...current.project,
              words: current.project.words.map((word) =>
                word.id === selectedWord.id ? { ...word, styleId: null, font: undefined } : word,
              ),
            },
          });
        });
        row.append(label, reset);
        hint.append(row);
      } else {
        hint.textContent = 'Click any word in the transcript to override its style or font.';
      }
      dom.append(hint);
    }

    // Grouping
    const grouping = document.createElement('fieldset');
    grouping.className = 'inspector-section';
    const groupingLegend = document.createElement('legend');
    groupingLegend.textContent = 'Grouping';
    grouping.append(groupingLegend);

    const stepper = document.createElement('div');
    stepper.className = 'stepper';
    const minus = document.createElement('button');
    minus.type = 'button';
    minus.setAttribute('aria-label', 'Decrease words per caption');
    minus.textContent = '−';
    minus.disabled = state.project.wordsPerCaption <= 1;
    const output = document.createElement('output');
    output.setAttribute('aria-label', 'Words per caption');
    output.textContent =
      state.project.wordsPerCaption === 1
        ? '1 word'
        : `${state.project.wordsPerCaption} words`;
    const plus = document.createElement('button');
    plus.type = 'button';
    plus.setAttribute('aria-label', 'Increase words per caption');
    plus.textContent = '+';
    plus.disabled = state.project.wordsPerCaption >= 9;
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

    // 31 Styles grid (dark mini-stage + scaled preview + readable label)
    const styleSection = document.createElement('fieldset');
    styleSection.className = 'inspector-section';
    const styleLegend = document.createElement('legend');
    styleLegend.textContent = `Style (${STYLES.length})`;
    styleSection.append(styleLegend);

    const grid = document.createElement('div');
    grid.className = 'style-grid';
    const currentStyle =
      scope === 'special'
        ? state.project.specialStyleId
        : scope === 'default'
          ? state.project.defaultStyleId
          : selectedWord?.styleId ?? null;

    for (const style of STYLES) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'style-button';
      button.dataset.styleId = style.id;
      button.setAttribute('aria-label', style.name);
      button.title = `${style.name} (${style.category})`;

      const stageTile = document.createElement('span');
      stageTile.className = 'style-stage';
      stageTile.setAttribute('aria-hidden', 'true');

      const preview = document.createElement('span');
      preview.className = `style-preview ${style.cssClass}`;
      preview.textContent = 'murder';
      stageTile.append(preview);

      const label = document.createElement('span');
      label.className = 'style-name';
      label.textContent = style.name;

      button.append(stageTile, label);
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

    // Typography
    const fontSection = document.createElement('fieldset');
    fontSection.className = 'inspector-section';
    const fontLegend = document.createElement('legend');
    fontLegend.textContent = 'Typography';
    fontSection.append(fontLegend);

    const familyStack = document.createElement('div');
    familyStack.className = 'field-stack';
    const familyLabel = document.createElement('label');
    familyLabel.className = 'field-label';
    familyLabel.textContent = 'Font family';
    const family = document.createElement('select');
    for (const value of FONT_FAMILIES) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = value.split(',')[0] ?? value;
      option.selected = activeFont.family === value;
      family.append(option);
    }
    familyStack.append(familyLabel, family);

    const sizeStack = document.createElement('div');
    sizeStack.className = 'field-stack';
    const sizeLabel = document.createElement('label');
    sizeLabel.className = 'field-label';
    const sizeTitle = document.createElement('span');
    sizeTitle.textContent = 'Font size';
    const sizeValue = document.createElement('span');
    sizeValue.className = 'field-value';
    sizeValue.textContent = `${activeFont.size}px`;
    sizeLabel.append(sizeTitle, sizeValue);

    const size = document.createElement('input');
    size.type = 'range';
    size.min = '18';
    size.max = '96';
    size.value = String(activeFont.size);
    sizeStack.append(sizeLabel, size);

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
    size.addEventListener('input', () => {
      sizeValue.textContent = `${size.value}px`;
      setFont({ size: Number(size.value) });
    });
    fontSection.append(familyStack, sizeStack);

    const colors = document.createElement('div');
    colors.className = 'color-controls';
    for (const [name, key, fallback] of [
      ['Fill', 'fill', '#ffffff'],
      ['Stroke', 'stroke', '#111111'],
      ['Back', 'background', '#000000'],
    ] as const) {
      const cell = document.createElement('div');
      cell.className = 'color-field';
      const label = document.createElement('label');
      label.textContent = name;
      const input = document.createElement('input');
      input.type = 'color';
      input.setAttribute('aria-label', `${name} color`);
      input.value = activeFont[key] ?? fallback;
      input.addEventListener('input', () => setFont({ [key]: input.value } as Partial<FontSpec>));
      cell.append(label, input);
      colors.append(cell);
    }
    fontSection.append(colors);
    dom.append(fontSection);

    // Animation
    const motion = document.createElement('fieldset');
    motion.className = 'inspector-section';
    const motionLegend = document.createElement('legend');
    motionLegend.textContent = 'Animation';
    motion.append(motionLegend);

    const animGrid = document.createElement('div');
    animGrid.className = 'two-col';
    for (const direction of ['inAnim', 'outAnim'] as const) {
      const stack = document.createElement('div');
      stack.className = 'field-stack';
      const label = document.createElement('label');
      label.className = 'field-label';
      label.textContent = direction === 'inAnim' ? 'In' : 'Out';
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
      stack.append(label, select);
      animGrid.append(stack);
    }
    motion.append(animGrid);

    const durStack = document.createElement('div');
    durStack.className = 'field-stack';
    const durationLabel = document.createElement('label');
    durationLabel.className = 'field-label';
    const durTitle = document.createElement('span');
    durTitle.textContent = 'Duration';
    const durVal = document.createElement('span');
    durVal.className = 'field-value';
    durVal.textContent = `${state.project.animMs} ms`;
    durationLabel.append(durTitle, durVal);

    const duration = document.createElement('input');
    duration.type = 'range';
    duration.min = String(ANIM_MS_MIN);
    duration.max = String(ANIM_MS_MAX);
    duration.value = String(state.project.animMs);
    duration.addEventListener('input', () => {
      durVal.textContent = `${duration.value} ms`;
      const current = store.get();
      store.set({
        project: { ...current.project, animMs: Number(duration.value) },
      });
    });
    durStack.append(durationLabel, duration);
    motion.append(durStack);
    dom.append(motion);

    // Position & Triggers
    const layout = document.createElement('fieldset');
    layout.className = 'inspector-section';
    const layoutLegend = document.createElement('legend');
    layoutLegend.textContent = 'Position & triggers';
    layout.append(layoutLegend);

    const posControl = document.createElement('div');
    posControl.className = 'segmented-control';
    posControl.setAttribute('role', 'group');
    posControl.setAttribute('aria-label', 'Caption position');
    for (const value of ['top', 'center', 'bottom'] as const) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = value[0]!.toUpperCase() + value.slice(1);
      btn.classList.toggle('is-active', state.project.position === value);
      btn.setAttribute('aria-pressed', String(state.project.position === value));
      btn.addEventListener('click', () => {
        const current = store.get();
        store.set({ project: { ...current.project, position: value as Position } });
      });
      posControl.append(btn);
    }
    layout.append(posControl);

    const triggerInput = document.createElement('input');
    triggerInput.type = 'text';
    triggerInput.placeholder = 'Add trigger word';
    triggerInput.setAttribute('aria-label', 'Add trigger word');
    const triggerAdd = document.createElement('button');
    triggerAdd.type = 'button';
    triggerAdd.textContent = 'Add';
    const addTrigger = () => {
      const value = triggerInput.value.trim().toLowerCase();
      if (!value) return;
      const current = store.get();
      if (!current.project.triggerWords.includes(value)) {
        store.set({
          project: {
            ...current.project,
            triggerWords: [...current.project.triggerWords, value],
          },
        });
      }
      triggerInput.value = '';
    };
    triggerAdd.addEventListener('click', addTrigger);
    triggerInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        addTrigger();
      }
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

    el.replaceChildren(dom);
    el.scrollTop = prevInspectorScroll;
    const nextGrid = el.querySelector<HTMLElement>('.style-grid');
    if (nextGrid) nextGrid.scrollTop = prevGridScroll;
  };

  store.subscribe(() => {
    const active = document.activeElement;
    if (
      active instanceof HTMLInputElement &&
      el.contains(active) &&
      (active.type === 'range' || active.type === 'color')
    ) {
      return;
    }
    render();
  });
  render();
}
