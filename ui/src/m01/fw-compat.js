/* App 和 M01 充电桩固件的兼容框架。说明、能力表、新增功能时怎么登记：M01/文档/04-协议/App固件兼容框架.md。
 *
 * 规矩只有三条：
 *   1. 连上以后先拿固件版本：桩回 STATUS 的那组状态里，ACK SYS 第 1 个字段是固件版本
 *      （1.0.0 起每一版都有，通过 AUTH 之前也回），1.3.4 起第 11 个字段是固件自己报的能力位。
 *      App.vue 收到 ACK SYS 就调用 fwState()，换一台桩、断开时回到 FW_UNKNOWN。
 *   2. 别的代码只问 supports(state, "能力名")，不自己比版本号，不靠"问了没回"猜。
 *   3. 拿不到版本（没收到 ACK SYS、版本号认不出）按最老支持的固件 MIN_FW 处理。
 *
 * 判断顺序：桩报了能力位（1.3.4 起）就只看能力位；没报就看版本号是否在 [since, until)。
 * 能力位是固件按自己真有的功能报的，以后去掉了某项、或者某一版裁掉了某项，App 不用改。
 *
 * 能力只管功能能不能用。"固件和 App 版本不同"的提示另算：只比版本号的前两段（大版本、APP 版本），
 * 不同就提示，能力位齐全也提示；只是第 3 段（固件版本）不同不提示（fwRelation() / compatNotice()）。
 *
 * 这个文件不碰界面和蓝牙，主机测试 ui/test/fw-compat.test.mjs 直接用。 */

/* 这个 App 的版本：大版本.APP版本，两段（现在是 3.02），和 AndroidManifest.xml 的 versionName、iOS 的 EVC_VERSION 相同。
 * 版本号是 大版本.APP版本.固件版本（3.01.00，规则见 文档/版本规则.md）：App 只有前两段，三段写法的第 3 段
 * 永远是 00；固件 M01_FW_VERSION、AC06_FW_VERSION 的前两段和 App 相同，第 3 段是各自的固件版本。
 * 解析时补不补零一样：3.1.0 = 3.01.00，3.01 = 3.01.00。不手改：来源是仓库根的 VERSION，
 * tools/version/set_version.py 改，check_version.py 和测试会核对。M01 自己的版本号到 1.3.6 为止，
 * 所以能力表里的 since 都是 1.x，3.x 的固件比它们都新；现场 1.3.x 的桩连这个 App 都提示"固件比 App 旧"。 */
export const APP_VERSION = "3.11";

/* ACK SYS 第 11 个字段（能力位）从这一版固件起有。更早的（含 1.3.3）只能按版本号查能力表。 */
export const CAPS_FIELD_SINCE = "1.3.4";

/* 最低支持的固件版本：M01 的第一版。比它老的（不是 M01 的固件）App 只当它是 1.0.0 来用，
 * 并提示先升级。 */
export const MIN_FW = "1.0.0";

/* 能力表。每一项：
 *   key    代码里问的名字（supports(state, key)）
 *   bit    固件 ACK SYS 第 11 个字段里的位号，和 M01/app/inc/ble_caps.h 的 BLE_CAP_* 一一对应。
 *          分配了就不改、不复用；去掉的功能位号留空
 *   since  第一个带这项的固件版本
 *   until  （可选）去掉这项的固件版本：这一版起没有
 * 每一项上面的注释写这项是什么、固件没有时 App 怎么做，和文档的能力表一致。顺序按 bit。
 * 新功能加在最后，按 M01/文档/04-协议/App固件兼容框架.md 第 5 节的步骤登记。 */
