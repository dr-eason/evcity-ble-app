<template>
  <!-- 7 套非经典皮肤的扫描发现页（功能 100% 一致：蓝牙扫描、联网桩长按改删、添加联网桩、关闭重试、隐私协议、点版本查热更新）：
       - cockpit：顶部可点击雷达脉冲转盘 + 双列座舱设备舱
       - nordic ：大字状态头 + 行内扫描胶囊 + 4 格无线信号柱卡片
       - matrix ：终端电平条列表 + 方括号协议标签 + 硬朗指令台
       - prism  ：流光极光波纹岛 + 半透毛玻璃光晕胶囊卡
       - retro  ：内凹数码液晶状态屏 + 3D 机械推键 + 工业编号铭牌与 5 颗 LED 信号灯珠
       - bento  ：首屏非对称 Bento 魔方操作区（左大扫描磁贴 + 右叠添加/重试磁贴）+ 彩色桩型磁贴
       - elder  ：特大字高对比状态栏 + 62px 巨型扫描按钮 + 大字号信号强弱直读卡片 -->
  <section class="body scan" :class="'scan-' + layout">
    <!-- 1. 超跑座舱：顶部交互式雷达圆盘 -->
    <div v-if="layout === 'cockpit'" class="ck-radar-wrap">
      <button type="button" class="ck-radar" :class="{ on: scanning }" @click="$emit('scan')">
        <span class="ck-radar-ring r1" aria-hidden="true"></span>
        <span class="ck-radar-ring r2" aria-hidden="true"></span>
        <span v-if="scanning" class="ck-radar-sweep" aria-hidden="true"></span>
        <span class="ck-radar-core">
          <strong>{{ totalCount }}</strong>
          <small>{{ scanning ? t('停止扫描') : t('扫描充电桩') }}</small>
        </span>
      </button>
      <p class="note ck-radar-note">{{ t(note) }}</p>
      <p v-if="scanWarn" class="note warn">{{ t(scanWarn) }}</p>
    </div>

    <!-- 2. 极简触控：大字状态头 + 行内即时扫描胶囊 -->
    <div v-else-if="layout === 'nordic'" class="nd-scan-top">
      <div class="nd-scan-headline">
        <div>
          <p class="nd-eyebrow">{{ t(note) }}</p>
          <strong class="nd-count">{{ totalCount }}</strong>
        </div>
        <button type="button" class="go nd-scan-pill" @click="$emit('scan')">
          {{ scanning ? t('停止扫描') : t('扫描充电桩') }}
        </button>
      </div>
      <p v-if="scanWarn" class="note warn">{{ t(scanWarn) }}</p>
    </div>

    <!-- 3. 极客矩阵：终端扫描状态条 -->
    <div v-else-if="layout === 'matrix'" class="mx-scan-bar">
      <span class="mx-tag" :class="{ live: scanning }">[{{ scanning ? 'SCAN:ON' : 'SCAN:IDLE' }}]</span>
      <span class="mx-scan-note">{{ t(note) }}</span>
      <b class="mx-count" dir="ltr">#{{ totalCount }}</b>
      <p v-if="scanWarn" class="note warn mx-warn">{{ t(scanWarn) }}</p>
    </div>

    <!-- 4. 小清新（fresh）：晨露微风胶囊岛 -->
    <div v-else-if="layout === 'fresh'" class="pr-scan-island">
      <div class="pr-orb-mini" :class="{ pulse: scanning }">
        <strong>{{ totalCount }}</strong>
      </div>
      <div class="pr-island-meta">
        <strong>{{ t(note) }}</strong>
        <small v-if="scanWarn" class="warn">{{ t(scanWarn) }}</small>
      </div>
      <button type="button" class="go pr-island-btn" @click="$emit('scan')">
        {{ scanning ? t('停止扫描') : t('扫描充电桩') }}
      </button>
    </div>

    <!-- 5. 复古风尚（retro）：复古电台双线窗 + 带灯推键 -->
    <div v-else-if="layout === 'retro'" class="rt-scan-panel">
      <div class="rt-lcd">
        <span class="rt-lcd-tag" dir="ltr">VINTAGE RADIO // {{ scanning ? 'ON-AIR' : 'STANDBY' }}</span>
        <div class="rt-lcd-main">
          <strong>{{ t(note) }}</strong>
          <b dir="ltr">{{ String(totalCount).padStart(2, '0') }}</b>
        </div>
        <p v-if="scanWarn" class="rt-lcd-warn">{{ t(scanWarn) }}</p>
      </div>
      <button type="button" class="go rt-push-btn" @click="$emit('scan')">
        <i class="rt-btn-led" :class="{ on: scanning }"></i>
        <span>{{ scanning ? t('停止扫描') : t('扫描充电桩') }}</span>
      </button>
    </div>

    <!-- 6. 萌趣可爱（cute）：首屏软糖云朵魔方区 -->
    <div v-else-if="layout === 'cute'" class="bt-scan-mosaic">
      <button type="button" class="card bt-hero-scan" :class="{ on: scanning }" @click="$emit('scan')">
        <span class="bt-hero-badge">✦ {{ scanning ? 'SCAN' : 'HI!' }}</span>
        <strong class="bt-hero-num">{{ totalCount }}</strong>
        <span class="bt-hero-txt">⚡ {{ scanning ? t('停止扫描') : t('扫描充电桩') }}</span>
        <small>{{ t(note) }}</small>
      </button>
      <div class="bt-side-stack">
        <button type="button" class="card bt-mini-act" @click="$emit('iot-add')">
          <b>✦ IOT</b>
          <span>{{ t('添加联网充电桩') }}</span>
        </button>
        <button type="button" class="card bt-mini-act alt" @click="$emit('restart')">
          <b>↻</b>
          <span>{{ t('没搜到，关闭重试') }}</span>
        </button>
      </div>
      <p v-if="scanWarn" class="note warn bt-span2">{{ t(scanWarn) }}</p>
    </div>

    <!-- 7. 商务稳重（biz）：严谨行政总览头栏 -->
    <div v-else-if="layout === 'biz'" class="bz-scan-head">
      <div class="card bz-exec-bar">
        <div class="bz-exec-info">
          <small>EVCITY EXECUTIVE</small>
          <strong>{{ t(note) }}</strong>
          <p v-if="scanWarn" class="note warn">{{ t(scanWarn) }}</p>
        </div>
        <div class="bz-exec-count">
          <b dir="ltr">{{ totalCount }}</b>
        </div>
      </div>
    </div>

    <!-- 统一滚动容器（保留手势防抖与长按联网桩菜单） -->
    <div class="scan-list"
         @pointerdown="$emit('hold', 'p')" @pointerup="$emit('release', 'p')"
         @pointercancel="$emit('release', 'p')" @pointerleave="$emit('release', 'p')"
         @touchstart.passive="$emit('hold', 't')" @touchend="$emit('release', 't')" @touchcancel="$emit('release', 't')">

      <!-- 联网充电桩卡片 -->
      <button v-for="item in iotRows" :key="'iot-' + item.sn"
              class="card device pile iot-row" :class="'iot-skin-' + layout"
              @click="$emit('iot-tap', item.sn)"
              @pointerdown="$emit('iot-down', $event, item.sn)"
              @pointermove="$emit('iot-move', $event)"
              @pointerup="$emit('iot-up')"
              @pointercancel="$emit('iot-up')"
              @pointerleave="$emit('iot-up')"
              @contextmenu.prevent>
        <i class="skin-dev-icon iot" aria-hidden="true">IOT</i>
        <span>
          <strong v-if="item.named">{{ item.title }}</strong>
          <strong v-else dir="ltr">{{ item.label }}</strong>
          <b class="kind">{{ t('联网充电桩') }}</b>
          <small v-if="item.named" dir="ltr">{{ item.label }}</small>
        </span>
        <em class="iot-badge" :class="'iot-' + item.kind">{{ t(item.badge) }}</em>
      </button>

      <!-- 超跑座舱 / 萌趣可爱：双列设备舱 -->
      <div v-if="(layout === 'cockpit' || layout === 'cute') && scanRows.length" class="ck-ble-grid">
        <button v-for="item in scanRows" :key="item.addr" type="button"
                class="card ck-pod" :class="['kind-' + item.type, 'pod-' + layout]" @click="$emit('connect', item)">
          <div class="ck-pod-top">
            <span class="ck-pod-icon" :class="item.type">{{ layout === 'cute' ? (isMotorcycle(item.type) ? '✦ ' : '⚡ ') : '' }}{{ isMotorcycle(item.type) ? item.type.toUpperCase() : 'AC' }}</span>
            <span class="sig-bars" :aria-label="String(item.rssi)">
              <i v-for="n in 4" :key="n" :class="{ on: n <= rssiBars(item.rssi) }"></i>
            </span>
          </div>
          <strong class="ck-pod-name">{{ shownName(item).name }}</strong>
          <b v-if="item.type !== 'ac06' || shownName(item).aliased" class="kind">{{ item.type === 'ac06' ? shownName(item).real : t(typeLabels[item.type]) }}</b>
          <small class="ck-pod-addr" dir="ltr">{{ item.addr }}</small>
        </button>
      </div>

      <!-- 极简触控 / 小清新：圆润头像与无线信号柱 -->
      <template v-else-if="layout === 'nordic' || layout === 'fresh'">
        <button v-for="item in scanRows" :key="item.addr" type="button"
                class="card device pile nd-dev-card" :class="['kind-' + item.type, 'dev-' + layout]" @click="$emit('connect', item)">
          <i class="nd-dev-avatar" :class="item.type">{{ isMotorcycle(item.type) ? item.type.toUpperCase() : 'AC' }}</i>
          <span>
            <strong dir="auto">{{ shownName(item).name }}</strong>
            <b v-if="item.type !== 'ac06'" class="kind">{{ t(typeLabels[item.type]) }}</b>
            <small class="nd-dev-addr"><template v-if="shownName(item).aliased"><bdi dir="ltr">{{ shownName(item).real }}</bdi> · </template>{{ item.addr }}</small>
          </span>
          <em class="sig-bars nd-sig" :title="item.rssi + ' dBm'">
            <i v-for="n in 4" :key="n" :class="{ on: n <= rssiBars(item.rssi) }"></i>
          </em>
        </button>
      </template>

      <!-- 复古风尚：带编号铭牌与拟物信号灯珠 -->
      <template v-else-if="layout === 'retro'">
        <button v-for="(item, idx) in scanRows" :key="item.addr" type="button"
                class="card rt-plate" @click="$emit('connect', item)">
          <i class="rt-plate-no" dir="ltr">{{ String(idx + 1).padStart(2, '0') }}</i>
          <div class="rt-plate-body">
            <strong dir="auto">{{ shownName(item).name }}</strong>
            <small><template v-if="item.type !== 'ac06' || shownName(item).aliased">{{ item.type === 'ac06' ? shownName(item).real : t(typeLabels[item.type]) }} · </template><bdi dir="ltr">{{ item.addr }}</bdi></small>
          </div>
          <em class="rt-leds" :aria-label="String(item.rssi)">
            <i v-for="n in 4" :key="n" :class="{ on: n <= rssiBars(item.rssi) }"></i>
          </em>
        </button>
      </template>

      <!-- 商务稳重：严谨左金线设备铭牌行 -->
      <template v-else-if="layout === 'biz'">
        <button v-for="item in scanRows" :key="item.addr" type="button"
                class="card bz-dev-row" @click="$emit('connect', item)">
          <div class="bz-dev-main">
            <strong dir="auto">{{ shownName(item).name }}</strong>
            <small><template v-if="item.type !== 'ac06' || shownName(item).aliased">{{ item.type === 'ac06' ? shownName(item).real : t(typeLabels[item.type]) }} · </template><bdi dir="ltr">{{ item.addr }}</bdi></small>
          </div>
          <em class="sig-bars nd-sig" :title="item.rssi + ' dBm'">
            <i v-for="n in 4" :key="n" :class="{ on: n <= rssiBars(item.rssi) }"></i>
          </em>
        </button>
      </template>

      <!-- 极客矩阵：终端电平进度条行 -->
      <template v-else-if="layout === 'matrix'">
        <button v-for="item in scanRows" :key="item.addr" type="button"
                class="card mx-dev-row" :class="'kind-' + item.type" @click="$emit('connect', item)">
          <div class="mx-dev-head">
            <span v-if="item.type !== 'ac06'" class="mx-proto" dir="ltr">[{{ isMotorcycle(item.type) ? item.type.toUpperCase() : 'AUTO' }}]</span>
            <strong dir="auto">{{ shownName(item).name }}</strong>
            <em class="mx-dbm" dir="ltr">{{ item.rssi }} dBm</em>
          </div>
          <div class="mx-dev-sub">
            <span v-if="item.type !== 'ac06'">{{ t(typeLabels[item.type]) }}</span>
            <small dir="ltr"><template v-if="shownName(item).aliased">{{ shownName(item).real }} · </template>{{ item.addr }}</small>
          </div>
          <div class="mx-rssi-track" aria-hidden="true">
            <div class="mx-rssi-fill" :style="{ width: rssiPercent(item.rssi) + '%' }"></div>
          </div>
        </button>
      </template>

      <p v-if="!devicesCount && !iotRows.length" class="empty">{{ t('附近还没有名为 EVC 的充电桩') }}</p>
    </div>

    <!-- 底部操作区（cute 已把添加与重试提入首屏软糖魔方区） -->
    <div class="scan-dock" :class="'dock-' + layout">
      <div v-if="layout === 'matrix' || layout === 'biz'" class="scan-main">
        <button class="go" @click="$emit('scan')">{{ scanning ? t('停止扫描') : t('扫描充电桩') }}</button>
      </div>
      <template v-if="layout !== 'cute'">
        <button class="ghost scan-two" @click="$emit('iot-add')">{{ t('添加联网充电桩') }}</button>
        <button class="ghost scan-two" @click="$emit('restart')">{{ t('没搜到，关闭重试') }}</button>
      </template>
      <button class="privacy-link" @click="$emit('privacy')">{{ t('隐私协议') }}</button>
      <p class="appver scan-ver" role="button" tabindex="0" :aria-label="t('检查更新')"
         @click="$emit('check-update')" @keydown.enter="$emit('check-update')">
        {{ t('App 版本') }} <bdi dir="ltr">{{ appVersionShort }}</bdi> <bdi dir="ltr">·</bdi> {{ t('热更新') }} <bdi dir="ltr">{{ h5RevText }}</bdi>
      </p>
      <p class="powerby" dir="ltr">Power by EVCITY &amp;&amp; GCSS</p>
    </div>
  </section>
