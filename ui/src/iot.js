/* 联网充电桩（AC-69）：在扫描页手动添加的桩，按设备 SN 走 IOT V2 的 HTTP 接口（不是蓝牙）查在线、
 * 远程开始 / 停止充电、看充电过程。这里只有纯逻辑，没有 DOM，node 里能测（test/iot.test.mjs）。
 *
 * 接口：POST JSON 到 <基址>（路径 /api），body 是 { cmd, data }，文档没有写鉴权 Header，这里也不带。
 * 基址只有一个：IOT_API_BASE = http://ocpp.evcity.cc:8896/api（用户 2026-11-30 指定，见
 * /workspace/plans/ocpp_mode/CORRECTION-t425u.md）。文档里别的主机（home.iot.evc.hk:8716、iot.cn.gcss.hk:8846、
 * 47.243.95.169:9806、{{dev}}）都不用，也不作后备。8896 只是这套 POST JSON 接口，不是固件目录或文件服务器
 * （固件列表和升级包在 http://ftp.evcity.cc:8088，见 cloud-fw.js）。它和充电桩默认 OCPP 的 WebSocket
 * ws://ocpp.evcity.cc:8899/ocpp16/<6 位 SN> 不是一回事（但两边的设备号是同一个 6 位 SN，见 IOT_SN_LEN）。
 * 接口是明文 HTTP：Android 的 network_security_config.xml、iOS 的 ATS 给 ocpp.evcity.cc 开了明文例外。
 * 原生桥只放行 IOT_API_ALLOWED 里这一个地址（Android MainActivity.iotUrl、iOS IotRules）；改地址要三处一起改并
 * 发新安装包。
 *
 * 用到的命令（只这几条，按平台 HTTP 接口文档 20261201，/workspace/plans/http_api/）：
 *   GetClientListInfo   { snList }        列表上的在线标记（文档里没有 GetClientListOnline，发了会回“无此api接口”）
 *   GetClientInfo       { sn }            在线、枪数、每枪状态、交易号、实时电压电流电量
 *   GetClientGunInfo    { sn, connectorId }  一把枪（GetClientInfo 的应答太大、原生回 "too large" 时用）
 *   RemoteStartTransaction { sn, connectorId }      idTag 不传（平台用 local），orderId 不传
 *   RemoteStopTransaction  { sn, connectorId }      不传 transactionId：平台从这把枪当前的订单里取
 * 数字字段（connectorId）必须是 JSON 数字，不能加引号。CustomCommand App 不用；UpdateFirmware 在 remote-fw.js。
 * 两路车充的 BkStartTransaction 要订单号、功率、时长等一堆必填项，文档没说怎么定，不做。
 *
 * 响应（文档 20261201）：HTTP 都是 200，看 { success, message, data }。
 *   GetClientListInfo → data: [{ sn, online, signal, model, guns, onlineTime, gunList: [{ connectorId, status,
 *       errorCode, soc }] }]，离线条目只有 sn、online
 *   GetClientInfo → data: { sn, online, iccid, firmware_main, signal, model, guns, onlineTime, gunList: [{ connectorId,
 *       status, errorCode, chargingStep（数字，0 未占用 / 1 已占用，不是“在充”）, orderInfo: { isCharging, transactionId,
 *       idTag, timestamp（订单开始时间）, meterValues（历史数组，长单会很大）, curr_meter_values: { time, soc, voltage,
 *       current, powerUsed, powerActive, ... } } }] }（数是 JSON 数字）；离线也是 success: true，data 只有 sn、online
 *   GetClientGunInfo → data: { sn, connectorId, online, status, errorCode, orderInfo: { transactionId, idTag,
 *       timestamp（平台写的是 transactionId，不是时间）, chargingStep（布尔，是否在充）, meterValues（当前值对象） } }；
 *       离线只有 sn、online
 *   远程启停 / UpdateFirmware 的 success: true 只表示命令已写进平台到桩的发送通道，不等桩的 OCPP 确认，所以界面只说
 *       “已下发”，结果看后面的状态。离线：启停是 message "Client not found for UID: <sn>"、data.type "offline"；
 *       UpdateFirmware / CustomCommand 是 message "客户端不存在"（UpdateFirmware 另带 data.type "error"）。
 *       停止另有 "connectorId 越界"、"该枪当前无进行中的订单"。
 * 解析都按“可能不是这个样子”写：{ code, data } / { cmd, payload } / 直接对象也认，认不出给清楚的错误。
 *
 * 联网走原生壳的桥（页面是 file://，自己 fetch 会被挡）：
 *   JS → 原生：window.EVC.iotPost(id, url, json)
 *   原生 → JS：window.__evcIot.done(id, status, bodyText, error)   status 0 = 没拿到响应，error 说原因
 * 老壳子没有 EVC.iotPost：页面写“需要升级 App”，不假装在线。 */

import { ALIAS_MAX, cleanAlias } from "./device-alias.js";

