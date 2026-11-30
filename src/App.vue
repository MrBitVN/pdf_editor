<script setup lang="ts">
import { ref, onMounted } from 'vue';
import Toolbar from './components/Toolbar.vue';
import PropertiesPanel from './components/PropertiesPanel.vue';
import Sidebar from './components/Sidebar.vue';
import PdfViewer from './components/PdfViewer.vue';
import PageThumbnailStrip from './components/PageThumbnailStrip.vue';
import SignatureModal from './components/SignatureModal.vue';
import { usePdfStore } from './stores/pdfStore';

const pdfStore = usePdfStore();
const pdfViewerRef = ref<any>(null);
const isSignatureModalOpen = ref(false);

const openSignatureModal = () => {
  isSignatureModalOpen.value = true;
};

const closeSignatureModal = () => {
  isSignatureModalOpen.value = false;
};

const handleSignatureSave = (signatureDataUrl: string) => {
  pdfViewerRef.value?.insertSignatureImage(signatureDataUrl);
};

const handleInsertImage = (imageDataUrl: string) => {
  pdfViewerRef.value?.insertImage(imageDataUrl);
};

const handleExport = () => {
  pdfViewerRef.value?.exportDocument();
};

const handleAddText = () => {
  pdfViewerRef.value?.addNewTextbox();
};

const handleInsertShape = (shapeType: 'rect' | 'circle' | 'arrow' | 'line' | 'mosaic') => {
  pdfViewerRef.value?.insertShape(shapeType);
};

const handleUndo = () => {
  pdfViewerRef.value?.undo();
};

const handleOpenFile = (file: File, buffer: ArrayBuffer) => {
  pdfViewerRef.value?.loadPdfBuffer(file, buffer);
};

const handleBack = () => {
  if (pdfStore.hasDocument) {
    if (confirm('Do you want to close the current document?')) {
      pdfStore.resetDocument();
    }
  }
};

onMounted(() => {
  pdfStore.setIsMobile(true);
});
</script>

<template>
  <div class="mobile-app-root">
    <!-- Canva Mobile Top Header & Bottom Toolbar -->
    <Toolbar
      @open-signature="openSignatureModal"
      @insert-image="handleInsertImage"
      @open-file="handleOpenFile"
      @back="handleBack"
      @export="handleExport"
      @add-text="handleAddText"
      @insert-shape="handleInsertShape"
      @undo="handleUndo"
    />

    <!-- Contextual Floating Properties Bar (active when drawing/text/shapes) -->
    <PropertiesPanel
      v-if="
        pdfStore.hasDocument &&
        pdfStore.activeTool !== 'hand' &&
        pdfStore.activeTool !== 'select' &&
        pdfStore.activeTool !== 'signature' &&
        pdfStore.activeTool !== 'pages'
      "
    />

    <!-- Main Mobile Document Area (Maximizing screen real estate) -->
    <main class="mobile-workspace">
      <PdfViewer ref="pdfViewerRef" @open-signature="openSignatureModal" />
      
      <!-- Collapsible Thumbnail Strip (Right above thumb bottom toolbar) -->
      <PageThumbnailStrip />

      <!-- Drawer fallback if opened -->
      <Sidebar />
    </main>

    <!-- Mobile Touch Signature Modal -->
    <SignatureModal
      v-if="isSignatureModalOpen"
      @close="closeSignatureModal"
      @save="handleSignatureSave"
    />
  </div>
</template>

<style scoped>
.mobile-app-root {
  display: flex;
  flex-direction: column;
  width: 100vw;
  height: 100vh;
  height: 100dvh; /* Dynamic Viewport Height for mobile browsers & WebViews */
  overflow: hidden;
  background-color: var(--bg-primary);
  position: relative;
}

.mobile-workspace {
  display: flex;
  flex: 1;
  height: 100%;
  overflow: hidden;
  position: relative;
}
</style>
