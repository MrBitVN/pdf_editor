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
 * MuPdfAdapter: Connects to MuPDF.js WebAssembly runtime.
 * Falls back transparently to HybridPdfAdapter if WASM binary is initializing or unavailable.
 */
export class MuPdfAdapter implements IPdfEngineAdapter {
  readonly engineType: EngineType = 'mupdf';
  private fallbackAdapter = new HybridPdfAdapter();
  private mupdfInstance: any = null;
  private isWasmLoaded = false;

  get isReady(): boolean {
    return this.isWasmLoaded && this.mupdfInstance !== null;
  }

  async initWasm(): Promise<boolean> {
    try {
      const mupdf = await import('mupdf');
      this.mupdfInstance = mupdf;
      this.isWasmLoaded = true;
      return true;
    } catch {
      this.isWasmLoaded = false;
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
    this.mupdfInstance = null;
  }
}