export const IOT_API_BASE = "http://ocpp.evcity.cc:8896/api";
export const IOT_API_ALLOWED = Object.freeze([IOT_API_BASE]);
/* 远程启停、远程升级这类单发的命令：原生的连接 10 秒、读 15 秒，页面自己再兜一个总超时。 */
export const IOT_TIMEOUT_MS = 30000;
/* 轮询（t476u）：扫描页的在线列表、联网充电桩详情页都是“串行循环”，不用 setInterval，两轮不重叠：
 *   一轮有应答（含 success: false、HTTP 错误码、"too large"）→ 隔 IOT_LIST_GAP_MS / IOT_PILE_GAP_MS 再开下一轮；
 *   一轮超时（IOT_POLL_TIMEOUT_MS，页面自己计时，见 iotPost 的 opts.timeoutMs）→ 立即开下一轮；
 *   其它网络错误（手机没网等）→ 同样隔一个间隔再试，不空转；
 *   老壳子没有 iotPost（"unsupported"）、地址不在白名单（"blocked"）→ 循环自己停，下次回到页面再试一轮。
 * 原生的超时比 10 秒长（连接 10 秒、读 15 秒）：10 秒以 JS 为准，超时后那条请求的结果晚到也丢掉
 * （iotPost 里 waits[id] 已删，done 找不到就不管）。 */
export const IOT_POLL_TIMEOUT_MS = 10000;
export const IOT_LIST_GAP_MS = 1000;
export const IOT_PILE_GAP_MS = 2000;
/* 存在手机上的已添加列表。 */
export const IOT_STORE_KEY = "evc.iot.piles";
export const IOT_MAX_PILES = 50;
/* 设备 SN 就是蓝牙广播名 EVC_ / EVCM_ / EVCM02_ 后面那 6 位（固件 ble_name_from_uid，字母表 0-9A-Z），也是充电桩默认
 * OCPP 地址 ws://ocpp.evcity.cc:8899/ocpp16/<6 位 SN> 里的 <id>（t436u）。IOT 接口的 data.sn 发的就是这 6 位，
 * 不加 EVC_ / EVCM_ / EVCM02_。 */
export const IOT_SN_LEN = 6;
/* 早先（6 位规则以前）存下的条目：只要是可见 ASCII、没有空白、不超过这么长，读出来照旧能用，不改写。 */
export const IOT_SN_MAX = 48;

/* ---- SN 和已添加的列表 ---- */

/* 添加时用户填的 SN：只去掉首尾空白，其余原样（不改大小写，不去掉也不加 EVC_ / EVCM_ / EVCM02_ 前缀）。
 * 要正好 IOT_SN_LEN 个英文字母或数字；不合格返回 ""。粘了整段广播名（EVC_A1B2C3）就是不合格，不偷偷剥前缀。 */
export function cleanSn(text) {
  const sn = String(text == null ? "" : text).trim();
  return /^[0-9A-Za-z]{6}$/.test(sn) ? sn : "";
}

/* 存着的 SN（读列表、发请求用）：老规则，可见 ASCII、没有空白、最长 IOT_SN_MAX。6 位规则以前加的条目
 * 照旧显示、照旧按原样发，不批量改写；用户想换成 6 位就删掉重新加。 */
export function storedSn(text) {
  const sn = String(text == null ? "" : text).trim();
  if (!sn || sn.length > IOT_SN_MAX || !/^[\x21-\x7E]+$/.test(sn)) return "";
  return sn;
}

/* 本机显示名（t479u）：只存在这台手机的列表条目里（字段 name），不发到充电桩、不发到服务器。规则和蓝牙别名
 * 一样（device-alias.js 的 cleanAlias：去首尾空白、不收控制字符、最长 IOT_NAME_MAX 个字）；空的就不写这个字段。 */
export const IOT_NAME_MAX = ALIAS_MAX;

function okName(name) {
  if (typeof name !== "string" || !name) return false;
  const got = cleanAlias(name);
  return !got.error && got.value === name;
}

/* 读出来的列表：[{ sn, addedAt, name? }]，坏的条目丢掉，重复的只留第一条。老的 { sn, addedAt } 照读；
 * 坏的名称只丢名称，不丢这一台。 */
export function normalPiles(raw) {
  const out = [];
  const seen = new Set();
  (Array.isArray(raw) ? raw : []).forEach((item) => {
    const raw = item && typeof item === "object" ? item.sn : item;
    const sn = typeof raw === "string" ? storedSn(raw) : "";
    if (!sn || seen.has(sn) || out.length >= IOT_MAX_PILES) return;
    seen.add(sn);
    const pile = { sn, addedAt: Number.isFinite(item && item.addedAt) ? item.addedAt : 0 };
    if (item && typeof item === "object" && okName(item.name)) pile.name = item.name;
    out.push(pile);
  });
  return out;
}

export function loadPiles(storage) {
  try {
    return normalPiles(JSON.parse((storage && storage.getItem(IOT_STORE_KEY)) || "[]"));
  } catch (e) {
    return [];
  }
}

