import { buildCaptionDescriptor, clampAnimMs } from '../overlay/render.ts';
import type { WordLookup } from '../overlay/render.ts';
import type { AnimId, Caption, FontSpec, Project } from '../model/types.ts';
import { getStyle } from '../styles/registry.ts';
import type { StyleDef } from '../styles/registry.ts';

export interface LayoutWordInput {
  wordId: string;
  text: string;
  fontSize: number;
  isActive?: boolean;
}

export interface LayoutWordItem extends LayoutWordInput {
  width: number;
  padX: number;
}

export interface CaptionLayout {
  lines: LayoutWordItem[][];
  lineWidths: number[];
  activeWordIndex: number;
  gapX: number;
}

export interface AnimProgress {
  alpha: number;
  scale: number;
  clipReveal: number;
  offsetY: number;
}

export type MeasureTextFn = (text: string, fontSize: number) => number;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(1, Math.max(0, value));
}

function easeOut(value: number): number {
  const t = clamp01(value);
  return 1 - (1 - t) * (1 - t);
}

/**
 * Pure word-wrapping helper shared by canvas export and unit tests.
 * Uses injected `measureText` so tests run cleanly in Node without a canvas.
 */
export function measureCaptionLayout(
  words: readonly LayoutWordInput[],
  style: StyleDef,
  canvasW: number,
  measureText: MeasureTextFn,
): CaptionLayout {
  if (words.length === 0) {
    return { lines: [], lineWidths: [], activeWordIndex: -1, gapX: 0 };
  }

  const maxWidth = Math.max(1, canvasW * 0.92);
  const baseFont = words[0]!.fontSize;
  const gapX = Math.max(6, baseFont * 0.28);
  const bgPadding = style.canvas.background?.padding ?? 0;

  const lines: LayoutWordItem[][] = [];
  const lineWidths: number[] = [];
  let currentLine: LayoutWordItem[] = [];
  let currentWidth = 0;
  let activeWordIndex = -1;

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i]!;
    if (word.isActive) activeWordIndex = i;
    const scale = word.fontSize / 44;
    const padX = bgPadding > 0 ? bgPadding * scale : 0;
    const letterSpacingExtra =
      style.canvas.letterSpacingEm > 0
        ? Math.max(0, word.text.length - 1) * word.fontSize * style.canvas.letterSpacingEm
        : 0;
    const measured = Math.max(0, measureText(word.text, word.fontSize)) + letterSpacingExtra;
    const itemWidth = measured + padX * 2;
    const item: LayoutWordItem = { ...word, width: itemWidth, padX };

    if (currentLine.length === 0) {
      currentLine.push(item);
      currentWidth = itemWidth;
      continue;
    }

    if (currentWidth + gapX + itemWidth <= maxWidth) {
      currentLine.push(item);
      currentWidth += gapX + itemWidth;
    } else {
      lines.push(currentLine);
      lineWidths.push(currentWidth);
      currentLine = [item];
      currentWidth = itemWidth;
    }
  }

  if (currentLine.length > 0) {
    lines.push(currentLine);
    lineWidths.push(currentWidth);
  }

  return { lines, lineWidths, activeWordIndex, gapX };
}

function progressForAnim(animId: AnimId, rawProgress: number): AnimProgress {
  const p = clamp01(rawProgress);
  const e = easeOut(p);

  switch (animId) {
    case 'pop-in': {
      const alpha = clamp01(p / 0.7);
      const scale =
        p < 0.7
          ? 0.8 + (p / 0.7) * 0.24
          : 1.04 - ((p - 0.7) / 0.3) * 0.04;
      return { alpha, scale, clipReveal: 1, offsetY: 0 };
    }
    case 'fade-up':
      return { alpha: e, scale: 1, clipReveal: 1, offsetY: (1 - e) * 8 };
    case 'mask-slide-up':
      return { alpha: e, scale: 1, clipReveal: e, offsetY: (1 - e) * 6 };
    case 'slam':
      return { alpha: e, scale: 1.15 - e * 0.15, clipReveal: 1, offsetY: 0 };
    case 'typewriter':
      return { alpha: 1, scale: 1, clipReveal: p, offsetY: 0 };
    case 'soft-scale':
      return { alpha: e, scale: 0.92 + e * 0.08, clipReveal: 1, offsetY: 0 };
  }
}

/**
 * Pure animation progress helper mirroring the 6 DOM overlay keyframes so
 * canvas exports animate in and out over `project.animMs`.
 */
