<script setup lang="ts">
import { ref } from 'vue';
import { usePdfStore } from '../stores/pdfStore';
import BottomSheet from './BottomSheet.vue';
import type { ToolMode } from '../types/pdf';
import {
  ArrowLeft,
  Share2,
  Undo2,
  Redo2,
  Type,
  PenTool,
  Square,
  Circle,
  ArrowUpRight,
  Minus,
  Image as ImageIcon,
  PenLine,
  EyeOff,
  Layers,
  FolderOpen,
  MousePointer2,
} from 'lucide-vue-next';

const emit = defineEmits<{
  (e: 'open-signature'): void;
  (e: 'insert-image', dataUrl: string): void;
  (e: 'open-file', file: File, buffer: ArrayBuffer): void;
  (e: 'undo'): void;
  (e: 'redo'): void;
  (e: 'back'): void;
  (e: 'export'): void;
  (e: 'add-text'): void;
  (e: 'insert-shape', shapeType: 'rect' | 'circle' | 'arrow' | 'line' | 'mosaic'): void;
}>();

const pdfStore = usePdfStore();
const fileInput = ref<HTMLInputElement | null>(null);
const imageInput = ref<HTMLInputElement | null>(null);

// Bottom sheets state
const isShapesSheetOpen = ref(false);
const isPagesSheetOpen = ref(false);

const triggerFileInput = () => {
  fileInput.value?.click();
};

const handleFileChange = async (event: Event) => {
  const target = event.target as HTMLInputElement;
  if (target.files && target.files[0]) {
    const file = target.files[0];
    const isPdf =
      file.type.includes('pdf') ||
      file.name.toLowerCase().endsWith('.pdf') ||
      file.type === '';
    if (isPdf) {
      try {
        const buffer = await file.arrayBuffer();
        emit('open-file', file, buffer);
      } catch (err) {
        console.error('Error reading file:', err);
        alert('Could not read this PDF file.');
      }
    } else {
      alert('Please select a valid PDF file.');
    }
  }
  target.value = '';
};

const triggerImageInput = () => {
  imageInput.value?.click();
};

const handleImageChange = (event: Event) => {
  const target = event.target as HTMLInputElement;
  if (target.files && target.files[0]) {
    const file = target.files[0];
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      if (dataUrl) {
        emit('insert-image', dataUrl);
      }
    };
    reader.readAsDataURL(file);
  }
  target.value = '';
};

const handleShareOrSave = async () => {
  emit('export');
};

const handleBack = () => {
  emit('back');
};

// Main Canva bottom tools
interface CanvaTool {
  id: string;
  mode: ToolMode;
  label: string;
  icon: any;
  action?: () => void;
}

const canvaTools: CanvaTool[] = [
  { id: 'tool-select', mode: 'select', label: 'Select', icon: MousePointer2 },
  { id: 'tool-text', mode: 'text', label: 'Text', icon: Type },
  { id: 'tool-draw', mode: 'draw', label: 'Draw', icon: PenTool },
  {
    id: 'tool-shapes',
    mode: 'shapes',
    label: 'Shapes',
    icon: Square,
    action: () => {
      isShapesSheetOpen.value = true;
    },
  },
  {
    id: 'tool-image',
    mode: 'image',
    label: 'Image',
    icon: ImageIcon,
    action: () => {
      triggerImageInput();
    },
  },
  {
    id: 'tool-sign',
    mode: 'signature',
    label: 'Signature',
    icon: PenLine,
    action: () => {
      emit('open-signature');
    },
  },
  { id: 'tool-mosaic', mode: 'mosaic', label: 'Mosaic', icon: EyeOff },
  {
    id: 'tool-pages',
    mode: 'pages',
    label: 'Pages',
    icon: Layers,
    action: () => {
      isPagesSheetOpen.value = true;
    },
  },
];

const handleToolClick = (tool: CanvaTool) => {
  if (tool.id === 'tool-text') {
    emit('add-text');
  } else if (tool.id === 'tool-mosaic') {
    emit('insert-shape', 'mosaic');
  }
  if (tool.action) {
    tool.action();
  }
  pdfStore.setActiveTool(tool.mode);
};

// Shape selector inside BottomSheet
const shapesList = [
  { mode: 'rect' as ToolMode, label: 'Rectangle', icon: Square },
  { mode: 'circle' as ToolMode, label: 'Circle', icon: Circle },
  { mode: 'arrow' as ToolMode, label: 'Arrow', icon: ArrowUpRight },
  { mode: 'line' as ToolMode, label: 'Line', icon: Minus },
];

const selectShape = (shapeMode: ToolMode) => {
  if (
    shapeMode === 'rect' ||
    shapeMode === 'circle' ||
    shapeMode === 'arrow' ||
    shapeMode === 'line'
  ) {
    emit('insert-shape', shapeMode);
  }
  pdfStore.setActiveTool('select');
  isShapesSheetOpen.value = false;
};

