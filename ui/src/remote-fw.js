/* 联网充电桩的远程升级（AC-71）：选包还是蓝牙升级那一套（云端固件 cloud-fw.js / CloudFw.vue，或者手机上的
 * 固件文件），得到升级服务器上的完整 HTTP 地址以后，不经蓝牙传文件，而是用远程 OCPP 的 IOT V2 接口
 * （iot.js 的 IOT_API_BASE，http://ocpp.evcity.cc:8896/api）发 UpdateFirmware，让桩自己去下载。
 * 纯逻辑，node 里能测（test/remote-fw.test.mjs）。
 *
 *   固件列表和升级包：http://ftp.evcity.cc:8088/files/AC06/、/files/M01/（cloud-fw.js 的 CLOUD_BASE）
 *   下发升级命令：     POST http://ocpp.evcity.cc:8896/api  { cmd: "UpdateFirmware", data: { sn, location,
 *                      retries, retrieveDate, retryInterval } }
 * 8896 只收命令，不是文件服务器，也不从它查固件。
 *
 * UpdateFirmware 的几个参数（平台 HTTP 接口文档 20261201：5 个字段都必须有、都必须是字符串，数字加引号；
 * 和别的命令相反）：
 *   sn             桩编号（6 位 SN）
 *   location       升级包的完整 HTTP 地址（只认升级服务器 /files/AC06|M01/ 下的 .bin）
 *   retrieveDate   "YYYY-MM-DD HH:MM:SS"（文档写 2006-01-02 15:04:05，不带 T、不带 Z，平台下发给桩前转成 UTC）。
 *                  填手机现在的 UTC 时间：平台若按 UTC 读就是“现在”；若按东八区读，转出来是 8 小时以前，桩也是马上下载。
 *                  填本地时间反而可能被当成将来的时刻，桩要等几个小时才下载。
 *   retries        "3"，下载失败最多再试 3 次（内容必须是整数，否则平台回 “retries字段错误”）
 *   retryInterval  "60"，两次之间隔 60 秒（同上，“retryInterval字段错误”）
 * 应答：success: true（“下发成功”）只表示平台把命令写进了发给桩的通道，不等桩确认；桩不在线是“客户端不存在”
 * （data.type "error"），写通道失败是“下发失败”。界面上的话由 iot.js 的 parseAction / actionNote 定。
 *
 * 手机上的固件：OCPP 只能让桩去下载一个 HTTP 地址，手机本地的文件没有地址。只有文件名是升级服务器上的写法
 * （V<版本>_<CRC>.bin）、内容算出来的 CRC 和名字里的对得上、是这种桩的固件、而且升级服务器的对应版本文件夹里
 * 真有这个文件时，才用服务器上那一份的地址；否则不能经 OCPP 升级，界面说清楚，不另建上传。 */
import {
  CLOUD_BASE, cloudDir, cloudDirPath, cloudUrl, crcOk, filesFrom, firmwareFrom, parseBinName, versionParts, versionsFrom,
} from "./cloud-fw.js";
import { firmwareKind, firmwareTypeError, fwIdOf } from "./ota-guard.js";
import { isKnownType, TYPE_M02 } from "./devtype.js";
import { iotBody } from "./iot.js";

export const UPDATE_RETRIES = 3;
export const UPDATE_RETRY_INTERVAL_S = 60;
/* 每台联网桩是哪种（ac06 / m01），用户选过就记住。和已添加的列表分开存，免得互相覆盖。 */
export const KIND_STORE_KEY = "evc.iot.kinds";

