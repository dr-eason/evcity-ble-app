<!-- 联网充电桩（AC-69）：按 SN 走 IOT V2 的 HTTP 接口（iot.js），不走蓝牙。查在线、选枪、开始 / 停止充电、
     看充电过程（串行轮询，t476u：有应答隔 IOT_PILE_GAP_MS = 2 秒再查，10 秒没应答立即再查，见 iot.js 的
     createPoller）。离线时开始、停止都不能点。远程升级（AC-71）在设置子页（view = "settings"，App.vue 顶栏齿轮
     进去，t442u），轮询在两页都照常跑；App 切到后台时暂停，回来接着查。 -->
<template>
  <section class="body iot-pile">
    <!-- 长 SN 不能被 .state 的 48px 大字裁掉：用自己的标题样式，整串换行显示（App.vue 的 .iot-title）。
         t439u：标题和在线状态包成一组（两页都有，子页上也看得出是哪台桩）；开始 / 停止和旧充电页一样并排
         （.pair：.go + .ghost）；「从列表删除」和旧页的「断开蓝牙」一样用 text alone。 -->
    <div class="iot-head">
      <p class="iot-title" dir="ltr">{{ fwKind === 'ac06' ? acDisplayName(sn) : sn }}</p>
      <p class="note" :class="online ? 'iot-on' : 'warn'">{{ t(onlineText) }}</p>
    </div>
    <p v-if="errorText" class="note warn">{{ t(errorText, { code: errorCode, msg: errorMsg }) }}</p>
    <!-- t442u：在线页（view = main）只有状态、过程数据、开始 / 停止、从列表删除；远程升级在顶栏齿轮进去的设置子页
         （view = settings）。两页是同一个组件，进出子页不停轮询、不丢选好的固件。 -->
    <template v-if="view !== 'settings'">
      <template v-if="info && online">
        <div v-if="guns.length > 1" class="pair iot-guns">
          <button v-for="g in guns" :key="g.connectorId" :class="{ go: g.connectorId === gunId }" :disabled="busy"
                  @click="gunId = g.connectorId">{{ t('枪 {n}', { n: g.connectorId }) }}</button>
        </div>
        <p class="label">{{ t('状态') }}：{{ t(statusText(gun ? gun.status : '')) }}<span v-if="gun && gun.errorCode && gun.errorCode !== 'NoError'"> · {{ gun.errorCode }}</span></p>
        <div class="times three">
          <div><small>{{ t('已充电') }}</small><strong>{{ gun && gun.charging ? fmtDuration(gun.startedAt, now) : '—' }}</strong></div>
          <div><small>{{ t('充电功率') }}</small><strong>{{ fmtPower(gun ? gun.powerW : null) }}</strong></div>
          <div><small>{{ t('电量') }}</small><strong>{{ fmtEnergy(gun ? gun.energyWh : null) }}</strong></div>
        </div>
        <div class="times three">
          <div><small>{{ t('电压') }}</small><strong>{{ fmt(gun ? gun.voltage : null, 1, 'V') }}</strong></div>
          <div><small>{{ t('电流') }}</small><strong>{{ fmt(gun ? gun.current : null, 1, 'A') }}</strong></div>
          <div><small>SOC</small><strong>{{ fmt(gun ? gun.soc : null, 0, '%') }}</strong></div>
        </div>
      </template>
      <div class="pair">
        <button class="go" :disabled="!startOk || busy" @click="start">{{ t('开始充电') }}</button>
        <button class="ghost" :disabled="!stopOk || busy" @click="stop">{{ t('停止充电') }}</button>
      </div>
      <p v-if="actionText" class="note" :class="{ warn: actionWarn }">{{ t(actionText, { msg: actionMsg }) }}</p>
      <button v-if="!askRemove" class="text alone" @click="askRemove = true">{{ t('从列表删除') }}</button>
      <div v-else class="pair iot-remove">
        <button class="go" @click="$emit('remove', sn)">{{ t('删除') }}</button>
        <button @click="askRemove = false">{{ t('取消') }}</button>
      </div>
    </template>
    <template v-else>
      <!-- AC-71：远程升级。选包和蓝牙升级同一套（云端固件 / 手机上的固件），拿到升级服务器上的完整 HTTP 地址后
           经远程 OCPP 发 UpdateFirmware，桩自己下载。不经蓝牙传文件。离线时不能升级。规则在 remote-fw.js。 -->
      <p class="group-title">{{ t('远程升级') }}</p>
      <p v-if="!online" class="note warn">{{ t('充电桩离线，不能远程升级') }}</p>
      <template v-else>
        <p v-if="!fwKind" class="note">{{ t('先选这台充电桩是哪一种，再选固件') }}</p>
        <div class="pair iot-kind">
          <button :class="{ go: fwKind === 'ac06' }" :disabled="fwBusy" @click="pickKind('ac06')">AC Charger</button>
          <button :class="{ go: fwKind === 'm01' }" :disabled="fwBusy" @click="pickKind('m01')">{{ t('摩托车桩 M01') }}</button>
          <button :class="{ go: fwKind === 'm02' }" :disabled="fwBusy" @click="pickKind('m02')">{{ t('摩托车桩 M02') }}</button>
        </div>
        <input ref="fileInput" class="file" type="file" accept="*/*" @change="onLocalFile">
        <label v-if="fwKind === 'm01' || fwKind === 'm02'" class="note"><input v-model="digitalConfirmed" type="checkbox" :disabled="fwBusy" @change="fwPick = null">{{ t('我确认这台桩接的是数字触摸板') }}</label>
        <template v-if="fwKind === 'ac06' || digitalConfirmed">
        <CloudFw v-if="fwKind" :key="fwKind" :kind="fwKind" url-only :disabled="fwBusy" :t="t" @picked="onCloudPicked">
          <button class="ghost" :disabled="fwBusy" @click="pickLocal">{{ t('选择手机上的固件') }}</button>
        </CloudFw>
        </template>
        <div v-if="fwPick" class="card iot-fw-pick">
          <strong class="cloud-name" dir="ltr">{{ fwPick.name }}</strong>
          <!-- 地址在每个 “/” 后面可以断行，不从文件名中间硬断（t439u）。 -->
          <small class="iot-fw-url" dir="ltr"><template v-for="(part, i) in urlParts(fwPick.url)" :key="i">{{ part }}<wbr></template></small>
          <button class="go" :disabled="fwBusy || !online" @click="sendUpdate">{{ t('远程升级') }}</button>
        </div>
        <p v-if="fwNote" class="note" :class="{ warn: fwWarn }">{{ t(fwNote, fwVars) }}</p>
        <p class="note iot-fine">{{ t('桩会自己从升级服务器下载固件并升级，要几分钟，期间可能离线。手机上的文件只有升级服务器上也有同一个文件时才能这样升级') }}</p>
      </template>
    </template>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from "vue";
