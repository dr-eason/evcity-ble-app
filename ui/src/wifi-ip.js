/* WiFi 的 IP 设置（3.05.00）：自动获取（DHCP，默认）或手动设置（IP 地址、子网掩码、网关、DNS）。
 * AC06（App.vue 的 wifi 页）和 M01（m01/M01App.vue 的 wifi 页）共用这一份。只管 WiFi，不管 4G。
 *
 * 蓝牙命令（两款固件相同，AC06/service/inc/wifi_ip.h、M01/文档/04-协议/M01蓝牙协议.md 5.7）：
 *   WIPGET                                   → ACK WIP DHCP
 *                                            → ACK WIP STATIC <IP> <掩码> <网关> <DNS>
 *   WIPSET⇥DHCP                              → ACK WIPSET OK | FAIL
 *   WIPSET⇥STATIC⇥<IP>⇥<掩码>⇥<网关>⇥<DNS>    → ACK WIPSET OK | FAIL
 * 老固件（3.04 及更早）不认这两条，一声不吭：读不到就当"固件不支持"，这一块不让改，别的照常。
 * M01 另有能力位 wifiIp（fw-compat.js），能力位说没有就不发命令。
 *
 * 校验和固件（wifi_ip.c 的 wifi_ip_check）同一套规则，App 先挡一遍，桩再挡一遍：
 *   IP     点分十进制，单播（第一段 1–223，不是 127），按掩码不是网络号、不是广播地址
 *   掩码   连续的 1，前缀 1–30 位
 *   网关   单播，和 IP 同一网段，不等于 IP，不是网络号、不是广播地址
 *   DNS    单播，可以不在本网段
 * 每段 0–255、不许前导 0（"010" 不收）、不许空格。
 *
 * 这个文件不碰界面和蓝牙，node 里直接测（test/wifi-ip.test.mjs）。 */

export const WIFI_IP_FIELDS = ["ip", "mask", "gw", "dns"];
/* 界面上的名字（翻译的键）。 */
export const WIFI_IP_LABELS = { ip: "IP 地址", mask: "子网掩码", gw: "网关", dns: "DNS" };
/* 每一项填错时的话（翻译的键）。 */
export const WIFI_IP_WHY = {
  ip: "IP 地址不对",
  mask: "子网掩码不对",
  gw: "网关不对，要和 IP 地址在同一网段",
  dns: "DNS 不对",
  empty: "手动设置要填全 IP 地址、子网掩码、网关和 DNS",
};
/* 等桩回一行最多多久。老固件不回。 */
export const WIFI_IP_WAIT_MS = 2500;

/* 这个功能用到的界面文字，packs-wifiip.js 按这张表配齐 12 种语言，测试核对。 */
export const WIFI_IP_KEYS = [
  "IP 设置",
  "自动获取（DHCP）",
  "手动设置",
  "IP 地址",
  "子网掩码",
  "网关",
  "DNS",
  "保存 IP 设置",
  "默认自动获取。只用于 WiFi 联网，断电后仍然有效。保存后充电桩会按新设置重新连接 WiFi",
  "这台充电桩的固件还没有 IP 设置，升级固件后可以设置",
  "正在读取 IP 设置",
  "IP 地址不对",
  "子网掩码不对",
  "网关不对，要和 IP 地址在同一网段",
  "DNS 不对",
  "手动设置要填全 IP 地址、子网掩码、网关和 DNS",
  "充电桩没有收下这组设置，原来的设置没有改",
  "充电桩没有应答，没有保存",
  "已保存，断电后仍然有效",
  "填错了",
];

