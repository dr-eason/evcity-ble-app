<template>
  <!-- 双层换肤工作台（8 套独立排版/交互皮肤 × 每套专属 4 种配套颜色 = 32 套主题，浅色在前、深色在后，AC06 与 M01 共用）：
       第一层：置于上方黄金热区联动展示当前所选布局的 4 套专属配套颜色（前 2 浅色 + 后 2 深色）；
       第二层：双列 8 格骨架卡，展示每套布局真实导航结构与当前选中配色；
       首次启动引导模式（firstLaunch）：预选默认「超跑座舱 · 熔岩炭黑」，底部悬浮「确认并进入使用」按钮。 -->
  <div class="skin-picker" :class="{ 'is-first-launch': firstLaunch }">
    <div v-if="firstLaunch" class="skin-welcome">
      <strong>{{ t('欢迎使用 · 请先选择界面皮肤') }}</strong>
      <p class="note">{{ t('首次启动请选择您喜欢的布局风格与配套颜色（默认：超跑座舱 · 熔岩炭黑），后续可随时切换。') }}</p>
    </div>
    <p v-else class="note">{{ t('选择一套布局与交互风格，并在下方切换它的 4 种专属配套颜色。修改立即生效并自动记住。') }}</p>

    <!-- 当前所选布局皮肤的 4 套专属配套颜色（浅色在前，深色在后） -->
    <div class="palette-panel">
      <div class="palette-head">
        <p class="label">{{ t(activeLayout.name) }} · {{ t('配套颜色') }}</p>
        <small class="palette-count">{{ t('4 种配色') }}</small>
      </div>
      <div class="palette-grid" role="radiogroup" :aria-label="t('配套颜色')">
        <button v-for="pal in activePalettes" :key="pal.id" type="button" class="palette-chip"
                :class="{ on: activePaletteId === pal.id }" role="radio"
                :aria-checked="activePaletteId === pal.id ? 'true' : 'false'"
                @click="$emit('select', pal.id)">
          <span class="palette-dots" aria-hidden="true"
                :style="{
                  background: pal.preview.bg,
                  borderColor: pal.scheme === 'light' ? 'rgba(17,24,39,0.14)' : 'rgba(255,255,255,0.18)',
                }">
            <i :style="{ background: pal.preview.accent }"></i>
            <span class="palette-subdots">
              <b :style="{ background: pal.preview.card2 }"></b>
              <u :style="{ background: pal.preview.ok }"></u>
            </span>
          </span>
          <span class="palette-info">
            <span class="palette-name-row">
              <strong>{{ t(pal.name) }}</strong>
              <b class="palette-mode">{{ t(pal.modeLabel) }}</b>
            </span>
            <small>{{ t(pal.desc) }}</small>
          </span>
          <em v-if="activePaletteId === pal.id" class="palette-mark">✓</em>
        </button>
      </div>
    </div>

    <!-- 8 套独立排版与人机交互布局（双列网格，微缩图实时映射各自记忆的专属配色） -->
    <div class="palette-head">
      <p class="label">{{ t('布局与交互风格') }}</p>
      <small class="palette-count">8</small>
    </div>
    <div class="skin-grid" role="radiogroup" :aria-label="t('界面皮肤')">
      <button v-for="item in layouts" :key="item.id" type="button" class="skin-card layout-card"
              :class="{ on: layoutId === item.id }" role="radio"
              :aria-checked="layoutId === item.id ? 'true' : 'false'"
              @click="$emit('select-layout', item.id)">
        <div class="skin-card-head">
          <span class="skin-mock" :class="'mock-' + item.mockKind" aria-hidden="true"
                :style="{
                  background: layoutPal(item.id).preview.bg,
                  borderColor: layoutPal(item.id).scheme === 'light' ? 'rgba(17,24,39,0.14)' : 'rgba(255,255,255,0.16)',
                }">
            <!-- 1. 超跑座舱：中央圆环仪表 + 悬浮胶囊岛 -->
            <template v-if="item.mockKind === 'cockpit'">
              <span class="mock-ck-ring" :style="{ borderColor: layoutPal(item.id).preview.accent }">
                <i :style="{ background: layoutPal(item.id).preview.ok }"></i>
              </span>
              <span class="mock-ck-dock" :style="{ background: layoutPal(item.id).preview.card2, borderColor: layoutPal(item.id).preview.accent }"></span>
            </template>

            <!-- 2. 经典卡片：顶栏 + 列表 + 贴底三栏 -->
            <template v-else-if="item.mockKind === 'classic'">
              <span class="skin-mock-top">
                <i class="skin-mock-logo" :style="{ background: layoutPal(item.id).preview.accent }"></i>
                <i class="skin-mock-pill" :style="{ borderColor: layoutPal(item.id).preview.accent }"></i>
              </span>
              <span class="skin-mock-hero" :style="{ background: layoutPal(item.id).preview.card }">
                <i class="skin-mock-dot" :style="{ background: layoutPal(item.id).preview.ok }"></i>
                <i class="skin-mock-line" :style="{ background: layoutPal(item.id).preview.text }"></i>
              </span>
              <span class="skin-mock-tabs" :style="{ background: layoutPal(item.id).preview.card2 }">
                <i :style="{ background: layoutPal(item.id).preview.accent }"></i><i></i><i></i>
              </span>
            </template>

            <!-- 3. 极简触控：顶部分段条 + 大字报无底栏 -->
            <template v-else-if="item.mockKind === 'nordic'">
              <span class="mock-nd-seg" :style="{ background: layoutPal(item.id).preview.card2 }">
                <i :style="{ background: layoutPal(item.id).preview.accent }"></i><i></i><i></i>
              </span>
              <span class="mock-nd-poster" :style="{ background: layoutPal(item.id).preview.card }">
                <b :style="{ background: layoutPal(item.id).preview.text }"></b>
                <em :style="{ background: layoutPal(item.id).preview.accent }"></em>
              </span>
            </template>

            <!-- 4. 极客矩阵：左侧竖向导轨 + 切角遥测屏 -->
            <template v-else-if="item.mockKind === 'matrix'">
              <span class="mock-mx-layout">
                <span class="mock-mx-rail" :style="{ borderColor: layoutPal(item.id).preview.accent }">
                  <i :style="{ background: layoutPal(item.id).preview.accent }"></i><i></i><i></i>
                </span>
                <span class="mock-mx-body">
                  <b :style="{ background: layoutPal(item.id).preview.card, borderColor: layoutPal(item.id).preview.accent }"></b>
                  <em :style="{ background: layoutPal(item.id).preview.accent }"></em>
                </span>
              </span>
            </template>

            <!-- 5. 复古风尚：顶部带 LED 机械琴键 + 双线铭牌模拟表盘 -->
            <template v-else-if="item.mockKind === 'retro'">
              <span class="mock-rt-keys">
                <i :style="{ borderColor: layoutPal(item.id).preview.accent, background: layoutPal(item.id).preview.card }"><u :style="{ background: layoutPal(item.id).preview.accent }"></u></i>
                <i :style="{ background: layoutPal(item.id).preview.card }"></i>
                <i :style="{ background: layoutPal(item.id).preview.card }"></i>
              </span>
              <span class="mock-rt-lcd" :style="{ background: layoutPal(item.id).preview.card2, borderColor: layoutPal(item.id).preview.accent }">
                <b :style="{ background: layoutPal(item.id).preview.accent }"></b>
              </span>
            </template>

            <!-- 6. 小清新：三视窗微风胶囊 + 晨露呼吸环 + 居中短坞 -->
            <template v-else-if="item.mockKind === 'fresh'">
              <span class="mock-pr-pills">
                <i :style="{ background: layoutPal(item.id).preview.accent }"></i><i></i><i></i>
              </span>
              <span class="mock-pr-orb" :style="{ borderColor: layoutPal(item.id).preview.accent, background: layoutPal(item.id).preview.card2 }"></span>
              <span class="mock-pr-dock" :style="{ background: layoutPal(item.id).preview.accent }"></span>
            </template>

            <!-- 7. 萌趣可爱：圆润云朵软糖卡 + 右侧糖果气泡坞 -->
            <template v-else-if="item.mockKind === 'cute'">
              <span class="mock-bt-wrap">
                <span class="mock-ct-cloud" :style="{ background: layoutPal(item.id).preview.card, borderColor: layoutPal(item.id).preview.accent }">
                  <b :style="{ background: layoutPal(item.id).preview.accent }"></b>
                  <i :style="{ background: layoutPal(item.id).preview.card2 }"></i>
                </span>
                <span class="mock-bt-dock" :style="{ borderColor: layoutPal(item.id).preview.accent, background: layoutPal(item.id).preview.card }">
                  <u :style="{ background: layoutPal(item.id).preview.accent }"></u><u></u>
                </span>
              </span>
            </template>

            <!-- 8. 商务稳重：顶金线行政双栏看板 + 稳重底栏 -->
            <template v-else>
              <span class="mock-bz-hero" :style="{ background: layoutPal(item.id).preview.card, borderTopColor: layoutPal(item.id).preview.accent }">
                <b :style="{ background: layoutPal(item.id).preview.text }"></b>
                <i :style="{ background: layoutPal(item.id).preview.accent }"></i>
              </span>
              <span class="mock-bz-kpis">
                <i :style="{ background: layoutPal(item.id).preview.card2 }"></i>
                <i :style="{ background: layoutPal(item.id).preview.card2 }"></i>
              </span>
            </template>
          </span>

          <span class="skin-check" :class="{ on: layoutId === item.id }" aria-hidden="true">{{ layoutId === item.id ? '✓' : '' }}</span>
        </div>

        <span class="skin-meta">
          <span class="skin-title-row">
            <strong>{{ t(item.name) }}</strong>
            <b class="skin-badge">{{ t(item.tag) }}</b>
          </span>
          <span class="layout-dots" aria-hidden="true">
            <i v-for="p in item.palettes" :key="p.id"
               :class="{ cur: layoutPal(item.id).id === p.id }"
               :style="{ background: p.preview.accent }"></i>
          </span>
          <small>{{ t(item.desc) }}</small>
        </span>
      </button>
    </div>

    <div v-if="firstLaunch" class="skin-confirm-bar">
      <button type="button" class="go skin-confirm-btn" @click="$emit('confirm')">{{ t('确认并进入使用') }}</button>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { LAYOUT_SKINS, layoutById, paletteById, palettesForLayout, resolvePalette, useSkin } from "./skin.js";