export function savePiles(storage, list) {
  try {
    if (storage) storage.setItem(IOT_STORE_KEY, JSON.stringify(normalPiles(list)));
    return true;
  } catch (e) {
    return false;
  }
}

/* 加一台。返回 { list, error }：error 是 "" 或要显示的原因。已经有了不重复加。 */
export function addPile(list, text, now) {
  const piles = normalPiles(list);
  const sn = cleanSn(text);
  if (!sn) return { list: piles, error: "SN 不对：要正好 6 位英文字母或数字，不带 EVC_ / EVCM_ / EVCM02_" };
  if (piles.some((item) => item.sn === sn)) return { list: piles, error: "这个 SN 已经在列表里" };
  if (piles.length >= IOT_MAX_PILES) return { list: piles, error: "最多添加 50 台" };
  return { list: piles.concat([{ sn, addedAt: Number.isFinite(now) ? now : 0 }]), error: "" };
}

export function removePile(list, sn) {
  return normalPiles(list).filter((item) => item.sn !== sn);
}

/* 改一台（t479u，扫描页长按 →「修改」）：updatePile(list, oldSn, { sn, name })，本机显示名和 SN。返回 { list, error, sn }：sn 是改完以后的 SN。
 *   - SN 和原来一样（逐字）就不改，老规则存下的长短不一的条目也能只改名称；换了 SN 走添加时同一条 6 位规则，
 *     和别的条目重复不收（和自己相同不算重复）。
 *   - 名称：cleanAlias 的规则，留空就去掉名称（列表回到只显示 SN）。
 *   - addedAt 和在列表里的位置不变。 */
export function updatePile(list, oldSn, edit) {
  const piles = normalPiles(list);
  const at = piles.findIndex((item) => item.sn === oldSn);
  if (at < 0) return { list: piles, error: "列表里没有这台桩", sn: "" };
  const want = edit && typeof edit === "object" ? edit : {};
  const typed = String(want.sn == null ? oldSn : want.sn).trim();
  let sn = oldSn;
  if (typed !== oldSn) {
    sn = cleanSn(typed);
    if (!sn) return { list: piles, error: "SN 不对：要正好 6 位英文字母或数字，不带 EVC_ / EVCM_ / EVCM02_", sn: oldSn };
    if (piles.some((item, i) => i !== at && item.sn === sn)) return { list: piles, error: "这个 SN 已经在列表里", sn: oldSn };
  }
  const name = cleanAlias(want.name);
  if (name.error) return { list: piles, error: name.error, sn: oldSn };
  const next = { sn, addedAt: piles[at].addedAt };
  if (name.value) next.name = name.value;
  const out = piles.slice();
  out[at] = next;
  return { list: out, error: "", sn };
}

/* 列表卡片上显示什么：有名称时标题是名称、副标题是 SN；没有名称只显示 SN（和蓝牙卡有别名时一样）。 */
export function pileLabel(item) {
  const sn = String((item && item.sn) || "");
  const name = item && okName(item.name) ? item.name : "";
  return { title: name || sn, sn, named: !!name };
}

/* ---- 扫码添加（t479u）----
 * 充电桩屏幕上的二维码默认就是 6 位 SN（AC06 固件 t478u），用户也可能改成任意字符串。从扫到的文本里取 SN：
 *   1. 去首尾空白后本身就是 6 位英文字母或数字：原样用（不改大小写，和 cleanSn 一样）；
 *   2. EVC_XXXXXX / EVCM_XXXXXX / EVCM02_XXXXXX（前缀不分大小写）：取后面 6 位；
 *   3. 网址：先看查询参数 sn（不分大小写），再看路径最后一段（例如 ws://…/ocpp16/A1B2C3），每一段按 1、2 认，
 *      最后是只有一个像 SN 的查询参数值；网址里取不到就算取不到，不再往下按文字找；
 *   4. 其余文字：写明 SN 的（SN:A1B2C3、SN=A1B2C3）优先；否则找单独出现的 6 位（前后不是字母数字），
 *      只有一个才算；有几个时只留带数字的，还多于一个就不猜。
 * 取不到返回 ""。太长（超过 IOT_SCAN_MAX 个字符）的不看。 */
export const IOT_SCAN_MAX = 512;

function snOfToken(text) {
  const t = String(text == null ? "" : text).trim();
  const sn = cleanSn(t);
  if (sn) return sn;
  const m = /^EVC(?:M(?:02)?)?_([0-9A-Za-z]{6})$/i.exec(t);
  return m ? m[1] : "";
}

/* 网址：返回 null 表示不是网址（接着按文字认）；是网址就只按网址的规则认，取不到是 ""（不在整串里乱找 6 位，
 * 免得把 %42、端口号之类的拼出一个 SN）。顺序：查询参数 sn → 路径最后一段 → 只有一个查询参数值像 SN。 */
