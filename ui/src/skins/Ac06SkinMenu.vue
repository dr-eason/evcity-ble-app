<template>
  <!-- 设置菜单页的 7 套非经典皮肤人机交互（AC06 与 M01 共用同一套交互模型）：
       - cockpit：顶部分类筛选胶囊栏 + 双列大磁贴网格
       - nordic ：手风琴折叠分组卡片（支持一键全部展开/收起）
       - matrix ：实时关键字搜索过滤框 + 高密度终端参数表
       - prism  ：左右双栏分屏（左侧竖向分组栏 + 右侧联动毛玻璃面板，单屏免长滚）
       - retro  ：工业编号铭牌（01/02/03…）+ 3D 微凸物理键帽行
       - bento  ：圆角分组画板 + 紧凑双列彩色小磁贴画廊
       - elder  ：常用设置大字优先 + 一键展开/收起全部高级工程项 -->
  <section class="body settings" :class="'menu-' + layout">
    <p v-if="topWarn" class="note" :class="{ warn: topWarnTone }">{{ topWarn }}</p>

    <!-- ================= 1. 超跑座舱：分类筛选胶囊 + 双列磁贴网格 ================= -->
    <template v-if="layout === 'cockpit'">
      <div class="ck-cat-bar" role="tablist">
        <button type="button" class="ck-cat-pill" :class="{ on: activeGroup === -1 }" @click="activeGroup = -1">
          {{ t('全部') }}
        </button>
        <button v-for="(g, idx) in groups" :key="g.title" type="button" class="ck-cat-pill"
                :class="{ on: activeGroup === idx }" @click="activeGroup = idx">
          {{ t(g.title) }}
        </button>
      </div>

      <div class="ck-bento-grid">
        <button v-for="item in cockpitItems" :key="item.id" type="button"
                class="card ck-tile" :class="{ span2: item.wide }" @click="item.run()">
          <div class="ck-tile-top">
            <span class="ck-tile-dot" :style="item.swatch ? { background: item.swatch } : null"></span>
            <em class="ck-tile-val" dir="ltr">{{ item.value }}</em>
          </div>
          <strong class="ck-tile-title">{{ t(item.title) }}</strong>
          <small v-if="item.sub" class="ck-tile-sub">{{ item.subTranslated ? item.sub : t(item.sub) }}</small>
        </button>
      </div>
    </template>

    <!-- ================= 2. 极简触控：手风琴折叠分组 ================= -->
    <template v-else-if="layout === 'nordic'">
      <div class="nd-acc-toolbar">
        <button type="button" class="text nd-acc-toggle" @click="toggleAllNordic">
          {{ allOpen ? t('全部收起') : t('全部展开') }}
        </button>
      </div>

      <div v-for="(g, idx) in groups" :key="g.title" class="card nd-acc-card">
        <button type="button" class="nd-acc-head" :aria-expanded="isOpen(idx) ? 'true' : 'false'" @click="flipGroup(idx)">
          <span>
            <strong>{{ t(g.title) }}</strong>
            <small>{{ g.rows.length }}</small>
          </span>
          <em class="nd-chevron" :class="{ open: isOpen(idx) }">⌄</em>
        </button>
        <div v-if="isOpen(idx)" class="nd-acc-body">
          <button v-for="item in g.rows" :key="item.id" type="button" class="nd-acc-row" @click="item.run()">
            <span>
              <strong>{{ t(item.title) }}</strong>
              <small v-if="item.sub">{{ item.subTranslated ? item.sub : t(item.sub) }}</small>
            </span>
            <em dir="ltr">
              <i v-if="item.swatch" class="swatch" :style="{ background: item.swatch }"></i>{{ item.value }}
            </em>
          </button>
        </div>
      </div>
    </template>

    <!-- ================= 3. 商务稳重（biz）：左右双栏行政目录工作台 ================= -->
    <template v-else-if="layout === 'biz'">
      <div class="pr-split-menu">
        <aside class="pr-split-nav" role="tablist">
          <button v-for="(g, idx) in groups" :key="g.title" type="button" class="pr-split-tab bz-dir-tab"
                  :class="{ on: splitIdx === idx }" @click="splitIdx = idx">
            <span>{{ t(g.title) }}</span>
            <small>{{ g.rows.length }}</small>
          </button>
        </aside>
        <div class="pr-split-pane">
          <button v-for="item in currentSplitGroup.rows" :key="item.id" type="button"
                  class="card pr-pane-item bz-pane-row" @click="item.run()">
            <div class="pr-pane-head">
              <strong>{{ t(item.title) }}</strong>
              <em dir="ltr"><i v-if="item.swatch" class="swatch" :style="{ background: item.swatch }"></i>{{ item.value }}</em>
            </div>
            <small v-if="item.sub">{{ item.subTranslated ? item.sub : t(item.sub) }}</small>
          </button>
        </div>
      </div>
    </template>

    <!-- ================= 4. 复古风尚（retro）：黄铜编号铭牌 + 实体键帽列表 ================= -->
    <template v-else-if="layout === 'retro'">
      <div v-for="(g, gIdx) in groups" :key="g.title" class="rt-menu-sec">
        <p class="rt-sec-label" dir="ltr">0{{ gIdx + 1 }} // {{ t(g.title) }}</p>
        <div class="rt-key-stack">
          <button v-for="(item, rIdx) in g.rows" :key="item.id" type="button"
                  class="card rt-menu-key" @click="item.run()">
            <i class="rt-key-code" dir="ltr">{{ gIdx + 1 }}.{{ rIdx + 1 }}</i>
            <span class="rt-key-meta">
              <strong>{{ t(item.title) }}</strong>
              <small v-if="item.sub">{{ item.subTranslated ? item.sub : t(item.sub) }}</small>
            </span>
            <em class="rt-key-val" dir="ltr">
              <i v-if="item.swatch" class="swatch" :style="{ background: item.swatch }"></i>{{ item.value }}
            </em>
          </button>
        </div>
      </div>
    </template>

    <!-- ================= 5. 萌趣可爱（cute）：云朵圆角画板 + 软糖双列磁贴 ================= -->
    <template v-else-if="layout === 'cute'">
      <div v-for="g in groups" :key="g.title" class="card bt-board">
        <p class="bt-board-title">✦ {{ t(g.title) }}</p>
        <div class="bt-board-grid">
          <button v-for="item in g.rows" :key="item.id" type="button"
                  class="bt-cell-btn" :class="{ span2: item.wide }" @click="item.run()">
            <div class="bt-cell-top">
              <strong>{{ t(item.title) }}</strong>
              <i v-if="item.swatch" class="swatch" :style="{ background: item.swatch }"></i>
            </div>
            <em dir="ltr">{{ item.value }}</em>
          </button>
        </div>
      </div>
    </template>

    <!-- ================= 6. 小清新（fresh）：微风胶囊标签切换 + 轻盈留白卡片 ================= -->
    <template v-else-if="layout === 'fresh'">
      <div class="ck-cat-bar" role="tablist">
        <button v-for="(g, idx) in groups" :key="g.title" type="button" class="ck-cat-pill"
                :class="{ on: splitIdx === idx }" @click="splitIdx = idx">
          {{ t(g.title) }}
        </button>
      </div>
      <div class="pr-split-pane">
        <button v-for="item in currentSplitGroup.rows" :key="item.id" type="button"
                class="card pr-pane-item" @click="item.run()">
          <div class="pr-pane-head">
            <strong>{{ t(item.title) }}</strong>
            <em dir="ltr"><i v-if="item.swatch" class="swatch" :style="{ background: item.swatch }"></i>{{ item.value }}</em>
          </div>
          <small v-if="item.sub">{{ item.subTranslated ? item.sub : t(item.sub) }}</small>
        </button>
      </div>
    </template>

    <!-- ================= 7. 极客矩阵：即时关键字搜索 + 高密度参数表 ================= -->
    <template v-else>
      <div class="mx-search-wrap">
        <input v-model.trim="query" class="field mx-search" type="search" autocomplete="off" spellcheck="false"
               :placeholder="t('搜索设置项…')">
      </div>

      <template v-for="g in filteredGroups" :key="g.title">
        <p class="group-title">[{{ t(g.title) }}]</p>
        <div class="group mx-param-group">
          <button v-for="item in g.rows" :key="item.id" type="button" class="card device mx-param-row" @click="item.run()">
            <span>
              <strong>{{ t(item.title) }}</strong>
              <small v-if="item.sub">{{ item.subTranslated ? item.sub : t(item.sub) }}</small>
            </span>
            <em class="ver" dir="ltr">
              <i v-if="item.swatch" class="swatch" :style="{ background: item.swatch }"></i>{{ item.value }}
            </em>
          </button>
        </div>
      </template>
    </template>

    <button class="text alone" @click="$emit('disconnect')">{{ t('断开蓝牙') }}</button>
  </section>
