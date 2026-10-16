export interface BBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TextSpan {
  id: string;
  text: string;
  bbox: BBox;
  fontName: string;
  fontSize: number;
  color?: string;
  isBold?: boolean;
  isItalic?: boolean;
  rotation?: number;
}

export interface TextLine {
  id: string;
  spans: TextSpan[];
  text: string;
  bbox: BBox;
  baseline?: number;
}

export interface TextBlock {
  id: string;
  pageIndex: number; // 1-based page index
  lines: TextLine[];
  text: string;
  bbox: BBox;
  fontName: string;
  fontSize: number;
  color: string;
  isBold: boolean;
  isItalic: boolean;
  rotation: number;
  lineHeight: number;
}

export interface PdfImageObject {
  id: string;
  pageIndex: number;
  bbox: BBox;
  dataUrl?: string;
  format?: string;
  originalWidth?: number;
  originalHeight?: number;
}

export interface ReplaceTextStyle {
  fontName?: string;
  fontSize?: number;
  color?: string;
  isBold?: boolean;
  isItalic?: boolean;
  lineHeight?: number;
  align?: 'left' | 'center' | 'right';
  bbox?: BBox;
}

export type EngineType = 'mupdf' | 'pdfium' | 'hybrid';

export interface IPdfEngineAdapter {
  readonly engineType: EngineType;
  openDocument(buffer: ArrayBuffer): Promise<{ numPages: number; pages: { width: number; height: number }[] }>;
  getTextBlocks(pageIndex: number): Promise<TextBlock[]>;
  getImages(pageIndex: number): Promise<PdfImageObject[]>;
  replaceText(pageIndex: number, blockId: string, newText: string, style?: ReplaceTextStyle): Promise<void>;
  addText(pageIndex: number, text: string, bbox: BBox, style?: ReplaceTextStyle): Promise<void>;
  deleteObject(pageIndex: number, objectId: string): Promise<void>;
  moveObject(pageIndex: number, objectId: string, deltaX: number, deltaY: number): Promise<void>;
  replaceImage(pageIndex: number, imageId: string, newImageDataUrl: string): Promise<void>;
  redactArea(pageIndex: number, rect: BBox): Promise<void>;
  embedAnnotationLayer?(pageIndex: number, pngDataUrl: string): Promise<void>;
  exportPdf(): Promise<ArrayBuffer>;
  destroy(): Promise<void>;
}

// Worker message protocol
export type WorkerAction =
  | 'OPEN_DOCUMENT'
  | 'GET_TEXT_BLOCKS'
  | 'GET_IMAGES'
  | 'REPLACE_TEXT'
  | 'ADD_TEXT'
  | 'DELETE_OBJECT'
  | 'MOVE_OBJECT'
  | 'REPLACE_IMAGE'
  | 'REDACT_AREA'
  | 'EMBED_ANNOTATION_LAYER'
  | 'EXPORT_PDF'
  | 'SET_ADAPTER';

export interface WorkerRequest {
  id: string;
  action: WorkerAction;
  payload?: any;
}

export interface WorkerResponse {
  id: string;
  success: boolean;
  data?: any;
  error?: string;
}
