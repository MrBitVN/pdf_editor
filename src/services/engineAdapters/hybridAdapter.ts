import type {
  IPdfEngineAdapter,
  EngineType,
  TextBlock,
  PdfImageObject,
  ReplaceTextStyle,
  BBox,
  TextSpan,
} from '../../types/pdfEngine';
import { clusterSpansIntoBlocks } from './textBlockClusterer';
import { Coords, type PageDimensions } from '../coords';
import { ContentStreamCleaner } from '../contentStreamCleaner';
import { resolveFont, normalizeVietnameseText } from '../fontResolver';
import { reflowText } from '../textReflower';
import { embedAppropriateFont } from '../fontBundle';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, rgb } from 'pdf-lib';

export class HybridPdfAdapter implements IPdfEngineAdapter {
  readonly engineType: EngineType = 'hybrid';

  private pdfDoc: pdfjsLib.PDFDocumentProxy | null = null;
  private pdfLibDoc: PDFDocument | null = null;
  private originalBuffer: ArrayBuffer | null = null;
  private pageDimensions: Map<number, PageDimensions> = new Map();
  private cachedBlocks: Map<number, TextBlock[]> = new Map();
  private modifiedPages: Set<number> = new Set();

  isLoaded(): boolean {
    return this.pdfLibDoc !== null && this.pdfDoc !== null;
  }

  async openDocument(
    buffer: ArrayBuffer
  ): Promise<{ numPages: number; pages: { width: number; height: number }[] }> {
    this.originalBuffer = buffer.slice(0);
    this.cachedBlocks.clear();
    this.pageDimensions.clear();
    this.modifiedPages.clear();

    // 1. Load in pdf.js for extraction (use clone to prevent detachment, offline-safe)
    const pdfJsData = new Uint8Array(this.originalBuffer.slice(0));
    const loadingTask = pdfjsLib.getDocument({
      data: pdfJsData,
    });
    this.pdfDoc = await loadingTask.promise;

    // 2. Load in pdf-lib for content stream mutations
    const pdfLibData = new Uint8Array(this.originalBuffer.slice(0));
    this.pdfLibDoc = await PDFDocument.load(pdfLibData, {
      updateMetadata: false,
      ignoreEncryption: true,
    });

    const pagesInfo: { width: number; height: number }[] = [];
    for (let i = 1; i <= this.pdfDoc.numPages; i++) {
      const page = await this.pdfDoc.getPage(i);
      const viewport = page.getViewport({ scale: 1.0 });
      const dim: PageDimensions = {
        width: viewport.width,
        height: viewport.height,
        rotation: page.rotate || 0,
      };
      this.pageDimensions.set(i, dim);
      pagesInfo.push({ width: viewport.width, height: viewport.height });
    }

    return {
      numPages: this.pdfDoc.numPages,
      pages: pagesInfo,
    };
  }

  async getTextBlocks(pageIndex: number): Promise<TextBlock[]> {
    if (this.cachedBlocks.has(pageIndex)) {
      return this.cachedBlocks.get(pageIndex)!;
    }
    if (!this.pdfDoc) throw new Error('No PDF document loaded');

    const page = await this.pdfDoc.getPage(pageIndex);
    const viewport = page.getViewport({ scale: 1.0 });
    const textContent = await page.getTextContent({
      includeMarkedContent: false,
    });

    const spans: TextSpan[] = [];

    for (let idx = 0; idx < textContent.items.length; idx++) {
      const item = textContent.items[idx] as any;
      if (!('str' in item) || !item.str || item.str.trim() === '') continue;

      const tx = item.transform; // [scaleX, skewY, skewX, scaleY, transX, transY]
      const fontSize = Math.sqrt((tx[0] * tx[0] + tx[1] * tx[1]) || (item.height * item.height)) || item.height || 12;

      // Coordinate mapping
      const pdfX = tx[4];
      const pdfY = tx[5];
      const screenX = pdfX;
      const screenY = viewport.height - pdfY - fontSize;

      const width = item.width > 0 ? item.width : item.str.length * fontSize * 0.55;
      const height = item.height > 0 ? item.height : fontSize * 1.15;

      const fontName = item.fontName || 'sans-serif';
      const isBold = /bold|black|heavy/i.test(fontName);
      const isItalic = /italic|oblique/i.test(fontName);

      spans.push({
        id: `span-p${pageIndex}-${idx}`,
        text: normalizeVietnameseText(item.str),
        bbox: {
          x: Math.round(screenX),
          y: Math.round(screenY),
          width: Math.round(width),
          height: Math.round(height),
        },
        fontName,
        fontSize: Math.round(fontSize * 10) / 10,
        color: '#111827',
        isBold,
        isItalic,
      });
    }

    const blocks = clusterSpansIntoBlocks(spans, pageIndex);
    this.cachedBlocks.set(pageIndex, blocks);
    return blocks;
  }