</template>

<script setup>
import { computed, reactive, ref } from "vue";

const props = defineProps({
  layout: { type: String, required: true },
  groups: { type: Array, required: true },
  topWarn: { type: String, default: "" },
  topWarnTone: { type: Boolean, default: false },
  t: { type: Function, required: true },
});

defineEmits(["disconnect"]);

/* 超跑座舱：分类索引 */
const activeGroup = ref(-1);
const cockpitItems = computed(() => {
  if (activeGroup.value < 0 || !props.groups[activeGroup.value]) {
    return props.groups.flatMap((g) => g.rows);
  }
  return props.groups[activeGroup.value].rows;
});

/* 极简触控：手风琴折叠 */
const openMap = reactive({ 0: true, 4: true });
function isOpen(idx) {
  return !!openMap[idx];
}
function flipGroup(idx) {
  openMap[idx] = !openMap[idx];
}
const allOpen = computed(() => props.groups.every((_, idx) => !!openMap[idx]));
function toggleAllNordic() {
  const next = !allOpen.value;
  props.groups.forEach((_, idx) => { openMap[idx] = next; });
}

/* 流光玻璃：左右分栏索引 */
const splitIdx = ref(0);
const currentSplitGroup = computed(() => props.groups[splitIdx.value] || props.groups[0] || { rows: [] });

