<script setup lang="ts">
import { usePdfStore } from '../stores/pdfStore';
import {
  Palette,
  Bold,
  Italic,
  Underline,
  Sliders,
  X,
} from 'lucide-vue-next';

const pdfStore = usePdfStore();

const presetColors = [
  '#2563eb', // Blue
  '#ef4444', // Red
  '#10b981', // Green
  '#f59e0b', // Amber
  '#8b5cf6', // Violet
  '#111827', // Black
  '#ffffff', // White
];

const selectColor = (color: string) => {
  pdfStore.updateToolSettings({ color });
};

const toggleBold = () => {
  pdfStore.updateToolSettings({ isBold: !pdfStore.toolSettings.isBold });
};

const toggleItalic = () => {
  pdfStore.updateToolSettings({ isItalic: !pdfStore.toolSettings.isItalic });
};

const toggleUnderline = () => {
  pdfStore.updateToolSettings({ isUnderline: !pdfStore.toolSettings.isUnderline });
};

const closePanel = () => {
  pdfStore.setActiveTool('select');
};
</script>

<template>
  <div class="mobile-properties-bar glass-panel" aria-label="Tool Properties">
    <div class="props-scroll-wrapper">
      <!-- Color Picker -->
      <div class="prop-item color-group">
        <span class="prop-label"><Palette :size="13" /> Color</span>
        <div class="color-palette">
          <button
            v-for="color in presetColors"
            :key="color"
            class="color-dot"
            :class="{ active: pdfStore.toolSettings.color === color }"
            :style="{ backgroundColor: color }"
            :title="color"
            @click="selectColor(color)"
          ></button>
          <input
            type="color"
            :value="pdfStore.toolSettings.color"
            class="native-color-picker"
            title="Custom Color"
            @input="(e) => selectColor((e.target as HTMLInputElement).value)"
          />
        </div>
      </div>

      <div class="divider"></div>

      <!-- Stroke Width (Draw / Highlight / Shapes) -->
      <div
        v-if="['draw', 'highlight', 'rect', 'circle', 'line', 'arrow'].includes(pdfStore.activeTool)"
        class="prop-item stroke-group"
      >
        <span class="prop-label"><Sliders :size="13" /> Size ({{ pdfStore.toolSettings.strokeWidth }}px)</span>
        <input
          type="range"
          min="1"
          max="24"
          :value="pdfStore.toolSettings.strokeWidth"
          class="range-slider"
          @input="(e) => pdfStore.updateToolSettings({ strokeWidth: Number((e.target as HTMLInputElement).value) })"
        />
      </div>

      <!-- Text Styling -->
      <div v-if="pdfStore.activeTool === 'text'" class="prop-item text-style-group">
        <span class="prop-label">Font</span>
        <select
          :value="pdfStore.toolSettings.fontSize"
          class="font-size-select"
          @change="(e) => pdfStore.updateToolSettings({ fontSize: Number((e.target as HTMLSelectElement).value) })"
        >
          <option :value="12">12px</option>
          <option :value="14">14px</option>
          <option :value="16">16px</option>
          <option :value="18">18px</option>
          <option :value="20">20px</option>
          <option :value="24">24px</option>
          <option :value="32">32px</option>
        </select>

        <div class="text-format-buttons">
          <button
            class="format-btn"
            :class="{ active: pdfStore.toolSettings.isBold }"
            title="Bold"
            @click="toggleBold"
          >
            <Bold :size="14" />
          </button>
          <button
            class="format-btn"
            :class="{ active: pdfStore.toolSettings.isItalic }"
            title="Italic"
            @click="toggleItalic"
          >
            <Italic :size="14" />
          </button>
          <button
            class="format-btn"
            :class="{ active: pdfStore.toolSettings.isUnderline }"
            title="Underline"
            @click="toggleUnderline"
          >
            <Underline :size="14" />
          </button>
        </div>
      </div>

      <div class="divider"></div>

      <!-- Opacity Slider -->
      <div class="prop-item opacity-group">
        <span class="prop-label">Opacity ({{ Math.round(pdfStore.toolSettings.opacity * 100) }}%)</span>
        <input
          type="range"
          min="0.1"
          max="1"
          step="0.05"
          :value="pdfStore.toolSettings.opacity"
          class="range-slider"
          @input="(e) => pdfStore.updateToolSettings({ opacity: Number((e.target as HTMLInputElement).value) })"
        />
      </div>

      <!-- Close Button -->
      <button class="close-prop-btn" title="Close Properties" @click="closePanel">
        <X :size="16" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.mobile-properties-bar {
  position: fixed;
  bottom: 66px;
  left: 8px;
  right: 8px;
  z-index: 85;
  background: rgba(17, 24, 39, 0.96);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  padding: 6px 12px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.5);
}

.props-scroll-wrapper {
  display: flex;
  align-items: center;
  gap: 12px;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  padding: 2px 0;
}

.prop-item {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.prop-label {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 0.72rem;
  font-weight: 500;
  color: var(--text-secondary);
  white-space: nowrap;
}

.color-palette {
  display: flex;
  align-items: center;
  gap: 6px;
}

.color-dot {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.2);
  min-width: 20px;
  min-height: 20px;
  padding: 0;
}

.color-dot.active {
  box-shadow: 0 0 0 2px var(--bg-primary), 0 0 0 4px var(--accent-primary);
  transform: scale(1.15);
}

.native-color-picker {
  width: 22px;
  height: 22px;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  border-radius: 4px;
}

.divider {
  width: 1px;
  height: 20px;
  background: var(--border-color);
  flex-shrink: 0;
}

.range-slider {
  width: 80px;
  height: 4px;
  accent-color: var(--accent-primary);
}

.font-size-select {
  padding: 2px 6px;
  font-size: 0.74rem;
  border-radius: 4px;
  background: var(--bg-tertiary);
}

.text-format-buttons {
  display: flex;
  gap: 2px;
}

.format-btn {
  width: 28px;
  height: 28px;
  min-width: 28px;
  min-height: 28px;
  border-radius: 4px;
  color: var(--text-secondary);
  background: rgba(255, 255, 255, 0.05);
}

.format-btn.active {
  background: var(--accent-primary);
  color: #ffffff;
}

.close-prop-btn {
  width: 28px;
  height: 28px;
  min-width: 28px;
  min-height: 28px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
  color: var(--text-secondary);
  margin-left: auto;
  flex-shrink: 0;
}

.close-prop-btn:hover {
  color: var(--text-primary);
  background: rgba(255, 255, 255, 0.15);
}
</style>
