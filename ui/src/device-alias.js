/* 蓝牙设备的别名（AC-70）：只是这台手机上的显示名，不写到充电桩、固件或蓝牙广播里，不发任何命令。
 * AC06（App.vue）和 M01（m01/M01App.vue）共用。纯逻辑，node 里能测（test/device-alias.test.mjs）。
 *
 * 存在 localStorage 的独立键 ALIAS_KEY：{ "<蓝牙地址>": "别名", ... }。
 * 键是扫描列表和连接都在用的蓝牙地址 item.addr（Android 是 MAC，iOS 是外设 UUID），去掉首尾空白、
 * 转成大写（MAC / UUID 不分大小写）。广播名可能重复、也可能以后改，所以不用名字当键。
 * 别名：去掉首尾空白，控制字符不收，最长 ALIAS_MAX 个字符；清空就删掉这一条，回到默认显示名。 */

export const ALIAS_KEY = "evc.deviceAliases";
export const ALIAS_MAX = 24;
/* 最多记多少台（防止存储被撑大；超出时丢掉最早加的）。 */
export const ALIAS_LIMIT = 200;

export function aliasKey(addr) {
  const key = String(addr == null ? "" : addr).trim().toUpperCase();
  return key.length > 0 && key.length <= 64 && /^[\x21-\x7E]+$/.test(key) ? key : "";
}

/* 用户填的别名。返回 { value, error }：value 是要存的（"" 表示清空），error 是 "" 或要显示的原因。 */
export function cleanAlias(text) {
  const raw = String(text == null ? "" : text);
  if (/[\u0000-\u001F\u007F-\u009F\u2028\u2029]/.test(raw.trim())) {
    return { value: "", error: "名称不能有换行或控制字符" };
  }
  const value = raw.trim().replace(/\s+/g, " ");
  if ([...value].length > ALIAS_MAX) return { value: "", error: "名称最长 24 个字" };
  return { value, error: "" };
}

function okAlias(name) {
  if (typeof name !== "string") return false;
  const got = cleanAlias(name);
  return !got.error && got.value === name && name.length > 0;
}

/* 读出来的映射：坏的条目丢掉。 */
export function normalAliases(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  let n = 0;
  for (const key of Object.keys(raw)) {
    const k = aliasKey(key);
    if (!k || !okAlias(raw[key]) || n >= ALIAS_LIMIT) continue;
    out[k] = raw[key];
    n++;
  }
  return out;
}

export function loadAliases(storage) {
  try {
    return normalAliases(JSON.parse((storage && storage.getItem(ALIAS_KEY)) || "{}"));
  } catch (e) {
    return {};
  }
}

/* 改一台的别名。返回 { map, error }；存不进去（storage 坏了）error 是“没有保存”。 */
export function setAlias(storage, map, addr, text) {
  const key = aliasKey(addr);
  const base = normalAliases(map);
  if (!key) return { map: base, error: "没有这台设备的蓝牙地址" };
  const got = cleanAlias(text);
  if (got.error) return { map: base, error: got.error };
  const next = Object.assign({}, base);
  delete next[key];
  if (got.value) {
    const keys = Object.keys(next);
    if (keys.length >= ALIAS_LIMIT) delete next[keys[0]];
    next[key] = got.value;
  }
  try {
    if (storage) storage.setItem(ALIAS_KEY, JSON.stringify(next));
  } catch (e) {
    return { map: base, error: "没有保存" };
  }
  return { map: next, error: "" };
}

export function aliasOf(map, addr) {
  const key = aliasKey(addr);
  return key && map && typeof map[key] === "string" ? map[key] : "";
}

/* 只在渲染时使用。已记住的老 M01 也可能广播 EVC_，以路由判断为准。 */
export function acDisplayName(raw) {
  const name = String(raw || "").trim();
  // 标准广播前缀之后整段都是编号。旧缓存也可能保存型号或本地化的默认名。
  const suffix = /^EVC_/i.test(name) ? name.slice(4)
    : name.replace(/^(?:(?:汽车充电桩|汽车桩)\s*)?(?:AC06|AC Charger|EV Charger)(?=$|[\s_:#-])|^汽车充电桩(?=$|[\s_:#-])/i, "")
          .replace(/^[\s_:-]+/, "");
  return suffix ? "AC Charger " + suffix : "AC Charger";
}

export function displayName(map, item, type = item?.type) {
  const real = String(item?.name || "");
  const alias = aliasOf(map, item?.addr);
  const label = type === "ac06" ? acDisplayName(real) : real;
  return { name: alias || label, real: label, aliased: !!alias };
}