const props = defineProps({
  layoutId: { type: String, default: "cockpit" },
  modelValue: { type: String, required: true },
  firstLaunch: { type: Boolean, default: false },
  t: { type: Function, required: true },
});
defineEmits(["select-layout", "select", "confirm"]);

const { paletteMap } = useSkin();
const layouts = LAYOUT_SKINS;
const activeLayout = computed(() => layoutById(props.layoutId));
const activePalettes = computed(() => palettesForLayout(props.layoutId));
const activePaletteId = computed(() => resolvePalette(props.modelValue, props.layoutId));

function layoutPal(lid) {
  const remembered = lid === props.layoutId ? props.modelValue : paletteMap[lid];
  return paletteById(resolvePalette(remembered, lid));
}
</script>

<style>
.skin-picker { display: flex; flex-direction: column; gap: 12px; }
.skin-welcome {
  display: flex; flex-direction: column; gap: 4px;
  padding: 13px 15px; border-radius: 18px;
  background: var(--surface); border: 1.5px solid var(--accent-border);
  box-shadow: var(--shadow-card);
}
.skin-welcome strong { font-size: 15.5px; font-weight: 800; color: var(--accent-text); }
.skin-welcome .note { font-size: 12.5px; line-height: 1.4; }
.skin-confirm-bar {
  position: sticky; bottom: 0; z-index: 10;
  padding: 10px 0 calc(4px + env(safe-area-inset-bottom));
  background: linear-gradient(180deg, transparent 0%, var(--bg) 28%);
}
.skin-confirm-btn {
  width: 100%; min-height: 50px; font-size: 16px; font-weight: 800;
  box-shadow: var(--shadow-hero);
}
.palette-panel {
  display: flex; flex-direction: column; gap: 8px;
  padding: 12px; border-radius: 20px; background: var(--surface-3); border: 1px solid var(--border);
}
.palette-head { display: flex; justify-content: space-between; align-items: baseline; }
.palette-head .label { margin: 0; }
.palette-count { font-size: 12px; color: var(--text-3); font-weight: 700; }