// Page selector inside Pages BottomSheet
const selectPage = (pageNum: number) => {
  pdfStore.setCurrentPage(pageNum);
  isPagesSheetOpen.value = false;
};
</script>

<template>
  <!-- 1. Compact Header: Back, Filename, Undo/Redo, Export -->
  <header class="mobile-app-header glass-panel">
    <!-- Back Button -->
    <button
      id="btn-back"
      class="header-icon-btn"
      title="Back"
      aria-label="Back"
      @click="handleBack"
    >
      <ArrowLeft :size="20" />
    </button>

    <!-- File Title / Status -->
    <div class="header-doc-center">
      <div v-if="pdfStore.hasDocument" class="file-name-pill" :title="pdfStore.fileName">
        <span class="file-name-text">{{ pdfStore.fileName }}</span>
      </div>
      <div v-else class="brand-title">
        <span>PDF Editor</span>
      </div>
    </div>

    <!-- Actions: Undo, Redo, Export/Share -->
    <div class="header-right-actions">
      <!-- Hidden file inputs -->
      <input
        ref="fileInput"
        type="file"
        accept=".pdf,application/pdf"
        class="hidden-input"
        @change="handleFileChange"
      />
      <input
        ref="imageInput"
        type="file"
        accept="image/*,.png,.jpg,.jpeg,.webp"
        class="hidden-input"
        @change="handleImageChange"
      />

      <!-- Open PDF if no doc -->
      <button
        v-if="!pdfStore.hasDocument"
        id="btn-open-file"
        class="open-doc-btn"
        title="Open PDF"
        @click="triggerFileInput"
      >
        <FolderOpen :size="16" />
        <span>Open</span>
      </button>

      <!-- Undo / Redo when document open -->
      <template v-if="pdfStore.hasDocument">
        <button
          id="btn-undo"
          class="header-icon-btn history-btn"
          :disabled="!pdfStore.canUndo"
          title="Undo"
          @click="emit('undo')"
        >
          <Undo2 :size="18" />
        </button>

        <button
          id="btn-redo"
          class="header-icon-btn history-btn"
          :disabled="!pdfStore.canRedo"
          title="Redo"
          @click="emit('redo')"
        >
          <Redo2 :size="18" />
        </button>

        <!-- Export button -->
        <button
          id="btn-export-file"
          class="export-btn"
          title="Export or share document"
          @click="handleShareOrSave"
        >
          <Share2 :size="16" />
          <span>Export</span>
        </button>
      </template>
    </div>
  </header>

  <!-- 2. Main Canva Bottom Tools Bar -->
  <nav class="canva-bottom-bar glass-panel" aria-label="Canva Mobile Editing Tools">
    <div class="tools-horizontal-track">
      <button
        v-for="tool in canvaTools"
        :key="tool.id"
        :id="tool.id"
        class="canva-tool-btn"
        :class="{
          active:
            pdfStore.activeTool === tool.mode ||
            (tool.mode === 'shapes' && ['rect', 'circle', 'arrow', 'line'].includes(pdfStore.activeTool)) ||
            (tool.mode === 'mosaic' && ['mosaic', 'redact'].includes(pdfStore.activeTool)),
        }"
        @click="handleToolClick(tool)"
      >
        <div class="tool-icon-box">
          <component :is="tool.icon" :size="20" />
        </div>
        <span class="tool-caption">{{ tool.label }}</span>
      </button>
    </div>
  </nav>

  <!-- BottomSheet: Shapes Selector -->
  <BottomSheet
    v-model="isShapesSheetOpen"
    title="Shapes & Lines"
    initial-snap="peek"
    :snaps="['peek', 'half']"
  >
    <div class="shapes-grid">
      <button
        v-for="shape in shapesList"
        :key="shape.mode"
        class="shape-card-btn"
        :class="{ active: pdfStore.activeTool === shape.mode }"
        @click="selectShape(shape.mode)"
      >
        <div class="shape-icon-wrap">
          <component :is="shape.icon" :size="24" />
        </div>
        <span class="shape-name">{{ shape.label }}</span>
      </button>
    </div>
  </BottomSheet>

  <!-- BottomSheet: Page Manager -->
  <BottomSheet
    v-model="isPagesSheetOpen"
    title="Manage PDF Pages"
    initial-snap="half"
    :snaps="['half', 'full']"
  >
    <div class="pages-grid">
      <div
        v-for="p in pdfStore.numPages"
        :key="p"
        class="page-grid-card"
        :class="{ active: pdfStore.currentPage === p }"
        @click="selectPage(p)"
      >
        <div class="page-grid-preview">
          <img
            v-if="pdfStore.thumbnails[p]"
            :src="pdfStore.thumbnails[p]"
            alt="Preview"
            class="page-grid-img"
          />
          <div v-else class="page-grid-placeholder">
            <span>Page {{ p }}</span>
          </div>
          <span class="page-num-pill">{{ p }}</span>
        </div>
      </div>
    </div>
  </BottomSheet>
