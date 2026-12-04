<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted, nextTick } from 'vue';
import { usePdfStore } from '../stores/pdfStore';
import { pdfService } from '../services/pdfService';
import { pdfEngine } from '../services/pdfEngine';
import { sharePdfFile } from '../services/nativeService';
import {
  Canvas,
  Textbox,
  Rect,
  Circle,
  Line,
  Triangle,
  Group,
  FabricImage,
  PencilBrush,
} from 'fabric';
import type { ReplaceTextStyle, BBox } from '../types/pdfEngine';
import {
  UploadCloud,
  ShieldCheck,
  FileText,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Sparkles,
  Edit3,
  Copy,
  Trash2,
  AlertCircle,
  X,
  Check,
  Bold,
  Italic,
} from 'lucide-vue-next';

const emit = defineEmits<{
  (e: 'open-signature'): void;
}>();

const pdfStore = usePdfStore();
const fileInput = ref<HTMLInputElement | null>(null);
const pdfCanvasRef = ref<HTMLCanvasElement | null>(null);
const annotationCanvasRef = ref<HTMLCanvasElement | null>(null);
const viewportContainerRef = ref<HTMLDivElement | null>(null);

let fabricCanvas: Canvas | null = null;

// Error toast state
const errorMessage = ref<string | null>(null);
let errorTimer: ReturnType<typeof setTimeout> | null = null;

const showError = (msg: string) => {
  errorMessage.value = msg;
  if (errorTimer) clearTimeout(errorTimer);
  errorTimer = setTimeout(() => {
    errorMessage.value = null;
  }, 5000);
};

const clearError = () => {
  if (errorTimer) clearTimeout(errorTimer);
  errorMessage.value = null;
};

// Google Docs-style Inline Text Editor state
const isInlineEditing = ref(false);
const inlineEditorText = ref('');
const docsEditorInputRef = ref<HTMLTextAreaElement | null>(null);
const inlineColors = ['#111827', '#2563eb', '#ef4444', '#10b981', '#7c3aed'];

const openInlineEditor = (tb: any) => {
  if (!tb || tb.type !== 'textbox') return;
  if (tb.isEditing) {
    tb.exitEditing?.();
  }
  selectedObject.value = tb;
  inlineEditorText.value = tb.text || '';
  isInlineEditing.value = true;
  floatingMenuPos.value.visible = false;
  pdfStore.setActiveTool('text');
  pdfStore.updateToolSettings({
    fontSize: Math.round((tb.fontSize || 14) / pdfStore.scale),
    color: (tb.fill as string) || '#111827',
    isBold: tb.fontWeight === 'bold',
    isItalic: tb.fontStyle === 'italic',
  });
  nextTick(() => {
    docsEditorInputRef.value?.focus();
  });
};

const syncInlineEditorToCanvas = () => {
  if (!selectedObject.value || !fabricCanvas) return;
  const tb = selectedObject.value;
  tb.set('text', inlineEditorText.value);
  if (tb.__pdfData) tb.__pdfData.isModified = true;
  fabricCanvas.renderAll();
  pdfStore.setHistoryState(true, false);
};

const finishInlineEditor = () => {
  if (!isInlineEditing.value) return;
  syncInlineEditorToCanvas();
  isInlineEditing.value = false;
  docsEditorInputRef.value?.blur();
  pdfStore.setActiveTool('select');
  if (selectedObject.value) {
    updateFloatingMenu(selectedObject.value);
  }
};

const adjustInlineFontSize = (delta: number) => {
  const nextSize = Math.min(Math.max(pdfStore.toolSettings.fontSize + delta, 8), 72);
  pdfStore.updateToolSettings({ fontSize: nextSize });
};

const toggleInlineBold = () => {
  pdfStore.updateToolSettings({ isBold: !pdfStore.toolSettings.isBold });
};

const toggleInlineItalic = () => {
  pdfStore.updateToolSettings({ isItalic: !pdfStore.toolSettings.isItalic });
};

const setInlineColor = (color: string) => {
  pdfStore.updateToolSettings({ color });
};

// Store fabric objects, scale, and deleted IDs per page
const pageFabricObjects = new Map<number, any[]>();
const pageSavedScale = new Map<number, number>();
const pageDeletedObjects = new Map<number, string[]>();
const pageInitializedSet = new Set<number>();
let activeRenderId = 0;

// Selected object & floating Canva menu
const selectedObject = ref<any>(null);
const floatingMenuPos = ref({
  left: 0,
  top: 0,
  visible: false,
  isText: false,
});

const triggerBrowse = () => {
  fileInput.value?.click();
};

const loadPdfBuffer = async (file: File, buffer: ArrayBuffer) => {
  pdfStore.setLoading(true);
  clearError();
  isInlineEditing.value = false;
  try {
    // 1. Load document with pdf.js
    const { numPages, pages } = await pdfService.loadDocument(buffer.slice(0));

    pageFabricObjects.clear();
    pageSavedScale.clear();
    pageDeletedObjects.clear();
    pageInitializedSet.clear();

    pdfStore.setActiveTool('select');
    pdfStore.setDocument(file, buffer.slice(0), numPages, pages);

    // 2. Initialize editing/export engine reliably
    try {
      await pdfEngine.openDocument(buffer.slice(0));
    } catch (err) {
      console.warn('PDF engine initialization note:', err);
    }

    await nextTick();
    const prevScale = pdfStore.scale;
    fitToWidth();
    if (pdfStore.scale === prevScale) {
      await renderCurrentPage();
    }
  } catch (err: any) {
    console.error('Failed to open PDF document:', err);
    showError(`Failed to open PDF document: ${err.message || 'Invalid or corrupted file.'}`);
  } finally {
    pdfStore.setLoading(false);
  }
};

