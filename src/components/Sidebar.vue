<script setup lang="ts">
import { watch } from 'vue';
import { usePdfStore } from '../stores/pdfStore';
import { pdfService } from '../services/pdfService';
import {
  Layers,
  FileText,
  RotateCw,
  Trash2,
  X,
} from 'lucide-vue-next';

const pdfStore = usePdfStore();

const handlePageClick = (pageNumber: number) => {
  pdfStore.setCurrentPage(pageNumber);
  pdfStore.setSidebarOpen(false);
};

// Auto-generate thumbnails when document changes
watch(
  () => pdfStore.arrayBuffer,
  async (newBuffer) => {
    if (newBuffer && pdfStore.numPages > 0) {
      for (let i = 1; i <= Math.min(pdfStore.numPages, 10); i++) {
        if (!pdfStore.thumbnails[i]) {
          const thumb = await pdfService.generateThumbnail(i, 140);
          if (thumb) {
            pdfStore.setPageThumbnail(i, thumb);
          }
        }
      }
    }
  },
  { immediate: true }
);

const rotatePage = (pageIndex: number) => {
  pdfStore.setCurrentPage(pageIndex);
  pdfStore.rotateCurrentPage();
};

const deletePage = (pageIndex: number) => {
  if (confirm(`Are you sure you want to delete Page ${pageIndex}?`)) {
    pdfStore.setCurrentPage(pageIndex);
    pdfStore.deleteCurrentPage();
  }
};
</script>

<template>
  <!-- Mobile Backdrop Overlay -->
  <div
    v-if="pdfStore.isSidebarOpen"
    class="sidebar-backdrop"
    @click="pdfStore.setSidebarOpen(false)"
  ></div>

  <!-- Mobile Slide Drawer -->
  <aside
    class="mobile-drawer glass-panel"
    :class="{ 'is-open': pdfStore.isSidebarOpen }"
    aria-label="PDF Pages"
  >
    <!-- Drawer Header -->
    <div class="drawer-header">
      <div class="drawer-title">
        <Layers :size="18" />
        <span>Pages ({{ pdfStore.numPages }})</span>
      </div>

      <button
        id="btn-close-drawer"
        class="close-drawer-btn"
        title="Close Drawer"
        @click="pdfStore.setSidebarOpen(false)"
      >
        <X :size="20" />
      </button>
    </div>

    <!-- Thumbnails Scroll Area -->
    <div class="thumbnails-container">
      <div v-if="pdfStore.hasDocument" class="thumbnails-grid">
        <div
          v-for="pageIndex in pdfStore.numPages"
          :key="pageIndex"
          class="thumb-item"
          :class="{ active: pdfStore.currentPage === pageIndex }"
          @click="handlePageClick(pageIndex)"
        >
          <div class="thumb-card">
            <!-- Thumbnail Image -->
            <img
              v-if="pdfStore.thumbnails[pageIndex]"
              :src="pdfStore.thumbnails[pageIndex]"
              :alt="`Page ${pageIndex}`"
              class="thumb-img"
            />
            <!-- Placeholder -->
            <div v-else class="thumb-loading-placeholder">
              <FileText :size="24" class="thumb-ph-icon" />
              <span>Page {{ pageIndex }}</span>
            </div>

            <!-- Page Badge -->
            <div class="page-badge">{{ pageIndex }}</div>

            <!-- Page Actions -->
            <div class="page-actions" @click.stop>
              <button
                class="thumb-action-btn"
                title="Rotate 90°"
                @click="rotatePage(pageIndex)"
              >
                <RotateCw :size="13" />
              </button>
              <button
                v-if="pdfStore.numPages > 1"
                class="thumb-action-btn danger"
                title="Delete Page"
                @click="deletePage(pageIndex)"
              >
                <Trash2 :size="13" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Empty State -->
      <div v-else class="drawer-empty">
        <FileText :size="36" class="empty-icon" />
        <p class="empty-title">No Document Loaded</p>
        <p class="empty-text">Open a PDF file to browse and organize pages.</p>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.sidebar-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(6px);
  z-index: 150;
  animation: fadeIn 0.2s ease-out;
}

.mobile-drawer {
  position: fixed;
  top: 0;
  bottom: 0;
  left: 0;
  width: min(300px, 85vw);
  background: rgba(17, 24, 39, 0.98);
  border-right: 1px solid var(--border-color);
  z-index: 160;
  display: flex;
  flex-direction: column;
  transform: translateX(-100%);
  transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1);
  box-shadow: 4px 0 24px rgba(0, 0, 0, 0.7);
  padding-top: max(8px, var(--safe-top));
  padding-bottom: max(12px, var(--safe-bottom));
}

.mobile-drawer.is-open {
  transform: translateX(0);
}

.drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border-color);
}

.drawer-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.95rem;
  font-weight: 700;
  color: var(--text-primary);
}

.close-drawer-btn {
  width: 36px;
  height: 36px;
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
}

.close-drawer-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  color: var(--text-primary);
}

.thumbnails-container {
  flex: 1;
  overflow-y: auto;
  padding: 14px;
  -webkit-overflow-scrolling: touch;
}

.thumbnails-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

.thumb-item {
  cursor: pointer;
}

.thumb-card {
  position: relative;
  aspect-ratio: 1 / 1.414;
  background: #ffffff;
  border-radius: var(--radius-sm);
  overflow: hidden;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
  border: 2px solid transparent;
  transition: all 0.15s ease;
  display: flex;
  align-items: center;
  justify-content: center;
}

.thumb-item.active .thumb-card {
  border-color: var(--accent-primary);
  box-shadow: 0 0 14px rgba(99, 102, 241, 0.6);
}

.thumb-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.thumb-loading-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  color: #64748b;
  font-size: 0.78rem;
  font-weight: 600;
}

.thumb-ph-icon {
  color: #94a3b8;
}

.page-badge {
  position: absolute;
  bottom: 8px;
  right: 8px;
  background: rgba(0, 0, 0, 0.75);
  backdrop-filter: blur(4px);
  color: #ffffff;
  font-size: 0.72rem;
  font-family: var(--font-mono);
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 4px;
}

.page-actions {
  position: absolute;
  top: 6px;
  right: 6px;
  display: flex;
  gap: 4px;
}

.thumb-action-btn {
  width: 28px;
  height: 28px;
  min-width: 28px;
  min-height: 28px;
  border-radius: 4px;
  background: rgba(17, 24, 39, 0.85);
  color: var(--text-secondary);
}

.thumb-action-btn:hover {
  background: var(--bg-tertiary);
  color: #ffffff;
}

.thumb-action-btn.danger:hover {
  background: var(--danger);
  color: #ffffff;
}

.drawer-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 50px 16px;
  color: var(--text-muted);
}

.empty-icon {
  margin-bottom: 12px;
  opacity: 0.4;
}

.empty-title {
  font-size: 0.92rem;
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: 4px;
}

.empty-text {
  font-size: 0.76rem;
  line-height: 1.4;
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
</style>
