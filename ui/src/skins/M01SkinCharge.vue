<template>
  <!-- M01 十路摩托车充电桩首页的 7 套非经典皮肤交互设计：
       - cockpit：紧凑 HUD 四格参数带 + 圆环插座能量舱矩阵
       - nordic ：大字汇总看板 + 「网格 / 列表」双视图切换
       - matrix ：工业遥测头 + 「全部 / 充电中 / 空闲 / 异常」即时筛选
       - prism  ：顶部「焦点端口流光速控舱」+ 下方 5×2 十路圆球速选矩阵（点球即预览启停，点详情进单路页）
       - retro  ：内凹液晶整桩总表 + 工业配电箱 LED 指示灯开关面板
       - bento  ：三色状态统计魔方磁贴 + 一屏十路紧凑双排矩阵
       - elder  ：特大号单列插座大卡片（46px 超大号码圆牌 + 实心大号防误触启停键） -->
  <section class="body" :class="'m01-charge-' + layout">
    <!-- 1. 超跑座舱整桩 HUD 头 -->
    <div v-if="layout === 'cockpit'" class="card m01-ck-hud">
      <div class="m01-ck-head">
        <div>
          <strong>{{ linkShown || model }}</strong>
          <small dir="ltr">{{ summaryWatts }} · {{ t('充电中 {n} 路', { n: summary.charging }) }}</small>
        </div>
        <span class="fault" :class="{ on: faultText }">{{ faultText || t('无故障') }}</span>
      </div>
      <div class="m01-ck-metrics">
        <span><small>{{ t('固件') }}</small><b dir="ltr">{{ fwLabel }}</b></span>
        <span><small>{{ t('母线电压') }}</small><b dir="ltr">{{ busText }}</b></span>
        <span><small>{{ t('板温') }}</small><b dir="ltr">{{ tempText }}</b></span>
        <span><small>{{ t('市电') }}</small><b :class="{ bad: sysSeen && !sys.mains }">{{ mainsText }}</b></span>
      </div>
    </div>

    <!-- 2. 极简触控大字汇总看板 + 视图切换 -->
    <div v-else-if="layout === 'nordic'" class="card m01-nd-hero">
      <div class="m01-nd-top">
        <span class="fault" :class="{ on: faultText }">{{ faultText || t('无故障') }}</span>
        <button type="button" class="m01-nd-viewbtn" @click="listView = !listView">
          {{ listView ? t('网格视图') : t('列表视图') }}
        </button>
      </div>
      <div class="m01-nd-main">
        <div>
          <small>{{ t('{n} 路输出', { n: portCards.length }) }}</small>
          <strong>{{ t('充电中 {n} 路', { n: summary.charging }) }}</strong>
        </div>
        <b class="m01-nd-watts" dir="ltr">{{ summaryWatts }}</b>
      </div>
      <button type="button" class="m01-nd-more" @click="showStationDetail = !showStationDetail">
        <span>{{ linkShown || model }} · {{ mainsText }} · {{ t(ocppText) }}</span>
        <em>{{ showStationDetail ? '▴' : '▾' }}</em>
      </button>
      <div v-if="showStationDetail" class="m01-nd-detail">
        <span>{{ t('固件') }}: <b dir="ltr">{{ fwLabel }}</b></span>
        <span>{{ t('母线电压') }}: <b dir="ltr">{{ busText }}</b></span>
        <span>{{ t('板温') }}: <b dir="ltr">{{ tempText }}</b></span>
        <span>{{ t('充电桩时间') }}: <b dir="ltr">{{ clock || t('时间未同步') }}</b></span>
      </div>
    </div>

    <!-- 3. 小清新（fresh）：顶部焦点端口速控舱 + 5×2 十路晨露圆球矩阵 -->
    <template v-else-if="layout === 'fresh'">
      <div class="card m01-pr-inspector" v-if="focusedPort">
        <div class="m01-pr-top">
          <span class="m01-pr-badge">#{{ focusedPort.port }} · {{ t(focusedPort.label) }}</span>
          <b dir="ltr">{{ focusedPort.watts }}</b>
        </div>
        <p class="m01-pr-sub" dir="ltr">{{ focusedPort.va }} · {{ focusedPort.time }}</p>
        <div class="pair">
          <button v-if="focusedPort.live" class="ghost" :disabled="portBusyCmd || toggleOff('STOP', focusedPort.port)"
                  @click="$emit('card-stop', focusedPort.port)">{{ t('停止') }}</button>
          <button v-else class="go" :disabled="portBusyCmd || !focusedPort.ready || toggleOff('START', focusedPort.port)"
                  @click="$emit('card-start', focusedPort.port)">{{ t('启动') }}</button>
          <button class="ghost" @click="$emit('open-port', focusedPort.port)">{{ t('查看详细电参数') }}</button>
        </div>
      </div>

      <div class="m01-pr-orbs">
        <button v-for="item in portCards" :key="item.port" type="button"
                class="card m01-pr-orb" :class="[item.kind, { focus: focusNo === item.port }]"
                @click="focusNo = item.port">
          <strong>{{ item.port }}</strong>
          <small dir="ltr">{{ item.watts }}</small>
        </button>
      </div>
    </template>

    <!-- 4. 复古风尚（retro）：复古电台总表头 -->
    <div v-else-if="layout === 'retro'" class="rt-lcd">
      <span class="rt-lcd-tag" dir="ltr">{{ model }}-{{ sys.ports || 10 }}CH // FW {{ fwLabel }}</span>
      <div class="rt-lcd-main">
        <strong>{{ t('充电中 {n} 路', { n: summary.charging }) }}</strong>
        <b dir="ltr">{{ summaryWatts }}</b>
      </div>
      <p class="note" dir="ltr">BUS {{ busText }} · TMP {{ tempText }} · {{ mainsText }}</p>
    </div>

    <!-- 5. 萌趣可爱（cute）：顶部软糖三色统计魔方 -->
    <div v-else-if="layout === 'cute'" class="m01-bt-stats">
      <div class="card m01-bt-stat accent">
        <small>⚡ {{ t('充电中') }}</small>
        <strong>{{ summary.charging }}</strong>
      </div>
      <div class="card m01-bt-stat">
        <small>✦ {{ t('空闲') }}</small>
        <strong>{{ idleCount }}</strong>
      </div>
      <div class="card m01-bt-stat">
        <small dir="ltr">♥ W</small>
        <strong dir="ltr">{{ summaryWatts }}</strong>
      </div>
    </div>

    <!-- 6. 商务稳重（biz）：严谨行政总览头栏 -->
    <div v-else-if="layout === 'biz'" class="card m01-ck-hud">
      <div class="m01-ck-head">
        <div>
          <strong>{{ linkShown || model }}</strong>
          <small dir="ltr">{{ summaryWatts }} · {{ t('充电中 {n} 路', { n: summary.charging }) }}</small>
        </div>
        <span class="fault" :class="{ on: faultText }">{{ faultText || t('无故障') }}</span>
      </div>
      <div class="m01-ck-metrics">
        <span><small>{{ t('固件') }}</small><b dir="ltr">{{ fwLabel }}</b></span>
        <span><small>{{ t('母线电压') }}</small><b dir="ltr">{{ busText }}</b></span>
        <span><small>{{ t('板温') }}</small><b dir="ltr">{{ tempText }}</b></span>
        <span><small>{{ t('市电') }}</small><b :class="{ bad: sysSeen && !sys.mains }">{{ mainsText }}</b></span>
      </div>
    </div>

    <!-- 7. 极客矩阵终端头 + 状态筛选栏 -->
    <template v-else>
      <div class="card m01-mx-head">
        <div class="m01-mx-row">
          <span class="mx-tag live" dir="ltr">[{{ model }}::{{ linkShown || (sys.ports || 10) + 'CH' }}]</span>
          <span class="fault" :class="{ on: faultText }">{{ faultText || t('无故障') }}</span>
        </div>
        <div class="m01-mx-stats" dir="ltr">
          <span>FW:{{ fwLabel }}</span><span>BUS:{{ busText }}</span><span>TMP:{{ tempText }}</span><span>AC:{{ mainsText }}</span>
        </div>
        <div class="m01-mx-stats">
          <span>{{ t('充电中 {n} 路', { n: summary.charging }) }}</span>
          <b dir="ltr">{{ summaryWatts }}</b>
          <span class="ocpp" :class="ocppKind">{{ t(ocppText) }}</span>
        </div>
      </div>

      <div class="m01-mx-filters">
        <button v-for="f in filters" :key="f.id" type="button" class="m01-mx-fpill"
                :class="{ on: portFilter === f.id }" @click="portFilter = f.id">
          {{ t(f.label) }} ({{ f.count }})
        </button>
      </div>
    </template>

    <!-- 10 路端口区域（fresh 已在上方展示 5×2 晨露球矩阵，其余布局渲染各自风格端口卡） -->
    <div v-if="layout !== 'fresh'" :class="portsWrapClass">
      <div v-for="item in shownPorts" :key="item.port"
           class="port m01-skin-port"
           :class="[item.kind, 'p-' + layout, { 'is-list': isListMode, sel: item.sel, aging: item.age === 'old', stale: item.age === 'stale' }]"
           role="button" tabindex="0" @click="$emit('open-port', item.port)" @keydown.enter="$emit('open-port', item.port)">
        <div class="m01-sp-head">
          <span class="m01-sp-ring" :class="item.kind">{{ item.port }}</span>
          <div class="m01-sp-meta">
            <em>{{ t(item.label) }}</em>
            <small v-if="item.age === 'old'" class="port-age">{{ t('{n} 秒前', { n: item.ageSec }) }}</small>
            <small v-else-if="item.age === 'stale'" class="port-age">{{ t('已过期') }}</small>
          </div>
        </div>
        <div class="m01-sp-nums">
          <strong dir="ltr">{{ item.watts }}</strong>
          <small dir="ltr">{{ item.time }}<template v-if="item.kwh"> · {{ item.kwh }}</template></small>
          <small v-if="!isListMode" dir="ltr">{{ item.va }}</small>
          <small v-if="item.bal">{{ t('余额') }} {{ item.bal }}</small>
        </div>
        <button v-if="item.live" type="button" class="port-btn stop"
                :disabled="portBusyCmd || toggleOff('STOP', item.port)"
                @click.stop="$emit('card-stop', item.port)">{{ t('停止') }}</button>
        <button v-else type="button" class="port-btn"
                :disabled="portBusyCmd || !item.ready || toggleOff('START', item.port)"
                @click.stop="$emit('card-start', item.port)">{{ t('启动') }}</button>
      </div>
    </div>

    <p v-if="!portsSeen" class="note">{{ t('正在读取各路状态') }}</p>
    <p v-else-if="homeAge.level === 'old' || homeAge.level === 'stale'" class="note warn">
      {{ t('{n} 秒没有收到新数据，格子里是旧值', { n: homeAge.sec }) }}
    </p>
    <p v-if="note" class="note">{{ t(note, noteVars) }}</p>
    <p v-if="compatShown" class="note" :class="{ warn: compatShown.warn }">{{ t(compatShown) }}</p>

    <div v-if="stopAllAsk" class="pair">
      <button class="go" :disabled="portBusyCmd || toggleOff('STOP', 0)" @click="$emit('confirm-stop-all')">{{ t('确认全部停止') }}</button>
      <button @click="$emit('cancel-stop-all')">{{ t('取消') }}</button>
    </div>
    <button v-else class="ghost" :disabled="portBusyCmd || toggleOff('STOP', 0)" @click="$emit('ask-stop-all')">{{ t('全部停止') }}</button>
    <button class="text alone" @click="$emit('disconnect')">{{ t('断开蓝牙') }}</button>
  </section>