/* 专属 4 色网格 */
.palette-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.palette-chip {
  display: flex; align-items: flex-start; gap: 9px; padding: 10px; text-align: start;
  background: var(--surface); border: 1.5px solid var(--border); border-radius: 15px;
  box-shadow: var(--shadow-card); position: relative; -webkit-tap-highlight-color: transparent;
}
.palette-chip:active { transform: scale(0.985); }
.palette-chip.on { border-color: var(--accent); background: var(--surface-2); box-shadow: var(--shadow-hero); }
.palette-dots {
  flex: none; width: 32px; height: 32px; border-radius: 9px; padding: 4px;
  border: 1px solid transparent; display: flex; flex-direction: column; justify-content: space-between; margin-top: 1px;
}
.palette-dots > i { width: 100%; height: 8px; border-radius: 3px; display: block; }
.palette-subdots { display: flex; align-items: center; gap: 3px; }
.palette-subdots b { flex: 1; height: 6px; border-radius: 3px; display: block; }
.palette-subdots u { width: 6px; height: 6px; border-radius: 50%; display: block; text-decoration: none; flex: none; }
.palette-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.palette-name-row { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; padding-inline-end: 13px; }
.palette-info strong { font-size: 13.5px; font-weight: 750; color: var(--text); line-height: 1.2; }
.palette-mode { font-size: 10px; font-weight: 650; padding: 1px 5px; border-radius: 999px; background: var(--surface-3); color: var(--text-3); border: 1px solid var(--border); }
.palette-info small { font-size: 11px; line-height: 1.3; color: var(--text-2); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.palette-mark { position: absolute; top: 8px; inset-inline-end: 8px; font-style: normal; font-weight: 800; color: var(--accent-text); font-size: 12px; }

/* 8 套独立布局双列卡片网格 */
.skin-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.skin-card {
  width: 100%; display: flex; flex-direction: column; align-items: stretch; gap: 8px; padding: 12px;
  text-align: start; background: var(--surface); border: 1.5px solid var(--border);
  border-radius: 18px; box-shadow: var(--shadow-card);
  transition: border-color 0.18s ease, background-color 0.18s ease, transform 0.12s ease;
  -webkit-tap-highlight-color: transparent;
}
.skin-card:active { transform: scale(0.985); }
.skin-card.on { border-color: var(--accent); background: var(--surface-2); box-shadow: var(--shadow-hero); }
.skin-card-head { width: 100%; display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }

.skin-mock {
  flex: 1; height: 56px; border-radius: 10px; border: 1px solid transparent; padding: 5px 6px;
  display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; max-width: 104px;
}
.mock-matrix { border-radius: 4px; padding: 0; }
.skin-mock-top { display: flex; justify-content: space-between; align-items: center; }
.skin-mock-logo { width: 20px; height: 4px; border-radius: 2px; }
.skin-mock-pill { width: 12px; height: 4px; border-radius: 999px; border: 1.5px solid transparent; }
.skin-mock-hero { display: flex; align-items: center; gap: 4px; padding: 4px 5px; border-radius: 5px; }
.skin-mock-dot { width: 5px; height: 5px; border-radius: 50%; flex: none; }
.skin-mock-line { width: 28px; height: 4px; border-radius: 2px; opacity: 0.85; }
.skin-mock-tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; padding: 3px 4px; border-radius: 4px; }
.skin-mock-tabs i { height: 3.5px; border-radius: 2px; background: rgba(148, 163, 184, 0.35); }

