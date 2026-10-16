import type { WorkerRequest, WorkerResponse } from '../types/pdfEngine';
import { HybridPdfAdapter } from '../services/engineAdapters/hybridAdapter';
import { MuPdfAdapter } from '../services/engineAdapters/mupdfAdapter';
import { PdfiumAdapter } from '../services/engineAdapters/pdfiumAdapter';
import type { IPdfEngineAdapter } from '../types/pdfEngine';

let currentAdapter: IPdfEngineAdapter = new HybridPdfAdapter();

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const req = e.data;
  const response: WorkerResponse = {
    id: req.id,
    success: false,
  };

  try {
    switch (req.action) {
      case 'SET_ADAPTER': {
        const type = req.payload?.type;
        if (type === 'mupdf') {
          currentAdapter = new MuPdfAdapter();
        } else if (type === 'pdfium') {
          currentAdapter = new PdfiumAdapter();
        } else {
          currentAdapter = new HybridPdfAdapter();
        }
        response.success = true;
        response.data = { activeEngine: currentAdapter.engineType };
        break;
      }

      case 'OPEN_DOCUMENT': {
        const buffer = req.payload?.buffer;
        const result = await currentAdapter.openDocument(buffer);
        response.success = true;
        response.data = result;
        break;
      }

      case 'GET_TEXT_BLOCKS': {
        const pageIndex = req.payload?.pageIndex;
        const blocks = await currentAdapter.getTextBlocks(pageIndex);
        response.success = true;
        response.data = blocks;
        break;
      }

      case 'GET_IMAGES': {
        const pageIndex = req.payload?.pageIndex;
        const images = await currentAdapter.getImages(pageIndex);
        response.success = true;
        response.data = images;
        break;
      }

      case 'REPLACE_TEXT': {
        const { pageIndex, blockId, newText, style } = req.payload;
        await currentAdapter.replaceText(pageIndex, blockId, newText, style);
        response.success = true;
        break;
      }

      case 'ADD_TEXT': {
        const { pageIndex, text, bbox, style } = req.payload;
        await currentAdapter.addText(pageIndex, text, bbox, style);
        response.success = true;
        break;
      }

      case 'EMBED_ANNOTATION_LAYER': {
        const { pageIndex, pngDataUrl } = req.payload;
        if (currentAdapter.embedAnnotationLayer) {
          await currentAdapter.embedAnnotationLayer(pageIndex, pngDataUrl);
        }
        response.success = true;
        break;
      }

      case 'DELETE_OBJECT': {
        const { pageIndex, objectId } = req.payload;
        await currentAdapter.deleteObject(pageIndex, objectId);
        response.success = true;
        break;
      }

      case 'MOVE_OBJECT': {
        const { pageIndex, objectId, deltaX, deltaY } = req.payload;
        await currentAdapter.moveObject(pageIndex, objectId, deltaX, deltaY);
        response.success = true;
        break;
      }

      case 'REPLACE_IMAGE': {
        const { pageIndex, imageId, newImageDataUrl } = req.payload;
        await currentAdapter.replaceImage(pageIndex, imageId, newImageDataUrl);
        response.success = true;
        break;
      }

      case 'REDACT_AREA': {
        const { pageIndex, rect } = req.payload;
        await currentAdapter.redactArea(pageIndex, rect);
        response.success = true;
        break;
      }

      case 'EXPORT_PDF': {
        const exportedBuffer = await currentAdapter.exportPdf();
        response.success = true;
        response.data = exportedBuffer;
        // Transfer array buffer for zero-copy performance
        self.postMessage(response, [exportedBuffer] as any);
        return;
      }

      default:
        response.error = `Unknown action: ${req.action}`;
    }
  } catch (err: any) {
    response.success = false;
    response.error = err?.message || String(err);
  }

  self.postMessage(response);
};