</template>

<script setup>
import { computed, ref } from "vue";

const props = defineProps({
  layout: { type: String, required: true },
  model: { type: String, default: "M01" },
  linkShown: { type: String, default: "" },
  faultText: { type: String, default: "" },
  fwLabel: { type: String, default: "—" },
  sys: { type: Object, required: true },
  sysSeen: { type: Boolean, default: false },
  clock: { type: String, default: "" },
  ocppKind: { type: String, default: "off" },
  ocppText: { type: String, default: "" },
  portCards: { type: Array, default: () => [] },
  summary: { type: Object, required: true },
  summaryWatts: { type: String, default: "—" },
  portsSeen: { type: Boolean, default: false },
  homeAge: { type: Object, required: true },
  note: { type: String, default: "" },
  noteVars: { type: Object, default: null },
  compatShown: { type: [String, Object], default: "" },
  portBusyCmd: { type: Boolean, default: false },
  toggleOff: { type: Function, required: true },
  stopAllAsk: { type: Boolean, default: false },
  t: { type: Function, required: true },
});

defineEmits([
  "open-port", "card-start", "card-stop",
  "ask-stop-all", "confirm-stop-all", "cancel-stop-all", "disconnect",
]);

const listView = ref(true);
const showStationDetail = ref(false);
const portFilter = ref("all");
const focusNo = ref(1);