const handleFileInput = async (e: Event) => {
  const target = e.target as HTMLInputElement;
  if (target.files && target.files[0]) {
    const file = target.files[0];
    try {
      const buffer = await file.arrayBuffer();
      await loadPdfBuffer(file, buffer);
    } catch (err: any) {
      showError(`Could not read file: ${err.message || 'File read error.'}`);
    }
  }
  target.value = '';
};

const configureObjectControls = (obj: any) => {
  obj.set({
    cornerColor: '#6366f1',
    cornerStrokeColor: '#ffffff',
    borderColor: '#6366f1',
    cornerStyle: 'circle',
    cornerSize: 13,
    touchCornerSize: 44,
    transparentCorners: false,
    borderScaleFactor: 2,
    padding: 4,
  });

  if (obj.type === 'textbox') {
    obj.setControlsVisibility({
      mt: false,
      mb: false,
      ml: true,
      mr: true,
      tl: true,
      tr: true,
      bl: true,
      br: true,
      mtr: true,
    });
  }
};

const updateFloatingMenu = (target?: any) => {
  if (!target || !fabricCanvas) {
    floatingMenuPos.value.visible = false;
    selectedObject.value = null;
    return;
  }
  selectedObject.value = target;

  const canvasW = fabricCanvas.getWidth();
  const canvasH = fabricCanvas.getHeight();
  const bound = target.getBoundingRect();
  const rawLeft = bound.left + bound.width / 2;
  const clampedLeft = Math.max(85, Math.min(rawLeft, Math.max(85, canvasW - 85)));

  let top = bound.top - 50;
  if (top < 10) {
    top = Math.min(bound.top + bound.height + 12, Math.max(12, canvasH - 50));
  }

  floatingMenuPos.value = {
    left: clampedLeft,
    top,
    visible: true,
    isText: target.type === 'textbox',
  };

  if (target.type === 'textbox') {
    pdfStore.setActiveTool('text');
    pdfStore.updateToolSettings({
      fontSize: Math.round(((target.fontSize || 14) * (target.scaleY || 1)) / pdfStore.scale),
      color: target.fill || '#111827',
      isBold: target.fontWeight === 'bold',
      isItalic: target.fontStyle === 'italic',
    });
  }
};

const initFabricCanvas = () => {
  if (!annotationCanvasRef.value) return;

  if (fabricCanvas) {
    fabricCanvas.dispose();
    fabricCanvas = null;
  }

  fabricCanvas = new Canvas(annotationCanvasRef.value, {
    selection: true,
    preserveObjectStacking: true,
    stopContextMenu: true,
    fireRightClick: true,
  });

  let lastTapTime = 0;

  fabricCanvas.on('mouse:down', (opt) => {
    const now = Date.now();
    const target = opt.target as any;
    if (now - lastTapTime < 340 && target && target.type === 'textbox') {
      openInlineEditor(target);
    }
    lastTapTime = now;
  });

  fabricCanvas.on('selection:created', (e) => {
    const target = e.selected?.[0];
    updateFloatingMenu(target);
  });

  fabricCanvas.on('selection:updated', (e) => {
    const target = e.selected?.[0];
    updateFloatingMenu(target);
  });

  fabricCanvas.on('selection:cleared', () => {
    floatingMenuPos.value.visible = false;
    selectedObject.value = null;
  });

  fabricCanvas.on('object:moving', (e) => {
    updateFloatingMenu(e.target);
  });

  fabricCanvas.on('object:scaling', (e) => {
    updateFloatingMenu(e.target);
  });

  fabricCanvas.on('object:rotating', (e) => {
    updateFloatingMenu(e.target);
  });

  fabricCanvas.on('object:modified', (e) => {
    const target = e.target as any;
    if (target?.__pdfData) {
      target.__pdfData.isModified = true;
    }
    saveCurrentPageFabricState();
    updateFloatingMenu(target);
    pdfStore.setHistoryState(true, false);
  });

  fabricCanvas.on('path:created', (e: any) => {
    if (e.path) {
      configureObjectControls(e.path);
      saveCurrentPageFabricState();
      pdfStore.setHistoryState(true, false);
    }
  });

  fabricCanvas.on('text:editing:entered', (e: any) => {
    const target = e.target as any;
    if (target && target.type === 'textbox') {
      target.exitEditing?.();
      openInlineEditor(target);
    }
  });

  fabricCanvas.on('text:changed', (e) => {
    const target = e.target as any;
    if (target?.__pdfData) {
      target.__pdfData.isModified = true;
    }
    saveCurrentPageFabricState();
    pdfStore.setHistoryState(true, false);
  });

  updateDrawingMode();
};

const saveCurrentPageFabricState = () => {
  if (!fabricCanvas) return;
  const objects = fabricCanvas.getObjects();
  pageFabricObjects.set(pdfStore.currentPage, [...objects]);
  pageSavedScale.set(pdfStore.currentPage, pdfStore.scale);
};

