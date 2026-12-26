/* 联网充电桩（AC-69，src/iot.js、IotPile.vue、扫描页）：
 *   一、SN 和已添加的列表（存取、去重、删除、坏数据）；和蓝牙扫描列表互不相干。
 *   二、请求体（只用到的五条命令，按平台 HTTP 接口文档 20261201：列表是 GetClientListInfo，停止不带 transactionId）。
 *   三、响应解析：文档 20261201 的样子（值是编的），也认 { code, data } / { cmd, payload } / 直接对象；坏包、离线、
 *       多枪、交易号（没在充时平台留着上一单的号）；GetClientGunInfo 的 chargingStep / timestamp；
 *       启停 / 升级的应答只算“已下发”，离线（data.type offline、客户端不存在）、越界、无订单各有一句。
 *   四、原生桥：老壳子 → unsupported；地址不在白名单 → blocked；按 id 对回调；超时。
 *   五、三处白名单一致（iot.js、Android、iOS），明文例外只开这两个主机。
 *   六、12 种语言；页面上用到的中文都有译文。 */
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  IOT_API_ALLOWED, IOT_API_BASE, IOT_LIST_GAP_MS, IOT_MAX_PILES, IOT_PILE_GAP_MS, IOT_POLL_TIMEOUT_MS, IOT_SN_LEN, IOT_STORE_KEY, SENT_START, SENT_STOP, actionNote, addPile, canStart,
  canStop, cleanSn, createPoller, failText, fmtDuration, fmtEnergy, fmtPower, gunsOf, iotPost, iotTime, iotUrlAllowed, listBadge, loadPiles, mergeGun,
  normalPiles, onlineStates, parseAction, pollGap,
  parseGun, parseInfo, parseOnline, removePile, reqGun, reqInfo, reqOnline, reqStart, reqStop, savePiles, statusText, storedSn, unwrap,
} from "../src/iot.js";
import { IOT_KEYS, IOT_LANGS, IOT_ROWS, iotPacks } from "../src/packs-iot.js";
import { mountShell, textOf } from "./helpers/mount-shell.mjs";
import { languages, translate } from "../src/i18n.js";

const here = dirname(fileURLToPath(import.meta.url));
const ui = (path) => readFileSync(resolve(here, "..", path), "utf8");
function repo(path) {
  const full = resolve(here, "../../..", path);
  return existsSync(full) ? readFileSync(full, "utf8") : null;
}

/* ---- 一 ---- */
function memStore() {
  const data = {};
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
  };
}