const busText = computed(() => (props.sys.busV === null ? "—" : props.sys.busV.toFixed(1) + " V"));
const tempText = computed(() => (props.sys.tempC === null ? "—" : props.sys.tempC + " ℃"));
const mainsText = computed(() => (!props.sysSeen ? "—" : (props.sys.mains ? props.t("正常") : props.t("无市电"))));
const idleCount = computed(() => props.portCards.filter((p) => p.kind === "idle").length);
const focusedPort = computed(() => props.portCards.find((p) => p.port === focusNo.value) || props.portCards[0] || null);

const isListMode = computed(() => props.layout === "biz" || (props.layout === "nordic" && listView.value));

const filters = computed(() => [
  { id: "all", label: "全部", count: props.portCards.length },
  { id: "live", label: "充电中", count: props.portCards.filter((p) => p.live).length },
  { id: "idle", label: "空闲", count: idleCount.value },
  { id: "bad", label: "异常", count: props.portCards.filter((p) => p.kind === "bad").length },
]);

const shownPorts = computed(() => {
  if (props.layout !== "matrix" || portFilter.value === "all") return props.portCards;
  if (portFilter.value === "live") return props.portCards.filter((p) => p.live);
  if (portFilter.value === "idle") return props.portCards.filter((p) => p.kind === "idle");
  if (portFilter.value === "bad") return props.portCards.filter((p) => p.kind === "bad");
  return props.portCards;
});

