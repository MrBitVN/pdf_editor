<script setup lang="ts">
import { ref } from 'vue';
import { usePdfStore } from '../stores/pdfStore';
import { ChevronUp, ChevronDown, Layers } from 'lucide-vue-next';

const pdfStore = usePdfStore();
const isExpanded = ref(true);

const toggleExpand = () => {
  isExpanded.value = !isExpanded.value;
};

const selectPage = (pageNumber: number) => {
  pdfStore.setCurrentPage(pageNumber);
};
</script>

<template>
  <div v-if="pdfStore.hasDocument" class="thumbnail-strip-wrapper">
    <!-- Toggle Pill Button -->
    <div class="toggle-bar">
      <button
        class="toggle-pill-btn"
        :title="isExpanded ? 'Collapse page thumbnails' : 'Expand page thumbnails'"
        @click="toggleExpand"
      >
        <Layers :size="13" class="pill-icon" />
        <span class="pill-text">{{ pdfStore.currentPage }} / {{ pdfStore.numPages }}</span>
        <component :is="isExpanded ? ChevronDown : ChevronUp" :size="14" />
      </button>
    </div>

    <!-- Collapsible Horizontal Thumbnails Track -->
    <transition name="strip-collapse">
      <div v-show="isExpanded" class="strip-container glass-panel">
        <div class="strip-scroll-track">
          <div
            v-for="p in pdfStore.numPages"
            :key="p"
            class="thumb-card"
            :class="{ active: pdfStore.currentPage === p }"
            @click="selectPage(p)"
          >
            <div class="thumb-preview-box">
              <img
                v-if="pdfStore.thumbnails[p]"
                :src="pdfStore.thumbnails[p]"
                alt="Thumbnail"
                class="thumb-img"
              />
              <div v-else class="thumb-placeholder">
                <span class="placeholder-page">{{ p }}</span>
              </div>
              <div class="thumb-badge">{{ p }}</div>
            </div>
          </div>
        </div>
      </div>
    </transition>
  </div>
</template>

<style scoped>
.thumbnail-strip-wrapper {
  position: absolute;
  bottom: calc(64px + max(8px, var(--safe-bottom)));
  left: 0;
  right: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  pointer-events: none;
  z-index: 40;
}

.toggle-bar {
  pointer-events: auto;
  margin-bottom: 6px;
}

.toggle-pill-btn {
  height: 28px;
  min-height: 28px;
  min-width: 90px;
  padding: 0 12px;
  border-radius: 999px;
  background: rgba(17, 24, 39, 0.88);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.12);
  color: var(--text-primary);
  font-size: 0.75rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 6px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
  cursor: pointer;
  transition: all 0.2s ease;
}

.toggle-pill-btn:active {
  transform: scale(0.95);
  background: rgba(31, 41, 55, 0.95);
}

.pill-icon {
  color: var(--accent-primary);
}

.strip-container {
  pointer-events: auto;
  width: calc(100% - 24px);
  max-width: 500px;
  padding: 8px 10px;
  border-radius: var(--radius-md);
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.45);
  overflow: hidden;
}

.strip-scroll-track {
  display: flex;
  align-items: center;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 2px;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}

.strip-scroll-track::-webkit-scrollbar {
  display: none;
}

.thumb-card {
  flex-shrink: 0;
  cursor: pointer;
  border-radius: 8px;
  padding: 3px;
  border: 2px solid transparent;
  transition: all 0.2s ease;
}

.thumb-card.active {
  border-color: var(--accent-primary);
  box-shadow: 0 0 10px rgba(99, 102, 241, 0.4);
  transform: translateY(-2px);
}

.thumb-preview-box {
  width: 48px;
  height: 64px;
  background: #ffffff;
  border-radius: 5px;
  overflow: hidden;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.2);
}

.thumb-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.thumb-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  background: #f3f4f6;
}

.placeholder-page {
  font-size: 0.85rem;
  font-weight: 700;
  color: #6b7280;
}

.thumb-badge {
  position: absolute;
  bottom: 2px;
  right: 2px;
  background: rgba(0, 0, 0, 0.75);
  color: #ffffff;
  font-size: 9px;
  font-weight: 700;
  padding: 1px 4px;
  border-radius: 4px;
}

/* Collapse Transition */
.strip-collapse-enter-active,
.strip-collapse-leave-active {
  transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
  transform-origin: bottom center;
}

.strip-collapse-enter-from,
.strip-collapse-leave-to {
  opacity: 0;
  transform: scaleY(0.7) translateY(12px);
}
</style>