import CloudFw from "./CloudFw.vue";
import { cloudGet } from "./cloud-fw.js";
import { acDisplayName } from "./device-alias.js";
import { SENT_UPDATE, kindFor, loadKinds, localCheck, locateOnServer, reqUpdateFirmware, saveKind, verifyCloudPick } from "./remote-fw.js";
import {
  IOT_API_BASE, IOT_PILE_GAP_MS, IOT_POLL_TIMEOUT_MS, SENT_START, SENT_STOP, actionNote, appVisibleNow, canStart, canStop,
  createPoller, failText, fmt, fmtDuration, fmtEnergy, fmtPower, gunsOf, iotPost, mergeGun, parseAction, parseGun, parseInfo,
  reqGun, reqInfo, reqStart, reqStop, statusText, watchAppVisible,
} from "./iot.js";

const props = defineProps({
  sn: { type: String, required: true },
  t: { type: Function, required: true },
  /* "main" = 在线桩页；"settings" = 顶栏齿轮进去的设置子页（远程升级，t442u）。 */
  view: { type: String, default: "main" },
});
defineEmits(["remove"]);

const info = ref(null);
const loading = ref(true);
const errorText = ref("");
const errorCode = ref(0);
const errorMsg = ref("");
const gunId = ref(1);
const busy = ref(false);
const actionText = ref("");
const actionMsg = ref("");
const actionWarn = ref(false);
const askRemove = ref(false);
const now = ref(Date.now());
let clockTimer = null;
let unwatchVisible = () => {};
let alive = true;