// Render current PDF page
const renderCurrentPage = async () => {
  if (!pdfCanvasRef.value || !pdfStore.hasDocument) return;

  const renderId = ++activeRenderId;

  try {
    pdfStore.setLoading(true);

    if (fabricCanvas && pageInitializedSet.has(pdfStore.currentPage)) {
      saveCurrentPageFabricState();
    }
    if (fabricCanvas) {
      fabricCanvas.clear();
      floatingMenuPos.value.visible = false;
      selectedObject.value = null;
    }

    const canvas = pdfCanvasRef.value;
    // 1. Render PDF base layer with pdf.js
    const { width, height } = await pdfService.renderPage(
      canvas,
      pdfStore.currentPage,
      pdfStore.scale
    );

    if (renderId !== activeRenderId) return;

    // 2. Sync annotation overlay
    if (!fabricCanvas) {
      initFabricCanvas();
    }

    if (fabricCanvas) {
      fabricCanvas.setDimensions({ width, height });

      const currentPage = pdfStore.currentPage;
      const newScale = pdfStore.scale;
      const isAlreadyInit = pageInitializedSet.has(currentPage);

      if (isAlreadyInit && pageFabricObjects.has(currentPage)) {
        const savedObjs = pageFabricObjects.get(currentPage) || [];
        const oldScale = pageSavedScale.get(currentPage) || newScale;
        const ratio = oldScale > 0 ? newScale / oldScale : 1;

        for (const obj of savedObjs) {
          if (Math.abs(ratio - 1) > 0.001) {
            obj.set({
              left: (obj.left || 0) * ratio,
              top: (obj.top || 0) * ratio,
              scaleX: (obj.scaleX || 1) * ratio,
              scaleY: (obj.scaleY || 1) * ratio,
            });
            obj.setCoords();
          }
          fabricCanvas.add(obj);
        }
        pageSavedScale.set(currentPage, newScale);
      } else {
        // Extract text blocks for direct editing, but NEVER fail page viewing if extraction errors
        try {
          if (!pdfEngine.isLoaded() && pdfStore.arrayBuffer) {
            await pdfEngine.openDocument(pdfStore.arrayBuffer.slice(0));
          }
          if (renderId !== activeRenderId) return;

          const blocks = await pdfEngine.getTextBlocks(currentPage);
          if (renderId !== activeRenderId) return;

          for (const block of blocks) {
            const tb = new Textbox(block.text, {
              left: Math.round(block.bbox.x * newScale),
              top: Math.round(block.bbox.y * newScale),
              width: Math.max(Math.round(block.bbox.width * newScale), 40),
              fontSize: Math.max(Math.round(block.fontSize * newScale), 10),
              fontFamily: block.fontName?.toLowerCase().includes('serif')
                ? 'Georgia, serif'
                : 'Inter, Roboto, sans-serif',
              fontWeight: block.isBold ? 'bold' : 'normal',
              fontStyle: block.isItalic ? 'italic' : 'normal',
              fill: block.color || '#111827',
              backgroundColor: '#ffffff',
              editable: true,
              splitByGrapheme: false,
            });

            configureObjectControls(tb);

            (tb as any).__pdfData = {
              id: block.id,
              pageIndex: currentPage,
              isOriginal: true,
              originalBBox: { ...block.bbox },
              isModified: false,
            };

            fabricCanvas.add(tb);
          }

          pageInitializedSet.add(currentPage);
          saveCurrentPageFabricState();
        } catch (engineErr) {
          console.warn('Text block extraction warning:', engineErr);
        }
      }

      fabricCanvas.renderAll();
    }
  } catch (err: any) {
    if (renderId !== activeRenderId) return;
    console.error('Failed to render PDF page:', err);
    showError(`Error rendering page: ${err.message || 'Page render error.'}`);
  } finally {
    if (renderId === activeRenderId) {
      pdfStore.setLoading(false);
    }
  }
};

const updateDrawingMode = () => {
  if (!fabricCanvas) return;
  const tool = pdfStore.activeTool;

  if (tool === 'draw') {
    fabricCanvas.isDrawingMode = true;
    const brush = new PencilBrush(fabricCanvas);
    brush.color = pdfStore.toolSettings.color;
    brush.width = pdfStore.toolSettings.strokeWidth * 1.5;
    fabricCanvas.freeDrawingBrush = brush;
    fabricCanvas.discardActiveObject();
  } else if (tool === 'highlight') {
    fabricCanvas.isDrawingMode = true;
    const brush = new PencilBrush(fabricCanvas);
    brush.color = 'rgba(250, 204, 21, 0.38)';
    brush.width = 22;
    fabricCanvas.freeDrawingBrush = brush;
    fabricCanvas.discardActiveObject();
  } else {
    fabricCanvas.isDrawingMode = false;
  }
  fabricCanvas.renderAll();
};

// Watch tool selection
watch(() => pdfStore.activeTool, () => {
  updateDrawingMode();
});

// Watch tool settings changes (color, font size, bold, italic)
watch(
  () => [
    pdfStore.toolSettings.color,
    pdfStore.toolSettings.fontSize,
    pdfStore.toolSettings.isBold,
    pdfStore.toolSettings.isItalic,
    pdfStore.toolSettings.strokeWidth,
    pdfStore.toolSettings.opacity,
  ],
  () => {
    if (!fabricCanvas) return;
    if (pdfStore.activeTool === 'draw' || pdfStore.activeTool === 'highlight') {
      updateDrawingMode();
    }

    if (selectedObject.value) {
      const obj = selectedObject.value;
      if (obj.type === 'textbox') {
        obj.set({
          fill: pdfStore.toolSettings.color,
          fontSize: pdfStore.toolSettings.fontSize * pdfStore.scale,
          fontWeight: pdfStore.toolSettings.isBold ? 'bold' : 'normal',
          fontStyle: pdfStore.toolSettings.isItalic ? 'italic' : 'normal',
          opacity: pdfStore.toolSettings.opacity,
        });
        if (obj.__pdfData) obj.__pdfData.isModified = true;
      } else if (obj.type === 'rect' || obj.type === 'circle') {
        obj.set({
          stroke: pdfStore.toolSettings.color,
          strokeWidth: pdfStore.toolSettings.strokeWidth * 1.5,
          opacity: pdfStore.toolSettings.opacity,
        });
      }
      fabricCanvas.renderAll();
      pdfStore.setHistoryState(true, false);
    }
  }
);

// Watch for page or zoom change
watch(
  [() => pdfStore.currentPage, () => pdfStore.scale],
  () => {
    nextTick(() => {
      renderCurrentPage();
    });
  }
);

onMounted(() => {
  if (pdfStore.hasDocument) {
    renderCurrentPage();
  }
});

