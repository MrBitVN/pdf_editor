export type ToolMode =
  | 'select'
  | 'hand'
  | 'text'
  | 'draw'
  | 'highlight'
  | 'shapes'
  | 'rect'
  | 'circle'
  | 'arrow'
  | 'line'
  | 'image'
  | 'signature'
  | 'mosaic'
  | 'redact'
  | 'pages';

export interface ToolSettings {
  color: string;
  fillColor: string;
  strokeWidth: number;
  fontSize: number;
  fontFamily: string;
  opacity: number;
  isBold: boolean;
  isItalic: boolean;
  isUnderline: boolean;
}

export interface PageInfo {
  pageNumber: number;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  rotation: number;
}

export interface PdfDocumentState {
  file: File | null;
  fileName: string;
  fileSize: number;
  arrayBuffer: ArrayBuffer | null;
  numPages: number;
  currentPage: number;
  scale: number;
  rotation: number;
  activeTool: ToolMode;
  toolSettings: ToolSettings;
  pages: PageInfo[];
  thumbnails: Record<number, string>;
  isLoading: boolean;
  loadingProgress: number;
  canUndo: boolean;
  canRedo: boolean;
  isSidebarOpen: boolean;
  isMobile: boolean;
}