  async getImages(pageIndex: number): Promise<PdfImageObject[]> {
    if (!this.pdfDoc) return [];
    const page = await this.pdfDoc.getPage(pageIndex);
    const viewport = page.getViewport({ scale: 1.0 });
    const ops = await page.getOperatorList();
    const images: PdfImageObject[] = [];

    for (let i = 0; i < ops.fnArray.length; i++) {
      if (
        ops.fnArray[i] === pdfjsLib.OPS.paintImageXObject ||
        ops.fnArray[i] === pdfjsLib.OPS.paintInlineImageXObject
      ) {
        const objId = ops.argsArray[i][0];
        images.push({
          id: `img-${objId}-${i}`,
          pageIndex,
          bbox: {
            x: 50,
            y: 50,
            width: viewport.width - 100,
            height: (viewport.width - 100) * 0.6,
          },
        });
      }
    }

    return images;
  }

  async replaceText(
    pageIndex: number,
    blockId: string,
    newText: string,
    style?: ReplaceTextStyle
  ): Promise<void> {
    if (!this.pdfLibDoc) throw new Error('No PDF document loaded for modification');

    const blocks = await this.getTextBlocks(pageIndex);
    const targetBlockIndex = blocks.findIndex((b) => b.id === blockId);
    if (targetBlockIndex === -1) {
      // Fallback: add as new text if original block wasn't found in cache
      await this.addText(
        pageIndex,
        newText,
        style?.bbox || { x: 50, y: 50, width: 300, height: 30 },
        style
      );
      return;
    }

    const block = blocks[targetBlockIndex];
    const page = this.pdfLibDoc.getPage(pageIndex - 1);
    const pageDim = this.pageDimensions.get(pageIndex) || {
      width: page.getSize().width,
      height: page.getSize().height,
      rotation: page.getRotation().angle || 0,
    };

    // 1. TRUE DELETION: Remove old text operators from the content stream
    // Target both full lines and individual span text fragments
    const oldStrings = block.lines
      .map((l) => l.text)
      .concat(block.text.split('\n'))
      .concat(block.lines.flatMap((l) => l.spans.map((s) => s.text)));

    await ContentStreamCleaner.removeTextFromPage(
      this.pdfLibDoc,
      pageIndex - 1,
      oldStrings
    );

    if (style?.bbox) {
      block.bbox = { ...style.bbox };
    }

    // 2. FONT RESOLUTION: Hierarchy & Unicode NFC
    const normalizedText = normalizeVietnameseText(newText);
    const fontResult = resolveFont(block.fontName, normalizedText);

    const font = await embedAppropriateFont(
      this.pdfLibDoc,
      fontResult.fontFamily,
      style?.isBold ?? fontResult.isBold,
      style?.isItalic ?? fontResult.isItalic,
      normalizedText
    );

    // 3. REFLOW & LINE BREAKING
    const fontSize = style?.fontSize || block.fontSize || 12;
    const reflow = reflowText(normalizedText, {
      maxWidth: block.bbox.width > 20 ? block.bbox.width : 500,
      maxHeight: block.bbox.height,
      fontSize,
      overflowStrategy: 'expand_down',
    });

    // 4. COORDINATE CONVERSION (Single source of truth via Coords)
    const startUiPoint = { x: block.bbox.x, y: block.bbox.y };
    const startPdfPoint = Coords.uiToPdf(startUiPoint, pageDim, 1.0);

    const parseColor = (colorStr?: string) => {
      if (!colorStr) return rgb(0.08, 0.1, 0.15);
      const clean = colorStr.replace('#', '').trim();
      if (clean.length === 6) {
        return rgb(
          parseInt(clean.substring(0, 2), 16) / 255,
          parseInt(clean.substring(2, 4), 16) / 255,
          parseInt(clean.substring(4, 6), 16) / 255
        );
      }
      return rgb(0.08, 0.1, 0.15);
    };

    const drawColor = parseColor(style?.color || block.color);
    let currentPdfY = startPdfPoint.y - reflow.finalFontSize;
    const lineHeight = reflow.finalLineHeight;

    for (const line of reflow.lines) {
      if (line.trim().length > 0) {
        page.drawText(line, {
          x: startPdfPoint.x,
          y: currentPdfY,
          size: reflow.finalFontSize,
          font,
          color: drawColor,
        });
      }
      currentPdfY -= lineHeight;
    }

    // Update in-memory block representation
    block.text = normalizedText;
    block.fontSize = reflow.finalFontSize;
    block.bbox.height = Math.max(block.bbox.height, reflow.calculatedHeight);
    this.modifiedPages.add(pageIndex);
  }