onUnmounted(() => {
  if (fabricCanvas) {
    fabricCanvas.dispose();
    fabricCanvas = null;
  }
});

// Fit page to mobile screen width automatically
const fitToWidth = () => {
  if (!viewportContainerRef.value || !pdfStore.currentPageInfo) return;
  const containerWidth = viewportContainerRef.value.clientWidth - 32;
  const pageWidth = pdfStore.currentPageInfo.originalWidth || 595;
  const newScale = containerWidth / pageWidth;
  pdfStore.setScale(newScale);
};

// Canva Floating Menu Actions
const handleEditSelectedText = () => {
  if (selectedObject.value && selectedObject.value.type === 'textbox') {
    openInlineEditor(selectedObject.value);
  }
};

const handleDuplicateSelected = () => {
  if (!selectedObject.value || !fabricCanvas) return;
  selectedObject.value.clone().then((cloned: any) => {
    cloned.set({
      left: (cloned.left || 0) + 20,
      top: (cloned.top || 0) + 20,
      evented: true,
    });
    configureObjectControls(cloned);
    if (cloned.__pdfData) {
      cloned.__pdfData = {
        ...cloned.__pdfData,
        isOriginal: false,
        id: `clone-${Date.now()}`,
        isModified: true,
      };
    }
    fabricCanvas!.add(cloned);
    fabricCanvas!.bringObjectToFront(cloned);
    fabricCanvas!.setActiveObject(cloned);
    fabricCanvas!.renderAll();
    saveCurrentPageFabricState();
    updateFloatingMenu(cloned);
    pdfStore.setHistoryState(true, false);
  });
};

const handleDeleteSelected = () => {
  if (!selectedObject.value || !fabricCanvas) return;
  const target = selectedObject.value;
  if (target.__pdfData?.isOriginal) {
    const page = pdfStore.currentPage;
    const deleted = pageDeletedObjects.get(page) || [];
    deleted.push(target.__pdfData.id);
    pageDeletedObjects.set(page, deleted);
  }
  fabricCanvas.remove(target);
  fabricCanvas.discardActiveObject();
  fabricCanvas.renderAll();
  saveCurrentPageFabricState();
  floatingMenuPos.value.visible = false;
  selectedObject.value = null;
  pdfStore.setHistoryState(true, false);
};

// Add new Textbox (Google Docs / Canva Style)
const addNewTextbox = () => {
  if (!fabricCanvas) return;
  const scale = pdfStore.scale;
  const canvasWidth = fabricCanvas.getWidth() || 320;
  const canvasHeight = fabricCanvas.getHeight() || 480;

  const width = Math.min(240 * scale, canvasWidth * 0.75);
  const left = Math.max(16, (canvasWidth - width) / 2);
  const top = Math.max(40, canvasHeight * 0.3);

  const tb = new Textbox('Type text here...', {
    left,
    top,
    width,
    fontSize: Math.max(Math.round(18 * scale), 14),
    fontFamily: 'Inter, Roboto, sans-serif',
    fontWeight: pdfStore.toolSettings.isBold ? 'bold' : 'normal',
    fontStyle: pdfStore.toolSettings.isItalic ? 'italic' : 'normal',
    fill: pdfStore.toolSettings.color || '#2563eb',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    editable: true,
    splitByGrapheme: false,
  });

  configureObjectControls(tb);

  (tb as any).__pdfData = {
    id: `tb-new-${Date.now()}`,
    pageIndex: pdfStore.currentPage,
    isOriginal: false,
    isModified: true,
  };

  fabricCanvas.add(tb);
  fabricCanvas.bringObjectToFront(tb);
  fabricCanvas.setActiveObject(tb);
  fabricCanvas.renderAll();
  saveCurrentPageFabricState();
  pdfStore.setHistoryState(true, false);
  openInlineEditor(tb);
};

// Insert Shape (Rect, Circle, Arrow, Line, Mosaic)
const insertShape = (shapeType: 'rect' | 'circle' | 'arrow' | 'line' | 'mosaic') => {
  if (!fabricCanvas) return;
  const scale = pdfStore.scale;
  const canvasWidth = fabricCanvas.getWidth() || 320;
  const canvasHeight = fabricCanvas.getHeight() || 480;
  const size = Math.min(130 * scale, canvasWidth * 0.45);
  const centerX = canvasWidth / 2;
  const centerY = canvasHeight * 0.4;
  const strokeColor = pdfStore.toolSettings.color || '#2563eb';
  const strokeW = Math.max(2, pdfStore.toolSettings.strokeWidth * 1.5);

  let shape: any;
  if (shapeType === 'rect') {
    shape = new Rect({
      left: centerX - size / 2,
      top: centerY - (size * 0.75) / 2,
      width: size,
      height: size * 0.75,
      fill: 'transparent',
      stroke: strokeColor,
      strokeWidth: strokeW,
    });
  } else if (shapeType === 'circle') {
    shape = new Circle({
      left: centerX - size / 2,
      top: centerY - size / 2,
      radius: size / 2,
      fill: 'transparent',
      stroke: strokeColor,
      strokeWidth: strokeW,
    });
  } else if (shapeType === 'line') {
    shape = new Line([0, 0, size, 0], {
      left: centerX - size / 2,
      top: centerY,
      stroke: strokeColor,
      strokeWidth: strokeW,
    });
  } else if (shapeType === 'arrow') {
    const line = new Line([0, 0, size, 0], {
      stroke: strokeColor,
      strokeWidth: strokeW,
      originY: 'center',
    });
    const head = new Triangle({
      width: 16,
      height: 16,
      fill: strokeColor,
      left: size,
      top: 0,
      angle: 90,
      originX: 'center',
      originY: 'center',
    });
    shape = new Group([line, head], {
      left: centerX - size / 2,
      top: centerY - 8,
    });
  } else {
    // Mosaic / Redact privacy box
    shape = new Rect({
      left: centerX - size / 2,
      top: centerY - 24,
      width: size,
      height: 48,
      fill: '#111827',
      stroke: '#374151',
      strokeWidth: 1,
    });
  }

  configureObjectControls(shape);
  fabricCanvas.add(shape);
  fabricCanvas.bringObjectToFront(shape);
  fabricCanvas.setActiveObject(shape);
  pdfStore.setActiveTool('select');
  fabricCanvas.renderAll();
  saveCurrentPageFabricState();
  updateFloatingMenu(shape);
  pdfStore.setHistoryState(true, false);
};