</template>

<script setup>
import { isMotorcycle } from "../devtype.js";
import { computed } from "vue";
import { rssiBars, rssiPercent } from "../skin.js";

const props = defineProps({
  layout: { type: String, required: true },
  scanning: { type: Boolean, default: false },
  note: { type: String, default: "" },
  scanWarn: { type: String, default: "" },
  iotRows: { type: Array, default: () => [] },
  scanRows: { type: Array, default: () => [] },
  devicesCount: { type: Number, default: 0 },
  shownName: { type: Function, required: true },
  typeLabels: { type: Object, required: true },
  appVersionShort: { type: String, default: "" },
  h5RevText: { type: String, default: "" },
  t: { type: Function, required: true },
});

defineEmits([
  "scan", "hold", "release", "connect", "iot-tap", "iot-down", "iot-move", "iot-up",
  "iot-add", "restart", "privacy", "check-update",
]);

const totalCount = computed(() => props.iotRows.length + props.scanRows.length);
</script>

<style>
.sig-bars { display: inline-flex; align-items: flex-end; gap: 2.5px; height: 15px; flex: none; }
.sig-bars i { width: 3.5px; border-radius: 2px; background: var(--border-strong); transition: background-color 0.15s ease; }
.sig-bars i:nth-child(1) { height: 5px; }
.sig-bars i:nth-child(2) { height: 8px; }
.sig-bars i:nth-child(3) { height: 11px; }
.sig-bars i:nth-child(4) { height: 15px; }
.sig-bars i.on { background: var(--accent); }

