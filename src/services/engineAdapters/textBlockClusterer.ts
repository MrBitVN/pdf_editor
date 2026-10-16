import type { BBox, TextSpan, TextLine, TextBlock } from '../../types/pdfEngine';

/**
 * Geometric clustering algorithm to group raw PDF text spans into lines and paragraph blocks.
 */
export function clusterSpansIntoBlocks(
  spans: TextSpan[],
  pageIndex: number
): TextBlock[] {
  if (!spans || spans.length === 0) return [];

  // 1. Sort spans primarily by Y (top to bottom), then by X (left to right)
  const sortedSpans = [...spans].sort((a, b) => {
    const yDiff = a.bbox.y - b.bbox.y;
    // Allow slight vertical jitter within 40% of font size for the same line
    const yThreshold = Math.min(a.fontSize, b.fontSize) * 0.4;
    if (Math.abs(yDiff) > yThreshold) {
      return yDiff;
    }
    return a.bbox.x - b.bbox.x;
  });

  // 2. Group spans into lines
  const lines: TextLine[] = [];
  let currentLineSpans: TextSpan[] = [];
  let currentLineY = -1;
  let currentLineFontSize = 12;

  for (const span of sortedSpans) {
    if (currentLineSpans.length === 0) {
      currentLineSpans.push(span);
      currentLineY = span.bbox.y;
      currentLineFontSize = span.fontSize;
      continue;
    }

    const yDiff = Math.abs(span.bbox.y - currentLineY);
    const lineThreshold = Math.max(currentLineFontSize, span.fontSize) * 0.45;

    if (yDiff <= lineThreshold) {
      currentLineSpans.push(span);
      // Update average font size
      currentLineFontSize = (currentLineFontSize + span.fontSize) / 2;
    } else {
      // Finalize current line
      lines.push(createLineFromSpans(currentLineSpans));
      currentLineSpans = [span];
      currentLineY = span.bbox.y;
      currentLineFontSize = span.fontSize;
    }
  }

  if (currentLineSpans.length > 0) {
    lines.push(createLineFromSpans(currentLineSpans));
  }

  // 3. Cluster lines into paragraph blocks
  const blocks: TextBlock[] = [];
  let currentBlockLines: TextLine[] = [];

  for (const line of lines) {
    if (currentBlockLines.length === 0) {
      currentBlockLines.push(line);
      continue;
    }

    const prevLine = currentBlockLines[currentBlockLines.length - 1];
    const prevBottom = prevLine.bbox.y + prevLine.bbox.height;
    const currentTop = line.bbox.y;
    const verticalGap = currentTop - prevBottom;

    const avgFontSize = (prevLine.spans[0]?.fontSize || 12 + (line.spans[0]?.fontSize || 12)) / 2;
    const isSameFont =
      prevLine.spans[0]?.fontName === line.spans[0]?.fontName &&
      Math.abs((prevLine.spans[0]?.fontSize || 12) - (line.spans[0]?.fontSize || 12)) <= 2;

    // Check horizontal overlap between lines
    const overlapX =
      Math.min(prevLine.bbox.x + prevLine.bbox.width, line.bbox.x + line.bbox.width) -
      Math.max(prevLine.bbox.x, line.bbox.x);

    // Merge into same block if line spacing is normal (<= 1.6x font size) and horizontal proximity matches
    if (verticalGap >= -4 && verticalGap <= avgFontSize * 1.6 && isSameFont && overlapX > -50) {
      currentBlockLines.push(line);
    } else {
      blocks.push(createBlockFromLines(currentBlockLines, pageIndex));
      currentBlockLines = [line];
    }
  }

  if (currentBlockLines.length > 0) {
    blocks.push(createBlockFromLines(currentBlockLines, pageIndex));
  }

  return blocks;
}

function createLineFromSpans(spans: TextSpan[]): TextLine {
  // Sort spans left to right
  spans.sort((a, b) => a.bbox.x - b.bbox.x);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let lineText = '';

  for (let i = 0; i < spans.length; i++) {
    const s = spans[i];
    minX = Math.min(minX, s.bbox.x);
    minY = Math.min(minY, s.bbox.y);
    maxX = Math.max(maxX, s.bbox.x + s.bbox.width);
    maxY = Math.max(maxY, s.bbox.y + s.bbox.height);

    if (i > 0) {
      const prev = spans[i - 1];
      const gap = s.bbox.x - (prev.bbox.x + prev.bbox.width);
      // Insert space if there's an appreciable gap between spans
      if (gap > s.fontSize * 0.2 && !lineText.endsWith(' ') && !s.text.startsWith(' ')) {
        lineText += ' ';
      }
    }
    lineText += s.text;
  }

  const id = `line-${Math.random().toString(36).substring(2, 9)}`;
  const bbox: BBox = {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };

  return { id, spans, text: lineText, bbox };
}

function createBlockFromLines(lines: TextLine[], pageIndex: number): TextBlock {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const text = lines.map((l) => l.text).join('\n');

  for (const l of lines) {
    minX = Math.min(minX, l.bbox.x);
    minY = Math.min(minY, l.bbox.y);
    maxX = Math.max(maxX, l.bbox.x + l.bbox.width);
    maxY = Math.max(maxY, l.bbox.y + l.bbox.height);
  }

  const firstSpan = lines[0]?.spans[0];
  const fontSize = firstSpan?.fontSize || 14;
  const fontName = firstSpan?.fontName || 'sans-serif';
  const color = firstSpan?.color || '#000000';
  const isBold = firstSpan?.isBold || false;
  const isItalic = firstSpan?.isItalic || false;
  const rotation = firstSpan?.rotation || 0;

  const totalHeight = maxY - minY;
  const lineHeight = lines.length > 1 ? totalHeight / lines.length : fontSize * 1.2;

  const id = `block-p${pageIndex}-${Math.random().toString(36).substring(2, 9)}`;
  const bbox: BBox = {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };

  return {
    id,
    pageIndex,
    lines,
    text,
    bbox,
    fontName,
    fontSize,
    color,
    isBold,
    isItalic,
    rotation,
    lineHeight,
  };
}
