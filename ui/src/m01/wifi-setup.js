/* WiFi 配网页（App.vue 的 wifi、pass 两页）的规则：主板联网开关关着时说清楚原因，
 * 搜索热点等不到结果时不一直转圈。命令和应答见 文档/04-协议/M01蓝牙协议.md 5.7。
 *
 * 主板上的联网开关（拨码第 1 位）。开关状态在 PAYGET 的应答里（ports.js 的 parsePay，net 字段）。
 *   - 有 dipLive 的固件（fw-compat.js，M01 3.07.01 起）：开关拨了马上生效，不用重新上电。关着是蓝牙模式
 *     （WiFi、OCPP、4G 不跑），开着是 WiFi 模式（蓝牙关掉，手机连不上）。所以手机连得上时开关
 *     一定是关的：WIFISWSET、OCPPSWSET、LTESET、WJOIN 回 OK，只存不联网，WSCAN 照扫（只扫描，不连热点、
 *     不连平台，手机不断；WiFi 页的说明是 WIFI_SCAN_SAVE_NOTE）；
 *     打开开关后按存下的设置联网。App 不拦，只在页上说明（NET_SAVE_NOTE）。
 *   - 更早的固件：开关上电时采样一次。关着时 WIFISWSET⇥1、WJOIN、OCPPSWSET⇥1、LTESET⇥1 都回
 *     FAIL，WSCAN 也马上回 ACK WSCAN FAIL（再老的固件回 ACK WSCAN OK，之后什么都不来）。 */

export const NET_OFF_NOTE = "主板上的联网开关是关的，WiFi、OCPP、4G 都打不开。把它打开后要重新上电";
export const NET_SAVE_NOTE =
  "主板上的联网开关是关的，充电桩现在只开蓝牙。这里的设置会保存，打开联网开关后按这些设置联网，不用重新上电；那时蓝牙关掉，手机连不上";
export const WIFI_SAVED_NOTE = "热点已保存，打开联网开关后连接";
/* WiFi 页在蓝牙模式（dipLive，联网开关关着）下的说明：搜索热点照常能用，桩只扫描，不连热点、不连平台，
 * 手机不断开（M01 3.07.01 起，蓝牙协议 5.7）。别的页（OCPP、4G）仍用 NET_SAVE_NOTE。 */
export const WIFI_SCAN_SAVE_NOTE =
  "主板上的联网开关是关的，充电桩现在只开蓝牙。可以搜索热点，这时只搜索、不连接；选好的热点和密码会保存，打开联网开关后才连接，那时蓝牙关掉，手机连不上";
export const SCAN_LOST_NOTE = "没有收到搜索结果，请再试一次";
/* 桩上一次扫描最多 15 秒，32 个热点一行一行发完再加几秒。 */
export const SCAN_LIMIT_MS = 25000;

/* PAYGET 读到联网开关关着，而且固件在开关关着时拒收联网设置（没有 dipLive）。还没读到时不算：
 * 照常发命令，由桩的应答说话。live = 固件有 dipLive：设置照收，这里一律是假。 */
export function netSwitchOff(payKnown, pay, live) {
  return !live && !!payKnown && !!pay && pay.net === false;
}

/* 固件有 dipLive，PAYGET 读到联网开关关着（蓝牙模式）：联网设置只存，打开开关后才用。 */
export function netSaveOnly(payKnown, pay, live) {
  return !!live && !!payKnown && !!pay && pay.net === false;
}

/* 点"搜索热点"时能不能发 WSCAN。返回 null = 发；"net" = 不发，提示联网开关关着（NET_OFF_NOTE）；
 * "scanOff" = 不发，提示先打开 WiFi 开关（lackNote 的 scanOff）。
 *   netOff：netSwitchOff() 的结果。只有没有 dipLive 的老固件在联网开关关着时才为真，这种固件回 FAIL。
 *           有 dipLive 的固件（3.07.01 起）联网开关关着是蓝牙模式，照发：桩只扫描，不连热点、不连平台。
 *   wifiOn：WiFi 开关（WIFISWGET；dipLive 固件回保存的值）。anytime：固件有 wscanAnytime（1.3.2 起）。 */
