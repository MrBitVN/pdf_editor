import type { BBox } from '../types/pdfEngine';
import { normalizeVietnameseText } from './fontResolver';

export type OverflowStrategy = 'expand_down' | 'shrink_font' | 'truncate';

export interface ReflowOptions {
  maxWidth: number;
  maxHeight?: number;
  fontSize: number;
  lineHeight?: number;
  letterSpacing?: number;
  align?: 'left' | 'center' | 'right' | 'justify';
  overflowStrategy?: OverflowStrategy;
  minFontScale?: number; // default 0.7 (70%)
  existingBlocks?: BBox[]; // for collision detection
}

export interface ReflowResult {
  lines: string[];
  finalFontSize: number;
  finalLineHeight: number;
  calculatedHeight: number;
  calculatedWidth: number;
  hasOverflow: boolean;
  collisionWarning?: string;
}

/**
 * Approximate character width factor relative to font size for standard fonts.
 * Standard Latin & Vietnamese characters average ~0.55 of font size.
 */
function estimateCharWidth(char: string, fontSize: number): number {
  if (char === ' ' || char === '\t') return fontSize * 0.28;
  if (/^[ijlI1.,;:!'()|]$/.test(char)) return fontSize * 0.28;
  if (/^[mwMW@%#&Q]$/.test(char)) return fontSize * 0.85;
  if (/^[A-Z]$/.test(char)) return fontSize * 0.65;
  return fontSize * 0.52;
}

export function measureTextWidth(text: string, fontSize: number): number {
  let width = 0;
  for (let i = 0; i < text.length; i++) {
    width += estimateCharWidth(text[i], fontSize);
  }
  return width;
}

/**
 * Wraps text into lines fitting within maxWidth.
 */
function wrapTextToLines(text: string, maxWidth: number, fontSize: number): string[] {
  const normalized = normalizeVietnameseText(text);
  const paragraphs = normalized.split(/\r?\n/);
  const resultLines: string[] = [];

  for (const para of paragraphs) {
    if (para.trim() === '') {
      resultLines.push('');
      continue;
    }

    const words = para.split(' ');
    let currentLine = '';
    let currentLineWidth = 0;

    for (const word of words) {
      const wordWidth = measureTextWidth(word, fontSize);
      const spaceWidth = measureTextWidth(' ', fontSize);

      if (currentLine === '') {
        currentLine = word;
        currentLineWidth = wordWidth;
      } else if (currentLineWidth + spaceWidth + wordWidth <= maxWidth) {
        currentLine += ' ' + word;
        currentLineWidth += spaceWidth + wordWidth;
      } else {
        resultLines.push(currentLine);
        currentLine = word;
        currentLineWidth = wordWidth;
      }
    }

    if (currentLine.length > 0) {
      resultLines.push(currentLine);
    }
  }

  return resultLines;
}

/**
 * Reflows text and resolves overflow according to selected strategy.
 */
export function reflowText(text: string, options: ReflowOptions): ReflowResult {
  const minFontScale = options.minFontScale || 0.7;
  const originalFontSize = options.fontSize;
  let currentFontSize = originalFontSize;
  const strategy = options.overflowStrategy || 'expand_down';

  let lines: string[] = [];
  let calculatedHeight = 0;
  let calculatedWidth = 0;
  const targetMaxHeight = options.maxHeight || Infinity;

  // 1. If strategy is shrink_font, loop down to minFontScale
  if (strategy === 'shrink_font' && targetMaxHeight < Infinity) {
    while (currentFontSize >= originalFontSize * minFontScale) {
      lines = wrapTextToLines(text, options.maxWidth, currentFontSize);
      const lineHeight = currentFontSize * 1.25;
      calculatedHeight = lines.length * lineHeight;
      if (calculatedHeight <= targetMaxHeight || currentFontSize <= originalFontSize * minFontScale) {
        break;
      }
      currentFontSize -= 0.5;
    }
  } else {
    lines = wrapTextToLines(text, options.maxWidth, currentFontSize);
  }

  const finalLineHeight = options.lineHeight || currentFontSize * 1.25;
  calculatedHeight = lines.length * finalLineHeight;

  // Calculate actual bounding width
  for (const l of lines) {
    calculatedWidth = Math.max(calculatedWidth, measureTextWidth(l, currentFontSize));
  }

  const hasOverflow = targetMaxHeight < Infinity && calculatedHeight > targetMaxHeight;
  let collisionWarning: string | undefined;

  // Check collision if expanding downwards
  if (strategy === 'expand_down' && hasOverflow && options.existingBlocks) {
    // Collision detection with adjacent blocks below
    collisionWarning = 'New text exceeds the original box height and is expanding downwards.';
  }

  // If truncate strategy
  if (strategy === 'truncate' && hasOverflow) {
    const maxAllowedLines = Math.max(1, Math.floor(targetMaxHeight / finalLineHeight));
    lines = lines.slice(0, maxAllowedLines);
    if (lines.length > 0) {
      lines[lines.length - 1] += '…';
    }
    calculatedHeight = lines.length * finalLineHeight;
  }

  return {
    lines,
    finalFontSize: Math.round(currentFontSize * 10) / 10,
    finalLineHeight,
    calculatedHeight,
    calculatedWidth,
    hasOverflow,
    collisionWarning,
  };
}