const online = computed(() => !!(info.value && info.value.online));
const onlineText = computed(() => {
  if (loading.value && !info.value) return "正在查询充电桩是否在线";
  if (!info.value) return "不知道充电桩是否在线";
  return info.value.online ? "充电桩在线" : "充电桩离线，不能开始或停止充电";
});
const guns = computed(() => (info.value ? gunsOf(info.value) : []));
const gun = computed(() => guns.value.find((g) => g.connectorId === gunId.value) || guns.value[0] || null);
const startOk = computed(() => canStart(online.value, gun.value));
const stopOk = computed(() => canStop(online.value, gun.value));

/* 一轮查询（串行轮询的一轮，createPoller 保证两轮不重叠）。返回这一轮最后一条请求的结果，循环按它定下一轮：
   有应答隔 2 秒，超时（10 秒，页面自己计）立即。 */
const pollOpts = { timeoutMs: IOT_POLL_TIMEOUT_MS };
async function refresh() {
  let result = await iotPost(IOT_API_BASE, reqInfo(props.sn), pollOpts);
  let single = false;
  /* GetClientInfo 带着整单的历史计量，长单会超过原生的 256 KB 上限（"too large"）：改查选中的这一把枪
     （GetClientGunInfo，只有当前值），别的枪沿用上一次的。算在同一轮里。 */
  if (alive && result && result.error === "too large") {
    single = true;
    result = await iotPost(IOT_API_BASE, reqGun(props.sn, gunId.value), pollOpts);
  }
  if (!alive) return result;
  loading.value = false;
  const why = failText(result);
  if (why) {
    errorText.value = why;
    errorCode.value = result.status;
    return result;
  }
  const got = single ? parseGun(result.body, props.sn) : parseInfo(result.body, props.sn);
  if (got.error) {
    /* 文档 20261201：查不到的 SN 也是 success、online false；失败只剩“参数错误”之类，原文照写。 */
    errorText.value = got.error === "server" ? "服务器没有接受：{msg}" : "服务器返回的内容看不懂，请稍后重试";
    errorMsg.value = got.message || "";
    return result;
  }
  errorText.value = "";
  const next = single ? mergeGun(info.value, props.sn, got) : got;
  info.value = next;
  if (!gunsOf(next).some((g) => g.connectorId === gunId.value)) gunId.value = gunsOf(next)[0].connectorId;
  return result;
}
const poller = createPoller(refresh, IOT_PILE_GAP_MS);

async function act(body, sent) {
  if (busy.value) return;
  busy.value = true;
  actionText.value = "正在发送";
  actionMsg.value = "";
  actionWarn.value = false;
  const result = await iotPost(IOT_API_BASE, body);
  if (!alive) return;
  busy.value = false;
  const why = failText(result);
  if (why) {
    actionText.value = why === "服务器返回错误 {code}" ? "服务器没有接受：{msg}" : why;
    actionMsg.value = String(result.status || "");
    actionWarn.value = true;
    return;
  }
  /* success 只是平台已下发（不等桩确认），sent 只说“已下发”；离线、没有这把枪、没有订单各有一句。 */
  const note = actionNote(parseAction(result.body), sent);
  actionText.value = note.text;
  actionMsg.value = note.vars ? note.vars.msg : "";
  actionWarn.value = note.warn;
  poller.kick();                  /* 马上查一次状态；正在查的那一轮回来后立即再查，不叠着发 */
}

/* 地址按 “/” 切成几段（每段带着结尾的 “/”），模板在每段后面放 <wbr>，长地址只在 “/” 处断行。
   不用后行断言（老 iOS WebView 不认）。 */
function urlParts(url) {
  return String(url || "").match(/[^/]*\/?/g).filter(Boolean);
}
function start() {
  if (!startOk.value) return;
  act(reqStart(props.sn, gun.value.connectorId), SENT_START);
}
function stop() {
  if (!stopOk.value) return;
  act(reqStop(props.sn, gun.value.connectorId), SENT_STOP);
}