export function scanGate(netOff, wifiOn, anytime) {
  if (netOff) return "net";
  if (!wifiOn && !anytime) return "scanOff";
  return null;
}

/* 设置被桩拒绝（FAIL）时的提示：联网开关关着就说开关，否则用原来那句。 */
export function refusedNote(netOff, fallback) {
  return netOff ? NET_OFF_NOTE : fallback;
}

/* 一次"搜索热点"。返回的字符串是要显示的提示，null 表示提示不变。
 * 1.3.2 以前的固件（fw-compat.js 的 wscanAnytime 为假）：WiFi 开关关着时回 ACK WSCAN OK 却不扫，
 * 之后什么都不来（App.vue 这时不发 WSCAN，请用户先开 WiFi）；开关开着时 ACK WSCAN OK 要等扫完、
 * AP 行之后才到。新老固件走同一套等法：
 *   - 等不到 APDONE 时，到 SCAN_LIMIT_MS 说没有收到结果（expired）；
 *   - 3 秒没等到 ACK 不说"没有应答"，结果可能还在路上（silent）；
 *   - 扫完以后才到的 ACK WSCAN OK 不把"点一个热点"改回"正在搜索"。 */
export function createWifiScan() {
  let waiting = false;
  let since = 0;
  return {
    get waiting() {
      return waiting;
    },
    start(now) {
      waiting = true;
      since = now;
      return "正在搜索热点";
    },
    /* "ACK WSCAN <word>" */
    ack(word, netOff) {
      if (word === "FAIL") {
        waiting = false;
        return refusedNote(netOff, "搜索热点失败");
      }
      if (word === "BUSY") return waiting ? "正在搜索或连接，请稍等" : null;
      return waiting ? "正在搜索热点" : null;
    },
    done(count) {
      waiting = false;
      return count ? "点一个热点，再填密码" : "没有搜到热点";
    },
    expired(now) {
      if (!waiting || now - since < SCAN_LIMIT_MS) return null;
      waiting = false;
      return SCAN_LOST_NOTE;
    },
    reset() {
      waiting = false;
    },
  };
}

/* 搜索结果的一行。两种写法（文档/04-协议/M01蓝牙协议.md 5.7）：
 *   "AP -52 shop 5G"        热点名原样，空格后面到行尾都是名字
 *   "AP -60\t484f54454c"    热点名的小写十六进制（UTF-8 字节）。名字里有手机那一层认的行首
 *                           （"HOTEL 5G" 里的 "TEL "）、控制字符、首尾空格时桩发这种，
 *                           原样发会被从中间切开。
 * 返回 { rssi, ssid }；不是 AP 行、名字不能用（空、超过 32 字节、控制字符、不是 UTF-8）返回 null。 */
export function parseApLine(line) {
  if (typeof line !== "string" || line.indexOf("AP ") !== 0) return null;
  const body = line.slice(3);
  const m = /^(-?\d{1,3})(?:\t([0-9a-f]*)| (.*))$/.exec(body);
  if (!m) return null;
  let ssid;
  if (m[2] !== undefined) {
    if (!m[2] || m[2].length % 2 || m[2].length > 64) return null;
    const bytes = new Uint8Array(m[2].length / 2);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(m[2].slice(i * 2, i * 2 + 2), 16);
    ssid = new TextDecoder("utf-8").decode(bytes);
  } else {
    ssid = m[3].trim();
  }
  if (!ssid || new TextEncoder().encode(ssid).length > 32 || /[\u0000-\u001F\u007F�]/.test(ssid)) return null;
  return { rssi: m[1], ssid };
}