const portsWrapClass = computed(() => {
  if (isListMode.value) return "m01-list-ports";
  return "ports";
});
</script>

<style>
.m01app .m01-ck-hud { display: flex; flex-direction: column; gap: 10px; border-color: var(--accent-border); box-shadow: var(--shadow-hero); }
.m01app .m01-ck-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.m01app .m01-ck-head strong { display: block; font-size: 18px; color: var(--text); }
.m01app .m01-ck-head small { display: block; margin-top: 2px; font-size: 12px; color: var(--accent-text); font-weight: 700; }
.m01app .m01-ck-metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.m01app .m01-ck-metrics span { padding: 7px 6px; border-radius: 12px; background: var(--surface-2); text-align: center; }
.m01app .m01-ck-metrics small { display: block; font-size: 10px; color: var(--text-3); }
.m01app .m01-ck-metrics b { display: block; margin-top: 2px; font-size: 13px; color: var(--text); font-variant-numeric: tabular-nums; }
.m01app .m01-ck-metrics b.bad { color: var(--danger); }

.m01app .m01-nd-hero { display: flex; flex-direction: column; gap: 12px; padding: 18px; }
.m01app .m01-nd-top { display: flex; justify-content: space-between; align-items: center; }
.m01app .m01-nd-viewbtn {
  padding: 6px 12px; border-radius: 999px; border: 1px solid var(--accent-border);
  background: var(--accent-soft); color: var(--accent-text); font-size: 12px; font-weight: 700;
}
.m01app .m01-nd-main { display: flex; justify-content: space-between; align-items: flex-end; gap: 10px; }
.m01app .m01-nd-main small { display: block; font-size: 12px; color: var(--text-3); }
.m01app .m01-nd-main strong { display: block; margin-top: 3px; font-size: 26px; font-weight: 850; color: var(--text); }
.m01app .m01-nd-watts { font-size: 24px; font-weight: 850; color: var(--accent-text); font-variant-numeric: tabular-nums; }
.m01app .m01-nd-more {
  width: 100%; padding: 9px 12px; border-radius: 12px; border: 0; background: var(--surface-2);
  display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: var(--text-2);
}
.m01app .m01-nd-more em { font-style: normal; color: var(--accent-text); }
.m01app .m01-nd-detail { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; font-size: 12px; color: var(--text-3); }
.m01app .m01-nd-detail b { color: var(--text); }

