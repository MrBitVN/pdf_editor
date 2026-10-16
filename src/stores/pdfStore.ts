import { defineStore } from 'pinia';
import { markRaw } from 'vue';
import type { ToolMode, ToolSettings, PdfDocumentState, PageInfo } from '../types/pdf';

export const usePdfStore = defineStore('pdf', {
  state: (): PdfDocumentState => ({
    file: null,
    fileName: '',
    fileSize: 0,
    arrayBuffer: null,
    numPages: 0,
    currentPage: 1,
    scale: 1.0,
    rotation: 0,
    activeTool: 'select',
    toolSettings: {
      color: '#2563eb', // Royal Blue
      fillColor: 'transparent',
      strokeWidth: 3,
      fontSize: 16,
      fontFamily: 'Inter, sans-serif',
      opacity: 1,
      isBold: false,
      isItalic: false,
      isUnderline: false,
    },
    pages: [],
    thumbnails: {},
    isLoading: false,
    loadingProgress: 0,
    canUndo: false,
    canRedo: false,
    isSidebarOpen: false,
    isMobile: true, // Mobile-first by default
  }),

  getters: {
    hasDocument: (state) => state.arrayBuffer !== null && state.numPages > 0,
    scalePercent: (state) => Math.round(state.scale * 100),
    formattedFileSize: (state) => {
      if (!state.fileSize) return '0 B';
      const k = 1024;
      const sizes = ['B', 'KB', 'MB', 'GB'];
      const i = Math.floor(Math.log(state.fileSize) / Math.log(k));
      return `${(state.fileSize / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
    },
    currentPageInfo: (state): PageInfo | undefined => {
      return state.pages.find((p) => p.pageNumber === state.currentPage);
    },
  },

  actions: {
    setActiveTool(tool: ToolMode) {
      this.activeTool = tool;
    },

    updateToolSettings(settings: Partial<ToolSettings>) {
      this.toolSettings = { ...this.toolSettings, ...settings };
    },

    setScale(newScale: number) {
      const clamped = Math.min(Math.max(newScale, 0.4), 3.0);
      this.scale = Number(clamped.toFixed(2));
    },

    zoomIn() {
      this.setScale(this.scale + 0.15);
    },

    zoomOut() {
      this.setScale(this.scale - 0.15);
    },

    resetZoom() {
      this.setScale(1.0);
    },

    setCurrentPage(page: number) {
      if (page >= 1 && page <= this.numPages) {
        this.currentPage = page;
      }
    },

    setDocument(file: File, buffer: ArrayBuffer, numPages: number, pages: PageInfo[] = []) {
      this.file = file ? (markRaw(file) as any) : null;
      this.fileName = file.name;
      this.fileSize = file.size;
      this.arrayBuffer = buffer ? (markRaw(buffer) as any) : null;
      this.numPages = numPages;
      this.currentPage = 1;
      this.pages = pages;
      this.thumbnails = {};
      this.canUndo = false;
      this.canRedo = false;
    },

    resetDocument() {
      this.file = null;
      this.fileName = '';
      this.fileSize = 0;
      this.arrayBuffer = null;
      this.numPages = 0;
      this.currentPage = 1;
      this.pages = [];
      this.thumbnails = {};
      this.canUndo = false;
      this.canRedo = false;
    },

    setPages(pages: PageInfo[]) {
      this.pages = pages;
    },

    setPageThumbnail(pageNumber: number, dataUrl: string) {
      this.thumbnails[pageNumber] = dataUrl;
    },

    toggleSidebar() {
      this.isSidebarOpen = !this.isSidebarOpen;
    },

    setSidebarOpen(open: boolean) {
      this.isSidebarOpen = open;
    },

    setIsMobile(isMobile: boolean) {
      this.isMobile = isMobile;
    },

    setLoading(loading: boolean, progress: number = 0) {
      this.isLoading = loading;
      this.loadingProgress = progress;
    },

    setHistoryState(canUndo: boolean, canRedo: boolean) {
      this.canUndo = canUndo;
      this.canRedo = canRedo;
    },

    rotateCurrentPage() {
      const page = this.currentPageInfo;
      if (page) {
        page.rotation = (page.rotation + 90) % 360;
      }
    },

    deleteCurrentPage() {
      if (this.numPages <= 1) return;
      this.pages = this.pages
        .filter((p) => p.pageNumber !== this.currentPage)
        .map((p, idx) => ({ ...p, pageNumber: idx + 1 }));
      this.numPages = this.pages.length;
      if (this.currentPage > this.numPages) {
        this.currentPage = this.numPages;
      }
    },

    clearDocument() {
      this.file = null;
      this.fileName = '';
      this.fileSize = 0;
      this.arrayBuffer = null;
      this.numPages = 0;
      this.currentPage = 1;
      this.pages = [];
      this.thumbnails = {};
      this.canUndo = false;
      this.canRedo = false;
      this.isSidebarOpen = false;
    },
  },
});
