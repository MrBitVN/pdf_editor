<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { X } from 'lucide-vue-next';

export type SnapPoint = 'peek' | 'half' | 'full';

interface Props {
  modelValue: boolean;
  title?: string;
  initialSnap?: SnapPoint;
  snaps?: SnapPoint[];
  showHandle?: boolean;
  showCloseButton?: boolean;
  dismissOnBackdrop?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  title: '',
  initialSnap: 'half',
  snaps: () => ['peek', 'half', 'full'],
  showHandle: true,
  showCloseButton: true,
  dismissOnBackdrop: true,
});

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
  (e: 'close'): void;
  (e: 'snapChange', snap: SnapPoint): void;
}>();

const currentSnap = ref<SnapPoint>(props.initialSnap);
const isDragging = ref(false);
const dragStartY = ref(0);
const dragStartHeight = ref(0);
const currentHeight = ref(0);

// Calculate pixel heights for each snap point
const snapHeights = computed(() => {
  const vh = window.innerHeight;
  return {
    peek: Math.max(180, Math.round(vh * 0.25)),
    half: Math.round(vh * 0.52),
    full: Math.max(300, Math.round(vh * 0.88)),
  };
});

const activeHeight = computed(() => {
  if (isDragging.value) {
    return currentHeight.value;
  }
  return snapHeights.value[currentSnap.value] || snapHeights.value.half;
});

const closeSheet = () => {
  emit('update:modelValue', false);
  emit('close');
};

const setSnap = (snap: SnapPoint) => {
  if (props.snaps.includes(snap)) {
    currentSnap.value = snap;
    currentHeight.value = snapHeights.value[snap];
    emit('snapChange', snap);
  }
};

// Pointer Events for dragging
let lastY = 0;
let lastTime = 0;
let velocityY = 0;

const onDragStart = (e: PointerEvent) => {
  // Only primary pointer
  if (!e.isPrimary) return;
  const target = e.target as HTMLElement;
  // If dragging inside a scrollable element that is not scrolled to top, don't drag sheet down
  if (target.closest('.sheet-scrollable-content') && target.scrollTop > 0) {
    return;
  }

  isDragging.value = true;
  dragStartY.value = e.clientY;
  dragStartHeight.value = activeHeight.value;
  currentHeight.value = activeHeight.value;
  lastY = e.clientY;
  lastTime = performance.now();
  velocityY = 0;

  window.addEventListener('pointermove', onDragMove, { passive: false });
  window.addEventListener('pointerup', onDragEnd);
  window.addEventListener('pointercancel', onDragEnd);
};

const onDragMove = (e: PointerEvent) => {
  if (!isDragging.value) return;
  e.preventDefault();

  const now = performance.now();
  const dt = Math.max(1, now - lastTime);
  const dy = e.clientY - lastY;
  velocityY = dy / dt; // pixels per ms
  lastY = e.clientY;
  lastTime = now;

  const totalDelta = dragStartY.value - e.clientY; // upward is positive
  const newHeight = dragStartHeight.value + totalDelta;

  // Add rubber-band effect beyond bounds
  const minH = snapHeights.value.peek * 0.7;
  const maxH = snapHeights.value.full * 1.05;

  if (newHeight < minH) {
    currentHeight.value = minH - (minH - newHeight) * 0.3;
  } else if (newHeight > maxH) {
    currentHeight.value = maxH + (newHeight - maxH) * 0.2;
  } else {
    currentHeight.value = newHeight;
  }
};

const onDragEnd = () => {
  if (!isDragging.value) return;
  isDragging.value = false;

  window.removeEventListener('pointermove', onDragMove);
  window.removeEventListener('pointerup', onDragEnd);
  window.removeEventListener('pointercancel', onDragEnd);

  // If high downward velocity or dragged very low: dismiss
  if (velocityY > 0.6 || currentHeight.value < snapHeights.value.peek * 0.75) {
    closeSheet();
    return;
  }

  // If high upward velocity: snap to full or half
  if (velocityY < -0.6) {
    if (props.snaps.includes('full')) {
      setSnap('full');
      return;
    } else if (props.snaps.includes('half')) {
      setSnap('half');
      return;
    }
  }

  // Otherwise snap to closest snap point among available snaps
  let closestSnap: SnapPoint = currentSnap.value;
  let minDiff = Infinity;

  props.snaps.forEach((snap) => {
    const targetH = snapHeights.value[snap];
    const diff = Math.abs(currentHeight.value - targetH);
    if (diff < minDiff) {
      minDiff = diff;
      closestSnap = snap;
    }
  });

  setSnap(closestSnap);
};