function snOfUrl(text) {
  if (!/^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(text) || typeof URL !== "function") return null;
  let url;
  try { url = new URL(text); } catch (e) { return null; }
  const values = [];
  for (const [key, value] of url.searchParams) {
    const sn = snOfToken(value);
    if (key.toLowerCase() === "sn" && sn) return sn;
    if (sn && !values.includes(sn)) values.push(sn);
  }
  const parts = url.pathname.split("/").filter((part) => part);
  if (parts.length) {
    let last = parts[parts.length - 1];
    try { last = decodeURIComponent(last); } catch (e) { last = ""; }
    const sn = snOfToken(last);
    if (sn) return sn;
  }
  return values.length === 1 ? values[0] : "";
}

export function extractSn(text) {
  const t = String(text == null ? "" : text).trim();
  if (!t || t.length > IOT_SCAN_MAX) return "";
  const direct = snOfToken(t);
  if (direct) return direct;
  const fromUrl = snOfUrl(t);
  if (fromUrl !== null) return fromUrl;
  const labeled = /(?:^|[^0-9A-Za-z])SN\s*[:=：]?\s*(?:EVC(?:M(?:02)?)?_)?([0-9A-Za-z]{6})(?![0-9A-Za-z_])/i.exec(t);
  if (labeled) return labeled[1];
  const found = [];
  for (const m of t.matchAll(/(?:^|[^0-9A-Za-z_])(?:EVC(?:M(?:02)?)?_)?([0-9A-Za-z]{6})(?![0-9A-Za-z_])/gi)) {
    if (!found.includes(m[1])) found.push(m[1]);
  }
  if (found.length === 1) return found[0];
  const withDigit = found.filter((sn) => /[0-9]/.test(sn));
  return withDigit.length === 1 ? withDigit[0] : "";
}

/* 扫到一段文本 → 加进列表。返回 { list, error, sn }：sn 是取出来的 SN（取不到是 ""）；取不到给“二维码里没有
 * 找到 6 位设备 SN”，取到了走 addPile（同一套 6 位规则、重复检查、50 台上限）。 */
export function scanAdd(list, text, now) {
  const sn = extractSn(text);
  if (!sn) return { list: normalPiles(list), error: "二维码里没有找到 6 位设备 SN", sn: "" };
  const got = addPile(list, sn, now);
  return { list: got.list, error: got.error, sn };
}

/* ---- 请求 ---- */

export function iotBody(cmd, data) {
  return JSON.stringify({ cmd, data: data || {} });
}
export function reqOnline(snList) {
  return iotBody("GetClientListInfo", { snList: normalPiles(snList).map((item) => item.sn) });
}
export function reqInfo(sn) {
  return iotBody("GetClientInfo", { sn });
}
export function reqGun(sn, connectorId) {
  return iotBody("GetClientGunInfo", { sn, connectorId: Number(connectorId) });
}
export function reqStart(sn, connectorId) {
  return iotBody("RemoteStartTransaction", { sn, connectorId: Number(connectorId) });
}
/* 不带 transactionId：平台按 connectorId 取这把枪当前的订单号（文档 20261201）。 */
export function reqStop(sn, connectorId) {
  return iotBody("RemoteStopTransaction", { sn, connectorId: Number(connectorId) });
}

/* 这个地址原生会不会放行（页面先查一遍，免得发出去才知道）。 */
export function iotUrlAllowed(url) {
  return IOT_API_ALLOWED.indexOf(String(url)) >= 0;
}

/* ---- 响应 ---- */

function obj(v) {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

/* 包络：{ success, message, data } / { code, msg|message, data } / { cmd, payload } / 直接是数据。
 * 返回 { ok, message, data }；不是 JSON、不是对象返回 { ok: false, bad: true }。 */
export function unwrap(text) {
  let json = text;
  if (typeof text === "string") {
    try {
      json = JSON.parse(text);
    } catch (e) {
      return { ok: false, bad: true, message: "", data: null };
    }
  }
  if (Array.isArray(json)) return { ok: true, message: "", data: json };
  if (!obj(json)) return { ok: false, bad: true, message: "", data: null };
  const message = typeof json.message === "string" ? json.message : (typeof json.msg === "string" ? json.msg : "");
  if ("success" in json) return { ok: json.success === true, message, data: json.data === undefined ? null : json.data };
  if ("code" in json) {
    const code = Number(json.code);
    return { ok: code === 0 || code === 200, message, data: json.data === undefined ? null : json.data };
  }
  if ("payload" in json) return { ok: true, message, data: json.payload };
  if ("data" in json) return { ok: true, message, data: json.data };
  return { ok: true, message, data: json };
}

function num(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).trim());
  return Number.isFinite(n) ? n : null;
}

function bool(v) {
  if (v === true || v === 1 || v === "1" || v === "true" || v === "True" || v === "online") return true;
  return false;
}

function snOf(item) {
  if (!obj(item)) return "";
  const v = item.sn !== undefined ? item.sn : (item.SN !== undefined ? item.SN : item.deviceSn);
  return v === undefined || v === null ? "" : String(v).trim();
}