/* ---- AC-71 远程升级 ---- */
function store() {
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch (e) { return null; }
}
const fwKind = ref(kindFor(props.sn, loadKinds(store())));
const fwPick = ref(null);
const digitalConfirmed = ref(false);
const fwBusy = ref(false);
const fwNote = ref("");
const fwVars = ref(null);
const fwWarn = ref(false);
function setFwNote(text, warn, vars) {
  fwNote.value = text;
  fwWarn.value = !!warn;
  fwVars.value = vars || null;
}
function pickKind(kind) {
  if (fwBusy.value || kind === fwKind.value) return;
  digitalConfirmed.value = false;
  fwKind.value = kind;
  fwPick.value = null;
  setFwNote("");
  saveKind(store(), props.sn, kind);
}
/* 云端选的包（t443u）：先下载核对长度、CRC 和型号（remote-fw.js 的 verifyCloudPick），过了才能下发。 */
async function onCloudPicked(item) {
  if (fwBusy.value) return;
  fwPick.value = null;
  fwBusy.value = true;
  setFwNote("正在核对云端固件");
  try {
    const kind = fwKind.value;
    const pick = { name: item.name, url: item.url };
    const got = await verifyCloudPick(kind, pick, (url, type) => cloudGet(url, type).promise);
    if (!alive || kind !== fwKind.value) return;
    if (got.error) {
      setFwNote(got.error, true, got.vars);
      return;
    }
    fwPick.value = pick;
    setFwNote("");
  } catch (e) {
    setFwNote("读不了这个文件", true);
  } finally {
    fwBusy.value = false;
  }
}
const fileInput = ref(null);
function pickLocal() {
  if (!fwBusy.value && fileInput.value) fileInput.value.click();
}
function readBytes(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}
async function onLocalFile(event) {
  const input = event && event.target;
  const picked = input && input.files && input.files[0];
  if (input) input.value = "";
  if (!picked || fwBusy.value) return;
  fwPick.value = null;
  fwBusy.value = true;
  setFwNote("正在核对手机上的固件");
  try {
    const bytes = await readBytes(picked);
    const local = localCheck(picked.name, bytes, fwKind.value);
    if (local.error) {
      setFwNote(local.error, true);
      return;
    }
    const found = await locateOnServer(fwKind.value, picked.name,
      (url, kind) => cloudGet(url, kind).promise);
    if (!alive) return;
    if (found.error) {
      setFwNote(found.error, true, found.vars);
      return;
    }
    fwPick.value = { name: picked.name, url: found.url };
    setFwNote("升级服务器上有同一个文件，用它的地址升级");
  } catch (e) {
    setFwNote("读不了这个文件", true);
  } finally {
    fwBusy.value = false;
  }
}
async function sendUpdate() {
  const pick = fwPick.value;
  if (!pick || fwBusy.value || !online.value) return;
  if (fwKind.value !== "ac06" && !digitalConfirmed.value) return;
  const body = reqUpdateFirmware(props.sn, pick.url, fwKind.value, Date.now());
  if (!body) {
    setFwNote("这个地址不是升级服务器上的固件，不能下发", true);
    return;
  }
  fwBusy.value = true;
  setFwNote("正在发送");
  const result = await iotPost(IOT_API_BASE, body);
  if (!alive) return;
  fwBusy.value = false;
  const why = failText(result);
  if (why) {
    setFwNote(why, true, { code: result.status });
    return;
  }
  const note = actionNote(parseAction(result.body), SENT_UPDATE);
  setFwNote(note.text, note.warn, note.vars);
  if (note.warn) poller.kick();
}

onMounted(() => {
  const win = typeof window !== "undefined" ? window : null;
  if (appVisibleNow(win)) poller.start();
  /* 切到后台停，回来接着查（立即一轮）。进出设置子页（view 变）不影响。 */
  unwatchVisible = watchAppVisible(win, (shown) => { if (!alive) return; if (shown) poller.start(); else poller.stop(); });
  clockTimer = setInterval(() => { now.value = Date.now(); }, 1000);
});
onUnmounted(() => {
  alive = false;
  poller.stop();
  unwatchVisible();
  clearInterval(clockTimer);
});
</script>