// Insert Signature
const insertSignatureImage = async (dataUrl: string) => {
  if (!fabricCanvas) return;
  try {
    const img = await FabricImage.fromURL(dataUrl);
    const canvasWidth = fabricCanvas.getWidth() || 320;
    const canvasHeight = fabricCanvas.getHeight() || 480;
    const targetWidth = Math.min(200, canvasWidth * 0.55);
    const scale = targetWidth / (img.width || 200);
    img.scale(scale);
    img.set({
      left: Math.max(16, (canvasWidth - targetWidth) / 2),
      top: Math.max(32, (canvasHeight - (img.height || 100) * scale) * 0.4),
    });
    configureObjectControls(img);
    fabricCanvas.add(img);
    fabricCanvas.bringObjectToFront(img);
    fabricCanvas.setActiveObject(img);
    pdfStore.setActiveTool('select');
    fabricCanvas.renderAll();
    saveCurrentPageFabricState();
    updateFloatingMenu(img);
    pdfStore.setHistoryState(true, false);
  } catch (err: any) {
    console.error('Error inserting signature image:', err);
    showError('Could not insert signature image.');
  }
};

// Insert Image
const insertImage = async (dataUrl: string) => {
  if (!fabricCanvas) return;
  try {
    const img = await FabricImage.fromURL(dataUrl);
    const canvasWidth = fabricCanvas.getWidth() || 320;
    const canvasHeight = fabricCanvas.getHeight() || 480;
    const targetWidth = Math.min(240, canvasWidth * 0.65);
    const scale = targetWidth / (img.width || 240);
    img.scale(scale);
    const displayHeight = (img.height || 180) * scale;
    img.set({
      left: Math.max(16, (canvasWidth - targetWidth) / 2),
      top: Math.max(32, Math.min(canvasHeight * 0.35, (canvasHeight - displayHeight) / 2)),
    });
    configureObjectControls(img);
    fabricCanvas.add(img);
    fabricCanvas.bringObjectToFront(img);
    fabricCanvas.setActiveObject(img);
    pdfStore.setActiveTool('select');
    fabricCanvas.renderAll();
    saveCurrentPageFabricState();
    updateFloatingMenu(img);
    pdfStore.setHistoryState(true, false);
  } catch (err: any) {
    console.error('Error inserting image:', err);
    showError('Could not insert image.');
  }
};

// Undo
const undo = () => {
  if (!fabricCanvas) return;
  const objects = fabricCanvas.getObjects();
  if (objects.length > 0) {
    const last = objects[objects.length - 1] as any;
    if (last.__pdfData?.isOriginal) {
      const page = pdfStore.currentPage;
      const deleted = pageDeletedObjects.get(page) || [];
      deleted.push(last.__pdfData.id);
      pageDeletedObjects.set(page, deleted);
    }
    if (selectedObject.value === last) {
      floatingMenuPos.value.visible = false;
      selectedObject.value = null;
      fabricCanvas.discardActiveObject();
    }
    fabricCanvas.remove(last);
    fabricCanvas.renderAll();
    saveCurrentPageFabricState();
  }
};

// Master Export Pipeline
const exportDocument = async () => {
  if (!pdfStore.hasDocument || !pdfStore.arrayBuffer) return;

  try {
    pdfStore.setLoading(true);
    clearError();
    finishInlineEditor();

    if (!pdfEngine.isLoaded()) {
      await pdfEngine.openDocument(pdfStore.arrayBuffer.slice(0));
    }

    if (fabricCanvas) {
      fabricCanvas.discardActiveObject();
      fabricCanvas.renderAll();
      saveCurrentPageFabricState();
    }

    const scale = pdfStore.scale;

    for (const [pageNumber, objects] of pageFabricObjects.entries()) {
      const pageIndex = pageNumber;
      let hasVisualAnnotations = false;

      for (const obj of objects) {
        const data = obj.__pdfData;
        if (obj.type === 'textbox') {
          const tb = obj as Textbox;
          const currentBBox: BBox = {
            x: Math.round(tb.left / scale),
            y: Math.round(tb.top / scale),
            width: Math.round(tb.getScaledWidth() / scale),
            height: Math.round(tb.getScaledHeight() / scale),
          };

          const style: ReplaceTextStyle = {
            fontSize: Math.round(((tb.fontSize * tb.scaleY) / scale) * 10) / 10,
            color: tb.fill as string,
            isBold: tb.fontWeight === 'bold',
            isItalic: tb.fontStyle === 'italic',
            bbox: currentBBox,
          };

          if (data?.isOriginal) {
            const hasMoved =
              Math.abs(tb.left - data.originalBBox.x * scale) > 2 ||
              Math.abs(tb.top - data.originalBBox.y * scale) > 2;
            if (data.isModified || hasMoved) {
              await pdfEngine.replaceText(pageIndex, data.id, tb.text || '', style);
            }
          } else {
            await pdfEngine.addText(pageIndex, tb.text || '', currentBBox, style);
          }
        } else {
          hasVisualAnnotations = true;
        }
      }

      const deletedIds = pageDeletedObjects.get(pageIndex) || [];
      for (const id of deletedIds) {
        await pdfEngine.deleteObject(pageIndex, id);
      }

      if (hasVisualAnnotations && pageNumber === pdfStore.currentPage && fabricCanvas) {
        const textboxes = fabricCanvas.getObjects().filter((o: any) => o.type === 'textbox');
        textboxes.forEach((t: any) => (t.visible = false));
        fabricCanvas.renderAll();

        const pngDataUrl = fabricCanvas.toDataURL({
          format: 'png',
          multiplier: 1 / scale,
        });

        textboxes.forEach((t: any) => (t.visible = true));
        fabricCanvas.renderAll();

        if (pngDataUrl && pngDataUrl.length > 50 && pdfEngine.embedAnnotationLayer) {
          await pdfEngine.embedAnnotationLayer(pageIndex, pngDataUrl);
        }
      }
    }

    const exportedBuffer = await pdfEngine.exportPdf();
    pdfStore.arrayBuffer = exportedBuffer;

    await sharePdfFile(
      new Uint8Array(exportedBuffer),
      pdfStore.fileName || 'edited_document.pdf',
      'PDF Easy Editor'
    );
  } catch (err: any) {
    console.error('Failed to export PDF:', err);
    showError(`Error exporting PDF: ${err.message || 'Export error.'}`);
  } finally {
    pdfStore.setLoading(false);
  }
};