/* location 只认升级服务器上 /files/AC06/ 或 /files/M01/ 下的 .bin 完整地址；kind 给了就还得是那一款的目录。 */
export function fwUrlOk(url, kind) {
  const text = String(url == null ? "" : url);
  if (!text.startsWith(CLOUD_BASE + "/files/") || /[\s"'<>\\]/.test(text) || text.includes("..")) return false;
  if (!/\.bin$/i.test(text.split(/[?#]/)[0]) || text.length > 512) return false;
  const dir = kind ? cloudUrl(cloudDirPath(kind)) : null;
  if (dir) return text.startsWith(dir);
  return text.startsWith(cloudUrl(cloudDirPath("ac06"))) || text.startsWith(cloudUrl(cloudDirPath("m01")));
}

/* retrieveDate：UTC 的 "YYYY-MM-DD HH:MM:SS"（文档 20261201 的格式）。 */
export function retrieveDateOf(now) {
  const ms = Number.isFinite(now) ? now : Date.now();
  return new Date(ms).toISOString().replace("T", " ").replace(/\.\d{3}Z$/, "");
}

/* 平台回 success 时说的话：只说已下发，不说桩已经在升级。 */
export const SENT_UPDATE = "升级命令已下发，平台不等充电桩确认，升级结果以充电桩之后的版本为准";

/* UpdateFirmware 的请求体；地址不合格返回 null（不发）。 */
export function reqUpdateFirmware(sn, location, kind, now) {
  if (!sn || !fwUrlOk(location, kind)) return null;
  return iotBody("UpdateFirmware", {
    sn: String(sn),
    location: String(location),
    retries: String(UPDATE_RETRIES),
    retrieveDate: retrieveDateOf(now),
    retryInterval: String(UPDATE_RETRY_INTERVAL_S),
  });
}

/* 从 SN 猜是哪种桩：EVCM02_ 是 M02，EVCM_ 是 M01，EVC_ 开头是汽车桩 AC06；猜不出返回 ""（让用户选）。
 * t436u 以后新加的 SN 是 6 位、不带前缀，猜不出，都由用户在页面上选一次（记在 KIND_STORE_KEY）；
 * 只有 6 位规则以前存下的带前缀条目还能猜。 */
export function guessKind(sn) {
  const text = String(sn || "").toUpperCase();
  if (/^[0-9A-Z]{6}$/.test(text)) return "";
  if (/^EVCM02_/.test(text)) return TYPE_M02;
  if (/^EVCM/.test(text)) return "m01";
  if (/^EVC_/.test(text)) return "ac06";
  return "";
}

export function loadKinds(storage) {
  try {
    const raw = JSON.parse((storage && storage.getItem(KIND_STORE_KEY)) || "{}");
    const out = {};
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      for (const sn of Object.keys(raw)) if (isKnownType(raw[sn])) out[sn] = raw[sn];
    }
    return out;
  } catch (e) {
    return {};
  }
}

export function saveKind(storage, sn, kind) {
  const all = loadKinds(storage);
  if (isKnownType(kind)) all[sn] = kind;
  else delete all[sn];
  try {
    if (storage) storage.setItem(KIND_STORE_KEY, JSON.stringify(all));
  } catch (e) { /* 存不进去：这一次还是按选的用 */ }
  return all;
}

/* 这台桩用哪种：记住的 > 从 SN 猜的 > ""。 */
export function kindFor(sn, kinds) {
  return (kinds && kinds[sn]) || guessKind(sn);
}

/* 手机上的固件文件先在本地查一遍。返回 { error }（中文键）或 { version, crc }。 */
export function localCheck(name, bytes, kind) {
  const info = parseBinName(name);
  if (!info) return { error: "这个文件名不是升级服务器上的写法（V<版本>_<CRC>.bin），手机上的文件不能经 OCPP 升级" };
  if (!bytes || !bytes.length || !crcOk(bytes, name)) return { error: "文件内容和文件名里的 CRC 对不上" };
  /* t443u：有固件型号块就按型号块认（ota-guard.js）；型号块坏了直接拒。 */
  const id = fwIdOf(bytes);
  if (id.present && !id.ok) return { error: firmwareTypeError(kind, bytes) };
  const got = firmwareKind(bytes);
  if (kind === TYPE_M02 || (kind === "m01" && got === "m01")) {
    const error = firmwareTypeError(kind, bytes, "digital");
    if (error) return { error };
  } else if (got && kind && got !== kind) {
    return { error: kind === "m01" ? "这个文件不是摩托车桩 M01 的固件" : "这个文件不是汽车桩 AC06 的固件" };
  }
  if (!got) return { error: "认不出这个文件是哪种充电桩的固件" };
  return { version: info.version, crc: info.crc };
}

/* 版本文件夹名和文件名里的版本是不是同一版（都带 V；每段按数字比，老写法 V3.0.9 也认）。 */
function sameVersion(a, b) {
  const x = versionParts(a);
  const y = versionParts(b);
  return !!x && !!y && x.length === y.length && x.every((n, i) => n === y[i]);
}

/* 在升级服务器上找手机上这份文件（同名、同版本文件夹）。get(url, "text") 返回 cloudGet 的 promise 结果。
 * 返回 { url } 或 { error }（中文键，vars 可选）。 */
export async function locateOnServer(kind, name, get) {
  const info = parseBinName(name);
  if (!info) return { error: "这个文件名不是升级服务器上的写法（V<版本>_<CRC>.bin），手机上的文件不能经 OCPP 升级" };
  const top = versionsFrom(await get(cloudUrl(cloudDirPath(kind)), "text"), kind);
  if (top.problem) return { error: top.problem.text, vars: top.problem.vars };
  const folder = top.items.find((item) => sameVersion(item.name, "V" + info.version));
  if (!folder) return { error: "升级服务器上没有这个文件，手机上的文件不能经 OCPP 升级。请用云端固件，或用蓝牙连接后升级" };
  const list = filesFrom(await get(cloudUrl(folder.href), "text"), kind, folder);
  if (list.problem) return { error: list.problem.text, vars: list.problem.vars };
  const file = list.items.find((item) => item.name === name && item.crc === info.crc);
  if (!file) return { error: "升级服务器上没有这个文件，手机上的文件不能经 OCPP 升级。请用云端固件，或用蓝牙连接后升级" };
  const url = cloudUrl(file.href);
  /* M02 远程升级发的是服务器地址，手机选的本地副本通过后也要核对服务器内容。 */
  if (kind === TYPE_M02) {
    const checked = await verifyCloudPick(kind, { name, url }, get);
    if (!checked.ok) return checked;
  }
  return fwUrlOk(url, kind) ? { url } : { error: "升级服务器上没有这个文件，手机上的文件不能经 OCPP 升级。请用云端固件，或用蓝牙连接后升级" };
}

/* 云端选的包（t443u）：下发 UpdateFirmware 之前先把它下载下来核对——长度、文件名里的 CRC
 * （cloud-fw.js 的 firmwareFrom，和蓝牙升级下载同一套）、型号（ota-guard.js：型号块是这一款，老格式
 * 按版本标记）。都过了才能下发；桩（新固件）收完还会再按型号块查一遍。get(url, "bin") 返回 cloudGet 的结果。
 * 返回 { ok: true } 或 { error, vars }。 */
export async function verifyCloudPick(kind, pick, get) {
  if (!pick || !fwUrlOk(pick.url, kind)) return { error: "这个地址不是升级服务器上的固件，不能下发" };
  const result = await get(pick.url, "bin");
  const got = firmwareFrom(result || {}, kind, { name: pick.name });
  if (got.problem) return { error: got.problem.text, vars: got.problem.vars };
  const bad = firmwareTypeError(kind, got.bytes, "digital");
  if (bad) return { error: bad };
  return { ok: true };
}

export function kindLabel(kind) {
  if (kind === TYPE_M02) return "摩托车桩 M02";
  return kind === "m01" ? "摩托车桩 M01" : kind === "ac06" ? "汽车桩 AC06" : "";
}
export { cloudDir };