.mock-cockpit { align-items: center; justify-content: space-between; }
.mock-ck-ring { width: 28px; height: 28px; border-radius: 50%; border: 2.5px solid transparent; display: flex; align-items: center; justify-content: center; }
.mock-ck-ring i { width: 7px; height: 7px; border-radius: 50%; }
.mock-ck-dock { width: 84%; height: 8px; border-radius: 999px; border: 1px solid transparent; }

.mock-nd-seg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; padding: 2px; border-radius: 4px; }
.mock-nd-seg i { height: 4px; border-radius: 2px; background: rgba(148, 163, 184, 0.32); }
.mock-nd-poster { flex: 1; margin-top: 4px; border-radius: 6px; padding: 4px 5px; display: flex; flex-direction: column; justify-content: space-between; }
.mock-nd-poster b { width: 56%; height: 6px; border-radius: 3px; display: block; }
.mock-nd-poster em { width: 100%; height: 7px; border-radius: 3px; display: block; }

.mock-mx-layout { display: flex; width: 100%; height: 100%; }
.mock-mx-rail { width: 16px; border-inline-end: 1px solid transparent; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; }
.mock-mx-rail i { width: 7px; height: 5px; border-radius: 1px; background: rgba(148, 163, 184, 0.35); }
.mock-mx-body { flex: 1; padding: 5px; display: flex; flex-direction: column; justify-content: space-between; }
.mock-mx-body b { height: 18px; border: 1px solid transparent; border-radius: 2px; display: block; }
.mock-mx-body em { height: 7px; border-radius: 2px; display: block; }