function onlineOf(item) {
  if (!obj(item)) return false;
  if ("online" in item) return bool(item.online);
  if ("Online" in item) return bool(item.Online);
  if ("isOnline" in item) return bool(item.isOnline);
  if ("status" in item && typeof item.status === "string") return /^online$/i.test(item.status);
  return false;
}

function listOf(data) {
  if (Array.isArray(data)) return data;
  if (obj(data)) {
    for (const key of ["list", "clientList", "snList", "items"]) if (Array.isArray(data[key])) return data[key];
    if (snOf(data)) return [data];
  }
  return [];
}

/* 时间：Unix 秒或毫秒、或 ISO / "YYYY-MM-DD HH:MM:SS" 字符串。返回毫秒，认不出 null。 */
export function iotTime(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number" || /^\d+(\.\d+)?$/.test(String(v).trim())) {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n < 1e12 ? Math.round(n * 1000) : Math.round(n);
  }
  const text = String(v).trim().replace(" ", "T");
  const ms = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(text) ? text : text + "Z");
  return Number.isFinite(ms) ? ms : null;
}

const CHARGING = /^(charging|suspendedev|suspendedevse)$/i;
/* 早于这个时刻的“开始时间”不是真的时间（GetClientGunInfo 的 timestamp 写的是订单号，按 Unix 秒读出来在 1970 年代）。 */
const TIME_FLOOR_MS = Date.UTC(2020, 0, 1);

/* 订单开始时间：和订单号一样的数（GetClientGunInfo）、早于 2020 年的都不算，返回 null。 */
function startOf(order, txn) {
  const raw = order.timestamp;
  if (raw === null || raw === undefined || raw === "") return null;
  if (txn !== null && num(raw) === txn) return null;
  const ms = iotTime(raw);
  return ms !== null && ms >= TIME_FLOOR_MS ? ms : null;
}

/* 一把枪：GetClientInfo 的 gunList 里的一项，或者 GetClientGunInfo 的 data。 */
export function parseGunItem(item) {
  if (!obj(item)) return null;
  const id = num(item.connectorId !== undefined ? item.connectorId :
    (item.connector_id !== undefined ? item.connector_id : item.ConnectorId));
  if (id === null || id < 0) return null;
  const order = obj(item.orderInfo) ? item.orderInfo : {};
  const meter = obj(order.curr_meter_values) ? order.curr_meter_values :
    (obj(order.meterValues) ? order.meterValues : (obj(item.meterValues) ? item.meterValues : {}));
  const status = typeof item.status === "string" ? item.status : (typeof item.Status === "string" ? item.Status : "");
  const txn = num(order.transactionId !== undefined ? order.transactionId : item.transactionId);
  /* 在充：GetClientInfo 看 orderInfo.isCharging；GetClientGunInfo 没有它，orderInfo.chargingStep 是布尔的“是否在充”
   * （GetClientInfo 枪上那个 chargingStep 是数字、意思是“占用”，不用）；都没有按状态名算。 */
  const charging = ("isCharging" in order) ? bool(order.isCharging) :
    (order.chargingStep === true || CHARGING.test(status));
  return {
    connectorId: id,
    status,
    errorCode: typeof item.errorCode === "string" ? item.errorCode : "",
    charging,
    /* 交易号：没在充时平台留着上一单的号，不能拿它去停。 */
    transactionId: txn !== null && txn > 0 ? txn : null,
    startedAt: startOf(order, txn),
    meterAt: iotTime(meter.time),
    voltage: num(meter.voltage),
    current: num(meter.current),
    powerW: num(meter.powerActive),
    energyWh: num(meter.powerUsed),
    soc: num(meter.soc),
    updatedAt: iotTime(item.updateTime),
  };
}

/* GetClientListInfo（老的 GetClientListOnline 也认）→ Map(sn → { online, guns: [{ connectorId, status }] })。
 * 包络不对返回 null（列表上写“查不到”，不当成离线）。 */
export function parseOnline(text) {
  const got = unwrap(text);
  if (!got.ok || got.bad) return null;
  const out = new Map();
  listOf(got.data).forEach((item) => {
    const sn = snOf(item);
    if (!sn) return;
    const guns = (Array.isArray(item.gunList) ? item.gunList : []).map(parseGunItem).filter(Boolean);
    out.set(sn, { online: onlineOf(item), guns });
  });
  return out;
}

/* GetClientInfo → { sn, online, gunCount, model, signal, guns: [...] }；认不出返回 { error }。 */
export function parseInfo(text, sn) {
  const got = unwrap(text);
  if (got.bad) return { error: "bad" };
  if (!got.ok) return { error: "server", message: got.message };
  const data = obj(got.data) ? got.data : (listOf(got.data).find((item) => snOf(item) === sn) || null);
  if (!obj(data)) return { error: "bad" };
  if (sn && snOf(data) && snOf(data) !== sn) return { error: "bad" };
  const guns = (Array.isArray(data.gunList) ? data.gunList : []).map(parseGunItem).filter(Boolean)
    .sort((a, b) => a.connectorId - b.connectorId);
  const count = num(data.guns);
  return {
    sn: snOf(data) || sn || "",
    online: onlineOf(data),
    gunCount: count !== null && count > 0 ? count : guns.length,
    model: typeof data.model === "string" ? data.model : "",
    signal: num(data.signal),
    guns,
  };
}