defineExpose({
  insertSignatureImage,
  insertImage,
  insertShape,
  addNewTextbox,
  fitToWidth,
  renderCurrentPage,
  exportDocument,
  undo,
  loadPdfBuffer,
});

// Load clean sample PDF
const loadSamplePdf = async () => {
  try {
    pdfStore.setLoading(true);
    clearError();
    const { PDFDocument, rgb, StandardFonts } = await import('pdf-lib');
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

    // Page 1
    const page1 = doc.addPage([595, 842]);
    page1.drawText('PDF Editor - Mobile Studio', {
      x: 50,
      y: 770,
      size: 24,
      font: fontBold,
      color: rgb(0.15, 0.38, 0.92),
    });
    page1.drawText('Mobile-First PDF Reader & Annotator', {
      x: 50,
      y: 740,
      size: 14,
      font,
      color: rgb(0.3, 0.3, 0.3),
    });
    page1.drawText('Welcome! Tap any text to select, move, or resize directly like Canva.', {
      x: 50,
      y: 690,
      size: 12,
      font,
      color: rgb(0.2, 0.2, 0.2),
    });
    page1.drawText('Features available: text editing, freehand draw, highlighter, shapes,', {
      x: 50,
      y: 660,
      size: 11,
      font,
      color: rgb(0.4, 0.4, 0.4),
    });
    page1.drawText('digital signatures, and clean content stream deletion on export.', {
      x: 50,
      y: 640,
      size: 11,
      font,
      color: rgb(0.4, 0.4, 0.4),
    });

    // Page 2
    const page2 = doc.addPage([595, 842]);
    page2.drawText('Page 2: Gestures & Fast Tools', {
      x: 50,
      y: 770,
      size: 20,
      font: fontBold,
      color: rgb(0.1, 0.1, 0.1),
    });
    page2.drawText('1. Tap any text block once to select. Double-tap to edit.', {
      x: 50,
      y: 720,
      size: 12,
      font,
      color: rgb(0.2, 0.2, 0.2),
    });
    page2.drawText('2. Drag middle-side handles to reflow text lines naturally.', {
      x: 50,
      y: 690,
      size: 12,
      font,
      color: rgb(0.2, 0.2, 0.2),
    });
    page2.drawText('3. Tap Export to save and write modifications cleanly to PDF.', {
      x: 50,
      y: 660,
      size: 12,
      font,
      color: rgb(0.2, 0.2, 0.2),
    });

    const pdfBytes = await doc.save();
    const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
    const file = new File([blob], 'sample_document.pdf', { type: 'application/pdf' });
    const buffer = await file.arrayBuffer();

    await loadPdfBuffer(file, buffer);
  } catch (err: any) {
    console.error('Failed to load sample document:', err);
    showError(`Failed to load sample document: ${err.message || 'Error creating sample.'}`);
  } finally {
    pdfStore.setLoading(false);
  }
};
</script>