const onBackdropClick = () => {
  if (props.dismissOnBackdrop) {
    closeSheet();
  }
};

// Handle ESC key
const onKeyDown = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && props.modelValue) {
    closeSheet();
  }
};

watch(
  () => props.modelValue,
  (val) => {
    if (val) {
      currentSnap.value = props.initialSnap;
      currentHeight.value = snapHeights.value[props.initialSnap];
    }
  }
);

onMounted(() => {
  window.addEventListener('keydown', onKeyDown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('pointermove', onDragMove);
  window.removeEventListener('pointerup', onDragEnd);
  window.removeEventListener('pointercancel', onDragEnd);
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="modelValue"
      class="bottom-sheet-overlay"
      :class="{ open: modelValue }"
      @click.self="onBackdropClick"
    >
      <div
        class="bottom-sheet-container glass-sheet"
        :style="{
          height: `${activeHeight}px`,
          transition: isDragging ? 'none' : 'height 0.28s cubic-bezier(0.16, 1, 0.3, 1)',
        }"
        role="dialog"
        aria-modal="true"
      >
        <!-- Header / Drag Zone -->
        <div class="sheet-drag-handle-zone" @pointerdown="onDragStart">
          <div v-if="showHandle" class="sheet-pill-handle"></div>

          <div class="sheet-header">
            <div class="sheet-title-group">
              <slot name="title">
                <h3 v-if="title" class="sheet-title">{{ title }}</h3>
              </slot>
            </div>

            <div class="sheet-actions">
              <slot name="header-actions" />
              <button
                v-if="showCloseButton"
                class="sheet-close-btn"
                title="Close"
                aria-label="Close"
                @click="closeSheet"
              >
                <X :size="18" />
              </button>
            </div>
          </div>
        </div>

        <!-- Scrollable Content -->
        <div class="sheet-scrollable-content">
          <slot />
        </div>

        <!-- Optional Footer -->
        <div v-if="$slots.footer" class="sheet-footer">
          <slot name="footer" />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.bottom-sheet-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background-color: rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  animation: fadeIn 0.2s ease-out;
  touch-action: none;
}

@keyframes fadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.bottom-sheet-container {
  width: 100%;
  max-width: 600px;
  margin: 0 auto;
  border-top-left-radius: 20px;
  border-top-right-radius: 20px;
  box-shadow: 0 -8px 30px rgba(0, 0, 0, 0.5);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  will-change: height;
  padding-bottom: max(12px, var(--safe-bottom));
  animation: slideUp 0.26s cubic-bezier(0.16, 1, 0.3, 1);
}

@keyframes slideUp {
  from {
    transform: translateY(100%);
  }
  to {
    transform: translateY(0);
  }
}

.glass-sheet {
  background: rgba(18, 24, 38, 0.96);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);
  border-top: 1px solid rgba(255, 255, 255, 0.14);
  border-left: 1px solid rgba(255, 255, 255, 0.08);
  border-right: 1px solid rgba(255, 255, 255, 0.08);
}

.sheet-drag-handle-zone {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-top: 10px;
  padding-bottom: 8px;
  padding-left: 16px;
  padding-right: 16px;
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.sheet-drag-handle-zone:active {
  cursor: grabbing;
}

.sheet-pill-handle {
  width: 36px;
  height: 4px;
  border-radius: 999px;
  background-color: rgba(255, 255, 255, 0.3);
  margin-bottom: 10px;
  transition: background-color 0.15s ease;
}

.sheet-drag-handle-zone:active .sheet-pill-handle {
  background-color: rgba(255, 255, 255, 0.6);
}

.sheet-header {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 36px;
}

.sheet-title {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0;
  letter-spacing: -0.01em;
}

.sheet-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sheet-close-btn {
  width: 36px;
  height: 36px;
  min-width: 36px;
  min-height: 36px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.sheet-close-btn:hover {
  color: var(--text-primary);
  background: rgba(255, 255, 255, 0.12);
}

.sheet-scrollable-content {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 16px;
  -webkit-overflow-scrolling: touch;
}

.sheet-footer {
  padding: 12px 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  display: flex;
  align-items: center;
  gap: 12px;
}
</style>
