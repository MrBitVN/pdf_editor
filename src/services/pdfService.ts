import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PageInfo } from '../types/pdf';

if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
}

export class PdfService {
  private pdfDoc: pdfjsLib.PDFDocumentProxy | null = null;

  async loadDocument(data: ArrayBuffer): Promise<{ numPages: number; pages: PageInfo[] }> {
    this.pdfDoc = null;

    // Always pass an isolated copy so the original ArrayBuffer is not detached by worker
    const bufferCopy = new Uint8Array(data.slice(0));

    const loadingTask = pdfjsLib.getDocument({
      data: bufferCopy,
    });

    this.pdfDoc = await loadingTask.promise;
    const numPages = this.pdfDoc.numPages;
    const pages: PageInfo[] = [];

    for (let i = 1; i <= numPages; i++) {
      const page = await this.pdfDoc.getPage(i);
      const viewport = page.getViewport({ scale: 1.0 });
      pages.push({
        pageNumber: i,
        width: viewport.width,
        height: viewport.height,
        originalWidth: viewport.width,
        originalHeight: viewport.height,
        rotation: viewport.rotation,
      });
    }

    return { numPages, pages };
  }

  async renderPage(
    canvas: HTMLCanvasElement,
    pageNumber: number,
    scale: number = 1.0
  ): Promise<{ width: number; height: number }> {
    if (!this.pdfDoc) {
      throw new Error('No PDF document loaded');
    }

    const page = await this.pdfDoc.getPage(pageNumber);
    // DPR for high-resolution mobile screens, capped to prevent iOS WKWebView >16MP blank canvas
    const rawDpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const baseViewport = page.getViewport({ scale });
    const maxPixels = 12_000_000;
    const basePixels = baseViewport.width * baseViewport.height;
    const safeDpr =
      basePixels * rawDpr * rawDpr > maxPixels
        ? Math.max(1, Math.sqrt(maxPixels / Math.max(1, basePixels)))
        : rawDpr;

    const viewport = page.getViewport({ scale: scale * safeDpr });

    const physWidth = Math.floor(viewport.width);
    const physHeight = Math.floor(viewport.height);
    const cssWidth = Math.floor(baseViewport.width);
    const cssHeight = Math.floor(baseViewport.height);

    canvas.width = physWidth;
    canvas.height = physHeight;
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Cannot get 2d context');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const renderContext = {
      canvasContext: ctx,
      viewport,
    };

    // @ts-ignore
    await page.render(renderContext).promise;

    return {
      width: cssWidth,
      height: cssHeight,
    };
  }

  async generateThumbnail(pageNumber: number, maxWidth: number = 160): Promise<string> {
    if (!this.pdfDoc) return '';
    try {
      const page = await this.pdfDoc.getPage(pageNumber);
      const initialViewport = page.getViewport({ scale: 1.0 });
      const thumbScale = maxWidth / initialViewport.width;
      const viewport = page.getViewport({ scale: thumbScale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);

      const ctx = canvas.getContext('2d');
      if (!ctx) return '';

      // @ts-ignore
      await page.render({ canvasContext: ctx, viewport }).promise;
      return canvas.toDataURL('image/jpeg', 0.85);
    } catch (err) {
      console.warn('Failed to generate thumbnail for page', pageNumber, err);
      return '';
    }
  }

  destroy() {
    this.pdfDoc = null;
  }
}

export const pdfService = new PdfService();