export function captionAnimProgress(
  caption: Pick<Caption, 'start' | 'end'>,
  t: number,
  project: Pick<Project, 'inAnim' | 'outAnim' | 'animMs'>,
): AnimProgress {
  const duration = Math.max(0, caption.end - caption.start);
  if (duration === 0 || !Number.isFinite(t)) {
    return { alpha: 1, scale: 1, clipReveal: 1, offsetY: 0 };
  }

  const requestedSec = clampAnimMs(project.animMs) / 1000;
  const animSec = Math.min(requestedSec, duration / 2);
  if (animSec <= 0) {
    return { alpha: 1, scale: 1, clipReveal: 1, offsetY: 0 };
  }

  const elapsed = t - caption.start;
  const remaining = caption.end - t;

  if (elapsed < animSec) {
    return progressForAnim(project.inAnim, elapsed / animSec);
  }
  if (remaining < animSec) {
    return progressForAnim(project.outAnim, remaining / animSec);
  }
  return { alpha: 1, scale: 1, clipReveal: 1, offsetY: 0 };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fontString(weight: number | string, style: 'normal' | 'italic' | undefined, size: number, family: string): string {
  const fontStyle = style === 'italic' ? 'italic ' : '';
  return `${fontStyle}${weight} ${Math.max(8, size).toFixed(1)}px ${family}`;
}

function drawTextWithTracking(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  centerY: number,
  letterSpacingPx: number,
  mode: 'fill' | 'stroke',
): void {
  if (letterSpacingPx <= 0.01 || text.length <= 1) {
    if (mode === 'stroke') ctx.strokeText(text, centerX, centerY);
    else ctx.fillText(text, centerX, centerY);
    return;
  }

  let totalWidth = 0;
  const charWidths: number[] = [];
  for (const ch of text) {
    const w = ctx.measureText(ch).width;
    charWidths.push(w);
    totalWidth += w;
  }
  totalWidth += letterSpacingPx * (text.length - 1);

  let cursor = centerX - totalWidth / 2;
  ctx.save();
  ctx.textAlign = 'left';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (mode === 'stroke') ctx.strokeText(ch, cursor, centerY);
    else ctx.fillText(ch, cursor, centerY);
    cursor += charWidths[i]! + letterSpacingPx;
  }
  ctx.restore();
}

function resolveCanvasFill(
  ctx: CanvasRenderingContext2D,
  style: StyleDef,
  override: FontSpec,
  x: number,
  y: number,
  h: number,
): string | CanvasGradient {
  if (override.fill !== undefined) return override.fill;
  if (style.canvas.fill === 'gradient' && style.canvas.gradient) {
    const grad = ctx.createLinearGradient(x, y - h / 2, x, y + h / 2);
    grad.addColorStop(0, style.canvas.gradient[0]);
    grad.addColorStop(1, style.canvas.gradient[1]);
    return grad;
  }
  return style.canvas.fill === 'gradient' ? '#ffffff' : style.canvas.fill;
}

/**
 * Canvas twin of the DOM caption overlay (`renderCaptionOverlay`).
 * Scales `FontSpec.size` by `H / 720` so portrait and 4K exports match preview
 * proportions without stretching a bitmap.
 */
