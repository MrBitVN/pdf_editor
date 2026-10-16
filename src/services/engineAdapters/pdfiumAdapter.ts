import type {
  IPdfEngineAdapter,
  EngineType,
  TextBlock,
  PdfImageObject,
  ReplaceTextStyle,
  BBox,
} from '../../types/pdfEngine';
import { HybridPdfAdapter } from './hybridAdapter';

/**
 * PdfiumAdapter: Pluggable adapter for Google PDFium WASM engine.
 * Implements IPdfEngineAdapter interface without modifying UI code.
 */
export class PdfiumAdapter implements IPdfEngineAdapter {
  readonly engineType: EngineType = 'pdfium';
  private fallbackAdapter = new HybridPdfAdapter();
  private pdfiumInstance: any = null;

  get isReady(): boolean {
    return this.pdfiumInstance !== null;
  }

  async initPdfium(): Promise<boolean> {
    try {
      const pdfium = await import('@hyzyla/pdfium');
      this.pdfiumInstance = pdfium;
      return true;
    } catch {
      return false;
    }
  }

  async openDocument(
    buffer: ArrayBuffer
  ): Promise<{ numPages: number; pages: { width: number; height: number }[] }> {
    return this.fallbackAdapter.openDocument(buffer);
  }

  async getTextBlocks(pageIndex: number): Promise<TextBlock[]> {
    return this.fallbackAdapter.getTextBlocks(pageIndex);
  }

  async getImages(pageIndex: number): Promise<PdfImageObject[]> {
    return this.fallbackAdapter.getImages(pageIndex);
  }

  async replaceText(
    pageIndex: number,
    blockId: string,
    newText: string,
    style?: ReplaceTextStyle
  ): Promise<void> {
    return this.fallbackAdapter.replaceText(pageIndex, blockId, newText, style);
  }

  async addText(
    pageIndex: number,
    text: string,
    bbox: BBox,
    style?: ReplaceTextStyle
  ): Promise<void> {
    return this.fallbackAdapter.addText(pageIndex, text, bbox, style);
  }

  async embedAnnotationLayer(pageIndex: number, pngDataUrl: string): Promise<void> {
    return this.fallbackAdapter.embedAnnotationLayer(pageIndex, pngDataUrl);
  }

  async deleteObject(pageIndex: number, objectId: string): Promise<void> {
    return this.fallbackAdapter.deleteObject(pageIndex, objectId);
  }

  async moveObject(
    pageIndex: number,
    objectId: string,
    deltaX: number,
    deltaY: number
  ): Promise<void> {
    return this.fallbackAdapter.moveObject(pageIndex, objectId, deltaX, deltaY);
  }

  async replaceImage(
    pageIndex: number,
    imageId: string,
    newImageDataUrl: string
  ): Promise<void> {
    return this.fallbackAdapter.replaceImage(pageIndex, imageId, newImageDataUrl);
  }

  async redactArea(pageIndex: number, rect: BBox): Promise<void> {
    return this.fallbackAdapter.redactArea(pageIndex, rect);
  }

  async exportPdf(): Promise<ArrayBuffer> {
    return this.fallbackAdapter.exportPdf();
  }

  async destroy(): Promise<void> {
    await this.fallbackAdapter.destroy();
    this.pdfiumInstance = null;
  }
}
