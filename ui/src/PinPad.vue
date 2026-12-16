<template>
  <!-- 6 位数字密码：六个方格只是显示（不是输入框，拿不到焦点，系统键盘不会弹出来），已经输入的
       位画 ●，下一位要输入的那一格高亮；下面是自己画的数字键盘，每个键都是 button。
       规则在 pin-pad.js，这里只管画和把按键报给上一层。 -->
  <div class="pinpad" dir="ltr">
    <div class="pin-cells" role="img" :aria-label="cellsLabel">
      <span v-for="(cell, i) in cells" :key="i" class="pin-cell" :class="{ filled: cell.filled, on: cell.on }" aria-hidden="true">{{ cell.filled ? '●' : '' }}</span>
    </div>
    <div class="pin-keys">
      <button v-for="key in PAD_KEYS" :key="key" type="button" class="pin-key" :class="{ word: key === 'clear', back: key === 'back' }"
              :disabled="disabled" :aria-label="key === 'back' ? backLabel : null" @click="$emit('key', key)">
        <template v-if="key === 'clear'">{{ clearLabel }}</template>
        <svg v-else-if="key === 'back'" viewBox="0 0 28 20" width="28" height="20" aria-hidden="true">
          <path d="M9 1.5h15.5a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H9L1.5 10z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
          <path d="M13.5 6.5l7 7m0-7l-7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
        </svg>
        <template v-else>{{ key }}</template>
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { PAD_KEYS, pinCells } from "./pin-pad.js";

const props = defineProps({
  value: { type: String, default: "" },        /* 已经输入的数字（只用来数位数，不显示） */
  active: { type: Boolean, default: true },     /* 高亮下一格 */
  disabled: { type: Boolean, default: false },
  clearLabel: { type: String, default: "" },
  backLabel: { type: String, default: "" },
  cellsLabel: { type: String, default: "" },
});
defineEmits(["key"]);
const cells = computed(() => pinCells(props.value, props.active && !props.disabled));
</script>

<style>
.pinpad { display: flex; flex-direction: column; gap: 16px; align-items: center; width: 100%; user-select: none; -webkit-user-select: none; }
.pin-cells { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; width: 100%; max-width: 344px; }
.pin-cell {
  display: flex; align-items: center; justify-content: center; height: 52px;
  background: var(--surface-3, #111); border: 1.5px solid var(--border-strong, #333);
  border-radius: 14px; font-size: 18px; line-height: 1; color: var(--text, #fff);
  box-shadow: var(--shadow-card); transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.pin-cell.filled { border-color: var(--accent-border, #666); background: var(--surface-2, #181e2c); color: var(--accent-text, #f5c400); }
.pin-cell.on { border-color: var(--accent, #f5c400); box-shadow: 0 0 0 3px var(--accent-soft, rgba(245, 196, 0, 0.15)); }
.pin-keys { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; width: 100%; max-width: 344px; }
.pin-key {
  display: flex; align-items: center; justify-content: center; min-height: 60px; padding: 0 4px;
  background: var(--surface, #161616); border: 1px solid var(--border, #2a2a2a); border-radius: 16px;
  font-size: 26px; font-weight: 650; font-variant-numeric: tabular-nums; color: var(--text, #fff);
  box-shadow: var(--shadow-card); touch-action: manipulation; -webkit-tap-highlight-color: transparent;
  transition: transform 0.1s ease, background-color 0.12s ease;
}
.pin-key:active:not(:disabled) { background: var(--accent, #f5c400); border-color: var(--accent, #f5c400); color: var(--on-accent, #000); transform: scale(0.96); }
.pin-key.word { font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }
.pin-key.word, .pin-key.back { background: var(--surface-2, #181e2c); color: var(--text-2, #b4bccb); }
@media (max-height: 640px) {
  .pinpad { gap: 10px; }
  .pin-cell { height: 44px; }
  .pin-keys { gap: 8px; }
  .pin-key { min-height: 50px; font-size: 23px; }
}
@media (max-height: 520px) {
  .pin-cell { height: 38px; }
  .pin-key { min-height: 44px; font-size: 21px; }
}
</style>