/* 关怀大字：常用优先 + 全部高级项开关 */
const elderAll = ref(false);
const COMMON_IDS = new Set(["imax", "plug", "pay", "par", "wifi", "skin", "rename", "ota", "appver"]);
const elderRows = computed(() => {
  const flat = props.groups.flatMap((g) => g.rows);
  if (elderAll.value) return flat;
  const common = flat.filter((r) => COMMON_IDS.has(r.id));
  return common.length ? common : flat.slice(0, 6);
});

/* 极客矩阵：实时搜索过滤 */
const query = ref("");
const filteredGroups = computed(() => {
  const q = query.value.toLowerCase();
  if (!q) return props.groups;
  return props.groups
    .map((g) => ({
      title: g.title,
      rows: g.rows.filter((item) => {
        const title = String(props.t(item.title) || "").toLowerCase();
        const raw = String(item.title || "").toLowerCase();
        const sub = String(item.sub ? (item.subTranslated ? item.sub : props.t(item.sub)) : "").toLowerCase();
        const val = String(item.value || "").toLowerCase();
        return title.includes(q) || raw.includes(q) || sub.includes(q) || val.includes(q);
      }),
    }))
    .filter((g) => g.rows.length > 0);
});
</script>

<style>
/* 超跑座舱 */
.ck-cat-bar { display: flex; gap: 8px; overflow-x: auto; padding: 2px 2px 6px; -webkit-overflow-scrolling: touch; scrollbar-width: none; }
.ck-cat-bar::-webkit-scrollbar { display: none; }
.ck-cat-pill {
  flex: none; padding: 7px 14px; border-radius: 999px;
  border: 1px solid var(--border); background: var(--surface); color: var(--text-2);
  font-size: 13px; font-weight: 650; -webkit-tap-highlight-color: transparent;
}
.ck-cat-pill.on { background: var(--accent-grad); border-color: var(--accent); color: var(--on-accent); font-weight: 750; box-shadow: var(--accent-shadow); }
.ck-bento-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.ck-tile { display: flex; flex-direction: column; justify-content: space-between; gap: 6px; padding: 14px; min-height: 98px; }
.ck-tile.span2 { grid-column: 1 / -1; min-height: auto; }
.ck-tile-top { width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 6px; }
.ck-tile-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); flex: none; }
.ck-tile-val { font-style: normal; font-size: 12px; font-weight: 750; color: var(--accent-text); max-width: 80%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ck-tile-title { font-size: 15px; font-weight: 720; color: var(--text); line-height: 1.25; overflow-wrap: anywhere; }
.ck-tile-sub { font-size: 12px; color: var(--text-3); line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }

/* 极简触控手风琴 */
.nd-acc-toolbar { display: flex; justify-content: flex-end; margin-bottom: -4px; }
.nd-acc-toggle { font-size: 13px; padding: 4px 6px; }
.nd-acc-card { padding: 0; overflow: hidden; }
.nd-acc-head { width: 100%; padding: 16px 18px; border: 0; background: transparent; display: flex; justify-content: space-between; align-items: center; text-align: start; }
.nd-acc-head span { display: flex; align-items: center; gap: 8px; }
.nd-acc-head strong { font-size: 16px; font-weight: 750; color: var(--text); }
.nd-acc-head small { padding: 2px 8px; border-radius: 999px; background: var(--surface-2); color: var(--text-3); font-size: 12px; font-weight: 700; }
.nd-acc-body { display: flex; flex-direction: column; border-top: 1px solid var(--border-2); }
.nd-acc-row { width: 100%; padding: 14px 18px; border: 0; background: transparent; text-align: start; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.nd-acc-row + .nd-acc-row { border-top: 1px solid var(--border-2); }
.nd-acc-row:active { background: var(--surface-2); }
.nd-acc-row strong { display: block; font-size: 15px; font-weight: 650; color: var(--text); }
.nd-acc-row small { display: block; margin-top: 3px; font-size: 12px; color: var(--text-3); line-height: 1.35; }
.nd-acc-row em { font-style: normal; font-size: 13px; font-weight: 700; color: var(--accent-text); max-width: 48%; text-align: end; overflow-wrap: anywhere; }

/* 流光玻璃左右双栏分屏 */
.pr-split-menu { display: grid; grid-template-columns: 94px minmax(0, 1fr); gap: 10px; align-items: start; }
.pr-split-nav { display: flex; flex-direction: column; gap: 6px; position: sticky; top: 8px; }
.pr-split-tab {
  padding: 12px 8px; border-radius: 16px; border: 1px solid var(--border);
  background: var(--surface); color: var(--text-2); text-align: start;
  display: flex; flex-direction: column; gap: 3px; -webkit-tap-highlight-color: transparent;
}
.pr-split-tab span { font-size: 13px; font-weight: 700; line-height: 1.25; }
.pr-split-tab small { font-size: 11px; color: var(--text-3); }
.pr-split-tab.on { background: var(--accent-grad); border-color: transparent; color: var(--on-accent); box-shadow: var(--accent-shadow); }
.pr-split-tab.on small { color: inherit; opacity: 0.85; }
.pr-split-pane { display: flex; flex-direction: column; gap: 8px; }
.pr-pane-item { display: flex; flex-direction: column; gap: 4px; padding: 13px 14px; }
.pr-pane-head { width: 100%; display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.pr-pane-head strong { font-size: 14.5px; font-weight: 720; color: var(--text); }
.pr-pane-head em { font-style: normal; font-size: 12.5px; font-weight: 750; color: var(--accent-text); text-align: end; }
.pr-pane-item small { font-size: 12px; color: var(--text-3); line-height: 1.32; }

/* 机械拟物铭牌拨码 */
.rt-menu-sec { display: flex; flex-direction: column; gap: 6px; }
.rt-sec-label { margin: 4px 0 2px; font-family: monospace; font-size: 12px; font-weight: 800; color: var(--accent-text); letter-spacing: 0.06em; }
.rt-key-stack { display: flex; flex-direction: column; gap: 8px; }
.rt-menu-key { display: flex; align-items: center; gap: 10px; padding: 12px 13px; }
.rt-menu-key:active { transform: translateY(2px); }
.rt-key-code {
  flex: none; font-style: normal; font-family: monospace; font-size: 11px; font-weight: 800;
  padding: 4px 6px; border-radius: 5px; background: var(--surface-2); border: 1px solid var(--border); color: var(--text-2);
}
.rt-key-meta { flex: 1; min-width: 0; }
.rt-key-meta strong { display: block; font-size: 14.5px; font-weight: 750; color: var(--text); }
.rt-key-meta small { display: block; margin-top: 2px; font-size: 12px; color: var(--text-3); line-height: 1.3; }
.rt-key-val { font-style: normal; font-family: monospace; font-size: 12.5px; font-weight: 750; color: var(--accent-text); max-width: 42%; text-align: end; overflow-wrap: anywhere; }

/* 磁贴看板画廊板 */
.bt-board { padding: 14px; display: flex; flex-direction: column; gap: 10px; }
.bt-board-title { margin: 0; font-size: 13px; font-weight: 800; color: var(--accent-text); padding: 0 2px; }
.bt-board-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.bt-cell-btn {
  padding: 12px; border-radius: 18px; border: 1px solid var(--border); background: var(--surface-2);
  display: flex; flex-direction: column; justify-content: space-between; gap: 6px; text-align: start; min-height: 70px;
}
.bt-cell-btn.span2 { grid-column: 1 / -1; min-height: auto; }
.bt-cell-top { width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 6px; }
.bt-cell-btn strong { font-size: 14px; font-weight: 720; color: var(--text); line-height: 1.25; }
.bt-cell-btn em { font-style: normal; font-size: 12px; font-weight: 750; color: var(--accent-text); overflow-wrap: anywhere; }

/* 关怀大字 */
.el-sec-head { margin: 0; font-size: 20px; font-weight: 850; color: var(--accent-text); }
.el-menu-list { display: flex; flex-direction: column; gap: 10px; }
.el-menu-btn { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 18px; }
.el-menu-txt { flex: 1; min-width: 0; }
.el-menu-txt strong { display: block; font-size: 20px; font-weight: 850; color: var(--text); }
.el-menu-txt small { display: block; margin-top: 4px; font-size: 15px; color: var(--text-2); line-height: 1.38; }
.el-menu-btn em { font-style: normal; font-size: 17px; font-weight: 850; color: var(--accent-text); text-align: end; max-width: 44%; overflow-wrap: anywhere; }
.bz-dir-tab { border-radius: 8px; }
.bz-pane-row { border-inline-start: 2.5px solid var(--accent-border); }

/* 极客矩阵 */
.mx-search-wrap { margin-bottom: 2px; }
.mx-search { font-size: 14px; padding: 11px 13px; }
.mx-param-row { padding: 11px 14px !important; }
.mx-param-row strong { font-size: 14px; }
.mx-param-row em { font-family: monospace; font-size: 13px; }
</style>