<template>
  <main ref="viewportContainerRef" class="mobile-viewport">
    <input
      ref="fileInput"
      type="file"
      accept=".pdf,application/pdf"
      class="hidden-input"
      @change="handleFileInput"
    />

    <!-- Toast Error Banner -->
    <div v-if="errorMessage" class="error-toast-banner glass-panel">
      <div class="toast-content">
        <AlertCircle :size="18" class="toast-icon" />
        <span class="toast-text">{{ errorMessage }}</span>
      </div>
      <button class="toast-close-btn" title="Dismiss" @click="clearError">
        <X :size="16" />
      </button>
    </div>

    <!-- Google Docs-Style Inline Text Editor (Always visible above mobile keyboard) -->
    <div v-if="isInlineEditing" class="docs-inline-editor glass-panel" @mousedown.stop @touchstart.stop>
      <div class="docs-editor-header">
        <span class="docs-editor-title">Edit Text</span>
        <button id="btn-docs-done" class="docs-done-btn" @click="finishInlineEditor">
          <Check :size="16" />
          <span>Done</span>
        </button>
      </div>
      <textarea
        ref="docsEditorInputRef"
        v-model="inlineEditorText"
        class="docs-editor-textarea"
        rows="3"
        placeholder="Type text here..."
        @input="syncInlineEditorToCanvas"
      ></textarea>
      <div class="docs-editor-toolbar">
        <button
          class="docs-fmt-btn"
          :class="{ active: pdfStore.toolSettings.isBold }"
          title="Bold"
          @click="toggleInlineBold"
        >
          <Bold :size="15" />
        </button>
        <button
          class="docs-fmt-btn"
          :class="{ active: pdfStore.toolSettings.isItalic }"
          title="Italic"
          @click="toggleInlineItalic"
        >
          <Italic :size="15" />
        </button>
        <div class="docs-size-group">
          <button class="docs-fmt-btn" title="Decrease font size" @click="adjustInlineFontSize(-2)">A-</button>
          <span class="docs-size-val">{{ pdfStore.toolSettings.fontSize }}</span>
          <button class="docs-fmt-btn" title="Increase font size" @click="adjustInlineFontSize(2)">A+</button>
        </div>
        <div class="docs-colors-group">
          <button
            v-for="c in inlineColors"
            :key="c"
            class="docs-color-dot"
            :class="{ active: pdfStore.toolSettings.color === c }"
            :style="{ backgroundColor: c }"
            @click="setInlineColor(c)"
          ></button>
        </div>
      </div>
    </div>

    <!-- Empty State Hero -->
    <div v-if="!pdfStore.hasDocument" class="empty-state-wrapper">
      <div class="hero-card glass-panel" @click="triggerBrowse">
        <div class="hero-glow-icon">
          <UploadCloud :size="42" class="glow-icon" />
        </div>

        <h2 class="hero-title">Open PDF Document</h2>
        <p class="hero-subtitle">Tap anywhere here to select a PDF file from your device</p>

        <div class="hero-tags">
          <span class="tag-badge"><FileText :size="12" /> All PDF Formats</span>
          <span class="tag-badge"><ShieldCheck :size="12" /> 100% On-Device & Private</span>
        </div>

        <div class="sample-divider" @click.stop>
          <span class="divider-text">OR TRY SAMPLE DOCUMENT</span>
          <button id="btn-sample-doc" class="btn-sample-doc" @click="loadSamplePdf">
            <Sparkles :size="15" />
            <span>Load Sample Document</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Active PDF Document Viewport -->
    <div v-else class="document-scroller">
      <div class="page-container">
        <!-- Base PDF Canvas (pdfjs-dist) -->
        <canvas ref="pdfCanvasRef" class="pdf-canvas"></canvas>

        <!-- Fabric Canvas (Interactive Objects, Textboxes, Drawings, Shapes) -->
        <div class="fabric-overlay-wrapper">
          <canvas ref="annotationCanvasRef" class="annotation-canvas"></canvas>
        </div>

        <!-- Canva Floating Mini-Action Bar (Over selected object) -->
        <div
          v-if="floatingMenuPos.visible"
          class="canva-floating-menu glass-panel"
          :style="{
            left: `${floatingMenuPos.left}px`,
            top: `${floatingMenuPos.top}px`,
          }"
          @mousedown.stop
          @touchstart.stop
        >
          <button
            v-if="floatingMenuPos.isText"
            id="btn-canva-edit-text"
            class="canva-menu-btn"
            title="Edit text"
            @click="handleEditSelectedText"
          >
            <Edit3 :size="15" />
            <span>Edit</span>
          </button>
          <button
            id="btn-canva-duplicate"
            class="canva-menu-btn"
            title="Duplicate"
            @click="handleDuplicateSelected"
          >
            <Copy :size="15" />
            <span>Duplicate</span>
          </button>
          <button
            id="btn-canva-delete"
            class="canva-menu-btn btn-danger"
            title="Delete"
            @click="handleDeleteSelected"
          >
            <Trash2 :size="15" />
            <span>Delete</span>
          </button>
        </div>
      </div>

      <!-- Floating Zoom Controls (Top right) -->
      <div class="floating-controls-pill glass-panel">
        <button id="btn-zoom-out" class="pill-btn" title="Zoom Out" @click="pdfStore.zoomOut()">
          <ZoomOut :size="15" />
        </button>

        <span class="pill-zoom-text">{{ pdfStore.scalePercent }}%</span>

        <button id="btn-zoom-in" class="pill-btn" title="Zoom In" @click="pdfStore.zoomIn()">
          <ZoomIn :size="15" />
        </button>

        <button id="btn-fit-width" class="pill-btn pill-fit-btn" title="Fit Screen" @click="fitToWidth">
          <Maximize2 :size="14" />
        </button>
      </div>
    </div>
  </main>
</template>

<style scoped>
.mobile-viewport {
  flex: 1;
  width: 100%;
  height: 100%;
  background: var(--bg-primary);
  display: flex;
  flex-direction: column;
  position: relative;
  overflow: hidden;
}

.hidden-input {
  position: fixed;
  top: -9999px;
  left: -9999px;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}

/* Toast Error Banner */
.error-toast-banner {
  position: absolute;
  top: 14px;
  left: 16px;
  right: 16px;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-radius: var(--radius-md);
  background: rgba(220, 38, 38, 0.95);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  color: #ffffff;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
  border: 1px solid rgba(255, 255, 255, 0.2);
}

.toast-content {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 0.85rem;
  font-weight: 500;
}

.toast-icon {
  flex-shrink: 0;
  color: #fecaca;
}

.toast-close-btn {
  background: transparent;
  border: none;
  color: #ffffff;
  cursor: pointer;
  padding: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
}

.toast-close-btn:hover {
  background: rgba(255, 255, 255, 0.15);
}