/* GetClientGunInfo → { online, gun }：离线时平台只回 sn、online，gun 是 null；在线就要有 connectorId。
 * 认不出返回 { error }。sn 给了就要对得上。 */
export function parseGun(text, sn) {
  const got = unwrap(text);
  if (got.bad) return { error: "bad" };
  if (!got.ok) return { error: "server", message: got.message };
  if (!obj(got.data)) return { error: "bad" };
  if (sn && snOf(got.data) && snOf(got.data) !== sn) return { error: "bad" };
  const online = onlineOf(got.data);
  const gun = parseGunItem(got.data);
  if (!online) return { online: false, gun };
  if (!gun) return { error: "bad" };
  return { online: true, gun };
}

/* GetClientInfo 太大读不了时，用 GetClientGunInfo 拿到的这一把枪更新已有的实时信息（别的枪原样留着）。
 * 这把枪没给开始时间（GetClientGunInfo 没有），同一单就沿用上一次的。返回新的 info。 */
export function mergeGun(info, sn, got) {
  const base = info && typeof info === "object" ? info : { sn, online: false, gunCount: 0, model: "", signal: null, guns: [] };
  const out = Object.assign({}, base, { online: !!got.online });
  if (!got.online || !got.gun) return out;
  const old = (base.guns || []).find((g) => g.connectorId === got.gun.connectorId);
  const gun = Object.assign({}, got.gun);
  if (gun.startedAt === null && old && old.startedAt !== null && gun.charging &&
      (gun.transactionId === null || gun.transactionId === old.transactionId)) gun.startedAt = old.startedAt;
  out.guns = (base.guns || []).filter((g) => g.connectorId !== gun.connectorId).concat([gun])
    .sort((a, b) => a.connectorId - b.connectorId);
  return out;
}

/* 开始 / 停止 / 升级的应答：{ ok, message, reason }。success: true 只表示平台把命令写进了发给桩的通道（文档
 * 20261201），不等桩确认，结果要看后面的实时信息。reason 认这几种失败（别的是 ""，界面显示平台原文）：
 *   "offline"   桩不在平台上：data.type 是 "offline"（远程启停，message 是 Client not found for UID: …），
 *               或 message 是“客户端不存在”（UpdateFirmware 带 data.type "error"，CustomCommand 不带）
 *   "connector" connectorId 越界（停止）
 *   "noorder"   该枪当前无进行中的订单（停止） */
export function parseAction(text) {
  const got = unwrap(text);
  if (got.bad) return { ok: false, bad: true, message: "", reason: "" };
  let ok = got.ok;
  const data = obj(got.data) ? got.data : {};
  if (ok) {
    const status = data.status !== undefined ? data.status : data.Status;
    if (typeof status === "string" && /^(rejected|failed|fail)$/i.test(status)) ok = false;
  }
  let reason = "";
  if (!ok) {
    const msg = got.message.trim();
    /* 平台的原文用正则写（不是界面上的话，不进翻译表）。 */
    if (data.type === "offline" || /^Client not found for UID/i.test(msg) || /^客户端不存在$/.test(msg)) reason = "offline";
    else if (/^connectorId\s*越界$/.test(msg)) reason = "connector";
    else if (/^该枪当前无进行中的订单$/.test(msg)) reason = "noorder";
  }
  return { ok, message: got.message, reason };
}

/* 应答 → 界面上的一句话：{ text（中文键）, vars, warn }。sent 是成功时说的那句（只能说“已下发”）。 */
export function actionNote(got, sent) {
  if (!got || got.bad) return { text: "服务器返回的内容看不懂，请稍后重试", vars: null, warn: true };
  if (got.ok) return { text: sent, vars: null, warn: false };
  if (got.reason === "offline") return { text: "平台上这台充电桩不在线，命令没有下发", vars: null, warn: true };
  if (got.reason === "connector") return { text: "平台上这台充电桩没有这把枪，命令没有下发", vars: null, warn: true };
  if (got.reason === "noorder") return { text: "平台上这把枪没有进行中的订单，命令没有下发", vars: null, warn: true };
  return { text: "服务器没有接受：{msg}", vars: { msg: got.message || "" }, warn: true };
}

/* 成功时说的话：平台只是把命令下发了，桩做没做要看后面的状态。 */
export const SENT_START = "开始充电命令已下发，平台不等充电桩确认，是否开始以上面的状态为准";
export const SENT_STOP = "停止充电命令已下发，平台不等充电桩确认，是否停止以上面的状态为准";

