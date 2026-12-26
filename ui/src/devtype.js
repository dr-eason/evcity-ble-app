/* 广播名先选机型。连接后以 ACK SYS 第 12 字段为准，旧 M01 只有 ACK SYS /
 * ACK PORTS。原生桥给的 m01 仅指分帧协议，M01、M02 共用这套协议和固件。
 * 老 M01 与 AC06 都曾广播 EVC_，按地址记住连上后识别出的机型。 */

export const TYPE_AC06 = "ac06";
export const TYPE_M01 = "m01";
export const TYPE_M02 = "m02";
export const TYPE_UNKNOWN = "unknown";

/* 本地存储里记类型的键。AC06、M01 两个模块都不用这个前缀，不会串。 */
export const TYPE_KEY_PREFIX = "dev-type:";

/* 扫描页卡片上的标签（中文是翻译的键，packs-merge.js 里 13 种语言都有）。 */
export const TYPE_LABELS = {
  ac06: "AC Charger",
  m01: "摩托车充电桩 M01",
  m02: "摩托车充电桩 M02",
  unknown: "连接后识别",
};

/* 连接前：只看广播名。 */
export function typeFromName(name) {
  const up = String(name == null ? "" : name).toUpperCase();
  if (up.length < 4 || up.indexOf("EVC") !== 0) return TYPE_UNKNOWN;
  /* 下划线不可省略，旧 M01 测试版 EVCM 加六位 SN 也可能以 02 开头。 */
  if (up.startsWith("EVCM02_")) return TYPE_M02;
  const fourth = up.charAt(3);
  if (fourth === "M") return TYPE_M01;
  if (fourth === "_") return TYPE_AC06;
  return TYPE_UNKNOWN;
}

export function isMotorcycle(type) {
  return type === TYPE_M01 || type === TYPE_M02;
}

/* 只有第 12 字段能区分 M01、M02。第 10 字段是热点名，第 11 字段是能力位。 */
export function sysModel(fields) {
  const model = (fields[12] || "").trim().toLowerCase();
  return isMotorcycle(model) ? model : "";
}

/* 没有型号的旧 SYS、PORTS 只能判断协议，保留广播或此前 SYS 确认过的 M02。 */
export function typeFromStatus(line, current) {
  const text = String(line == null ? "" : line);
  if (text.startsWith("STAT ")) return TYPE_AC06;
  if (text.startsWith("ACK SYS\t")) {
    const model = sysModel(text.split("\t"));
    if (model) return model;
  } else if (!text.startsWith("ACK PORTS\t")) return "";
  return current === TYPE_M02 ? TYPE_M02 : TYPE_M01;
}

export function isKnownType(type) {
  return type === TYPE_AC06 || isMotorcycle(type);
}

function storeOf(storage) {
  if (storage) return storage;
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch (e) {
    return null;
  }
}

export function typeKey(addr) {
  return TYPE_KEY_PREFIX + String(addr || "");
}

/* 记住的类型。没记过、地址为空、存储不能用都返回 ""。 */
export function rememberedType(addr, storage) {
  if (!addr) return "";
  const store = storeOf(storage);
  if (!store) return "";
  try {
    const saved = store.getItem(typeKey(addr));
    return isKnownType(saved) ? saved : "";
  } catch (e) {
    return "";
  }
}

export function rememberType(addr, type, storage) {
  if (!addr || !isKnownType(type)) return false;
  const store = storeOf(storage);
  if (!store) return false;
  try {
    store.setItem(typeKey(addr), type);
    return true;
  } catch (e) {
    return false;
  }
}

/* 同地址切换拨码后，明确的 M 系列广播名优先于上次连接的记录。 */
export function deviceType(item, storage) {
  const byName = typeFromName(item && item.name);
  if (isMotorcycle(byName)) return byName;
  const saved = rememberedType(item && item.addr, storage);
  if (saved) return saved;
  return byName;
}

/* 连上后认出来的类型和点的时候用的不一样，要不要换模块。 */
export function needsSwitch(routed, detected) {
  return isKnownType(detected) && (!isKnownType(routed) || profileFor(routed) !== profileFor(detected));
}

/* 手机那一层（MainActivity.setProfile / BleLink.setProfile）用的行首表名字。
 * 认不出的先按 AC06 的表连（它的 knownLine 也放行 ACK 开头的行），连上后按状态行换。 */
export function profileFor(type) {
  return isMotorcycle(type) ? TYPE_M01 : TYPE_AC06;
}