export const CAPS = [
  /* 每秒推送 ACK PORTX：每路电流、离线刷卡余额。
   * 没有时：首页格子电流写 — A，不显示余额。 */
  { key: "portsX", bit: 0, since: "1.1.0" },
  /* ACK PORT 第 15–20 个字段、ACK ORD 第 12–15 个字段：离线刷卡的金额、充满倒计时。
   * 没有时：这几项按 0 处理，详情页和充电记录不显示金额。 */
  { key: "payInfo", bit: 1, since: "1.1.0" },
  /* PAYGET / PAYSET：收费模型、充满门槛、拨码（联网开关）、运营商。
   * 没有时：菜单的充电规则写需升级固件，不发命令；一键配置跳过充电规则；不知道联网开关，WiFi 等照常发命令。 */
  { key: "payRules", bit: 2, since: "1.1.0" },
  /* PARGET / PARSET（含只保存不重启的第二个参数 0）：并充。
   * 没有时：菜单的并充写需升级固件，不发命令；一键配置跳过并充；重连后不核对上次的切换。 */
  { key: "parallel", bit: 3, since: "1.2.0" },
  /* ACK ORDN 和 ORDGET⇥<起始>⇥<条数>：订单历史存在 Flash，翻页。
   * 没有时：只读最近 32 条，不显示读取更多，提示固件只留最近 32 条。 */
  { key: "orderPaging", bit: 4, since: "1.2.0" },
  /* 通过 AUTH 才收命令；ACK AUTH LOCKED <秒>、ACK <命令名> AUTH。
   * 没有时：老固件不发这几行，App 照常先发 AUTH，不用分支。 */
  { key: "authGate", bit: 5, since: "1.3.0" },
  /* 写用户页的命令有额度，用完回 ACK <命令名> BUSY。
   * 没有时：老固件不回 BUSY，App 不用分支。 */
  { key: "writeQuota", bit: 6, since: "1.3.0" },
  /* OCPPSET 认 wss:// 地址。
   * 没有时：填 wss:// 不发命令，提示升级固件或改用 ws://；一键配置里的 wss:// 地址不下发、记失败。 */
  { key: "ocppWss", bit: 7, since: "1.3.0" },
  /* ADVGET：蓝牙广播看护的诊断计数。
   * 没有时：模组版本页不发 ADVGET，写需升级固件。 */
  { key: "advDiag", bit: 8, since: "1.3.0" },
  /* PAYSET 第 3 个参数（低载多久停止）、ACK PAY 行尾的秒数上下限。
   * 没有时：PAYSET 只发两个参数（带了第 3 个老固件回 FAIL），持续秒数不能改；一键配置不比这一项。 */
  { key: "payHold", bit: 9, since: "1.3.2" },
  /* SNAPGET⇥<请求号> → ACK SNAP：首页一问一答的快照。
   * 没有时：首页用每秒推送的 ACK PORTS / ACK PORTX，需要时发 STATUS。 */
  { key: "snapshot", bit: 10, since: "1.3.2" },
  /* WSCAN：WiFi 开关关着也扫；先回 ACK WSCAN OK 再扫；联网开关关着回 FAIL。
   * 没有时：WiFi 开关关着时不发 WSCAN（老固件回 OK 却不扫），提示先打开 WiFi 开关。 */
  { key: "wscanAnytime", bit: 11, since: "1.3.2" },
  /* AP <信号>⇥<热点名十六进制>：名字带行首、控制字符的热点。
   * 没有时：老固件只发原样的 AP 行，解析两种都认，不用分支。 */
  { key: "apHex", bit: 12, since: "1.3.2" },
  /* WIPGET / WIPSET：WiFi 的 IP 设置（自动获取 DHCP / 手动静态 IP）。
   * 没有时：WiFi 页的 IP 设置只写固件不支持，不发命令；联网照旧按 DHCP。 */
  { key: "wifiIp", bit: 13, since: "3.05.00" },
  /* OCPPMODEGET / OCPPMODESET：OCPP 默认系统 / 自定义平台（ocpp-mode.js，规则和 AC06 一样）。
   * 没有时：OCPP 页不发这两条，照旧只有地址框，写一句固件不支持；一键配置跳过“OCPP服务器类型”。
   * 固件 3.05.01 起才有；3.x 的固件都报能力位，since 只给没有能力位的老固件用，又不能晚于 App 版本，
   * 所以写 3.05.00（3.05.00 的测试固件报的是 3FFF，没有这一位，照位走）。 */
  { key: "ocppMode", bit: 14, since: "3.05.00" },
  /* 固件 3.07.01 起真有，since 写 3.07.00 的理由同上一项（已发布的 3.07.00 报 7FFF，照位走）。
   * 主板联网开关（拨码 1）运行中拨就生效，关着是蓝牙模式、开着是 WiFi 模式（蓝牙关掉）。蓝牙模式下
   * WIFISWSET、OCPPSWSET、LTESET、WJOIN 回 OK 只存不联网，WSCAN 照扫，*GET 回保存的开关。
   * 没有时：联网开关关着这些设置都回 FAIL，App 不发，提示打开开关后重新上电（老规则）。 */
  { key: "dipLive", bit: 15, since: "3.07.00" },
  /* M02 屏幕的端口二维码。机型和此能力同时满足才允许读写。 */
  { key: "portQr", bit: 16, since: "3.08.00" },
  { key: "dwinPanel", bit: 17, since: "3.08.00" },
  { key: "digitalPanel", bit: 18, since: "3.08.00" },
  { key: "basic", bit: 19, since: "3.09.00" },
  { key: "factory", bit: 20, since: "3.11.00" },
];