</template>

<style scoped>
/* 1. Compact Header */
.mobile-app-header {
  position: relative;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: calc(52px + max(0px, var(--safe-top)));
  padding-top: max(0px, var(--safe-top));
  padding-left: max(8px, var(--safe-left));
  padding-right: max(8px, var(--safe-right));
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(14, 19, 31, 0.94);
  gap: 8px;
}

.header-icon-btn {
  width: 44px;
  height: 44px;
  min-width: 44px;
  min-height: 44px;
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--transition-fast);
}

.header-icon-btn:active {
  transform: scale(0.92);
  background: rgba(255, 255, 255, 0.08);
}

.history-btn {
  width: 38px;
  height: 38px;
  min-width: 38px;
  min-height: 38px;
  color: var(--text-secondary);
}

.history-btn:disabled {
  opacity: 0.35;
  pointer-events: none;
}

.header-doc-center {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  padding: 0 4px;
}

.brand-title {
  font-size: 0.95rem;
  font-weight: 700;
  letter-spacing: -0.01em;
  background: linear-gradient(135deg, #a5b4fc 0%, #c084fc 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}

.file-name-pill {
  max-width: 170px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  align-items: center;
}

.file-name-text {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.header-right-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.export-btn {
  height: 36px;
  min-height: 36px;
  padding: 0 14px;
  border-radius: 999px;
  background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%);
  color: #ffffff;
  font-size: 0.82rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 6px;
  box-shadow: 0 2px 10px rgba(99, 102, 241, 0.4);
}

.export-btn:active {
  transform: scale(0.95);
}

.open-doc-btn {
  height: 36px;
  min-height: 36px;
  padding: 0 14px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  color: var(--text-primary);
  font-size: 0.82rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 6px;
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

/* 2. Bottom Main Toolbar (Canva Thumb Zone) */
.canva-bottom-bar {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 50;
  height: calc(58px + max(8px, var(--safe-bottom)));
  padding-bottom: max(8px, var(--safe-bottom));
  padding-left: max(4px, var(--safe-left));
  padding-right: max(4px, var(--safe-right));
  background: rgba(14, 19, 31, 0.95);
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  display: flex;
  align-items: center;
}

.tools-horizontal-track {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  padding: 0 8px;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}

.tools-horizontal-track::-webkit-scrollbar {
  display: none;
}

.canva-tool-btn {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 54px;
  height: 48px;
  min-height: 44px;
  border-radius: 10px;
  color: var(--text-secondary);
  transition: all var(--transition-fast);
  padding: 2px 4px;
  gap: 3px;
}

.tool-icon-box {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  transition: all var(--transition-fast);
}

.tool-caption {
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.canva-tool-btn.active {
  color: #818cf8;
}

.canva-tool-btn.active .tool-icon-box {
  transform: translateY(-2px);
  color: #a5b4fc;
}

.canva-tool-btn:active {
  transform: scale(0.92);
  background: rgba(255, 255, 255, 0.05);
}

/* Shapes BottomSheet Grid */
.shapes-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
  padding: 8px 4px;
}

.shape-card-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 14px 6px;
  border-radius: var(--radius-md);
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: var(--text-primary);
  min-height: 80px;
}

.shape-card-btn.active {
  border-color: var(--accent-primary);
  background: rgba(99, 102, 241, 0.15);
  color: var(--accent-primary);
}

.shape-card-btn:active {
  transform: scale(0.95);
}

.shape-icon-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
}

.shape-name {
  font-size: 0.72rem;
  font-weight: 500;
  text-align: center;
}

/* Pages BottomSheet Grid */
.pages-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 14px;
  padding: 8px 4px;
}

.page-grid-card {
  border-radius: var(--radius-sm);
  padding: 4px;
  border: 2px solid transparent;
  cursor: pointer;
  transition: all 0.2s ease;
}

.page-grid-card.active {
  border-color: var(--accent-primary);
  box-shadow: 0 0 12px rgba(99, 102, 241, 0.4);
}

.page-grid-preview {
  aspect-ratio: 3 / 4;
  background: #ffffff;
  border-radius: 6px;
  overflow: hidden;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.3);
}

.page-grid-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.page-grid-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  background: #1f2937;
  color: #9ca3af;
  font-size: 0.8rem;
  font-weight: 600;
}

.page-num-pill {
  position: absolute;
  bottom: 4px;
  right: 4px;
  background: rgba(0, 0, 0, 0.75);
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 4px;
}
</style>
