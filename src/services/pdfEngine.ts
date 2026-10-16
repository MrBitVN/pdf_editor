import type {
  TextBlock,
  PdfImageObject,
  ReplaceTextStyle,
  BBox,
  EngineType,
  WorkerRequest,
  WorkerResponse,
  IPdfEngineAdapter,
} from '../types/pdfEngine';
import { HybridPdfAdapter } from './engineAdapters/hybridAdapter';

export class PdfEngine implements IPdfEngineAdapter {
  private static instance: PdfEngine | null = null;
  readonly engineType: EngineType = 'hybrid';

  private worker: Worker | null = null;
  private pendingRequests = new Map<
    string,
    { resolve: (val: any) => void; reject: (err: any) => void }
  >();
  private fallbackAdapter: HybridPdfAdapter | null = null;

  private constructor() {
    this.initWorker();
  }

  public static getInstance(): PdfEngine {
    if (!PdfEngine.instance) {
      PdfEngine.instance = new PdfEngine();
    }
    return PdfEngine.instance;
  }

  private initWorker() {
    try {
      if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
        this.worker = new Worker(
          new URL('../workers/pdfEngine.worker.ts', import.meta.url),
          { type: 'module' }
        );

        this.worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
          const { id, success, data, error } = e.data;
          const pending = this.pendingRequests.get(id);
          if (pending) {
            this.pendingRequests.delete(id);
            if (success) {
              pending.resolve(data);
            } else {
              pending.reject(new Error(error || 'Worker operation failed'));
            }
          }
        };

        this.worker.onerror = (err) => {
          console.warn('PdfEngine worker error, falling back to direct adapter:', err);
          this.fallbackToDirect();
        };
      } else {
        this.fallbackToDirect();
      }
    } catch (err) {
      console.warn('Failed to start worker, using direct adapter:', err);
      this.fallbackToDirect();
    }
  }

  private fallbackToDirect() {
    if (!this.fallbackAdapter) {
      this.fallbackAdapter = new HybridPdfAdapter();
    }
    this.worker = null;
  }

  private sendRequest<T = any>(action: WorkerRequest['action'], payload?: any): Promise<T> {
    if (this.worker) {
      return new Promise<T>((resolve, reject) => {
        const id = `req-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
        this.pendingRequests.set(id, { resolve, reject });
        this.worker!.postMessage({ id, action, payload });
      });
    } else {
      // Direct adapter fallback
      if (!this.fallbackAdapter) {
        this.fallbackAdapter = new HybridPdfAdapter();
      }
      return this.executeDirectly(action, payload);
    }
  }

  private async executeDirectly(action: WorkerRequest['action'], payload?: any): Promise<any> {
    const adapter = this.fallbackAdapter!;
    switch (action) {
      case 'OPEN_DOCUMENT':
        return adapter.openDocument(payload.buffer);
      case 'GET_TEXT_BLOCKS':
        return adapter.getTextBlocks(payload.pageIndex);
      case 'GET_IMAGES':
        return adapter.getImages(payload.pageIndex);
      case 'REPLACE_TEXT':
        return adapter.replaceText(
          payload.pageIndex,
          payload.blockId,
          payload.newText,
          payload.style
        );
      case 'ADD_TEXT':
        return adapter.addText(
          payload.pageIndex,
          payload.text,
          payload.bbox,
          payload.style
        );
      case 'EMBED_ANNOTATION_LAYER':
        return adapter.embedAnnotationLayer
          ? adapter.embedAnnotationLayer(payload.pageIndex, payload.pngDataUrl)
          : Promise.resolve();
      case 'DELETE_OBJECT':
        return adapter.deleteObject(payload.pageIndex, payload.objectId);
      case 'MOVE_OBJECT':
        return adapter.moveObject(
          payload.pageIndex,
          payload.objectId,
          payload.deltaX,
          payload.deltaY
        );
      case 'REPLACE_IMAGE':
        return adapter.replaceImage(
          payload.pageIndex,
          payload.imageId,
          payload.newImageDataUrl
        );
      case 'REDACT_AREA':
        return adapter.redactArea(payload.pageIndex, payload.rect);
      case 'EXPORT_PDF':
        return adapter.exportPdf();
      default:
        throw new Error(`Unsupported direct action: ${action}`);
    }
  }

  async setAdapter(type: EngineType): Promise<void> {
    await this.sendRequest('SET_ADAPTER', { type });
  }

  async openDocument(
    buffer: ArrayBuffer
  ): Promise<{ numPages: number; pages: { width: number; height: number }[] }> {
    return this.sendRequest('OPEN_DOCUMENT', { buffer });
  }

  async getTextBlocks(pageIndex: number): Promise<TextBlock[]> {
    return this.sendRequest('GET_TEXT_BLOCKS', { pageIndex });
  }

  async getImages(pageIndex: number): Promise<PdfImageObject[]> {
    return this.sendRequest('GET_IMAGES', { pageIndex });
  }

  async replaceText(
    pageIndex: number,
    blockId: string,
    newText: string,
    style?: ReplaceTextStyle
  ): Promise<void> {
    return this.sendRequest('REPLACE_TEXT', {
      pageIndex,
      blockId,
      newText,
      style,
    });
  }

  async addText(
    pageIndex: number,
    text: string,
    bbox: BBox,
    style?: ReplaceTextStyle
  ): Promise<void> {
    return this.sendRequest('ADD_TEXT', {
      pageIndex,
      text,
      bbox,
      style,
    });
  }

  async embedAnnotationLayer(pageIndex: number, pngDataUrl: string): Promise<void> {
    return this.sendRequest('EMBED_ANNOTATION_LAYER', {
      pageIndex,
      pngDataUrl,
    });
  }

  async deleteObject(pageIndex: number, objectId: string): Promise<void> {
    return this.sendRequest('DELETE_OBJECT', { pageIndex, objectId });
  }

  async moveObject(
    pageIndex: number,
    objectId: string,
    deltaX: number,
    deltaY: number
  ): Promise<void> {
    return this.sendRequest('MOVE_OBJECT', {
      pageIndex,
      objectId,
      deltaX,
      deltaY,
    });
  }

  async replaceImage(
    pageIndex: number,
    imageId: string,
    newImageDataUrl: string
  ): Promise<void> {
    return this.sendRequest('REPLACE_IMAGE', {
      pageIndex,
      imageId,
      newImageDataUrl,
    });
  }

  async redactArea(pageIndex: number, rect: BBox): Promise<void> {
    return this.sendRequest('REDACT_AREA', { pageIndex, rect });
  }

  async exportPdf(): Promise<ArrayBuffer> {
    return this.sendRequest('EXPORT_PDF');
  }

  async destroy(): Promise<void> {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    if (this.fallbackAdapter) {
      await this.fallbackAdapter.destroy();
      this.fallbackAdapter = null;
    }
    this.pendingRequests.clear();
  }
}

export const pdfEngine = PdfEngine.getInstance();