.skin-dev-icon {
  flex: none; width: 42px; height: 42px; border-radius: 12px; font-style: normal;
  display: flex; align-items: center; justify-content: center;
  background: var(--accent-soft); color: var(--accent-text);
  font-size: 12px; font-weight: 800; letter-spacing: 0.04em;
}
[data-layout="matrix"] .skin-dev-icon { border-radius: 4px; border: 1px solid var(--accent-border); }

/* 超跑座舱 */
.ck-radar-wrap { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 4px 0 6px; flex: none; }
.ck-radar {
  position: relative; width: 122px; height: 122px; border-radius: 50%;
  border: 1.5px solid var(--accent-border); background: radial-gradient(circle, var(--surface-2) 0%, var(--surface) 72%);
  box-shadow: var(--shadow-hero); display: flex; align-items: center; justify-content: center;
  overflow: hidden; -webkit-tap-highlight-color: transparent;
}
.ck-radar:active { transform: scale(0.96); }
.ck-radar-ring { position: absolute; border-radius: 50%; border: 1px dashed var(--border-strong); pointer-events: none; }
.ck-radar-ring.r1 { width: 88px; height: 88px; }
.ck-radar-ring.r2 { width: 110px; height: 110px; opacity: 0.6; }
.ck-radar-sweep {
  position: absolute; inset: 0; border-radius: 50%;
  background: conic-gradient(from 0deg, transparent 0deg, var(--accent-soft) 32deg, var(--accent-border) 60deg, transparent 70deg);
  animation: spin 2.2s linear infinite; pointer-events: none;
}
.ck-radar-core { position: relative; z-index: 1; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 0 8px; text-align: center; }
.ck-radar-core strong { font-size: 26px; font-weight: 850; line-height: 1; color: var(--text); font-variant-numeric: tabular-nums; }
.ck-radar-core small { font-size: 11px; font-weight: 700; color: var(--accent-text); line-height: 1.2; }
.ck-radar-note { font-size: 13px; text-align: center; }