/* 这把枪现在能不能开始 / 停止。 */
export function canStart(online, gun) {
  return !!online && !!gun && !gun.charging && !/^(faulted|unavailable|reserved)$/i.test(gun.status);
}
/* 停止不用 App 给交易号（平台按枪取当前订单），在线、在充就能点；平台上没有订单时它会回“该枪当前无进行中的订单”。 */
export function canStop(online, gun) {
  return !!online && !!gun && !!gun.charging;
}

/* 枪的列表：平台只报了枪数、没给 gunList 的，按 1…枪数补空的。至少一把（单枪默认 connector 1）。 */
export function gunsOf(info) {
  const guns = (info && Array.isArray(info.guns)) ? info.guns.slice() : [];
  const count = Math.max(1, (info && info.gunCount) || 0);
  for (let id = 1; id <= count; id++) {
    if (!guns.some((g) => g.connectorId === id)) {
      guns.push({ connectorId: id, status: "", errorCode: "", charging: false, transactionId: null,
        startedAt: null, meterAt: null, voltage: null, current: null, powerW: null, energyWh: null, soc: null, updatedAt: null });
    }
  }
  return guns.sort((a, b) => a.connectorId - b.connectorId);
}

/* 显示用的数：没有就 "—"。 */
export function fmt(v, digits, unit) {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return v.toFixed(digits) + (unit ? " " + unit : "");
}
export function fmtEnergy(wh) {
  return wh === null || wh === undefined || !Number.isFinite(wh) ? "—" : (wh / 1000).toFixed(2) + " kWh";
}
export function fmtPower(w) {
  return w === null || w === undefined || !Number.isFinite(w) ? "—" : (w / 1000).toFixed(2) + " kW";
}
export function fmtDuration(startMs, nowMs) {
  if (!Number.isFinite(startMs) || !Number.isFinite(nowMs) || nowMs < startMs) return "—";
  const s = Math.floor((nowMs - startMs) / 1000);
  const p = (n) => (n < 10 ? "0" : "") + n;
  return p(Math.floor(s / 3600)) + ":" + p(Math.floor((s % 3600) / 60)) + ":" + p(s % 60);
}

/* OCPP 的状态名 → 界面上的中文（键，翻译表里有）。认不出的原样。 */
export const IOT_STATUS = {
  Available: "空闲",
  Preparing: "已插枪",
  Charging: "充电中",
  SuspendedEV: "车辆暂停",
  SuspendedEVSE: "充电桩暂停",
  Finishing: "充电结束",
  Reserved: "已预约",
  Unavailable: "不可用",
  Faulted: "故障",
};
export function statusText(status) {
  return IOT_STATUS[status] || status || "未知";
}

/* ---- 原生桥 ---- */

let seq = 0;

/* 发一条。返回 Promise<{ status, body, error }>：status 0 是没拿到响应（error："network" / "timeout" /
 * "blocked" / "too large" / "unsupported"）。opts.win 是 window（测试里给假的），opts.timeoutMs。 */
export function iotPost(url, body, opts) {
  const o = opts || {};
  const win = o.win || (typeof window !== "undefined" ? window : null);
  const api = win && win.EVC;
  if (!api || typeof api.iotPost !== "function") {
    return Promise.resolve({ status: 0, body: "", error: "unsupported" });
  }
  if (!iotUrlAllowed(url)) return Promise.resolve({ status: 0, body: "", error: "blocked" });
  const hub = win.__evcIot || (win.__evcIot = { waits: {} });
  if (!hub.waits) hub.waits = {};
  if (typeof hub.done !== "function") {
    hub.done = (id, status, text, error) => {
      const wait = hub.waits[id];
      if (!wait) return;
      delete hub.waits[id];
      wait({ status: Number(status) || 0, body: text == null ? "" : String(text), error: error ? String(error) : "" });
    };
  }
  const id = "iot" + (++seq) + "-" + Date.now();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (hub.waits[id]) {
        delete hub.waits[id];
        resolve({ status: 0, body: "", error: "timeout" });
      }
    }, o.timeoutMs || IOT_TIMEOUT_MS);
    hub.waits[id] = (result) => {
      clearTimeout(timer);
      resolve(result);
    };
    try {
      api.iotPost(id, url, body);
    } catch (e) {
      delete hub.waits[id];
      clearTimeout(timer);
      resolve({ status: 0, body: "", error: "network" });
    }
  });
}

/* ---- 串行轮询（t476u）---- */

/* 一轮的结果 → 下一轮之前等多少毫秒：超时 0（立即），停 null，其余 gapMs。 */
export function pollGap(result, gapMs) {
  const error = result && result.error;
  if (error === "timeout") return 0;
  if (error === "unsupported" || error === "blocked") return null;
  return gapMs;
}

