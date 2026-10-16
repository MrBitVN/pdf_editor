<script setup lang="ts">
import { ref, onMounted, nextTick } from 'vue';
import { X, Check, RotateCcw, PenTool } from 'lucide-vue-next';

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'save', signatureDataUrl: string): void;
}>();

const canvasRef = ref<HTMLCanvasElement | null>(null);
const isDrawing = ref(false);
const hasSignature = ref(false);
const inkColor = ref('#111827'); // Classic black ink
const strokeWidth = ref(3);

const colors = [
  { name: 'Black', value: '#111827' },
  { name: 'Navy Blue', value: '#1d4ed8' },
  { name: 'Dark Red', value: '#b91c1c' },
];

let ctx: CanvasRenderingContext2D | null = null;
let lastX = 0;
let lastY = 0;

const initCanvas = () => {
  if (!canvasRef.value) return;
  const canvas = canvasRef.value;
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;

  ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(dpr, dpr);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }
};

onMounted(() => {
  nextTick(() => {
    initCanvas();
  });
});

const getCanvasPoint = (e: MouseEvent | TouchEvent) => {
  if (!canvasRef.value) return { x: 0, y: 0 };
  const rect = canvasRef.value.getBoundingClientRect();
  if ('touches' in e && e.touches.length > 0) {
    return {
      x: e.touches[0].clientX - rect.left,
      y: e.touches[0].clientY - rect.top,
    };
  } else if ('clientX' in e) {
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }
  return { x: 0, y: 0 };
};

const startDrawing = (e: MouseEvent | TouchEvent) => {
  e.preventDefault();
  isDrawing.value = true;
  const point = getCanvasPoint(e);
  lastX = point.x;
  lastY = point.y;
};

const draw = (e: MouseEvent | TouchEvent) => {
  if (!isDrawing.value || !ctx) return;
  e.preventDefault();
  const point = getCanvasPoint(e);

  ctx.strokeStyle = inkColor.value;
  ctx.lineWidth = strokeWidth.value;

  ctx.beginPath();
  ctx.moveTo(lastX, lastY);
  ctx.lineTo(point.x, point.y);
  ctx.stroke();

  lastX = point.x;
  lastY = point.y;
  hasSignature.value = true;
};

const stopDrawing = () => {
  isDrawing.value = false;
};

const clearCanvas = () => {
  if (!canvasRef.value || !ctx) return;
  ctx.clearRect(0, 0, canvasRef.value.width, canvasRef.value.height);
  hasSignature.value = false;
};

const handleSave = () => {
  if (!canvasRef.value || !hasSignature.value) return;
  const dataUrl = canvasRef.value.toDataURL('image/png');
  emit('save', dataUrl);
  emit('close');
};
</script>

<template>
  <div class="signature-overlay" @click.self="emit('close')">
    <div class="signature-modal glass-panel">
      <!-- Modal Header -->
      <div class="modal-header">
        <div class="modal-title">
          <PenTool :size="18" class="title-icon" />
          <span>Draw Your Signature</span>
        </div>
        <button class="close-btn" title="Close" @click="emit('close')">
          <X :size="20" />
        </button>
      </div>

      <!-- Instructions -->
      <p class="modal-subtitle">Use your finger or stylus to sign inside the box below</p>

      <!-- Signature Pad Canvas -->
      <div class="canvas-wrapper">
        <canvas
          ref="canvasRef"
          class="signature-canvas"
          @mousedown="startDrawing"
          @mousemove="draw"
          @mouseup="stopDrawing"
          @mouseleave="stopDrawing"
          @touchstart="startDrawing"
          @touchmove="draw"
          @touchend="stopDrawing"
        ></canvas>
        <div class="baseline-guide"></div>
        <div v-if="!hasSignature" class="canvas-hint">Sign on the line</div>
      </div>

      <!-- Controls: Ink Color & Clear -->
      <div class="modal-controls">
        <div class="ink-selector">
          <span class="control-label">Ink:</span>
          <button
            v-for="c in colors"
            :key="c.value"
            class="ink-dot"
            :class="{ active: inkColor === c.value }"
            :style="{ backgroundColor: c.value }"
            :title="c.name"
            @click="inkColor = c.value"
          ></button>
        </div>

        <button class="btn-clear" :disabled="!hasSignature" @click="clearCanvas">
          <RotateCcw :size="15" />
          <span>Clear</span>
        </button>
      </div>

      <!-- Actions -->
      <div class="modal-actions">
        <button class="btn-cancel" @click="emit('close')">Cancel</button>
        <button class="btn-insert" :disabled="!hasSignature" @click="handleSave">
          <Check :size="16" />
          <span>Insert Signature</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.signature-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.75);
  backdrop-filter: blur(8px);
  z-index: 200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  animation: fadeIn 0.2s ease-out;
}

.signature-modal {
  width: 100%;
  max-width: 480px;
  background: #111827;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border-color);
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.6);
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.modal-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--text-primary);
}

.title-icon {
  color: var(--accent-primary);
}

.close-btn {
  width: 36px;
  height: 36px;
  border-radius: var(--radius-sm);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
}

.close-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  color: var(--text-primary);
}

.modal-subtitle {
  font-size: 0.82rem;
  color: var(--text-secondary);
  margin-top: -6px;
}

.canvas-wrapper {
  position: relative;
  width: 100%;
  height: 220px;
  background: #ffffff;
  border-radius: var(--radius-md);
  box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.1);
  overflow: hidden;
  touch-action: none;
}

.signature-canvas {
  width: 100%;
  height: 100%;
  cursor: crosshair;
  display: block;
}

.baseline-guide {
  position: absolute;
  bottom: 48px;
  left: 24px;
  right: 24px;
  height: 1px;
  background: rgba(0, 0, 0, 0.15);
  border-bottom: 1px dashed rgba(0, 0, 0, 0.2);
  pointer-events: none;
}

.canvas-hint {
  position: absolute;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 0.78rem;
  color: rgba(0, 0, 0, 0.35);
  font-weight: 500;
  pointer-events: none;
}

.modal-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.ink-selector {
  display: flex;
  align-items: center;
  gap: 8px;
}

.control-label {
  font-size: 0.8rem;
  color: var(--text-secondary);
  font-weight: 500;
}

.ink-dot {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 2px solid transparent;
  transition: transform 0.15s ease;
}

.ink-dot:hover {
  transform: scale(1.15);
}

.ink-dot.active {
  border-color: #ffffff;
  box-shadow: 0 0 0 2px var(--accent-primary);
  transform: scale(1.1);
}

.btn-clear {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.8rem;
  color: var(--text-secondary);
  padding: 6px 12px;
  border-radius: var(--radius-sm);
  background: rgba(255, 255, 255, 0.05);
}

.btn-clear:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.1);
  color: var(--text-primary);
}

.btn-clear:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.modal-actions {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
  padding-top: 4px;
}

.btn-cancel {
  padding: 10px 18px;
  border-radius: var(--radius-sm);
  background: rgba(255, 255, 255, 0.06);
  font-size: 0.88rem;
  font-weight: 600;
  color: var(--text-primary);
}

.btn-cancel:hover {
  background: rgba(255, 255, 255, 0.12);
}

.btn-insert {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 22px;
  border-radius: var(--radius-sm);
  background: var(--accent-gradient);
  color: #ffffff;
  font-size: 0.88rem;
  font-weight: 600;
  box-shadow: 0 4px 12px rgba(99, 102, 241, 0.4);
}

.btn-insert:disabled {
  opacity: 0.4;
  cursor: not-allowed;
  box-shadow: none;
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
</style>