.ck-ble-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.ck-pod { display: flex; flex-direction: column; gap: 6px; padding: 14px; border-radius: 20px; }
.ck-pod.pod-bento { border-radius: 24px; }
.ck-pod-top { display: flex; justify-content: space-between; align-items: center; }
.ck-pod-icon {
  padding: 3px 8px; border-radius: 999px; font-size: 11px; font-weight: 800;
  background: var(--info-soft); color: var(--info); border: 1px solid var(--border);
}
.ck-pod-icon.m01, .ck-pod-icon.m02 { background: var(--ok-soft); color: var(--ok); }
.ck-pod-name { font-size: 15px; font-weight: 750; color: var(--text); overflow-wrap: anywhere; line-height: 1.25; }
.ck-pod .kind { display: inline-block; width: fit-content; font-size: 11px; padding: 2px 8px; border-radius: 999px; background: var(--accent-soft); color: var(--accent-text); }
.ck-pod-addr { font-size: 11px; color: var(--text-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* 极简触控 */
.nd-scan-top { display: flex; flex-direction: column; gap: 8px; flex: none; }
.nd-scan-headline {
  display: flex; justify-content: space-between; align-items: center; gap: 12px;
  padding: 16px 18px; background: var(--surface); border-radius: 24px; box-shadow: var(--shadow-card);
}
.nd-eyebrow { margin: 0; font-size: 13px; color: var(--text-2); font-weight: 600; }
.nd-count { display: block; margin-top: 2px; font-size: 28px; font-weight: 850; line-height: 1.1; color: var(--text); font-variant-numeric: tabular-nums; }
.nd-scan-pill { width: auto; flex: none; padding: 11px 18px; border-radius: 999px !important; font-size: 14px; }
.nd-dev-avatar {
  flex: none; width: 46px; height: 46px; border-radius: 16px; font-style: normal;
  background: var(--surface-2); color: var(--accent-text);
  display: flex; align-items: center; justify-content: center;
  font-size: 13px; font-weight: 800;
}
.nd-dev-avatar.m01, .nd-dev-avatar.m02 { color: var(--ok); }
.nd-dev-addr { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
.nd-sig { margin-inline-start: 4px; font-style: normal; }

/* 流光玻璃 */
.pr-scan-island {
  display: flex; align-items: center; gap: 12px; padding: 12px 14px; flex: none;
  background: var(--surface); border: 1px solid var(--accent-border); border-radius: 999px; box-shadow: var(--shadow-hero);
}
.pr-orb-mini {
  flex: none; width: 44px; height: 44px; border-radius: 50%;
  background: var(--accent-grad); color: var(--on-accent);
  display: flex; align-items: center; justify-content: center;
  font-size: 18px; font-weight: 850; box-shadow: var(--accent-shadow);
}
.pr-island-meta { flex: 1; min-width: 0; }
.pr-island-meta strong { display: block; font-size: 14px; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pr-island-meta small { display: block; font-size: 11px; color: var(--danger); }
.pr-island-btn { width: auto; flex: none; padding: 10px 16px; border-radius: 999px !important; font-size: 13px; }
.dev-fresh .nd-dev-avatar { border-radius: 50%; background: var(--accent-soft); border: 1px solid var(--accent-border); }
.ck-pod.pod-cute { border-radius: 28px; }
.bz-scan-head { flex: none; }
.bz-exec-bar { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 14px 16px; border-inline-start: 3px solid var(--accent); }
.bz-exec-info small { display: block; font-size: 10px; font-weight: 800; letter-spacing: 0.12em; color: var(--accent-text); }
.bz-exec-info strong { display: block; margin-top: 3px; font-size: 16px; color: var(--text); }
.bz-exec-count b { font-size: 26px; font-weight: 800; color: var(--accent-text); font-variant-numeric: tabular-nums; }
.bz-dev-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 14px 16px; border-inline-start: 3px solid var(--accent-border); }
.bz-dev-main { flex: 1; min-width: 0; }
.bz-dev-main strong { display: block; font-size: 15.5px; font-weight: 750; color: var(--text); }
.bz-dev-main small { display: block; margin-top: 3px; font-size: 12px; color: var(--text-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* 机械拟物 */
.rt-scan-panel { display: flex; flex-direction: column; gap: 10px; flex: none; }
.rt-lcd {
  padding: 12px 14px; border-radius: 8px; background: var(--surface-3);
  border: 1.5px solid var(--border); box-shadow: var(--shadow-hero); font-family: monospace;
}
.rt-lcd-tag { display: block; font-size: 10px; font-weight: 700; letter-spacing: 0.08em; color: var(--accent-text); }
.rt-lcd-main { display: flex; justify-content: space-between; align-items: baseline; margin-top: 4px; gap: 8px; }
.rt-lcd-main strong { font-size: 15px; color: var(--text); }
.rt-lcd-main b { font-size: 24px; font-weight: 850; color: var(--accent-text); }
.rt-lcd-warn { margin: 4px 0 0; font-size: 12px; color: var(--danger); }
.rt-push-btn { display: flex; align-items: center; justify-content: center; gap: 8px; }
.rt-btn-led { width: 8px; height: 8px; border-radius: 50%; background: rgba(255, 255, 255, 0.4); }
.rt-btn-led.on { background: #4ade80; box-shadow: 0 0 8px #4ade80; }
.rt-plate { display: flex; align-items: center; gap: 12px; padding: 12px 14px; }
.rt-plate-no {
  flex: none; font-style: normal; font-family: monospace; font-size: 13px; font-weight: 800;
  padding: 6px 8px; border-radius: 6px; background: var(--surface-2); border: 1px solid var(--border); color: var(--accent-text);
}
.rt-plate-body { flex: 1; min-width: 0; }
.rt-plate-body strong { display: block; font-size: 15px; color: var(--text); }
.rt-plate-body small { display: block; margin-top: 2px; font-size: 12px; color: var(--text-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rt-leds { display: inline-flex; gap: 4px; flex: none; }
.rt-leds i { width: 6px; height: 12px; border-radius: 2px; background: var(--surface-3); border: 1px solid var(--border); }
.rt-leds i.on { background: var(--accent); border-color: var(--accent); }

/* 磁贴看板首屏魔方 */
.bt-scan-mosaic { display: grid; grid-template-columns: 1.25fr 1fr; gap: 10px; flex: none; }
.bt-hero-scan {
  display: flex; flex-direction: column; justify-content: space-between; align-items: flex-start;
  padding: 16px; background: var(--accent-grad) !important; color: var(--on-accent) !important;
  border-color: transparent !important; box-shadow: var(--accent-shadow); min-height: 138px;
}
.bt-hero-badge { font-size: 10px; font-weight: 800; letter-spacing: 0.08em; padding: 3px 8px; border-radius: 999px; background: rgba(255, 255, 255, 0.22); }
.bt-hero-num { font-size: 34px; font-weight: 850; line-height: 1; margin-top: 4px; font-variant-numeric: tabular-nums; }
.bt-hero-txt { font-size: 15px; font-weight: 800; margin-top: 4px; }
.bt-hero-scan small { font-size: 11.5px; opacity: 0.88; }
.bt-side-stack { display: flex; flex-direction: column; gap: 10px; }
.bt-mini-act { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 3px; padding: 11px 12px; }
.bt-mini-act b { font-size: 13px; font-weight: 850; color: var(--accent-text); }
.bt-mini-act span { font-size: 12.5px; font-weight: 700; color: var(--text); line-height: 1.25; }
.bt-span2 { grid-column: 1 / -1; }

/* 关怀大字 */
.el-scan-head { display: flex; flex-direction: column; gap: 10px; flex: none; }
.el-banner { padding: 16px 18px; background: var(--surface-2); }
.el-banner strong { font-size: 20px; font-weight: 850; color: var(--text); display: block; }
.el-giant-btn { min-height: 62px; font-size: 21px; font-weight: 850; }
.el-dev-card { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 18px; }
.el-dev-main { flex: 1; min-width: 0; }
.el-dev-main strong { display: block; font-size: 20px; font-weight: 850; color: var(--text); overflow-wrap: anywhere; }
.el-dev-main span { display: block; margin-top: 4px; font-size: 15px; font-weight: 700; color: var(--accent-text); }
.el-sig-tag {
  flex: none; font-style: normal; padding: 6px 12px; border-radius: 12px;
  font-size: 15px; font-weight: 800; background: var(--surface-2); color: var(--text-2); border: 2px solid var(--border);
}
.el-sig-tag.good { background: var(--ok-soft); color: var(--ok); border-color: var(--ok); }

/* 极客矩阵 */
.mx-scan-bar {
  display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
  padding: 10px 12px; background: var(--surface); border: 1px solid var(--border); border-radius: 6px; flex: none;
}
.mx-tag { font-family: monospace; font-size: 12px; font-weight: 700; color: var(--text-3); }
.mx-tag.live { color: var(--accent-text); }
.mx-scan-note { flex: 1; min-width: 120px; font-size: 13px; color: var(--text-2); }
.mx-count { font-family: monospace; font-size: 14px; color: var(--accent-text); }
.mx-warn { width: 100%; margin-top: 2px; }
.mx-dev-row { display: flex; flex-direction: column; gap: 6px; padding: 12px 14px; }
.mx-dev-head { display: flex; align-items: baseline; gap: 8px; }
.mx-proto { font-family: monospace; font-size: 12px; font-weight: 750; color: var(--accent-text); flex: none; }
.mx-dev-head strong { flex: 1; min-width: 0; font-size: 15px; color: var(--text); overflow-wrap: anywhere; }
.mx-dbm { font-family: monospace; font-style: normal; font-size: 12px; color: var(--warn); flex: none; }
.mx-dev-sub { display: flex; justify-content: space-between; gap: 10px; font-size: 12px; color: var(--text-3); }
.mx-dev-sub small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 62%; }
.mx-rssi-track { height: 4px; background: var(--surface-2); border-radius: 2px; overflow: hidden; }
.mx-rssi-fill { height: 100%; background: var(--accent); transition: width 0.25s ease; }
</style>
