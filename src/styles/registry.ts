export type StyleId =
  | 'murdered'
  | 'normal'
  | 'paper-cutout'
  | 'double-ink'
  | 'boxed-duo'
  | 'warning-red'
  | 'pure-brutal'
  | 'invert-flash'
  | 'heavy-block'
  | 'crimson-core'
  | 'bloodline'
  | 'whisper-light'
  | 'clean-underline'
  | 'quiet-bold'
  | 'blueprint'
  | 'film-burn'
  | 'ink-bleed'
  | 'speech-bubble'
  | 'zine-cut'
  | 'chunky-3d-extrude'
  | 'ice-glass'
  | 'copper-wire'
  | 'obsidian-gloss'
  | 'matte-clay'
  | 'frosted-slate'
  | 'bronze-plaque'
  | 'titanium'
  | 'ceramic-white'
  | 'crimson-lacquer'
  | 'rubber-pop'
  | 'mask-slide-up';

export interface CanvasStyle {
  fontWeight: number | string;
  fontStyle?: 'normal' | 'italic';
  fill: string | 'gradient';
  gradient?: [string, string];
  stroke?: { color: string; width: number };
  shadow?: { color: string; blur: number; offsetY: number };
  background?: { color: string; padding: number; skew?: number };
  letterSpacingEm: number;
  scaleY?: number;
  underline?: { color: string; widthEm: number };
}

export interface StyleDef {
  id: StyleId;
  name: string;
  category: string;
  cssClass: string;
  vars: Record<string, string>;
  canvas: CanvasStyle;
}

const text = (
  id: StyleId,
  name: string,
  category: string,
  canvas: CanvasStyle,
  vars: Record<string, string> = {},
): StyleDef => ({
  id,
  name,
  category,
  cssClass: `cap-${id}`,
  vars,
  canvas,
});