/* 一个点分十进制地址 → [a, b, c, d]；不合法返回 null。 */
export function parseIpv4(text) {
  if (typeof text !== "string") return null;
  if (!/^(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/.test(text)) return null;
  const parts = text.split(".").map(Number);
  return parts.every((n) => n >= 0 && n <= 255) ? parts : null;
}

function toU32(a) {
  return (((a[0] << 24) >>> 0) + (a[1] << 16) + (a[2] << 8) + a[3]) >>> 0;
}

/* 掩码的前缀长度；不是连续的 1 或不在 1–30 之间返回 0。 */
export function maskPrefix(text) {
  const a = Array.isArray(text) ? text : parseIpv4(text);
  if (!a) return 0;
  const m = toU32(a);
  let n = 0;
  while (n < 32 && (m & (0x80000000 >>> n)) !== 0) n++;
  if (n < 32 && ((m << n) >>> 0) !== 0) return 0;
  return n >= 1 && n <= 30 ? n : 0;
}

function unicast(a) {
  return a[0] >= 1 && a[0] <= 223 && a[0] !== 127;
}

function hostOk(a, mask) {
  const host = (toU32(a) & ~mask) >>> 0;
  return host !== 0 && host !== (~mask >>> 0);
}

/* 空白设置：DHCP，四个框空着。 */
export function blankWifiIp() {
  return { mode: "dhcp", ip: "", mask: "", gw: "", dns: "" };
}

/* 去掉首尾空白。 */
export function tidyWifiIp(cfg) {
  const out = blankWifiIp();
  out.mode = cfg && cfg.mode === "static" ? "static" : "dhcp";
  for (const key of WIFI_IP_FIELDS) out[key] = String((cfg && cfg[key]) || "").trim();
  return out;
}

/* 整套设置能不能用。能用返回 null；不能用返回 { field, why }（why 是翻译的键，field 是
 * ip / mask / gw / dns，四个框有空的时 field 是第一个空框）。DHCP 不看四个框。 */
export function checkWifiIp(cfg) {
  const c = tidyWifiIp(cfg);
  if (c.mode === "dhcp") return null;
  const empty = WIFI_IP_FIELDS.find((key) => !c[key]);
  if (empty) return { field: empty, why: WIFI_IP_WHY.empty };
  const ip = parseIpv4(c.ip);
  const maskA = parseIpv4(c.mask);
  const gw = parseIpv4(c.gw);
  const dns = parseIpv4(c.dns);
  if (!maskA || !maskPrefix(maskA)) return { field: "mask", why: WIFI_IP_WHY.mask };
  const mask = toU32(maskA);
  if (!ip || !unicast(ip) || !hostOk(ip, mask)) return { field: "ip", why: WIFI_IP_WHY.ip };
  if (!gw || !unicast(gw) || !hostOk(gw, mask) ||
      ((toU32(gw) & mask) >>> 0) !== ((toU32(ip) & mask) >>> 0) || toU32(gw) === toU32(ip)) {
    return { field: "gw", why: WIFI_IP_WHY.gw };
  }
  if (!dns || !unicast(dns)) return { field: "dns", why: WIFI_IP_WHY.dns };
  return null;
}

/* 要发的 WIPSET；设置不能用返回 null。 */
export function wifiIpCommand(cfg) {
  if (checkWifiIp(cfg)) return null;
  const c = tidyWifiIp(cfg);
  if (c.mode === "dhcp") return "WIPSET\tDHCP";
  return ["WIPSET", "STATIC", c.ip, c.mask, c.gw, c.dns].join("\t");
}

/* 桩回的一行：
 *   { kind: "get", cfg }        ACK WIP DHCP / ACK WIP STATIC a b c d（地址不合法的不算）
 *   { kind: "set", ok }         ACK WIPSET OK / FAIL
 *   { kind: "set", ok: false, word }  ACK WIPSET AUTH / BUSY（没鉴权、写入额度用完）
 * 别的行返回 null。 */
export function parseWipLine(line) {
  if (typeof line !== "string") return null;
  const text = line.replace(/[\r\n]+$/, "");
  let m = /^ACK WIPSET (OK|FAIL|AUTH|BUSY)$/.exec(text);
  if (m) return m[1] === "OK" ? { kind: "set", ok: true } : { kind: "set", ok: false, word: m[1] };
  if (text === "ACK WIP DHCP") return { kind: "get", cfg: blankWifiIp() };
  m = /^ACK WIP STATIC (\S+) (\S+) (\S+) (\S+)$/.exec(text);
  if (!m) return null;
  const cfg = { mode: "static", ip: m[1], mask: m[2], gw: m[3], dns: m[4] };
  return checkWifiIp(cfg) ? null : { kind: "get", cfg };
}

export function sameWifiIp(a, b) {
  const x = tidyWifiIp(a);
  const y = tidyWifiIp(b);
  if (x.mode !== y.mode) return false;
  if (x.mode === "dhcp") return true;
  return WIFI_IP_FIELDS.every((key) => x[key] === y[key]);
}

async function askTwice(io, command, accept, ms) {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!io.alive()) return null;
    const line = await io.ask(command, accept, ms);
    if (line != null && accept(line)) return line;
  }
  return null;
}

const isGet = (line) => { const got = parseWipLine(line); return got !== null && got.kind === "get"; };
const isSet = (line) => { const got = parseWipLine(line); return got !== null && got.kind === "set"; };

/* 读桩里的设置。io.ask(command, accept, ms) 返回等到的那一行或 null；io.alive() 这一轮还算不算。
 *   { state: "ok", cfg }        读到了
 *   { state: "silent" }         桩不回：固件不支持（3.04 及更早）
 *   { state: "gone" }           连接没了、换页了 */
export async function readWifiIp(io) {
  const ms = io.waitMs || WIFI_IP_WAIT_MS;
  const got = parseWipLine(await askTwice(io, "WIPGET", isGet, ms));
  if (!io.alive()) return { state: "gone" };
  if (!got) return { state: "silent" };
  return { state: "ok", cfg: got.cfg };
}

/* 先在 App 里校验，再 WIPSET，再 WIPGET 读回来核对。io.cfg 是要存的设置。
 *   { state: "invalid", field, why }   填错了，没发
 *   { state: "ok", cfg }               存了，读回来就是它
 *   { state: "fail", cfg? }            桩没收（FAIL）或者读回来不是它（带着桩里现在的）
 *   { state: "auth" } / { state: "busy" }  没鉴权 / 写入额度用完（ACK WIPSET AUTH / BUSY）
 *   { state: "silent" }                桩不回
 *   { state: "gone" }                  连接没了 */
export async function saveWifiIp(io) {
  const bad = checkWifiIp(io.cfg);
  if (bad) return { state: "invalid", field: bad.field, why: bad.why };
  const want = tidyWifiIp(io.cfg);
  const ms = io.waitMs || WIFI_IP_WAIT_MS;
  const ack = parseWipLine(await askTwice(io, wifiIpCommand(want), isSet, ms));
  if (!io.alive()) return { state: "gone" };
  if (!ack) return { state: "silent" };
  if (!ack.ok && ack.word === "AUTH") return { state: "auth" };
  if (!ack.ok && ack.word === "BUSY") return { state: "busy" };
  const back = parseWipLine(await askTwice(io, "WIPGET", isGet, ms));
  if (!io.alive()) return { state: "gone" };
  if (!back) return ack.ok ? { state: "silent" } : { state: "fail" };
  if (ack.ok && sameWifiIp(back.cfg, want)) return { state: "ok", cfg: back.cfg };
  return { state: "fail", cfg: back.cfg };
}