/* 串行循环：round() 发一轮请求、自己处理结果，返回（Promise）iotPost 的结果（fallback 也算在同一轮里，返回最后
 * 那条的结果）；循环按 pollGap 决定什么时候开下一轮。
 *   start()  开（已经在跑就不管）；上一轮还没回来时不另开，等它回来接着排。
 *   stop()   停：不再排下一轮。正在路上的那一轮照样回来（结果由 round 自己决定要不要用），回来后不再排。
 *   kick()   尽快开一轮：空闲就马上开；正在跑就让这一轮回来后不等间隔、马上开下一轮。没在跑就等于 start()。
 *   running() / busy()  测试和调用方看状态。
 * opts.setTimeout / clearTimeout 给测试换假的（默认全局的）。 */
export function createPoller(round, gapMs, opts) {
  const o = opts || {};
  const later = o.setTimeout || ((fn, ms) => setTimeout(fn, ms));
  const cancel = o.clearTimeout || ((id) => clearTimeout(id));
  let on = false;
  let inFlight = false;
  let again = false;
  let timer = null;
  function schedule(ms) {
    if (timer !== null) cancel(timer);
    timer = later(tick, ms);
  }
  async function tick() {
    timer = null;
    if (!on || inFlight) return;
    inFlight = true;
    again = false;
    let result;
    try {
      result = await round();
    } catch (e) {
      result = { status: 0, body: "", error: "network" };
    }
    inFlight = false;
    if (!on) return;
    const gap = again ? 0 : pollGap(result, gapMs);
    again = false;
    if (gap === null) {
      on = false;
      return;
    }
    schedule(gap);
  }
  return {
    start() {
      if (on) return;
      on = true;
      if (!inFlight) schedule(0);
    },
    stop() {
      on = false;
      again = false;
      if (timer !== null) cancel(timer);
      timer = null;
    },
    kick() {
      on = true;
      if (inFlight) again = true;
      else schedule(0);
    },
    running: () => on,
    busy: () => inFlight,
  };
}

/* App 在前台吗（t476u：切到后台停轮询，回来再开）。看 document.visibilityState，加上 pagehide / pageshow
 * （iOS WKWebView 切后台、Android WebView 的窗口不可见时都会报）。返回取消监听的函数。 */
export function watchAppVisible(win, onChange) {
  const doc = win && win.document;
  if (!doc || typeof doc.addEventListener !== "function") return () => {};
  const vis = () => onChange(doc.visibilityState !== "hidden");
  const show = () => onChange(true);
  const hide = () => onChange(false);
  doc.addEventListener("visibilitychange", vis);
  if (typeof win.addEventListener === "function") {
    win.addEventListener("pageshow", show);
    win.addEventListener("pagehide", hide);
  }
  return () => {
    doc.removeEventListener("visibilitychange", vis);
    if (typeof win.removeEventListener === "function") {
      win.removeEventListener("pageshow", show);
      win.removeEventListener("pagehide", hide);
    }
  };
}
export function appVisibleNow(win) {
  const doc = win && win.document;
  return !(doc && doc.visibilityState === "hidden");
}

/* 桥的结果 → 界面上的一句话（中文是键）。拿到了 2xx 返回 ""。 */
export function failText(result) {
  if (!result) return "无法连接服务器，请检查手机网络后重试";
  if (result.error === "unsupported") return "当前 APP 版本不支持联网充电桩，请升级 APP";
  if (result.error === "blocked") return "这个服务器地址不在 APP 允许的范围内";
  if (result.error === "timeout") return "服务器没有应答，请稍后重试";
  if (result.error === "too large") return "服务器返回的内容太大，App 读不了";
  if (result.status === 0) return "无法连接服务器，请检查手机网络后重试";
  if (result.status < 200 || result.status >= 300) return "服务器返回错误 {code}";
  return "";
}

/* 扫描页上一台联网充电桩的标记。state：undefined 还没查、"busy" 正在查、"error" 查不到（网络或服务器）、
 * "unsupported" 老壳子、{ online } 查到了。返回 { badge（中文键）, kind（样式） }。 */
export function listBadge(state) {
  if (state === "unsupported") return { badge: "需要升级 APP", kind: "off" };
  if (state === "error") return { badge: "查不到", kind: "off" };
  if (state && typeof state === "object") return state.online ? { badge: "在线", kind: "on" } : { badge: "离线", kind: "off" };
  return { badge: "查询中", kind: "busy" };
}

/* 把 GetClientListInfo 的结果铺到列表上：返回 { sn → state }。查失败（parse 是 null）的每一台都是 "error"。 */
export function onlineStates(list, result) {
  const out = {};
  const piles = normalPiles(list);
  if (result && result.error === "unsupported") {
    piles.forEach((item) => { out[item.sn] = "unsupported"; });
    return out;
  }
  const map = result && result.status >= 200 && result.status < 300 ? parseOnline(result.body) : null;
  piles.forEach((item) => {
    if (!map) out[item.sn] = "error";
    else out[item.sn] = map.has(item.sn) ? { online: map.get(item.sn).online } : { online: false };
  });
  return out;
}