export const STYLES: StyleDef[] = [
  text('murdered', 'Murdered', 'Core', {
    fontWeight: 900,
    fill: '#ff2d2d',
    stroke: { color: '#1a0808', width: 3 },
    shadow: { color: 'rgba(0,0,0,.72)', blur: 6, offsetY: 3 },
    letterSpacingEm: -0.02,
  }),
  text('normal', 'Normal', 'Core', {
    fontWeight: 800,
    fill: '#ffffff',
    stroke: { color: '#111111', width: 3 },
    shadow: { color: 'rgba(0,0,0,.55)', blur: 4, offsetY: 2 },
    letterSpacingEm: 0,
  }),
  text('paper-cutout', 'Paper Cutout', 'Editorial', {
    fontWeight: 800,
    fill: '#f3ead3',
    shadow: { color: 'rgba(70,56,40,.45)', blur: 0, offsetY: 4 },
    background: { color: '#e6d4ad', padding: 9, skew: -2 },
    letterSpacingEm: 0.02,
  }),
  text('double-ink', 'Double Ink', 'Editorial', {
    fontWeight: 900,
    fill: '#171717',
    stroke: { color: '#f1ede3', width: 2 },
    shadow: { color: '#777068', blur: 0, offsetY: 5 },
    letterSpacingEm: 0.04,
  }),
  text('boxed-duo', 'Boxed Duo', 'Editorial', {
    fontWeight: 800,
    fill: '#f7f2df',
    background: { color: '#171514', padding: 11 },
    stroke: { color: '#f7f2df', width: 1 },
    letterSpacingEm: 0.01,
  }),
  text('warning-red', 'Warning Red', 'Impact', {
    fontWeight: 900,
    fill: '#ff1515',
    stroke: { color: '#ffffff', width: 2 },
    shadow: { color: 'rgba(120,0,0,.85)', blur: 7, offsetY: 3 },
    letterSpacingEm: 0.06,
  }),
  text('pure-brutal', 'Pure Brutal', 'Impact', {
    fontWeight: 950,
    fill: '#111111',
    stroke: { color: '#eeeeee', width: 2 },
    shadow: { color: '#d9d4c8', blur: 0, offsetY: 7 },
    letterSpacingEm: -0.04,
  }),
  text('invert-flash', 'Invert Flash', 'Impact', {
    fontWeight: 900,
    fill: '#101010',
    background: { color: '#ffffff', padding: 8 },
    letterSpacingEm: 0.08,
  }),
  text('heavy-block', 'Heavy Block', 'Impact', {
    fontWeight: 950,
    fill: '#f7f0db',
    stroke: { color: '#151515', width: 5 },
    shadow: { color: '#151515', blur: 0, offsetY: 8 },
    letterSpacingEm: -0.03,
  }),
  text('crimson-core', 'Crimson Core', 'Impact', {
    fontWeight: 900,
    fill: 'gradient',
    gradient: ['#ff4a5f', '#8e0019'],
    stroke: { color: '#230006', width: 3 },
    shadow: { color: 'rgba(90,0,12,.7)', blur: 5, offsetY: 3 },
    letterSpacingEm: 0,
  }),
  text('bloodline', 'Bloodline', 'Impact', {
    fontWeight: 900,
    fill: '#a90010',
    stroke: { color: '#f6c3c5', width: 1 },
    underline: { color: '#e40020', widthEm: 0.07 },
    shadow: { color: 'rgba(0,0,0,.65)', blur: 3, offsetY: 2 },
    letterSpacingEm: 0.03,
  }),
  text('whisper-light', 'Whisper Light', 'OLED/Minimal', {
    fontWeight: 300,
    fill: '#f4f4ef',
    shadow: { color: 'rgba(0,0,0,.85)', blur: 5, offsetY: 2 },
    letterSpacingEm: 0.12,
  }),
  text('clean-underline', 'Clean Underline', 'OLED/Minimal', {
    fontWeight: 700,
    fill: '#ffffff',
    stroke: { color: '#111111', width: 1 },
    underline: { color: '#ffffff', widthEm: 0.035 },
    letterSpacingEm: 0,
  }),
  text('quiet-bold', 'Quiet Bold', 'OLED/Minimal', {
    fontWeight: 850,
    fill: '#dfe2dc',
    shadow: { color: 'rgba(0,0,0,.75)', blur: 3, offsetY: 2 },
    letterSpacingEm: 0.02,
  }),
  text('blueprint', 'Blueprint', 'Analog/Retro', {
    fontWeight: 700,
    fill: '#d7efff',
    stroke: { color: '#7ac0e8', width: 1 },
    shadow: { color: '#0b4f78', blur: 2, offsetY: 2 },
    letterSpacingEm: 0.08,
  }),
  text('film-burn', 'Film Burn', 'Analog/Retro', {
    fontWeight: 800,
    fill: 'gradient',
    gradient: ['#ffcf70', '#b83a17'],
    stroke: { color: '#3a1609', width: 2 },
    shadow: { color: 'rgba(100,34,5,.55)', blur: 5, offsetY: 3 },
    letterSpacingEm: 0.04,
  }),
  text('ink-bleed', 'Ink Bleed', 'Comic/Halftone', {
    fontWeight: 900,
    fill: '#202020',
    stroke: { color: '#fff2dd', width: 2 },
    shadow: { color: '#b8a98d', blur: 5, offsetY: 4 },
    letterSpacingEm: 0.01,
  }),
  text('speech-bubble', 'Speech Bubble', 'Comic/Halftone', {
    fontWeight: 800,
    fill: '#171717',
    background: { color: '#ffffff', padding: 12, skew: -1 },
    stroke: { color: '#171717', width: 1 },
    letterSpacingEm: 0,
  }),
  text('zine-cut', 'Zine Cut', 'Comic/Halftone', {
    fontWeight: 900,
    fill: '#fff7cf',
    stroke: { color: '#111111', width: 3 },
    shadow: { color: '#ed3150', blur: 0, offsetY: 5 },
    letterSpacingEm: -0.02,
  }),
  text('chunky-3d-extrude', 'Chunky 3D Extrude', 'Comic/Halftone', {
    fontWeight: 950,
    fill: '#f4ca52',
    stroke: { color: '#211a12', width: 3 },
    shadow: { color: '#9b5b24', blur: 0, offsetY: 9 },
    letterSpacingEm: -0.01,
  }),
  text('ice-glass', 'Ice Glass', 'Material/Chrome', {
    fontWeight: 700,
    fill: 'gradient',
    gradient: ['#effcff', '#86bfd4'],
    stroke: { color: '#dff9ff', width: 1 },
    shadow: { color: 'rgba(42,105,125,.65)', blur: 7, offsetY: 3 },
    letterSpacingEm: 0.03,
  }),
  text('copper-wire', 'Copper Wire', 'Material/Chrome', {
    fontWeight: 800,
    fill: 'gradient',
    gradient: ['#ffc39a', '#8a3d1d'],
    stroke: { color: '#4f2111', width: 2 },
    shadow: { color: 'rgba(92,43,20,.55)', blur: 4, offsetY: 3 },
    letterSpacingEm: 0.06,
  }),
  text('obsidian-gloss', 'Obsidian Gloss', 'Material/Chrome', {
    fontWeight: 850,
    fill: 'gradient',
    gradient: ['#8a9299', '#15171a'],
    stroke: { color: '#050606', width: 2 },
    shadow: { color: 'rgba(0,0,0,.85)', blur: 6, offsetY: 4 },
    letterSpacingEm: 0,
  }),
  text('matte-clay', 'Matte Clay', 'Material/Chrome', {
    fontWeight: 800,
    fill: '#ba8d70',
    stroke: { color: '#70513f', width: 2 },
    shadow: { color: 'rgba(67,43,32,.35)', blur: 2, offsetY: 3 },
    letterSpacingEm: 0.02,
  }),
  text('frosted-slate', 'Frosted Slate', 'Material/Chrome', {
    fontWeight: 700,
    fill: 'gradient',
    gradient: ['#e4e7ea', '#71808b'],
    stroke: { color: '#4b5660', width: 1 },
    shadow: { color: 'rgba(30,38,44,.5)', blur: 5, offsetY: 3 },
    letterSpacingEm: 0.04,
  }),
  text('bronze-plaque', 'Bronze Plaque', 'Material/Chrome', {
    fontWeight: 800,
    fill: 'gradient',
    gradient: ['#d9ae69', '#71502c'],
    stroke: { color: '#50381f', width: 2 },
    background: { color: '#2f261b', padding: 9 },
    letterSpacingEm: 0.08,
  }),
  text('titanium', 'Titanium', 'Material/Chrome', {
    fontWeight: 800,
    fill: 'gradient',
    gradient: ['#f2f5f6', '#7d858a'],
    stroke: { color: '#555b5f', width: 1 },
    shadow: { color: 'rgba(20,24,26,.6)', blur: 4, offsetY: 3 },
    letterSpacingEm: 0.05,
  }),
  text('ceramic-white', 'Ceramic White', 'Material/Chrome', {
    fontWeight: 750,
    fill: '#fffefa',
    stroke: { color: '#bab7ae', width: 1 },
    shadow: { color: 'rgba(100,96,86,.42)', blur: 3, offsetY: 3 },
    letterSpacingEm: 0,
  }),
  text('crimson-lacquer', 'Crimson Lacquer', 'Material/Chrome', {
    fontWeight: 850,
    fill: 'gradient',
    gradient: ['#ff5267', '#750018'],
    stroke: { color: '#380009', width: 2 },
    shadow: { color: 'rgba(80,0,12,.7)', blur: 6, offsetY: 4 },
    letterSpacingEm: 0.02,
  }),
  text('rubber-pop', 'Rubber Pop', 'Kinetic', {
    fontWeight: 950,
    fill: '#ff5bbd',
    stroke: { color: '#34102b', width: 3 },
    shadow: { color: '#7a2b65', blur: 0, offsetY: 7 },
    letterSpacingEm: -0.02,
    scaleY: 1.12,
  }),
  text('mask-slide-up', 'Mask Slide Up', 'Kinetic', {
    fontWeight: 800,
    fill: '#f4e9ff',
    stroke: { color: '#513263', width: 2 },
    background: { color: '#5b3a73', padding: 10 },
    shadow: { color: 'rgba(30,12,38,.55)', blur: 4, offsetY: 3 },
    letterSpacingEm: 0.05,
  }),
];

export function getStyle(id: string): StyleDef {
  return STYLES.find((style) => style.id === id) ?? STYLES.find((style) => style.id === 'normal')!;
}