/* 流光玻璃焦点检视舱 + 5×2 球矩阵 */
.m01app .m01-pr-inspector { display: flex; flex-direction: column; gap: 10px; border-color: var(--accent-border); box-shadow: var(--shadow-hero); }
.m01app .m01-pr-top { display: flex; justify-content: space-between; align-items: center; }
.m01app .m01-pr-badge { padding: 4px 10px; border-radius: 999px; background: var(--accent-soft); color: var(--accent-text); font-size: 13px; font-weight: 800; }
.m01app .m01-pr-top b { font-size: 22px; font-weight: 850; color: var(--text); }
.m01app .m01-pr-sub { margin: 0; font-size: 13px; color: var(--text-2); }
.m01app .m01-pr-orbs { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
.m01app .m01-pr-orb { padding: 10px 4px; border-radius: 18px; display: flex; flex-direction: column; align-items: center; gap: 3px; text-align: center; }
.m01app .m01-pr-orb strong { font-size: 16px; font-weight: 850; color: var(--text); }
.m01app .m01-pr-orb small { font-size: 10px; color: var(--text-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
.m01app .m01-pr-orb.on { background: var(--accent-soft); border-color: var(--accent-border); }
.m01app .m01-pr-orb.focus { border-color: var(--accent); box-shadow: var(--accent-shadow); }

/* 磁贴看板三色统计带 */
.m01app .m01-bt-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.m01app .m01-bt-stat { padding: 12px 10px; text-align: center; display: flex; flex-direction: column; gap: 3px; }
.m01app .m01-bt-stat.accent { background: var(--accent-grad); color: var(--on-accent); border-color: transparent; }
.m01app .m01-bt-stat small { font-size: 11px; opacity: 0.85; }
.m01app .m01-bt-stat strong { font-size: 20px; font-weight: 850; }

.m01app .m01-mx-head { display: flex; flex-direction: column; gap: 8px; border-color: var(--accent-border); font-family: monospace; }
.m01app .m01-mx-row { display: flex; justify-content: space-between; align-items: center; }
.m01app .m01-mx-stats { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; font-size: 12px; color: var(--text-2); }
.m01app .m01-mx-stats b { color: var(--accent-text); }
.m01app .m01-mx-filters { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; }
.m01app .m01-mx-fpill { flex: none; padding: 6px 10px; border-radius: 4px; border: 1px solid var(--border); background: var(--surface); color: var(--text-2); font-size: 12px; font-family: monospace; }
.m01app .m01-mx-fpill.on { background: var(--accent-soft); border-color: var(--accent); color: var(--accent-text); font-weight: 750; }

.m01app .m01-list-ports { display: flex; flex-direction: column; gap: 8px; }
.m01app .m01-skin-port.is-list { flex-direction: row; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 14px; }
.m01app .m01-skin-port.p-elder { padding: 16px; border-width: 2px; }
.m01app .m01-skin-port.p-elder .m01-sp-ring { width: 44px; height: 44px; font-size: 19px; }
.m01app .m01-skin-port.p-elder .m01-sp-nums strong { font-size: 20px; }
.m01app .m01-skin-port.p-elder .port-btn { min-height: 48px; font-size: 17px; font-weight: 850; padding: 10px 20px; }
.m01app .m01-sp-head { display: flex; align-items: center; gap: 8px; }
.m01app .m01-sp-ring {
  flex: none; width: 32px; height: 32px; border-radius: 50%;
  border: 2px solid var(--border-strong); background: var(--surface-2);
  display: flex; align-items: center; justify-content: center;
  font-size: 14px; font-weight: 800; color: var(--text); font-variant-numeric: tabular-nums;
}
.m01app .m01-sp-ring.idle { border-color: var(--ok); color: var(--ok); }
.m01app .m01-sp-ring.on { border-color: var(--accent); background: var(--accent); color: var(--on-accent); }
.m01app .m01-sp-ring.bad { border-color: var(--danger); color: var(--danger); }
.m01app .m01-sp-meta em { display: block; font-style: normal; font-size: 13px; font-weight: 700; }
.m01app .m01-sp-nums { display: flex; flex-direction: column; min-height: 44px; font-variant-numeric: tabular-nums; }
.m01app .m01-skin-port.is-list .m01-sp-nums { flex: 1; min-height: 0; text-align: end; }
.m01app .m01-sp-nums strong { font-size: 16px; font-weight: 750; color: var(--text); }
.m01app .m01-sp-nums small { font-size: 12px; color: var(--text-2); }
.m01app .m01-skin-port.is-list .port-btn { margin-top: 0; padding: 9px 16px; border-radius: 999px; flex: none; }
</style>