const CAP_BY_KEY = Object.fromEntries(CAPS.map((cap) => [cap.key, cap]));

/* "1.3.2"、"V1.3.2"、"1.3.2-dev" → [1, 3, 2]；"1.3" → [1, 3, 0]；认不出返回 null。
 * 每段按数字读，补不补零一样："3.01.00" 和 "3.1.0" 都是 [3, 1, 0]，"3.01" 是 [3, 1, 0]。 */
export function parseVersion(text) {
  const m = /^[Vv]?(\d{1,3})\.(\d{1,3})(?:\.(\d{1,3}))?(?![\d.])/.exec(String(text == null ? "" : text).trim());
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), m[3] === undefined ? 0 : Number(m[3])];
}

/* 比两个版本：a < b 返回负数，相等 0，a > b 正数。参数是字符串或 parseVersion 的结果。 */
export function compareVersion(a, b) {
  const pa = Array.isArray(a) ? a : parseVersion(a);
  const pb = Array.isArray(b) ? b : parseVersion(b);
  if (!pa || !pb) throw new Error("bad version: " + a + " / " + b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

/* 只比前两段（大版本、APP 版本）：固件和 App 是不是"同一版"看这个。第 3 段是固件自己的版本，不参与。 */
export function compareAppPart(a, b) {
  const pa = Array.isArray(a) ? a : parseVersion(a);
  const pb = Array.isArray(b) ? b : parseVersion(b);
  if (!pa || !pb) throw new Error("bad version: " + a + " / " + b);
  return pa[0] !== pb[0] ? pa[0] - pb[0] : pa[1] - pb[1];
}

/* 固件升级页：选的文件比桩上的旧（降级）。按完整三段比大小（同一个 大版本.APP版本 下第 3 段大的是新固件）：1.3.x → 3.x 不是降级，3.x → 1.3.x 是。
 * 哪一个认不出都不算降级。 */
export function isDowngrade(fileVer, pileVer) {
  const file = parseVersion(fileVer);
  const pile = parseVersion(pileVer);
  if (!file || !pile) return false;
  return compareVersion(file, pile) < 0;
}

/* ACK SYS 第 11 个字段：能力位，大写十六进制，最低位是 bit 0，1–16 位数（够 64 项）。
 * 返回小写十六进制串（去掉前导 0），不是能力位返回 null。 */
export function parseCapBits(text) {
  const raw = String(text == null ? "" : text).trim();
  if (!/^[0-9A-Fa-f]{1,16}$/.test(raw)) return null;
  return raw.toLowerCase().replace(/^0+(?=.)/, "");
}

/* 十六进制能力位里的第 bit 位。 */
function bitOn(hex, bit) {
  const digit = hex.length - 1 - Math.floor(bit / 4);
  if (digit < 0) return false;
  return ((parseInt(hex[digit], 16) >> (bit % 4)) & 1) === 1;
}

/* 一台桩的固件情况。fwText：ACK SYS 的第 1 个字段；capsText：第 11 个字段（老固件没有）。
 *   { fw: "1.3.2" 或 "", parts: [1,3,2] 或 null, bits: "1fff" 或 null, known, settled }
 * known：认出了版本号。settled：已经有结论（认出来了，或者等不到、只好按最老的算）。 */
export function fwState(fwText, capsText) {
  const fw = String(fwText == null ? "" : fwText).trim();
  const parts = parseVersion(fw);
  return {
    fw: parts ? fw : "",
    parts,
    bits: parts ? parseCapBits(capsText) : null,
    known: !!parts,
    settled: !!parts,
  };
}

/* 刚连上、还没收到 ACK SYS。 */
export const FW_UNKNOWN = Object.freeze(fwState("", ""));

/* 问了几次 STATUS 都没收到能认的 ACK SYS：按最老的固件算，不再等。 */
export function fwGiveUp(state) {
  if (state && state.known) return state;
  return { ...FW_UNKNOWN, settled: true };
}

/* 这台桩有没有这项能力。key 不在能力表里是写错了，直接抛异常（测试会抓到）。 */
export function supports(state, key) {
  const cap = CAP_BY_KEY[key];
  if (!cap) throw new Error("unknown capability: " + key);
  // 3.10.01 的同一位要求主板独立应答，不能使用新版的本地入口。
  if (key === "factory" && (!state?.known || state.bits === null || compareVersion(state.parts, cap.since) < 0)) return false;
  if (state && state.known && state.bits !== null) return bitOn(state.bits, cap.bit);
  const parts = state && state.known ? state.parts : parseVersion(MIN_FW);
  if (compareVersion(parts, cap.since) < 0) return false;
  if (cap.until && compareVersion(parts, cap.until) >= 0) return false;
  return true;
}

/* 外设由主板声明，不能用版本号同时推断两种互斥的硬件。 */
export function reportedPanel(state, type) {
  if (!state?.known) return "";
  if (state.bits !== null) {
    const dwin = supports(state, "dwinPanel");
    const digital = supports(state, "digitalPanel");
    if (dwin || digital) return dwin && digital ? "" : dwin ? "dwin" : "digital";
  }
  /* 3.08 之前只有数字板 M01。3.08.00 联调固件未声明外设，不自动选择。 */
  if (type === "m01" && compareVersion(state.parts, "3.08.00") < 0) return "digital";
  return compareVersion(state.parts, "3.08.00") === 0 ? "pilot" : "";
}

/* 这一项从哪一版起有。 */
export function capSince(key) {
  const cap = CAP_BY_KEY[key];
  if (!cap) throw new Error("unknown capability: " + key);
  return cap.since;
}

/* 固件和 App 的关系：
 *   pending  还没收到 ACK SYS        unknown  等不到、认不出，按 MIN_FW 算
 *   tooOld   比 MIN_FW 还老          older    前两段比 App 旧
 *   same     前两段和 App 相同        newer    前两段比 App 新（新功能要更新 App）
 * 只比版本号的前两段（大版本、APP 版本），没有别的例外：前两段和 App 不同就提示（compatNotice()）。
 * 第 3 段是固件自己的版本，只改固件时只有它变，不算"版本不同"：App 3.02 连固件 3.02.01 是 same、不提示。
 * 现场 1.3.x 的桩连 3.x 的 App，哪怕能力位是全的，也是 older、照样提示。能力位 / 能力表只管每项功能
 * 能不能用（supports()、lackNote()），不管这一行提示写不写。 */
export function fwRelation(state, appVersion) {
  if (!state || !state.settled) return "pending";
  if (!state.known) return "unknown";
  if (compareVersion(state.parts, MIN_FW) < 0) return "tooOld";
  const cmp = compareAppPart(state.parts, appVersion || APP_VERSION);
  if (cmp < 0) return "older";
  if (cmp > 0) return "newer";
  return "same";
}

/* 界面上的字（中文是翻译的键，12 种语言在 packs-compat.js）。 */
export const COMPAT_TEXTS = {
  unknown: "没有读到充电桩的固件版本，按最老的 {min} 处理，有些功能先不用",
  tooOld: "充电桩固件 {fw} 太老，这个 App 只支持 {min} 及以上。请先升级固件",
  older: "充电桩固件 {fw} 比 App {app} 旧，有些功能用不了。可以在“固件升级”里升级",
  newer: "充电桩固件 {fw} 比 App {app} 新。新加的功能要更新 App 才能用",
  lack: "充电桩固件 {fw} 没有这项功能。请升级到 {need} 或以上",
  lackUnknown: "没有读到充电桩的固件版本，这项功能先不用",
  brief: "需升级固件",
  wss: "充电桩固件 {fw} 不认 wss:// 地址。请升级到 {need} 或以上，或者改用 ws://",
  hold: "充电桩固件 {fw} 不能改持续时间，固定 {s} 秒。升级到 {need} 或以上才能改",
  scanOff: "充电桩固件 {fw} 要先打开 WiFi 开关才能搜索热点。升级到 {need} 或以上不用",
  orders32: "充电桩固件 {fw} 只留最近 32 条充电记录。升级到 {need} 或以上能翻看更早的",
  skip: "充电桩固件 {fw} 没有这一项，请升级到 {need} 或以上",
};

function fwLabel(state) {
  return state && state.known ? state.fw : "—";
}

/* 首页、菜单顶上的那一行：{ text, vars, warn }；前两段和 App 相同（只是固件的第 3 段不同也算）、
 * 还没收到版本时是 null。 */
export function compatNotice(state, appVersion) {
  const rel = fwRelation(state, appVersion);
  const app = appVersion || APP_VERSION;
  const vars = { fw: fwLabel(state), app, min: MIN_FW };
  if (rel === "unknown") return { text: COMPAT_TEXTS.unknown, vars, warn: true };
  if (rel === "tooOld") return { text: COMPAT_TEXTS.tooOld, vars, warn: true };
  if (rel === "older") return { text: COMPAT_TEXTS.older, vars, warn: false };
  if (rel === "newer") return { text: COMPAT_TEXTS.newer, vars, warn: false };
  return null;
}

/* 固件没有 key 这项时给用户的一句：{ text, vars }。有这项返回 null。
 * kind 是 COMPAT_TEXTS 里的哪一句（默认 lack），extra 是这一句另外的占位符。 */
export function lackNote(state, key, kind, extra) {
  if (supports(state, key)) return null;
  if (!state || !state.known) return { text: COMPAT_TEXTS.lackUnknown, vars: null };
  return {
    text: COMPAT_TEXTS[kind || "lack"],
    vars: { fw: fwLabel(state), need: capSince(key), ...(extra || {}) },
  };
}

/* 一键配置的各项要哪项能力。没有列的项老固件都有。 */
export const SECTION_NEEDS = {
  pay: "payRules",
  par: "parallel",
};

/* 一键配置的这一项在这台桩上能不能读写：能返回 null，不能返回 { text, vars }（界面写"已跳过"）。 */
export function sectionLack(state, sectionKey) {
  const key = SECTION_NEEDS[sectionKey];
  if (!key) return null;
  return lackNote(state, key, "skip");
}