export function drawCaption(
  ctx: CanvasRenderingContext2D,
  caption: Caption | null,
  words: WordLookup,
  activeWordId: string | null,
  project: Project,
  W: number,
  H: number,
  t?: number,
): void {
  const descriptor = buildCaptionDescriptor(caption, words, activeWordId, project);
  if (!descriptor || descriptor.words.length === 0) return;

  const heightScale = H / 720;
  const anim =
    t !== undefined && caption
      ? captionAnimProgress(caption, t, project)
      : { alpha: 1, scale: 1, clipReveal: 1, offsetY: 0 };

  if (anim.alpha <= 0.005 || anim.clipReveal <= 0.005) return;

  const wordMap = new Map(descriptor.words.map((w) => [w.wordId, w]));
  const baseStyle = getStyle(descriptor.words[0]!.styleId);
  const measureCtxFont = (text: string, fontSize: number): number => {
    ctx.font = fontString(700, undefined, fontSize, project.font.family);
    return ctx.measureText(text).width;
  };

  // Measure each word using its own resolved font and style so mixed trigger/normal lines match.
  const layoutInputs: LayoutWordInput[] = descriptor.words.map((w) => ({
    wordId: w.wordId,
    text: w.text,
    fontSize: w.font.size * heightScale,
    isActive: w.isActive,
  }));

  const layout = measureCaptionLayout(layoutInputs, baseStyle, W, (text, fontSize) => {
    const match = descriptor.words.find((w) => w.text === text);
    if (match) {
      const styleDef = getStyle(match.styleId);
      ctx.font = fontString(
        styleDef.canvas.fontWeight || 700,
        styleDef.canvas.fontStyle,
        fontSize,
        match.font.family,
      );
      return ctx.measureText(text).width;
    }
    return measureCtxFont(text, fontSize);
  });

  const lineHeights = layout.lines.map((line) =>
    Math.max(...line.map((item) => item.fontSize * 1.28)),
  );
  const lineGap = Math.max(4, project.font.size * heightScale * 0.14);
  const totalHeight =
    lineHeights.reduce((sum, h) => sum + h, 0) + Math.max(0, lineHeights.length - 1) * lineGap;

  let blockTop: number;
  if (descriptor.position === 'top') {
    blockTop = H * 0.08;
  } else if (descriptor.position === 'center') {
    blockTop = (H - totalHeight) / 2;
  } else {
    blockTop = H * 0.92 - totalHeight;
  }

  let cursorY = blockTop + anim.offsetY * heightScale;
  for (let lineIdx = 0; lineIdx < layout.lines.length; lineIdx += 1) {
    const line = layout.lines[lineIdx]!;
    const lineHeight = lineHeights[lineIdx]!;
    const lineWidth = layout.lineWidths[lineIdx]!;
    let cursorX = (W - lineWidth) / 2;
    const centerY = cursorY + lineHeight / 2;

    for (const item of line) {
      const word = wordMap.get(item.wordId);
      if (!word) {
        cursorX += item.width + layout.gapX;
        continue;
      }

      const style = getStyle(word.styleId);
      const canvasStyle = style.canvas;
      const wordCenterX = cursorX + item.width / 2;
      const karaokeScale = word.isActive ? 1.08 : 1;
      const drawScale = anim.scale * karaokeScale;
      const drawScaleY = drawScale * (canvasStyle.scaleY ?? 1);
      const fontSize = item.fontSize;
      const letterSpacingPx = Math.max(0, canvasStyle.letterSpacingEm * fontSize);

      ctx.save();
      ctx.globalAlpha = anim.alpha;
      ctx.translate(wordCenterX, centerY);
      ctx.scale(drawScale, drawScaleY);

      // Clip mask for mask-slide-up (vertical) and typewriter (horizontal).
      if (anim.clipReveal < 0.999) {
        const halfW = item.width / 2 + 12 * heightScale;
        const halfH = lineHeight / 2 + 12 * heightScale;
        ctx.beginPath();
        if (project.inAnim === 'typewriter' || project.outAnim === 'typewriter') {
          ctx.rect(-halfW, -halfH, halfW * 2 * anim.clipReveal, halfH * 2);
        } else {
          const revealH = halfH * 2 * anim.clipReveal;
          ctx.rect(-halfW, halfH - revealH, halfW * 2, revealH);
        }
        ctx.clip();
      }

      // Background pill/box (per-word override or style token).
      const bgColor = word.font.background ?? canvasStyle.background?.color;
      if (bgColor) {
        const extraPadX = item.padX > 0 ? 0 : 8 * heightScale;
        const padY = Math.max(4 * heightScale, fontSize * 0.14);
        const boxW = item.width + extraPadX * 2;
        const boxH = fontSize + padY * 2;
        ctx.save();
        if (canvasStyle.background?.skew) {
          ctx.transform(1, 0, Math.tan((canvasStyle.background.skew * Math.PI) / 180), 1, 0, 0);
        }
        ctx.fillStyle = bgColor;
        drawRoundedRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 6 * heightScale);
        ctx.fill();
        ctx.restore();
      }

      ctx.font = fontString(
        canvasStyle.fontWeight || 700,
        canvasStyle.fontStyle,
        fontSize,
        word.font.family,
      );
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;

      if (canvasStyle.shadow) {
        ctx.shadowColor = canvasStyle.shadow.color;
        ctx.shadowBlur = canvasStyle.shadow.blur * heightScale;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = canvasStyle.shadow.offsetY * heightScale;
      }

      const strokeColor = word.font.stroke ?? canvasStyle.stroke?.color;
      const strokeWidth =
        (canvasStyle.stroke?.width ?? (word.font.stroke ? 2 : 0)) * heightScale;
      if (strokeColor && strokeWidth > 0) {
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = strokeWidth * 2;
        drawTextWithTracking(ctx, word.text, 0, 0, letterSpacingPx, 'stroke');
      }

      ctx.fillStyle = word.isActive && word.font.fill === undefined && canvasStyle.fill === '#ffffff'
        ? '#ffd9a8'
        : resolveCanvasFill(ctx, style, word.font, 0, 0, fontSize);
      drawTextWithTracking(ctx, word.text, 0, 0, letterSpacingPx, 'fill');

      if (canvasStyle.underline) {
        ctx.shadowColor = 'transparent';
        const lineW = Math.max(1.5, fontSize * canvasStyle.underline.widthEm);
        ctx.fillStyle = canvasStyle.underline.color;
        ctx.fillRect(
          -item.width / 2,
          fontSize * 0.42,
          item.width,
          lineW,
        );
      }

      ctx.restore();
      cursorX += item.width + layout.gapX;
    }

    cursorY += lineHeight + lineGap;
  }
}
