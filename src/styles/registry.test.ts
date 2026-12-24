import { describe, expect, it } from 'vitest';
import { STYLES, getStyle } from './registry.ts';

const APPROVED_IDS = [
  'murdered',
  'normal',
  'paper-cutout',
  'double-ink',
  'boxed-duo',
  'warning-red',
  'pure-brutal',
  'invert-flash',
  'heavy-block',
  'crimson-core',
  'bloodline',
  'whisper-light',
  'clean-underline',
  'quiet-bold',
  'blueprint',
  'film-burn',
  'ink-bleed',
  'speech-bubble',
  'zine-cut',
  'chunky-3d-extrude',
  'ice-glass',
  'copper-wire',
  'obsidian-gloss',
  'matte-clay',
  'frosted-slate',
  'bronze-plaque',
  'titanium',
  'ceramic-white',
  'crimson-lacquer',
  'rubber-pop',
  'mask-slide-up',
];

describe('caption style registry', () => {
  it('contains exactly the 31 approved style ids', () => {
    expect(STYLES).toHaveLength(31);
    expect(STYLES.map((style) => style.id)).toEqual(APPROVED_IDS);
  });

  it('uses exact approved names and categories', () => {
    expect(STYLES.map(({ id, name, category }) => ({ id, name, category }))).toEqual([
      { id: 'murdered', name: 'Murdered', category: 'Core' },
      { id: 'normal', name: 'Normal', category: 'Core' },
      { id: 'paper-cutout', name: 'Paper Cutout', category: 'Editorial' },
      { id: 'double-ink', name: 'Double Ink', category: 'Editorial' },
      { id: 'boxed-duo', name: 'Boxed Duo', category: 'Editorial' },
      { id: 'warning-red', name: 'Warning Red', category: 'Impact' },
      { id: 'pure-brutal', name: 'Pure Brutal', category: 'Impact' },
      { id: 'invert-flash', name: 'Invert Flash', category: 'Impact' },
      { id: 'heavy-block', name: 'Heavy Block', category: 'Impact' },
      { id: 'crimson-core', name: 'Crimson Core', category: 'Impact' },
      { id: 'bloodline', name: 'Bloodline', category: 'Impact' },
      { id: 'whisper-light', name: 'Whisper Light', category: 'OLED/Minimal' },
      { id: 'clean-underline', name: 'Clean Underline', category: 'OLED/Minimal' },
      { id: 'quiet-bold', name: 'Quiet Bold', category: 'OLED/Minimal' },
      { id: 'blueprint', name: 'Blueprint', category: 'Analog/Retro' },
      { id: 'film-burn', name: 'Film Burn', category: 'Analog/Retro' },
      { id: 'ink-bleed', name: 'Ink Bleed', category: 'Comic/Halftone' },
      { id: 'speech-bubble', name: 'Speech Bubble', category: 'Comic/Halftone' },
      { id: 'zine-cut', name: 'Zine Cut', category: 'Comic/Halftone' },
      { id: 'chunky-3d-extrude', name: 'Chunky 3D Extrude', category: 'Comic/Halftone' },
      { id: 'ice-glass', name: 'Ice Glass', category: 'Material/Chrome' },
      { id: 'copper-wire', name: 'Copper Wire', category: 'Material/Chrome' },
      { id: 'obsidian-gloss', name: 'Obsidian Gloss', category: 'Material/Chrome' },
      { id: 'matte-clay', name: 'Matte Clay', category: 'Material/Chrome' },
      { id: 'frosted-slate', name: 'Frosted Slate', category: 'Material/Chrome' },
      { id: 'bronze-plaque', name: 'Bronze Plaque', category: 'Material/Chrome' },
      { id: 'titanium', name: 'Titanium', category: 'Material/Chrome' },
      { id: 'ceramic-white', name: 'Ceramic White', category: 'Material/Chrome' },
      { id: 'crimson-lacquer', name: 'Crimson Lacquer', category: 'Material/Chrome' },
      { id: 'rubber-pop', name: 'Rubber Pop', category: 'Kinetic' },
      { id: 'mask-slide-up', name: 'Mask Slide Up', category: 'Kinetic' },
    ]);
  });

  it('gives every style a css class and canvas fill', () => {
    for (const style of STYLES) {
      expect(style.cssClass).toBe(`cap-${style.id}`);
      expect(style.canvas.fill).toBeTruthy();
    }
  });

  it('uses dark ink for the paper cutout canvas fill', () => {
    expect(getStyle('paper-cutout').canvas.fill).toBe('#3e3528');
  });

  it('falls back unknown ids to normal', () => {
    expect(getStyle('nope')).toBe(getStyle('normal'));
  });
});