/* Empty State */
.empty-state-wrapper {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.hero-card {
  width: 100%;
  max-width: 420px;
  border-radius: var(--radius-lg);
  padding: 36px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  background: rgba(17, 24, 39, 0.85);
  border: 2px dashed rgba(255, 255, 255, 0.15);
  cursor: pointer;
  transition: all 0.2s ease;
}

.hero-card:active {
  transform: scale(0.98);
  border-color: var(--accent-primary);
}

.hero-glow-icon {
  width: 72px;
  height: 72px;
  border-radius: 50%;
  background: rgba(99, 102, 241, 0.15);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 18px;
  animation: pulseGlow 3s infinite ease-in-out;
}

.glow-icon {
  color: #818cf8;
}

.hero-title {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 6px;
}

.hero-subtitle {
  font-size: 0.82rem;
  color: var(--text-secondary);
  margin-bottom: 20px;
  line-height: 1.4;
}

.hero-tags {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
  margin-bottom: 24px;
}

.tag-badge {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 0.72rem;
  color: var(--text-muted);
  background: rgba(255, 255, 255, 0.05);
  padding: 4px 10px;
  border-radius: var(--radius-full);
}

.sample-divider {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  border-top: 1px solid var(--border-color);
  padding-top: 18px;
}

.divider-text {
  font-size: 0.68rem;
  font-weight: 600;
  color: var(--text-muted);
  margin-bottom: 10px;
  letter-spacing: 0.05em;
}

.btn-sample-doc {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 18px;
  border-radius: var(--radius-md);
  background: rgba(99, 102, 241, 0.18);
  border: 1px solid rgba(99, 102, 241, 0.35);
  color: #c7d2fe;
  font-size: 0.82rem;
  font-weight: 600;
}

.btn-sample-doc:hover {
  background: rgba(99, 102, 241, 0.28);
}

/* Document Scroller */
.document-scroller {
  flex: 1;
  overflow: auto;
  -webkit-overflow-scrolling: touch;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 16px;
  padding-bottom: 110px;
  position: relative;
}

.page-container {
  position: relative;
  background: #ffffff;
  border-radius: 4px;
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.5);
  max-width: 100%;
  overflow: visible;
}

.pdf-canvas {
  display: block;
  max-width: 100%;
}

.fabric-overlay-wrapper {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
}

.annotation-canvas {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
}

/* Canva Floating Action Mini-Bar */
.canva-floating-menu {
  position: absolute;
  transform: translateX(-50%);
  z-index: 50;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 6px;
  border-radius: var(--radius-full);
  background: rgba(17, 24, 39, 0.94);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
  border: 1px solid rgba(255, 255, 255, 0.16);
  white-space: nowrap;
}

.canva-menu-btn {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 38px;
  min-height: 38px;
  padding: 0 12px;
  border-radius: var(--radius-full);
  color: #e2e8f0;
  font-size: 0.78rem;
  font-weight: 600;
  transition: all 0.15s ease;
}

.canva-menu-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #ffffff;
}

.canva-menu-btn:active {
  transform: scale(0.96);
}

.canva-menu-btn.btn-danger {
  color: #fca5a5;
}

.canva-menu-btn.btn-danger:hover {
  background: rgba(239, 68, 68, 0.2);
  color: #fee2e2;
}

/* Floating Mobile Controls Pill */
.floating-controls-pill {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 3px 6px;
  border-radius: var(--radius-full);
  background: rgba(17, 24, 39, 0.88);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.4);
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.pill-btn {
  width: 32px;
  height: 32px;
  min-width: 32px;
  min-height: 32px;
  border-radius: 50%;
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
}

.pill-btn:hover:not(:disabled) {
  color: var(--text-primary);
  background: rgba(255, 255, 255, 0.08);
}

.pill-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.pill-zoom-text {
  font-size: 0.72rem;
  font-family: var(--font-mono);
  font-weight: 600;
  color: var(--text-primary);
  padding: 0 4px;
}

.pill-fit-btn {
  color: #818cf8;
}

/* Ensure Fabric textarea doesn't cause mobile zoom */
:deep(.fabric-textarea),
:deep([data-fabric='textarea']) {
  font-size: 16px !important;
  opacity: 0;
  pointer-events: none;
}

/* Google Docs-Style Inline Text Editor */
.docs-inline-editor {
  position: absolute;
  top: 8px;
  left: 10px;
  right: 10px;
  z-index: 120;
  background: rgba(17, 24, 39, 0.97);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid rgba(99, 102, 241, 0.45);
  border-radius: 14px;
  padding: 10px 12px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.docs-editor-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.docs-editor-title {
  font-size: 0.78rem;
  font-weight: 700;
  color: #a5b4fc;
  letter-spacing: 0.02em;
}

.docs-done-btn {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 36px;
  min-height: 36px;
  padding: 0 14px;
  border-radius: 999px;
  background: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%);
  color: #ffffff;
  font-size: 0.82rem;
  font-weight: 600;
}

.docs-editor-textarea {
  width: 100%;
  min-height: 72px;
  max-height: 140px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(11, 15, 25, 0.9);
  color: #f8fafc;
  font-size: 16px;
  line-height: 1.4;
  resize: none;
  outline: none;
  font-family: inherit;
  -webkit-user-select: text;
  user-select: text;
}

.docs-editor-textarea:focus {
  border-color: #6366f1;
}

.docs-editor-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  overflow-x: auto;
}

.docs-fmt-btn {
  min-width: 36px;
  min-height: 36px;
  height: 36px;
  padding: 0 8px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.06);
  color: #e2e8f0;
  font-size: 0.78rem;
  font-weight: 700;
}

.docs-fmt-btn.active {
  background: rgba(99, 102, 241, 0.35);
  color: #ffffff;
  border: 1px solid rgba(99, 102, 241, 0.6);
}

.docs-size-group {
  display: flex;
  align-items: center;
  gap: 4px;
}

.docs-size-val {
  font-size: 0.78rem;
  font-weight: 600;
  color: #cbd5e1;
  min-width: 22px;
  text-align: center;
}

.docs-colors-group {
  display: flex;
  align-items: center;
  gap: 6px;
}

.docs-color-dot {
  width: 24px;
  height: 24px;
  min-width: 24px;
  min-height: 24px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.35);
}

.docs-color-dot.active {
  border-color: #ffffff;
  transform: scale(1.15);
}
</style>