test("SN（t436u）：正好 6 位英文字母或数字；只去首尾空白，不改大小写，不剥也不加 EVC_ / EVCM_ / EVCM02_", () => {
  assert.equal(IOT_SN_LEN, 6);
  assert.equal(cleanSn("  A1B2C3 \n"), "A1B2C3");
  assert.equal(cleanSn("019282"), "019282");
  assert.equal(cleanSn("b60007"), "b60007", "不改大小写");
  /* 粘了整段广播名：按“不是 6 位”不收，不偷偷剥成 6 位。 */
  for (const bad of ["EVC_A1B2C3", "EVCM_A1B2C3", "evc_a1b2c3", "A1B2C", "A1B2C3D", "A1 2C3", "A1_2C3", "桩1B2C3", "",
    "   ", "TEST0003", "BK0452311150003", null, undefined]) assert.equal(cleanSn(bad), "", String(bad));
  /* 早先存下的长短不一的条目照旧认（storedSn），不批量改写。 */
  assert.equal(storedSn("EVC_A1B2C3"), "EVC_A1B2C3");
  assert.equal(storedSn("BK0452311150003"), "BK0452311150003");
  for (const bad of ["", "A B", "x".repeat(49), "桩1"]) assert.equal(storedSn(bad), "", bad);
  /* 添加页：输入框 6 位、提示写 6 位、不再说“最长 48”。 */
  const vue = ui("src/App.vue");
  const add = vue.slice(vue.indexOf(`<section v-else-if="page === 'iotadd'"`), vue.indexOf(`<IotPile v-else-if`));
  assert.match(add, /<input v-model="iotInput" class="field" maxlength="6"/);
  assert.match(add, /t\('设备 SN（6 位）'\)/);
  assert.ok(!/48/.test(add) && !/最长 48/.test(ui("src/iot.js")) && !/最长 48/.test(ui("src/packs-iot.js")));
  /* 发 API 用的就是列表里的 sn，iot.js / remote-fw.js 不拼前缀。 */
  for (const file of ["src/iot.js", "src/remote-fw.js", "src/IotPile.vue"]) {
    const code = ui(file).replace(/\/\*[\s\S]*?\*\//g, "").replace(/<!--[\s\S]*?-->/g, "");
    assert.ok(!/["'`]EVCM?_["'`]\s*\+|\+\s*["'`]EVCM?_/.test(code), file + " 不拼 EVC_ / EVCM_ / EVCM02_");
  }
});

test("已添加的列表：加、重复、删除、上限；存进 localStorage，重开还在；坏数据不崩", () => {
  let got = addPile([], " B60007 ", 1000);
  assert.deepEqual(got, { list: [{ sn: "B60007", addedAt: 1000 }], error: "" });
  got = addPile(got.list, "B60007", 2000);
  assert.equal(got.error, "这个 SN 已经在列表里");
  assert.equal(got.list.length, 1);
  assert.equal(addPile(got.list, "a b", 1).error, "SN 不对：要正好 6 位英文字母或数字，不带 EVC_ / EVCM_ / EVCM02_");
  assert.equal(addPile(got.list, "EVC_A1B2C3", 1).error, "SN 不对：要正好 6 位英文字母或数字，不带 EVC_ / EVCM_ / EVCM02_");
  got = addPile(got.list, "A1B2C3", 3000);
  assert.deepEqual(got.list.map((x) => x.sn), ["B60007", "A1B2C3"]);
  const store = memStore();
  assert.ok(savePiles(store, got.list));
  assert.deepEqual(JSON.parse(store.data[IOT_STORE_KEY]), got.list);
  assert.deepEqual(loadPiles(store), got.list, "App 重启后读回来一样");
  assert.deepEqual(removePile(got.list, "B60007").map((x) => x.sn), ["A1B2C3"]);
  /* 6 位规则以前存下的条目（带前缀的、长的）：读出来照旧在，不改写。 */
  store.data[IOT_STORE_KEY] = JSON.stringify([{ sn: "EVC_A1B2C3", addedAt: 5 }, { sn: "TEST0003", addedAt: 6 }, { sn: "A1B2C3" }]);
  assert.deepEqual(loadPiles(store).map((x) => x.sn), ["EVC_A1B2C3", "TEST0003", "A1B2C3"]);
  /* 坏的存储内容：不崩，坏条目丢掉。 */
  store.data[IOT_STORE_KEY] = "{not json";
  assert.deepEqual(loadPiles(store), []);
  store.data[IOT_STORE_KEY] = JSON.stringify([{ sn: "A1" }, { sn: "A1" }, { sn: "" }, "B2", 5, null, { sn: "C 3" }]);
  assert.deepEqual(loadPiles(store).map((x) => x.sn), ["A1", "B2"]);
  assert.deepEqual(loadPiles(null), []);
  let many = [];
  for (let i = 0; i < IOT_MAX_PILES; i++) many = addPile(many, "SN" + String(i).padStart(4, "0"), i).list;
  assert.equal(many.length, IOT_MAX_PILES);
  assert.equal(addPile(many, "ZZ9Z01", 1).error, "最多添加 50 台");
});

test("扫描页只有一个列表（t441u）：联网卡在最上面、蓝牙卡接在下面，同一个 scan-list；联网卡不进 scan-list.js 的排序；添加按钮在底部", () => {
  const vue = ui("src/App.vue");
  const scan = vue.slice(vue.indexOf(`<section v-if="page === 'scan'"`), vue.indexOf(`<section v-else-if="page === 'iotadd'"`));
  const listStart = scan.indexOf('<div class="scan-list"');
  const iotAt = scan.indexOf('v-for="item in iotRows"');
  const bleAt = scan.indexOf('v-for="item in scanRows"');
  const emptyAt = scan.indexOf("t('附近还没有名为 EVC 的充电桩')");
  const dockStart = scan.indexOf('<div class="scan-dock">');
  const addAt = scan.indexOf('@click="openIotAdd"');
  /* 一个列表：联网卡（最上面）、蓝牙卡、空列表提示都在 scan-list 里；添加按钮在底部按钮区，不在列表里。 */
  assert.ok(listStart > 0 && listStart < iotAt && iotAt < bleAt && bleAt < emptyAt && emptyAt < dockStart && dockStart < addAt,
    [listStart, iotAt, bleAt, emptyAt, dockStart, addAt].join(","));
  assert.equal((scan.match(/class="scan-list"/g) || []).length, 1, "只有一个列表");
  assert.ok(!/scan-scroll|iot-list|group-title/.test(scan), "没有第二个滚动区、没有小节标题");
  assert.ok(!scan.includes("附近的蓝牙充电桩"));
  /* 两种卡同一套样式；联网卡用小标「联网充电桩」和在线 / 离线徽章区分。 */
  /* t479u：单击走 iotTap（长按弹过菜单的那一下不进详情，其余照常 openIot）；长按的几个指针事件只挂在联网卡上。 */
  assert.match(scan, /<button v-for="item in iotRows" :key="'iot-' \+ item\.sn" class="card device pile iot-row" @click="iotTap\(item\.sn\)"\s+@pointerdown="iotPressStart\(\$event, item\.sn\)"/);
  assert.match(scan, /<button v-for="item in scanRows" :key="item\.addr" class="card device pile"/);
  const iotCard = scan.slice(iotAt, bleAt);
  /* t479u：有本机名称时标题是名称、副标题是 SN；没有名称只显示 SN。 */
  assert.match(iotCard, /<strong v-if="item\.named">\{\{ item\.title \}\}<\/strong>\s*<strong v-else dir="ltr">\{\{ item\.label \}\}<\/strong>\s*<b class="kind">\{\{ t\('联网充电桩'\) \}\}<\/b>\s*<small v-if="item\.named" dir="ltr">\{\{ item\.label \}\}<\/small>/);
  assert.match(iotCard, /<em class="iot-badge" :class="'iot-' \+ item\.kind">/);
  assert.ok(!iotCard.includes("scanRows") && !scan.slice(bleAt, dockStart).includes("iotRows"));
  assert.ok(!/iotPress|contextmenu/.test(scan.slice(bleAt, dockStart)), "蓝牙卡没有长按菜单");
  /* AC-70 的别名只在蓝牙卡上。 */
  assert.ok(scan.slice(bleAt, dockStart).includes("shownName(item).name"));
  /* 底部：主按钮通栏，添加和「没搜到，关闭重试」并排。 */
  const dock = scan.slice(dockStart);
  assert.match(dock, /<div class="scan-main"><button class="go" @click="scan">/);
  assert.match(dock, /<button class="ghost scan-two" @click="openIotAdd">\{\{ t\('添加联网充电桩'\) \}\}<\/button>\s*<button class="ghost scan-two" @click="restartApp">/);
  assert.match(vue, /\.scan-dock \{ flex: none; display: grid; grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\);/);
  /* 列表底下留空，最后一张卡不被底部按钮区挡住；卡片不被压扁。 */
  assert.match(vue, /\.scan-list \{ padding-bottom: 16px;/);
  assert.match(vue, /\.scan-list > \.card \{ flex: none; \}/);
  assert.ok(!/iot/i.test(ui("src/scan-list.js")), "scan-list.js 不认识联网桩");
  assert.ok(!/scanList\.\w+\([^)]*iot/i.test(vue), "联网桩不交给 scanList");
  assert.match(vue, /t\('添加联网充电桩'\)/);
  assert.match(vue, /<IotPile v-else-if="page === 'iot'/);
  /* 返回键、系统返回都回扫描页。 */
  assert.match(vue, /if \(page\.value === "iot" \|\| page\.value === "iotadd" \|\| page\.value === "iotedit"\) \{\s*leaveIot\(\);/);
  assert.ok(vue.includes("t('热更新') }} <bdi dir=\"ltr\">{{ h5RevText"), "版本行应标注「热更新」");
});

/* ---- 二 ---- */
test("请求体：只用到的五条命令，{ cmd, data }（文档 20261201）", () => {
  /* 文档里没有 GetClientListOnline（发了回“无此api接口”）；批量查询是 GetClientListInfo，snList 是字符串数组。 */
  assert.deepEqual(JSON.parse(reqOnline([{ sn: "A1" }, "B2"])), { cmd: "GetClientListInfo", data: { snList: ["A1", "B2"] } });
  assert.deepEqual(JSON.parse(reqInfo("A1")), { cmd: "GetClientInfo", data: { sn: "A1" } });
  assert.deepEqual(JSON.parse(reqGun("A1", "2")), { cmd: "GetClientGunInfo", data: { sn: "A1", connectorId: 2 } });
  assert.deepEqual(JSON.parse(reqStart("A1", 1)), { cmd: "RemoteStartTransaction", data: { sn: "A1", connectorId: 1 } });
  /* 停止只传 sn、connectorId（数字）：订单号平台从这把枪当前的订单里取，文档说请求里不要传 transactionId。 */
  assert.deepEqual(JSON.parse(reqStop("A1", "1")), { cmd: "RemoteStopTransaction", data: { sn: "A1", connectorId: 1 } });
  assert.ok(!reqStop("A1", 1).includes("transactionId"));
  /* 数字字段是 JSON 数字，不加引号。 */
  for (const body of [reqGun("A1", "2"), reqStart("A1", "1"), reqStop("A1", "1")]) assert.equal(typeof JSON.parse(body).data.connectorId, "number", body);
  /* 不发明鉴权：请求体里没有 token / password / key。 */
  for (const body of [reqOnline(["A1"]), reqInfo("A1"), reqStart("A1", 1), reqStop("A1", 1)]) {
    assert.ok(!/token|password|apikey|secret/i.test(body), body);
  }
  /* 源码里也只有这五条命令，两路的 Bk*、预约、固件、复位都没有。 */
  const src = ui("src/iot.js").replace(/\/\*[\s\S]*?\*\//g, "");
  const cmds = [...src.matchAll(/iotBody\("([A-Za-z]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(cmds, ["GetClientGunInfo", "GetClientInfo", "GetClientListInfo", "RemoteStartTransaction", "RemoteStopTransaction"]);
  assert.ok(!src.includes("GetClientListOnline"), "不再发文档里没有的 GetClientListOnline");
});

/* ---- 三 ---- */
const OFFLINE = JSON.stringify({ success: true, message: "获取成功", data: { online: false, sn: "JY001" } });
/* GetClientListInfo（文档 20261201）：离线条目只有 sn、online；在线条目的枪带 soc。 */
const ONLINE_LIST = JSON.stringify({ success: true, message: "获取成功", data: [
  { sn: "B60008", online: false },
  { sn: "A1", online: true, signal: 20, model: "AC-7kW", guns: 1, onlineTime: "2026-12-01T08:00:00Z",
    gunList: [{ connectorId: 1, status: "Charging", errorCode: "NoError", soc: 60 }] },
] });
function infoWith(gunList, extra) {
  return JSON.stringify({ success: true, message: "获取成功", data: Object.assign({
    firmware_main: "", guns: gunList.length, iccid: "", model: "EVC", online: true, onlineTime: "2026-11-30 08:00:00",
    signal: 0, sn: "A1", gunList,
  }, extra || {}) });
}
const METER = { time: 1796051295, soc: "89", voltage: "401.8", voltageL1: null, current: "44.2", currentL1: null,
  powerUsed: "39080", powerActive: "17742.28", temperature: null, paidAmount: "0" };
const CHARGING_GUN = { connectorId: 1, status: "Charging", errorCode: "NoError", updateTime: "2026-11-30 08:10:00",
  chargingStep: 0, firmwareVersion: 0, load_count: 0,
  orderInfo: { isCharging: true, transactionId: 201523620, idTag: "X", timestamp: "2026-11-30T08:00:00Z", meterValues: [], curr_meter_values: METER } };
const IDLE_STALE_GUN = { connectorId: 2, status: "Available", errorCode: "NoError", updateTime: "",
  orderInfo: { isCharging: false, transactionId: 201523600, idTag: "", timestamp: "", meterValues: [], curr_meter_values: {
    time: null, soc: null, voltage: null, current: null, powerUsed: null, powerActive: null } } };

test("包络：{ success, message, data } / { code, data } / { cmd, payload } / 直接对象；坏 JSON 不崩", () => {
  assert.deepEqual(unwrap(OFFLINE), { ok: true, message: "获取成功", data: { online: false, sn: "JY001" } });
  assert.equal(unwrap(JSON.stringify({ success: false, message: "设备不存在", data: null })).ok, false);
  assert.deepEqual(unwrap(JSON.stringify({ code: 0, msg: "ok", data: { sn: "A" } })), { ok: true, message: "ok", data: { sn: "A" } });
  assert.equal(unwrap(JSON.stringify({ code: 500, msg: "err" })).ok, false);
  assert.deepEqual(unwrap(JSON.stringify({ cmd: "StartChargeResponse", payload: { connectorId: 1 } })).data, { connectorId: 1 });
  assert.deepEqual(unwrap(JSON.stringify({ sn: "A", online: true })).data, { sn: "A", online: true });
  assert.equal(unwrap("<html>502</html>").bad, true);
  assert.equal(unwrap("").bad, true);
  assert.equal(unwrap("null").bad, true);
});

test("在线列表：GetClientListInfo 的样子；列表里没有的算离线；坏包是 null（不当成离线）", () => {
  const map = parseOnline(ONLINE_LIST);
  assert.equal(map.get("A1").online, true);
  assert.equal(map.get("B60008").online, false);
  assert.equal(map.get("A1").guns[0].status, "Charging");
  assert.equal(parseOnline("oops"), null);
  assert.equal(parseOnline(JSON.stringify({ success: false, message: "x" })), null);
  /* 平台不认命令（“无此api接口”）、元素不是字符串时响应体为空：都是 null，列表写“查不到”，不当成离线。 */
  assert.equal(parseOnline(JSON.stringify({ success: false, message: "无此api接口", data: {} })), null);
  assert.equal(parseOnline(""), null);
  /* snList 为空：成功返回 []。 */
  assert.equal(parseOnline(JSON.stringify({ success: true, message: "获取成功", data: [] })).size, 0);
  /* 别的写法：{ data: { list: [...] } }、Online: 1。 */
  const other = parseOnline(JSON.stringify({ code: 200, data: { list: [{ SN: "Z9", Online: 1 }] } }));
  assert.equal(other.get("Z9").online, true);
  const states = onlineStates([{ sn: "A1" }, { sn: "B60008" }, { sn: "NEW1" }], { status: 200, body: ONLINE_LIST, error: "" });
  assert.deepEqual(states, { A1: { online: true }, B60008: { online: false }, NEW1: { online: false } });
  assert.deepEqual(onlineStates([{ sn: "A1" }], { status: 0, body: "", error: "network" }), { A1: "error" });
  assert.deepEqual(onlineStates([{ sn: "A1" }], { status: 0, body: "", error: "unsupported" }), { A1: "unsupported" });
  assert.deepEqual(onlineStates([{ sn: "A1" }], { status: 200, body: "<html>", error: "" }), { A1: "error" });
  assert.deepEqual(listBadge({ online: true }), { badge: "在线", kind: "on" });
  assert.deepEqual(listBadge({ online: false }), { badge: "离线", kind: "off" });
  assert.deepEqual(listBadge("error"), { badge: "查不到", kind: "off" });
  assert.deepEqual(listBadge("unsupported"), { badge: "需要升级 APP", kind: "off" });
  assert.deepEqual(listBadge(undefined), { badge: "查询中", kind: "busy" });
});

test("实时信息：离线、在充（数是字符串）、空闲但平台留着上一单的交易号、多枪、坏包", () => {
  const off = parseInfo(OFFLINE, "JY001");
  assert.equal(off.online, false);
  assert.equal(off.gunCount, 0);
  assert.equal(gunsOf(off).length, 1, "单枪默认 connector 1");
  assert.equal(canStart(off.online, gunsOf(off)[0]), false, "离线不能开始");

  const info = parseInfo(infoWith([CHARGING_GUN, IDLE_STALE_GUN]), "A1");
  assert.equal(info.online, true);
  assert.equal(info.gunCount, 2);
  const [g1, g2] = gunsOf(info);
  assert.equal(g1.charging, true);
  assert.equal(g1.transactionId, 201523620);
  assert.equal(g1.voltage, 401.8);
  assert.equal(g1.current, 44.2);
  assert.equal(g1.energyWh, 39080);
  assert.equal(g1.powerW, 17742.28);
  assert.equal(g1.soc, 89);
  assert.equal(g1.startedAt, Date.parse("2026-11-30T08:00:00Z"));
  assert.ok(canStop(true, g1) && !canStart(true, g1));
  assert.equal(g2.charging, false);
  assert.equal(g2.transactionId, 201523600, "平台留着上一单的号");
  assert.ok(canStart(true, g2));
  assert.equal(canStop(true, g2), false, "没在充：不能停");
  /* 停止不用 App 给交易号（平台按枪取），在充但没交易号也能点。 */
  assert.ok(canStop(true, Object.assign({}, g1, { transactionId: null })));
  /* GetClientInfo 枪上的 chargingStep 是数字（占用），不当“在充”。 */
  const occupied = parseInfo(infoWith([Object.assign({}, IDLE_STALE_GUN, { connectorId: 1, status: "Preparing", chargingStep: 1 })]), "A1");
  assert.equal(gunsOf(occupied)[0].charging, false);
  assert.equal(canStop(false, g1), false, "离线：停也不能点");
  assert.equal(fmtEnergy(g1.energyWh), "39.08 kWh");
  assert.equal(fmtPower(g1.powerW), "17.74 kW");
  assert.equal(fmtPower(null), "—");
  assert.equal(fmtDuration(g1.startedAt, g1.startedAt + 3723000), "01:02:03");
  assert.equal(statusText("Charging"), "充电中");
  assert.equal(statusText("Weird"), "Weird");

  /* 报了 2 把枪、gunList 只有 1 把：补上第 2 把（空的），可以选。 */
  const partial = parseInfo(infoWith([CHARGING_GUN], { guns: 2 }), "A1");
  assert.deepEqual(gunsOf(partial).map((g) => g.connectorId), [1, 2]);
  /* 故障、不可用的枪不能开始。 */
  assert.equal(canStart(true, Object.assign({}, g2, { status: "Faulted" })), false);
  assert.equal(canStart(true, Object.assign({}, g2, { status: "Unavailable" })), false);

  assert.deepEqual(parseInfo("<html>", "A1"), { error: "bad" });
  assert.deepEqual(parseInfo(JSON.stringify({ success: false, message: "参数错误", data: {} }), "A1"), { error: "server", message: "参数错误" });
  /* 文档 20261201：查不到 / 不在线的 SN 也是 success，online false。 */
  assert.equal(parseInfo(JSON.stringify({ success: true, message: "获取成功", data: { sn: "ZZZ999", online: false } }), "ZZZ999").online, false);
  assert.deepEqual(parseInfo(JSON.stringify({ success: true, data: { sn: "OTHER", online: true } }), "A1"), { error: "bad" });
  assert.deepEqual(parseInfo(JSON.stringify({ success: true, data: "x" }), "A1"), { error: "bad" });
});

test("一把枪：GetClientGunInfo 的样子（meterValues 是对象，chargingStep 是布尔，timestamp 是订单号）；时间写法", () => {
  const METER_NUM = { time: "2026-12-01T08:20:00Z", soc: 60, voltage: 220, voltageL1: 220, voltageL2: 0, voltageL3: 0, current: 16,
    currentL1: 16, currentL2: 0, currentL3: 0, powerUsed: 1200, powerActive: 3500, temperature: 35, paidAmount: 0 };
  const got = parseGun(JSON.stringify({ success: true, message: "获取成功", data: {
    sn: "CP001", connectorId: 1, online: true, status: "Preparing", errorCode: "NoError",
    orderInfo: { transactionId: 10001, idTag: "card123", timestamp: 10001, chargingStep: true, meterValues: METER_NUM },
  } }), "CP001");
  assert.equal(got.online, true);
  const gun = got.gun;
  assert.equal(gun.charging, true, "orderInfo.chargingStep 是布尔的“是否在充”");
  assert.equal(gun.transactionId, 10001);
  assert.equal(gun.startedAt, null, "timestamp 写的是订单号，不当时间");
  assert.equal(gun.voltage, 220);
  assert.equal(gun.powerW, 3500);
  assert.equal(gun.energyWh, 1200);
  assert.ok(canStop(true, gun));
  /* chargingStep false、状态 Charging：仍按状态算在充（和以前一样）。 */
  const byStatus = parseGun(JSON.stringify({ success: true, data: { sn: "A1", connectorId: 1, online: true, status: "Charging",
    orderInfo: { chargingStep: false, transactionId: 7, timestamp: 7, meterValues: METER } } })).gun;
  assert.equal(byStatus.charging, true);
  assert.equal(byStatus.voltage, 401.8);
  /* 早于 2020 年的“开始时间”（不是订单号但也不像时间）也不要。 */
  assert.equal(parseGun(JSON.stringify({ success: true, data: { sn: "A1", connectorId: 1, online: true, status: "Charging",
    orderInfo: { transactionId: 7, timestamp: 12345 } } })).gun.startedAt, null);
  /* 离线：只有 sn、online，不是坏包。 */
  assert.deepEqual(parseGun(JSON.stringify({ success: true, message: "获取成功", data: { sn: "CP001", online: false } }), "CP001"),
    { online: false, gun: null });
  /* 在线但没有这把枪：orderInfo 是 {}，没有 status。 */
  const empty = parseGun(JSON.stringify({ success: true, data: { sn: "CP001", connectorId: 1, online: true, orderInfo: {} } }));
  assert.equal(empty.online, true);
  assert.equal(empty.gun.status, "");
  assert.equal(empty.gun.charging, false);
  assert.deepEqual(parseGun(JSON.stringify({ success: false, message: "参数错误", data: {} })), { error: "server", message: "参数错误" });
  assert.deepEqual(parseGun(JSON.stringify({ success: true, data: { sn: "OTHER", online: true, connectorId: 1 } }), "CP001"), { error: "bad" });
  assert.deepEqual(parseGun("<html>"), { error: "bad" });
  assert.equal(iotTime(1796051295), 1796051295000);
  assert.equal(iotTime(1796051295000), 1796051295000);
  assert.equal(iotTime("2026-11-30 08:00:00"), Date.parse("2026-11-30T08:00:00Z"));
  assert.equal(iotTime(""), null);
  assert.equal(iotTime("not a time"), null);
});

test("开始 / 停止的应答（文档 20261201）：success 只算“已下发”；离线、越界、无订单各有一句，别的照原文", () => {
  const ok = parseAction(JSON.stringify({ success: true, message: "RemoteStartTransaction cmd send success", data: {} }));
  assert.deepEqual(ok, { ok: true, message: "RemoteStartTransaction cmd send success", reason: "" });
  assert.deepEqual(actionNote(ok, SENT_START), { text: SENT_START, vars: null, warn: false });
  /* 停止成功带 data.transactionId。 */
  assert.equal(parseAction(JSON.stringify({ success: true, message: "RemoteStopTransaction cmd send success",
    data: { transactionId: 10001 } })).ok, true);
  assert.deepEqual(parseAction(JSON.stringify({ success: true, message: "", data: { status: "Accepted" } })), { ok: true, message: "", reason: "" });
  assert.equal(parseAction(JSON.stringify({ success: true, data: { status: "Rejected" } })).ok, false);
  /* 成功的话只说“已下发”，不说桩已经开始 / 停止。 */
  for (const sent of [SENT_START, SENT_STOP]) {
    assert.match(sent, /已下发/);
    assert.match(sent, /不等充电桩确认/);
    assert.ok(!/已开始|已停止|已执行|已确认/.test(sent.replace("不等充电桩确认", "")), sent);
  }
  /* 离线：远程启停是 data.type offline + Client not found for UID；CustomCommand / UpdateFirmware 是“客户端不存在”。 */
  const offline = [
    { success: false, message: "Client not found for UID: CP001", data: { type: "offline" } },
    { success: false, message: "Client not found for UID: CP001", data: {} },
    { success: false, message: "客户端不存在", data: { type: "error" } },
    { success: false, message: "客户端不存在", data: {} },
    { success: false, message: "whatever", data: { type: "offline" } },
  ];
  for (const body of offline) {
    const got = parseAction(JSON.stringify(body));
    assert.equal(got.ok, false);
    assert.equal(got.reason, "offline", JSON.stringify(body));
    assert.deepEqual(actionNote(got, SENT_START), { text: "平台上这台充电桩不在线，命令没有下发", vars: null, warn: true });
  }
  const over = parseAction(JSON.stringify({ success: false, message: "connectorId 越界", data: {} }));
  assert.equal(over.reason, "connector");
  assert.equal(actionNote(over, SENT_STOP).text, "平台上这台充电桩没有这把枪，命令没有下发");
  const none = parseAction(JSON.stringify({ success: false, message: "该枪当前无进行中的订单", data: {} }));
  assert.equal(none.reason, "noorder");
  assert.equal(actionNote(none, SENT_STOP).text, "平台上这把枪没有进行中的订单，命令没有下发");
  /* 参数错误、无此api接口、编码错误原文、下发失败：原文照显示。data.type 是 error 但不是“客户端不存在”的不算离线。 */
  for (const msg of ["参数错误", "参数错误 json数据不合法", "无此api接口", "json: unsupported value", "下发失败"]) {
    const got = parseAction(JSON.stringify({ success: false, message: msg, data: { type: "error" } }));
    assert.equal(got.reason, "", msg);
    assert.deepEqual(actionNote(got, SENT_START), { text: "服务器没有接受：{msg}", vars: { msg }, warn: true });
  }
  assert.equal(parseAction("x").bad, true);
  assert.equal(actionNote(parseAction("x"), SENT_START).text, "服务器返回的内容看不懂，请稍后重试");
});

test("GetClientInfo 太大（原生 too large）：改查一把枪，合并进已有的实时信息", () => {
  assert.equal(failText({ status: 0, body: "", error: "too large" }), "服务器返回的内容太大，App 读不了");
  const before = parseInfo(infoWith([CHARGING_GUN, IDLE_STALE_GUN]), "A1");
  const one = parseGun(JSON.stringify({ success: true, data: { sn: "A1", connectorId: 1, online: true, status: "Charging",
    orderInfo: { transactionId: 201523620, timestamp: 201523620, chargingStep: true, meterValues: { voltage: 230, powerActive: 7000 } } } }), "A1");
  const after = mergeGun(before, "A1", one);
  const [g1, g2] = gunsOf(after);
  assert.equal(g1.voltage, 230);
  assert.equal(g1.startedAt, Date.parse("2026-11-30T08:00:00Z"), "同一单沿用上一次的开始时间");
  assert.equal(g2.transactionId, 201523600, "别的枪原样留着");
  assert.equal(after.online, true);
  assert.equal(after.gunCount, 2);
  /* 换了一单：不沿用。 */
  const other = mergeGun(before, "A1", { online: true, gun: Object.assign({}, one.gun, { transactionId: 9 }) });
  assert.equal(gunsOf(other)[0].startedAt, null);
  /* 离线：只改在线标记。 */
  assert.equal(mergeGun(before, "A1", { online: false, gun: null }).online, false);
  /* 第一次就太大（之前没有信息）：只有这一把枪。 */
  const fresh = mergeGun(null, "A1", one);
  assert.deepEqual(gunsOf(fresh).map((g) => g.connectorId), [1]);
  assert.ok(canStop(fresh.online, gunsOf(fresh)[0]));
  /* 页面上：too large 时发 GetClientGunInfo。 */
  const pile = ui("src/IotPile.vue");
  assert.match(pile, /result\.error === "too large"[\s\S]*?reqGun\(props\.sn, gunId\.value\)/);
});

/* ---- 四 ---- */
function fakeWin(handler) {
  const calls = [];
  const win = { EVC: { iotPost(id, url, body) { calls.push({ id, url, body }); if (handler) handler(win, id, url, body); } } };
  return { win, calls };
}

test("桥：老壳子 unsupported；白名单外 blocked（不交给原生）；按 id 对回调", async () => {
  assert.deepEqual(await iotPost(IOT_API_BASE, reqInfo("A1"), { win: {} }), { status: 0, body: "", error: "unsupported" });
  assert.equal(failText({ status: 0, error: "unsupported" }), "当前 APP 版本不支持联网充电桩，请升级 APP");
  const { win, calls } = fakeWin((w, id) => setTimeout(() => w.__evcIot.done(id, 200, OFFLINE, ""), 1));
  assert.deepEqual(await iotPost("http://evil.example/api", "{}", { win }), { status: 0, body: "", error: "blocked" });
  assert.equal(calls.length, 0);
  const result = await iotPost(IOT_API_BASE, reqInfo("JY001"), { win });
  assert.deepEqual(result, { status: 200, body: OFFLINE, error: "" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, IOT_API_BASE);
  assert.equal(failText(result), "");
  /* 迟到、对不上的回调不出错。 */
  win.__evcIot.done("nobody", 200, "", "");
  /* 两条同时：各回各的。 */
  const { win: w2 } = fakeWin((w, id, url, body) => setTimeout(() => w.__evcIot.done(id, 200, body, ""), body.length % 3));
  const [a, b] = await Promise.all([iotPost(IOT_API_BASE, reqInfo("A"), { win: w2 }), iotPost(IOT_API_BASE, reqInfo("BB"), { win: w2 })]);
  assert.equal(JSON.parse(a.body).data.sn, "A");
  assert.equal(JSON.parse(b.body).data.sn, "BB");
  assert.equal(failText({ status: 500, error: "" }), "服务器返回错误 {code}");
  assert.equal(failText({ status: 0, error: "network" }), "无法连接服务器，请检查手机网络后重试");
  assert.equal(failText({ status: 0, error: "timeout" }), "服务器没有应答，请稍后重试");
  assert.equal(failText({ status: 0, error: "blocked" }), "这个服务器地址不在 APP 允许的范围内");
});

test("桥：原生一直不回 → 超时", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { win } = fakeWin(null);
  const job = iotPost(IOT_API_BASE, reqInfo("A1"), { win, timeoutMs: 1000 });
  t.mock.timers.tick(1001);
  assert.deepEqual(await job, { status: 0, body: "", error: "timeout" });
});

/* ---- 五 ---- */
test("基址只有用户指定的 http://ocpp.evcity.cc:8896/api；三处白名单一致；明文例外只多 ocpp.evcity.cc", () => {
  assert.equal(IOT_API_BASE, "http://ocpp.evcity.cc:8896/api");
  assert.deepEqual([...IOT_API_ALLOWED], ["http://ocpp.evcity.cc:8896/api"]);
  assert.ok(iotUrlAllowed(IOT_API_BASE));
  /* 文档里别的主机、默认 OCPP 的 8899、固件服务器都不许当接口用。 */
  for (const bad of ["http://ocpp.evcity.cc:8896/api/", "https://ocpp.evcity.cc:8896/api", "http://ocpp.evcity.cc:8899/api",
    "http://home.iot.evc.hk:8716/api", "http://iot.cn.gcss.hk:8846/api", "https://iot.cn.gcss.hk/api",
    "https://iot.global.gcss.hk/api", "http://47.243.95.169:9806/api", "http://ftp.evcity.cc:8088/files/AC06/"]) {
    assert.equal(iotUrlAllowed(bad), false, bad);
  }
  const src = ui("src/iot.js").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/gcss\.hk|evc\.hk|47\.243\.95\.169/.test(src), "代码里不再出现文档里别的主机");
  const java = repo("APP/android/src/com/evcity/acv2/MainActivity.java");
  if (java) {
    const block = java.slice(java.indexOf("static final String[] IOT_ALLOWED"), java.indexOf("};", java.indexOf("static final String[] IOT_ALLOWED")));
    assert.deepEqual([...block.matchAll(/"([^"]+)"/g)].map((m) => m[1]), [...IOT_API_ALLOWED]);
    assert.match(java, /@JavascriptInterface\s+public void iotPost\(String id, final String url, final String json\)/);
    const nsc = repo("APP/android/res/xml/network_security_config.xml");
    assert.deepEqual([...nsc.matchAll(/<domain includeSubdomains="false">([^<]+)<\/domain>/g)].map((m) => m[1]),
      ["ftp.evcity.cc", "ocpp.evcity.cc"], "明文例外：文件站和远程 OCPP 接口两个主机");
    assert.ok(!/<base-config[^>]*cleartextTrafficPermitted="true"/.test(nsc), "不能整个放开明文");
  }
  const swift = repo("APP/ios/Core/Sources/EVCCore/Bridge.swift") || ui("../ios/Core/Sources/EVCCore/Bridge.swift");
  const rules = swift.slice(swift.indexOf("public enum IotRules"), swift.indexOf("]", swift.indexOf("public enum IotRules")));
  assert.deepEqual([...rules.matchAll(/"([^"]+)"/g)].map((m) => m[1]), [...IOT_API_ALLOWED]);
  assert.match(swift, /parts\.port == 8896/);
  assert.match(swift, /case "iotPost":/);
  const shim = ui("../ios/App/Resources/Bridge/evc-shim.js");
  assert.match(shim, /iotPost: function \(id, url, json\) \{\s*post\("iotPost"/);
  const plist = ui("../ios/App/Resources/Info.plist");
  const ats = plist.slice(plist.indexOf("<key>NSAppTransportSecurity</key>"), plist.indexOf("<key>NSBluetoothAlwaysUsageDescription</key>"));
  assert.deepEqual([...ats.matchAll(/<key>([a-z.]+\.[a-z]+)<\/key>/g)].map((m) => m[1]), ["ftp.evcity.cc", "ocpp.evcity.cc"]);
  assert.ok(!plist.includes("NSAllowsArbitraryLoads"), "不能打开任意明文");
});

/* ---- 六 ---- */
test("12 种语言配齐；页面和 iot.js 里用到的中文都有译文", () => {
  const langs = languages.map((item) => item.code || item.id || item).filter((code) => code !== "zh");
  for (const row of IOT_ROWS) assert.equal(row.length, IOT_LANGS.length + 1, row[0]);
  const used = new Set();
  const CJK = /[一-鿿]/;
  const pile = ui("src/IotPile.vue");
  for (const m of pile.matchAll(/\bt\('([^']+)'/g)) if (CJK.test(m[1])) used.add(m[1]);
  for (const m of pile.slice(pile.indexOf("<script")).replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/"([^"\n]+)"/g)) {
    if (CJK.test(m[1])) used.add(m[1]);
  }
  const lib = ui("src/iot.js").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of lib.matchAll(/"([^"\n]+)"/g)) if (CJK.test(m[1])) used.add(m[1]);
  const vue = ui("src/App.vue");
  const scanPart = vue.slice(vue.indexOf(`<section v-if="page === 'scan'"`), vue.indexOf(`<section v-else-if="page === 'iotadd'"`));
  const iotPart = scanPart.slice(scanPart.indexOf('v-for="item in iotRows"'), scanPart.indexOf('v-for="item in scanRows"')) +
    vue.slice(vue.indexOf("<!-- t479u：联网卡长按后的动作菜单"), vue.indexOf("</main>")) +
    vue.slice(vue.indexOf('<section v-else-if="page === \'iotadd\'"'), vue.indexOf('<section v-else-if="page === \'charge\'"'));
  /* t479u：扫码的提示（qr-scan.js）、扫码界面上的字、修改页标题。 */
  const qr = ui("src/qr-scan.js").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of qr.matchAll(/"([^"\n]+)"/g)) if (CJK.test(m[1])) used.add(m[1]);
  for (const m of vue.matchAll(/\bt\("([^"]+)"\)/g)) if (/扫码|二维码/.test(m[1])) used.add(m[1]);
  used.add("修改联网充电桩");
  for (const m of iotPart.matchAll(/\bt\('([^']+)'/g)) if (CJK.test(m[1])) used.add(m[1]);
  for (const key of ["添加联网充电桩", "联网充电桩"]) used.add(key);
  assert.ok(used.size > 30, String(used.size));
  for (const key of used) assert.ok(IOT_KEYS.includes(key), "packs-iot.js 里没有：" + key);
  for (const lang of IOT_LANGS) {
    assert.ok(langs.includes(lang), lang);
    for (const key of IOT_KEYS) {
      assert.ok(iotPacks[lang][key], lang + " " + key);
      /* 有的语言写法和中文一样（日文的「保存」「故障」）：表里写着就算有译文。 */
      if (iotPacks[lang][key] === key) continue;
      assert.notEqual(translate(lang, key), key, "没有译文：" + lang + " " + key);
    }
  }
});

test("t434u：在线页不再写「不用蓝牙。每 5 秒刷新一次」，表里也没有这条；t476u 起详情页是串行轮询，不用 setInterval", () => {
  const pile = ui("src/IotPile.vue");
  const gone = "联网充电桩通过服务器控制，不用蓝牙。每 5 秒刷新一次";
  assert.ok(!pile.includes(gone) && !ui("src/packs-iot.js").includes(gone) && !ui("src/App.vue").includes(gone));
  assert.ok(!IOT_KEYS.includes(gone));
  assert.ok(!/setInterval\(refresh/.test(pile) && !pile.includes("IOT_POLL_MS"));
  assert.match(pile, /const poller = createPoller\(refresh, IOT_PILE_GAP_MS\);/);
});

test("t435u：顶栏页标题（AC06、M01 共用 .sub）和在线页 SN 标题变小，长标题换行不裁；.state 不动", () => {
  const vue = ui("src/App.vue");
  const sub = /\n\.sub \{([^}]*)\}/.exec(vue);
  assert.ok(sub, ".sub");
  assert.match(sub[1], /font-size: 18px/);
  assert.match(sub[1], /overflow-wrap: anywhere/);
  assert.doesNotMatch(sub[1], /nowrap|ellipsis/);
  assert.ok(!/\.sub \{/.test(ui("src/m01/M01App.vue")), "M01 不另写一份 .sub，和 AC06 一样大");
  assert.match(ui("src/m01/M01App.vue"), /<p class="sub">/);
  const title = /\.iot-pile \.iot-title \{([^}]*)\}/.exec(vue);
  assert.match(title[1], /font-size: 20px/);
  assert.match(title[1], /overflow-wrap: anywhere; word-break: break-all/);
  assert.match(vue, /\n\.state \{ margin: 8px 0 0; font-size: 48px;/);
});

test("t439u：添加页次序；在线页分组、开始 / 停止并排、地址按 / 断行；不用虚线框", () => {
  const vue = ui("src/App.vue");
  assert.ok(!/\.iot-add \{/.test(vue) && !/border-style: dashed/.test(vue), "不用虚线框");
  /* 添加页：错误提示紧跟输入框，说明两句。 */
  const add = vue.slice(vue.indexOf(`<section v-else-if="page === 'iotadd'"`), vue.indexOf(`<IotPile v-else-if`));
  assert.ok(add.indexOf('class="field"') < add.indexOf("iotAddWhy") && add.indexOf("iotAddWhy") < add.indexOf("不带前缀"));
  assert.match(add, /placeholder="A1B2C3"/);
  /* 在线页。 */
  const pile = ui("src/IotPile.vue");
  assert.match(pile, /<div class="pair">\s*<button class="go" :disabled="!startOk \|\| busy" @click="start">[^<]*<\/button>\s*<button class="ghost" :disabled="!stopOk \|\| busy" @click="stop">/);
  assert.match(pile, /<p class="group-title">\{\{ t\('远程升级'\) \}\}<\/p>/);
  assert.match(pile, /<button v-if="!askRemove" class="text alone"/);
  assert.match(pile, /v-for="\(part, i\) in urlParts\(fwPick\.url\)" :key="i">\{\{ part \}\}<wbr><\/template>/);
  const fwUrl = /\.iot-pile \.iot-fw-url \{([^}]*)\}/.exec(vue);
  assert.ok(fwUrl && !/break-all/.test(fwUrl[1]) && /line-height: 1\.5/.test(fwUrl[1]));
  assert.ok(!/class="go stop"/.test(pile) && !/\.iot-pile \.go\.stop/.test(vue));
});


/* ---- t442u：远程升级挪到在线桩页顶栏齿轮进去的设置子页 ---- */
test("t442u：在线页没有远程升级；顶栏「返回」旁边一颗齿轮；子页是同一个 IotPile（view = settings）；返回回到在线页", () => {
  const vue = ui("src/App.vue");
  const head = vue.slice(vue.indexOf('<header class="top">'), vue.indexOf("</header>"));
  assert.match(head, /<div v-else-if="page === 'iot'" class="top-acts">\s*(?:<!--[^]*?-->\s*)?<button class="top-gear" :aria-label="t\('设置'\)"[^>]*@click="openIotSet">/);
  assert.match(head, /class="top-acts">[\s\S]*?<button class="text" @click="back">\{\{ t\('返回'\) \}\}<\/button>\s*<\/div>/, "齿轮旁边仍有返回");
  /* 齿轮和底部标签栏「设置」是同一个图形。 */
  const gearPath = /class="top-gear"[\s\S]*?<path fill="currentColor" d="([^"]+)"/.exec(head)[1];
  assert.ok(vue.includes(`<path v-else fill="currentColor" d="${gearPath}"/>`));
  assert.match(vue, /<IotPile v-else-if="page === 'iot' \|\| page === 'iotset'" :key="iotSn" :sn="iotSn" :t="t"\s*:view="page === 'iotset' \? 'settings' : 'main'" @remove="removeIot" \/>/);
  assert.match(vue, /function back\(\) \{\s*if \(page\.value === "iotset"\) \{\s*page\.value = "iot";\s*return;\s*\}/);
  assert.match(vue, /if \(page\.value === "iotset"\) return "设置";/);
  assert.ok(!/tabBarOn[^\n]*iot/.test(vue), "在线页不加底部标签栏");
  const pile = ui("src/IotPile.vue");
  const tpl = pile.slice(0, pile.indexOf("<script"));
  const mainStart = tpl.indexOf(`<template v-if="view !== 'settings'">`);
  const setStart = tpl.indexOf("<template v-else>", mainStart);
  assert.ok(mainStart > 0 && setStart > mainStart);
  const main = tpl.slice(mainStart, setStart);
  const set = tpl.slice(setStart);
  for (const bit of ["CloudFw", "fwKind", "sendUpdate", "远程升级", "fileInput", "iot-sec"]) assert.ok(!main.includes(bit), "在线页不该有：" + bit);
  for (const bit of ["@click=\"start\"", "@click=\"stop\"", "从列表删除", "times three"]) assert.ok(main.includes(bit), "在线页要有：" + bit);
  for (const bit of ["<CloudFw v-if=\"fwKind\"", "@click=\"sendUpdate\"", "t('充电桩离线，不能远程升级')", "pickKind('ac06')", "pickKind('m01')", "urlParts(fwPick.url)"]) {
    assert.ok(set.includes(bit), "子页要有：" + bit);
  }
  assert.ok(!set.includes("@click=\"start\"") && !set.includes("从列表删除"));
  assert.match(pile, /view: \{ type: String, default: "main" \}/);
});

test("t442u 页面：点齿轮进设置子页（有远程升级，没有开始 / 停止）；轮询照常；返回回在线页，再返回回扫描页", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: 1700000000000 });
  const posts = [];
  const app = await mountShell({
    store: { [IOT_STORE_KEY]: JSON.stringify([{ sn: "A1B2C3", addedAt: 1 }]) },
    evc: {
      iotPost(id, url, body) {
        posts.push(JSON.parse(body).cmd);
        const data = JSON.parse(body).cmd === "GetClientListInfo"
          ? [{ sn: "A1B2C3", online: true }]
          : { sn: "A1B2C3", online: true, guns: 1, gunList: [{ connectorId: 1, status: "Available", errorCode: "NoError" }] };
        Promise.resolve().then(() => globalThis.__evcIot.done(id, 200, JSON.stringify({ success: true, data }), ""));
      },
    },
  });
  const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
  const step = async (ms) => { await flush(); t.mock.timers.tick(ms); await flush(); };
  await step(0);
  app.click((n) => n.props.class && String(n.props.class).includes("iot-row"));
  await step(0);
  assert.match(app.text(), /开始充电/);
  assert.ok(!/远程升级/.test(app.text()), "在线页没有远程升级");
  const gear = app.buttons((n) => n.props["aria-label"] === "设置");
  assert.equal(gear.length, 1, "顶栏一颗齿轮");
  assert.ok(app.buttons((n) => /返回/.test(textOf(n))).length >= 1);
  const before = posts.filter((c) => c === "GetClientInfo").length;
  gear[0].props.onClick({});
  await flush();
  assert.match(app.text(), /远程升级/);
  assert.match(app.text(), /AC Charger/);
  assert.ok(!/开始充电|从列表删除/.test(app.text()), "子页没有开始 / 停止、删除");
  assert.match(app.text(), /A1B2C3/, "子页上也看得出是哪台桩");
  /* 子页里轮询照常（有应答隔 IOT_PILE_GAP_MS 再查）。 */
  await step(IOT_PILE_GAP_MS);
  assert.ok(posts.filter((c) => c === "GetClientInfo").length > before, "进子页不停轮询");
  /* 返回：先回在线页，再返回才回扫描页。 */
  app.click("返回");
  await flush();
  assert.match(app.text(), /开始充电/);
  assert.equal(app.buttons((n) => n.props["aria-label"] === "设置").length, 1);
  app.click("返回");
  await flush();
  assert.match(app.text(), /添加联网充电桩/);
  assert.equal(app.buttons((n) => n.props["aria-label"] === "设置").length, 0, "扫描页没有齿轮");
  app.close();
});

/* ---- 平台 HTTP 接口文档 20261201：页面上的启停 ---- */
test("文档 20261201 页面：开始遇到离线写“命令没有下发”；停止不带 transactionId，成功只写“已下发”", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: 1700000000000 });
  const sent = [];
  let charging = false;
  const app = await mountShell({
    store: { [IOT_STORE_KEY]: JSON.stringify([{ sn: "A1B2C3", addedAt: 1 }]) },
    evc: {
      iotPost(id, url, body) {
        const req = JSON.parse(body);
        sent.push(req);
        let reply;
        if (req.cmd === "GetClientListInfo") reply = { success: true, message: "获取成功", data: [{ sn: "A1B2C3", online: true }] };
        else if (req.cmd === "GetClientInfo") {
          reply = { success: true, message: "获取成功", data: { sn: "A1B2C3", online: true, guns: 1, gunList: [{
            connectorId: 1, status: charging ? "Charging" : "Preparing", errorCode: "NoError", chargingStep: 1,
            orderInfo: { isCharging: charging, transactionId: charging ? 10001 : 0, timestamp: "2026-12-01T08:10:00Z",
              meterValues: [], curr_meter_values: { voltage: 220, current: 16, powerUsed: 1200, powerActive: 3500 } } }] } };
        } else if (req.cmd === "RemoteStartTransaction") {
          reply = { success: false, message: "Client not found for UID: A1B2C3", data: { type: "offline" } };
        } else if (req.cmd === "RemoteStopTransaction") {
          reply = { success: true, message: "RemoteStopTransaction cmd send success", data: { transactionId: 10001 } };
        }
        Promise.resolve().then(() => globalThis.__evcIot.done(id, 200, JSON.stringify(reply), ""));
      },
    },
  });
  const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
  const step = async (ms) => { await flush(); t.mock.timers.tick(ms); await flush(); };
  await step(0);
  assert.ok(sent.some((r) => r.cmd === "GetClientListInfo"), "扫描页的在线标记用 GetClientListInfo");
  assert.ok(!sent.some((r) => r.cmd === "GetClientListOnline"));
  app.click((n) => n.props.class && String(n.props.class).includes("iot-row"));
  await step(0);
  app.click("开始充电");
  await step(0);
  assert.deepEqual(sent.filter((r) => r.cmd === "RemoteStartTransaction")[0].data, { sn: "A1B2C3", connectorId: 1 });
  assert.match(app.text(), /平台上这台充电桩不在线，命令没有下发/);
  assert.ok(!/Client not found/.test(app.text()), "不把平台的英文原文直接给用户");
  charging = true;
  await step(IOT_PILE_GAP_MS);
  app.click("停止充电");
  await step(0);
  assert.deepEqual(sent.filter((r) => r.cmd === "RemoteStopTransaction")[0].data, { sn: "A1B2C3", connectorId: 1 });
  assert.ok(app.text().includes(SENT_STOP));
  app.close();
});

/* ---- t476u：串行轮询 ---- */
test("t476u 常量：轮询超时 10 秒（页面自己计），列表有应答隔 1 秒，详情隔 2 秒；没有 10 秒节流常量了", async () => {
  assert.equal(IOT_POLL_TIMEOUT_MS, 10000);
  assert.equal(IOT_LIST_GAP_MS, 1000);
  assert.equal(IOT_PILE_GAP_MS, 2000);
  const mod = await import("../src/iot.js");
  assert.equal(mod.IOT_LIST_MIN_MS, undefined);
  assert.equal(mod.IOT_POLL_MS, undefined);
  /* 两处轮询的请求都带 10 秒超时。 */
  assert.match(ui("src/App.vue"), /iotPost\(IOT_API_BASE, reqOnline\(list\), \{ timeoutMs: IOT_POLL_TIMEOUT_MS \}\)/);
  const pile = ui("src/IotPile.vue");
  assert.match(pile, /const pollOpts = \{ timeoutMs: IOT_POLL_TIMEOUT_MS \};/);
  assert.match(pile, /iotPost\(IOT_API_BASE, reqInfo\(props\.sn\), pollOpts\)/);
  assert.match(pile, /iotPost\(IOT_API_BASE, reqGun\(props\.sn, gunId\.value\), pollOpts\)/);
  assert.ok(!ui("src/App.vue").includes("IOT_LIST_MIN_MS"));
});

test("pollGap：有应答（含 HTTP 错误、too large、success:false）隔间隔；超时 0；没网隔间隔；老壳子 / 白名单外停", () => {
  assert.equal(pollGap({ status: 200, body: "{}", error: "" }, 1000), 1000);
  assert.equal(pollGap({ status: 500, body: "", error: "" }, 1000), 1000);
  assert.equal(pollGap({ status: 0, body: "", error: "too large" }, 2000), 2000);
  assert.equal(pollGap({ status: 0, body: "", error: "timeout" }, 2000), 0);
  assert.equal(pollGap({ status: 0, body: "", error: "network" }, 2000), 2000);
  assert.equal(pollGap(undefined, 1000), 1000);
  assert.equal(pollGap({ status: 0, error: "unsupported" }, 1000), null);
  assert.equal(pollGap({ status: 0, error: "blocked" }, 1000), null);
});

/* 可控的一轮：每次调用记下开始时间，返回一个等着手动结束的 Promise。 */
function manualRounds() {
  const starts = [];
  const pending = [];
  let active = 0;
  let maxActive = 0;
  const round = () => {
    starts.push(Date.now());
    active++;
    maxActive = Math.max(maxActive, active);
    return new Promise((resolve) => pending.push((r) => { active--; resolve(r); }));
  };
  return { round, starts, pending, finish: (r) => pending.shift()(r), maxActive: () => maxActive };
}
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

test("createPoller：串行，两轮不重叠；有应答隔间隔，超时立即，没网隔间隔；stop / start / kick", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const m = manualRounds();
  const poll = createPoller(m.round, 1000);
  poll.start();
  poll.start();                                         /* 重复 start 不另开 */
  t.mock.timers.tick(1);                                /* 0 延时的定时器在 1 ms 时跑（和浏览器一样有最小延时） */
  assert.deepEqual(m.starts, [1]);
  /* 这一轮还没回来：等多久都不开下一轮。 */
  t.mock.timers.tick(30000);
  await settle();
  assert.equal(m.starts.length, 1);
  m.finish({ status: 200, body: "{}", error: "" });     /* t = 30001 回来 */
  await settle();
  t.mock.timers.tick(999);
  assert.equal(m.starts.length, 1, "有应答：1 秒之内不开");
  t.mock.timers.tick(1);
  assert.deepEqual(m.starts, [1, 31001]);
  t.mock.timers.tick(10000);
  m.finish({ status: 0, body: "", error: "timeout" });  /* 超时：立即 */
  await settle();
  t.mock.timers.tick(1);
  assert.equal(m.starts[2], 41002, "超时回来（41001）后立即开下一轮：" + m.starts);
  m.finish({ status: 0, body: "", error: "network" });  /* 没网：隔间隔 */
  await settle();
  t.mock.timers.tick(500);
  assert.equal(m.starts.length, 3);
  t.mock.timers.tick(500);
  assert.equal(m.starts.length, 4);
  /* stop：路上的这一轮回来后不再排。 */
  poll.stop();
  m.finish({ status: 200, body: "{}", error: "" });
  await settle();
  t.mock.timers.tick(5000);
  assert.equal(m.starts.length, 4);
  assert.equal(poll.running(), false);
  /* stop 时一轮还在路上，马上又 start：不叠着开，等那一轮回来再排。 */
  poll.start();
  t.mock.timers.tick(1);
  assert.equal(m.starts.length, 5);
  poll.stop();
  poll.start();
  t.mock.timers.tick(5000);
  assert.equal(m.starts.length, 5, "上一轮没回来不另开");
  m.finish({ status: 200, body: "{}", error: "" });
  await settle();
  t.mock.timers.tick(1000);
  assert.equal(m.starts.length, 6);
  /* kick：正在跑 → 这一轮回来立即下一轮（不等 1 秒）。 */
  poll.kick();
  m.finish({ status: 200, body: "{}", error: "" });
  await settle();
  t.mock.timers.tick(1);
  assert.equal(m.starts.length, 7);
  /* kick：空闲在等间隔 → 马上开。 */
  m.finish({ status: 200, body: "{}", error: "" });
  await settle();
  poll.kick();
  t.mock.timers.tick(1);
  assert.equal(m.starts.length, 8);
  /* 老壳子：循环自己停；再 start 才查一轮。 */
  m.finish({ status: 0, body: "", error: "unsupported" });
  await settle();
  t.mock.timers.tick(10000);
  assert.equal(m.starts.length, 8);
  assert.equal(poll.running(), false);
  /* round 抛错按没网算，隔间隔再试。 */
  let n = 0;
  const counted = createPoller(async () => { n++; throw new Error("boom"); }, 1000);
  counted.start();
  t.mock.timers.tick(1);
  await settle();
  t.mock.timers.tick(1000);
  await settle();
  assert.equal(n, 2);
  counted.stop();
  assert.equal(m.maxActive(), 1, "任何时候只有一轮在路上");
});

test("桥：页面 10 秒超时以后，原生那条晚到的结果丢掉（不改结果、不报错）", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { win, calls } = fakeWin(null);
  let done = 0;
  const job = iotPost(IOT_API_BASE, reqInfo("A1"), { win, timeoutMs: IOT_POLL_TIMEOUT_MS }).then((r) => { done++; return r; });
  t.mock.timers.tick(IOT_POLL_TIMEOUT_MS - 1);
  await settle();
  assert.equal(done, 0);
  t.mock.timers.tick(1);
  assert.deepEqual(await job, { status: 0, body: "", error: "timeout" });
  win.__evcIot.done(calls[0].id, 200, OFFLINE, "");    /* 原生 15 秒读超时之前回来了：没人等，丢掉 */
  await settle();
  assert.equal(done, 1);
  assert.equal(Object.keys(win.__evcIot.waits).length, 0);
});

/* 页面里的假服务器：按命令回，reply(req) 返回 undefined 就是不回（让页面超时）。记下每条请求的时间。 */
function iotServer(reply) {
  const log = [];
  return {
    log,
    evc: {
      iotPost(id, url, body) {
        const req = JSON.parse(body);
        log.push({ at: Date.now(), cmd: req.cmd, data: req.data });
        const out = reply(req);
        if (out === undefined) return;
        Promise.resolve().then(() => globalThis.__evcIot.done(id, out.status || 200, out.body || "", out.error || ""));
      },
    },
  };
}
const LIST_OK = (sns) => ({ body: JSON.stringify({ success: true, data: sns.map((sn) => ({ sn, online: true })) }) });
const INFO_OK = (sn) => ({ body: JSON.stringify({ success: true, data: { sn, online: true, guns: 1,
  gunList: [{ connectorId: 1, status: "Available", errorCode: "NoError" }] } }) });

test("t476u 扫描页列表：有应答隔 1 秒、超时 10 秒立即下一轮、两轮不重叠；离开扫描页 / 后台停，回来再开；添加后马上查", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: 1700000000000 });
  let mode = "ok";
  const srv = iotServer((req) => {
    if (req.cmd !== "GetClientListInfo") return INFO_OK(req.data.sn);
    if (mode === "silent") return undefined;
    if (mode === "fail") return { body: JSON.stringify({ success: false, message: "参数错误" }) };
    return LIST_OK(req.data.snList);
  });
  const app = await mountShell({ store: { [IOT_STORE_KEY]: JSON.stringify([{ sn: "A1B2C3", addedAt: 1 }]) }, evc: srv.evc });
  const T0 = 1700000000000;
  const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
  const step = async (ms) => { await flush(); t.mock.timers.tick(ms); await flush(); };
  const lists = () => srv.log.filter((r) => r.cmd === "GetClientListInfo").map((r) => r.at - T0);
  await step(1);
  assert.deepEqual(lists(), [1]);
  assert.match(app.text(), /在线/);
  for (let i = 0; i < 3; i++) await step(1000);
  assert.deepEqual(lists(), [1, 1001, 2001, 3001], "有应答：每轮隔 1 秒");
  /* success:false 也算有应答。 */
  mode = "fail";
  await step(1000);
  await step(1000);
  assert.deepEqual(lists().slice(-2), [4001, 5001]);
  /* 服务器不回：10 秒内不开下一轮，10 秒一到立即下一轮。 */
  mode = "silent";
  await step(1000);                     /* 6001 发出，不回 */
  await step(9999);
  assert.equal(lists().length, 7, "上一轮没回来不叠着发");
  await step(1);                        /* 16001：超时 */
  await step(1);                        /* 立即（0 延时）下一轮 */
  assert.equal(lists()[7], 16002 - 0, String(lists()));
  assert.match(app.text(), /查不到/);
  mode = "ok";
  await step(10000);                    /* 上一轮也超时，立即再查，这次有应答 */
  await step(1);
  const n = lists().length;
  await step(1000);
  assert.equal(lists().length, n + 1);
  /* 进联网桩详情页：列表停。 */
  app.click((x) => x.props.class && String(x.props.class).includes("iot-row"));
  await step(1);
  const atLeave = lists().length;
  for (let i = 0; i < 5; i++) await step(1000);
  assert.equal(lists().length, atLeave, "离开扫描页不查列表");
  app.click("返回");
  await step(1);
  assert.equal(lists().length, atLeave + 1, "回来立即查一轮");
  /* 后台：visibilitychange hidden 停，visible 再开。 */
  globalThis.document.visibilityState = "hidden";
  app.fire("visibilitychange", {});
  const atHide = lists().length;
  for (let i = 0; i < 5; i++) await step(1000);
  assert.ok(lists().length <= atHide + 1, "后台不再开新的一轮");
  const hidden = lists().length;
  await step(5000);
  assert.equal(lists().length, hidden);
  globalThis.document.visibilityState = "visible";
  app.fire("visibilitychange", {});
  await step(1);
  assert.equal(lists().length, hidden + 1, "回到前台立即查");
  /* 添加一台：回扫描页后马上查一轮，snList 里有新的。 */
  app.click("添加联网充电桩");
  await step(1);
  const before = lists().length;
  const box = app.inputs().find((x) => x.props.placeholder === "A1B2C3");
  box.value = "D4E5F6";
  (box.listeners.input || []).forEach((fn) => fn({ target: box }));
  await flush();
  app.click((x) => textOf(x) === "添加");
  await step(1);
  const after = srv.log.filter((r) => r.cmd === "GetClientListInfo");
  assert.equal(after.length, before + 1);
  assert.deepEqual([...after[after.length - 1].data.snList].sort(), ["A1B2C3", "D4E5F6"], "新桩在这一轮的 snList 里");
  app.close();
});

test("t476u 详情页：有应答隔 2 秒、超时 10 秒立即、too large 回退算同一轮；进设置子页不停；卸载后不再查", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: 1700000000000 });
  let mode = "ok";
  const srv = iotServer((req) => {
    if (req.cmd === "GetClientListInfo") return LIST_OK(req.data.snList);
    if (mode === "silent") return undefined;
    if (mode === "big" && req.cmd === "GetClientInfo") return { status: 0, error: "too large" };
    if (req.cmd === "GetClientGunInfo") {
      return { body: JSON.stringify({ success: true, data: { sn: req.data.sn, connectorId: 1, online: true, status: "Charging",
        errorCode: "NoError", orderInfo: { transactionId: 7, chargingStep: true, meterValues: { voltage: 230 } } } }) };
    }
    return INFO_OK(req.data.sn);
  });
  const app = await mountShell({ store: { [IOT_STORE_KEY]: JSON.stringify([{ sn: "A1B2C3", addedAt: 1 }]) }, evc: srv.evc });
  const T0 = 1700000000000;
  const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
  const step = async (ms) => { await flush(); t.mock.timers.tick(ms); await flush(); };
  await step(1);
  app.click((x) => x.props.class && String(x.props.class).includes("iot-row"));
  await step(1);
  const infos = () => srv.log.filter((r) => r.cmd === "GetClientInfo").map((r) => r.at - T0);
  assert.equal(infos().length, 1);
  const first = infos()[0];
  await step(1999);
  assert.equal(infos().length, 1, "2 秒之内不查");
  await step(1);
  assert.deepEqual(infos(), [first, first + 2000]);
  /* 进设置子页：照常每 2 秒。 */
  app.buttons((n) => n.props["aria-label"] === "设置")[0].props.onClick({});
  await step(2000);
  await step(2000);
  assert.deepEqual(infos().slice(-2), [first + 4000, first + 6000]);
  app.click("返回");
  /* too large：同一轮里接着发 GetClientGunInfo，回来后才隔 2 秒。 */
  mode = "big";
  await step(2000);
  const gunAt = srv.log.filter((r) => r.cmd === "GetClientGunInfo").map((r) => r.at - T0);
  assert.deepEqual(gunAt, [first + 8000], "回退在同一轮");
  await step(1999);
  assert.equal(infos().length, 5);
  await step(1);
  assert.equal(infos().length, 6);
  /* 不回：10 秒后立即下一轮。 */
  mode = "silent";
  await step(2000);                     /* 发出，不回 */
  const silentAt = infos()[infos().length - 1];
  await step(9999);
  assert.equal(infos()[infos().length - 1], silentAt);
  await step(1);
  await step(1);
  assert.equal(infos()[infos().length - 1] - silentAt, 10001, String(infos()));
  assert.match(app.text(), /服务器没有应答/);
  /* 回扫描页（卸载）：不再查详情。 */
  mode = "ok";
  app.click("返回");
  await step(1);
  const gone = infos().length;
  for (let i = 0; i < 6; i++) await step(2000);
  assert.ok(infos().length <= gone + 0, "卸载后不再查");
  app.close();
});