  async addText(
    pageIndex: number,
    text: string,
    bbox: BBox,
    style?: ReplaceTextStyle
  ): Promise<void> {
    if (!this.pdfLibDoc) throw new Error('No PDF document loaded for modification');

    const page = this.pdfLibDoc.getPage(pageIndex - 1);
    const pageDim = this.pageDimensions.get(pageIndex) || {
      width: page.getSize().width,
      height: page.getSize().height,
      rotation: page.getRotation().angle || 0,
    };

    const normalizedText = normalizeVietnameseText(text);
    const fontResult = resolveFont(style?.fontName || 'sans-serif', normalizedText);

    const font = await embedAppropriateFont(
      this.pdfLibDoc,
      fontResult.fontFamily,
      style?.isBold ?? fontResult.isBold,
      style?.isItalic ?? fontResult.isItalic,
      normalizedText
    );

    const fontSize = style?.fontSize || 14;
    const reflow = reflowText(normalizedText, {
      maxWidth: bbox.width > 20 ? bbox.width : 500,
      maxHeight: bbox.height,
      fontSize,
      overflowStrategy: 'expand_down',
    });

    const startUiPoint = { x: bbox.x, y: bbox.y };
    const startPdfPoint = Coords.uiToPdf(startUiPoint, pageDim, 1.0);

    const parseColor = (colorStr?: string) => {
      if (!colorStr) return rgb(0.08, 0.1, 0.15);
      const clean = colorStr.replace('#', '').trim();
      if (clean.length === 6) {
        return rgb(
          parseInt(clean.substring(0, 2), 16) / 255,
          parseInt(clean.substring(2, 4), 16) / 255,
          parseInt(clean.substring(4, 6), 16) / 255
        );
      }
      return rgb(0.08, 0.1, 0.15);
    };

    const drawColor = parseColor(style?.color);
    let currentPdfY = startPdfPoint.y - reflow.finalFontSize;
    const lineHeight = reflow.finalLineHeight;

    for (const line of reflow.lines) {
      if (line.trim().length > 0) {
        page.drawText(line, {
          x: startPdfPoint.x,
          y: currentPdfY,
          size: reflow.finalFontSize,
          font,
          color: drawColor,
        });
      }
      currentPdfY -= lineHeight;
    }

    const blocks = await this.getTextBlocks(pageIndex);
    blocks.push({
      id: `block-new-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      pageIndex,
      lines: [{ id: `line-${Date.now()}`, spans: [], text: normalizedText, bbox }],
      text: normalizedText,
      bbox: { ...bbox, height: Math.max(bbox.height, reflow.calculatedHeight) },
      fontName: style?.fontName || 'sans-serif',
      fontSize: reflow.finalFontSize,
      color: style?.color || '#111827',
      isBold: !!style?.isBold,
      isItalic: !!style?.isItalic,
      rotation: 0,
      lineHeight: reflow.finalLineHeight,
    });
    this.cachedBlocks.set(pageIndex, blocks);
    this.modifiedPages.add(pageIndex);
  }

  async embedAnnotationLayer(pageIndex: number, pngDataUrl: string): Promise<void> {
    if (!this.pdfLibDoc) return;
    const page = this.pdfLibDoc.getPage(pageIndex - 1);
    const { width, height } = page.getSize();
    const res = await fetch(pngDataUrl);
    const imageBytes = await res.arrayBuffer();
    const embeddedImg = await this.pdfLibDoc.embedPng(imageBytes);
    page.drawImage(embeddedImg, {
      x: 0,
      y: 0,
      width,
      height,
    });
    this.modifiedPages.add(pageIndex);
  }

  async deleteObject(pageIndex: number, objectId: string): Promise<void> {
    const blocks = await this.getTextBlocks(pageIndex);
    const targetBlock = blocks.find((b) => b.id === objectId);
    if (targetBlock && this.pdfLibDoc) {
      const oldStrings = targetBlock.lines
        .map((l) => l.text)
        .concat(targetBlock.text.split('\n'))
        .concat(targetBlock.lines.flatMap((l) => l.spans.map((s) => s.text)));

      await ContentStreamCleaner.removeTextFromPage(
        this.pdfLibDoc,
        pageIndex - 1,
        oldStrings
      );

      this.cachedBlocks.set(
        pageIndex,
        blocks.filter((b) => b.id !== objectId)
      );
      this.modifiedPages.add(pageIndex);
    }
  }

  async moveObject(
    pageIndex: number,
    objectId: string,
    deltaX: number,
    deltaY: number
  ): Promise<void> {
    const blocks = await this.getTextBlocks(pageIndex);
    const targetBlock = blocks.find((b) => b.id === objectId);
    if (!targetBlock) return;

    const currentText = targetBlock.text;
    await this.deleteObject(pageIndex, objectId);

    targetBlock.bbox.x += deltaX;
    targetBlock.bbox.y += deltaY;
    targetBlock.id = `block-${Math.random().toString(36).substring(2, 9)}`;

    blocks.push(targetBlock);
    this.cachedBlocks.set(pageIndex, blocks);
    await this.replaceText(pageIndex, targetBlock.id, currentText);
  }

  async replaceImage(
    pageIndex: number,
    _imageId: string,
    newImageDataUrl: string
  ): Promise<void> {
    if (!this.pdfLibDoc) return;
    const page = this.pdfLibDoc.getPage(pageIndex - 1);
    const imageBytes = await (await fetch(newImageDataUrl)).arrayBuffer();
    const embeddedImg = newImageDataUrl.includes('image/png')
      ? await this.pdfLibDoc.embedPng(imageBytes)
      : await this.pdfLibDoc.embedJpg(imageBytes);

    const { width } = page.getSize();
    page.drawImage(embeddedImg, {
      x: 50,
      y: 50,
      width: width - 100,
      height: (width - 100) * (embeddedImg.height / embeddedImg.width),
    });
    this.modifiedPages.add(pageIndex);
  }

  async redactArea(pageIndex: number, rect: BBox): Promise<void> {
    if (!this.pdfLibDoc) return;
    const page = this.pdfLibDoc.getPage(pageIndex - 1);
    const pageDim = this.pageDimensions.get(pageIndex) || {
      width: page.getSize().width,
      height: page.getSize().height,
      rotation: page.getRotation().angle || 0,
    };

    const pdfRect = Coords.uiRectToPdf(rect, pageDim, 1.0);

    page.drawRectangle({
      x: pdfRect.x,
      y: pdfRect.y,
      width: pdfRect.width,
      height: pdfRect.height,
      color: rgb(0, 0, 0),
      opacity: 1.0,
    });
    this.modifiedPages.add(pageIndex);
  }

  async exportPdf(): Promise<ArrayBuffer> {
    if (!this.pdfLibDoc) throw new Error('No PDF document loaded to export');
    const pdfBytes = await this.pdfLibDoc.save();
    const copy = new Uint8Array(pdfBytes.length);
    copy.set(pdfBytes);
    return copy.buffer as ArrayBuffer;
  }

  async destroy(): Promise<void> {
    if (this.pdfDoc) {
      try {
        await this.pdfDoc.cleanup();
      } catch {
        // Ignore cleanup failure
      }
      this.pdfDoc = null;
    }
    this.pdfLibDoc = null;
    this.originalBuffer = null;
    this.cachedBlocks.clear();
    this.pageDimensions.clear();
  }
}