/* 小清新微缩图 */
.mock-fresh { align-items: center; border-radius: 14px; }
.mock-pr-pills { width: 100%; display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; }
.mock-pr-pills i { height: 4px; border-radius: 999px; background: rgba(148, 163, 184, 0.3); }
.mock-pr-orb { width: 22px; height: 22px; border-radius: 50%; border: 2px solid transparent; }
.mock-pr-dock { width: 52%; height: 6px; border-radius: 999px; opacity: 0.9; }

/* 复古风尚微缩图 */
.mock-retro { border-radius: 6px; }
.mock-rt-keys { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; }
.mock-rt-keys i { height: 11px; border-radius: 2px; border: 1px solid rgba(128, 128, 128, 0.3); display: flex; align-items: center; justify-content: center; }
.mock-rt-keys u { width: 4px; height: 4px; border-radius: 50%; text-decoration: none; }
.mock-rt-lcd { flex: 1; margin-top: 4px; border-radius: 3px; border: 1px solid transparent; padding: 4px; display: flex; align-items: flex-end; }
.mock-rt-lcd b { width: 70%; height: 7px; border-radius: 2px; display: block; }

/* 萌趣可爱微缩图 */
.mock-cute { padding: 4px; border-radius: 14px; }
.mock-bt-wrap { display: flex; gap: 4px; width: 100%; height: 100%; }
.mock-ct-cloud { flex: 1; border-radius: 10px; border: 1.5px solid transparent; padding: 4px; display: flex; flex-direction: column; justify-content: space-between; }
.mock-ct-cloud b { width: 44%; height: 7px; border-radius: 999px; display: block; }
.mock-ct-cloud i { width: 100%; height: 10px; border-radius: 6px; display: block; }
.mock-bt-dock { width: 10px; border-radius: 999px; border: 1px solid transparent; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; }
.mock-bt-dock u { width: 4px; height: 4px; border-radius: 50%; background: rgba(148, 163, 184, 0.4); text-decoration: none; }

/* 商务稳重微缩图 */
.mock-biz { border-radius: 5px; }
.mock-bz-hero { flex: 1; border-radius: 3px; border-top: 2px solid transparent; padding: 4px 5px; display: flex; align-items: center; justify-content: space-between; gap: 4px; }
.mock-bz-hero b { width: 52%; height: 7px; border-radius: 1px; display: block; }
.mock-bz-hero i { width: 16px; height: 7px; border-radius: 1px; display: block; }
.mock-bz-kpis { display: grid; grid-template-columns: 1fr 1fr; gap: 3px; margin-top: 4px; }
.mock-bz-kpis i { height: 10px; border-radius: 2px; display: block; }

.skin-meta { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.skin-title-row { display: flex; align-items: center; flex-wrap: wrap; gap: 5px; }
.skin-title-row strong { font-size: 14.5px; font-weight: 760; color: var(--text); }
.skin-badge { font-size: 10px; font-weight: 700; padding: 1.5px 6px; border-radius: 999px; background: var(--accent-soft); color: var(--accent-text); }
.layout-dots { display: flex; align-items: center; gap: 5px; margin: 1px 0; }
.layout-dots i { width: 8px; height: 8px; border-radius: 50%; opacity: 0.72; }
.layout-dots i.cur { opacity: 1; transform: scale(1.25); box-shadow: 0 0 0 1.5px var(--surface), 0 0 0 2.5px var(--text-3); }
.skin-meta small { font-size: 11.5px; line-height: 1.34; color: var(--text-2); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.skin-check {
  flex: none; width: 22px; height: 22px; border-radius: 50%; border: 1.5px solid var(--border-strong);
  display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 800; color: var(--on-accent);
}
.skin-check.on { background: var(--accent); border-color: var(--accent); }
</style>
