/* 蓝牙设备的别名（AC-70，src/device-alias.js）：只存在手机上，键是蓝牙地址；扫描列表和 AC06 / M01 的设置页
 * 用它显示；不发任何命令。 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ALIAS_KEY, ALIAS_LIMIT, ALIAS_MAX, aliasKey, aliasOf, cleanAlias, displayName, loadAliases, normalAliases, setAlias,
} from "../src/device-alias.js";
import { SETTINGS_GROUPS } from "../src/tabs.js";
import { SETTINGS_GROUPS as M01_GROUPS } from "../src/m01/tabs.js";
import { languages, translate } from "../src/i18n.js";
import { m01Translate } from "../src/m01/t.js";

const here = dirname(fileURLToPath(import.meta.url));
const ui = (path) => readFileSync(resolve(here, "..", path), "utf8");

function memStore() {
  const data = {};
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
  };
}

test("键：蓝牙地址去空白、转大写；空的、太长的、带空白的不收", () => {
  assert.equal(aliasKey(" aa:bb:cc:dd:ee:ff "), "AA:BB:CC:DD:EE:FF");
  assert.equal(aliasKey("6f1c2b8a-1111-2222-3333-444455556666"), "6F1C2B8A-1111-2222-3333-444455556666");
  for (const bad of ["", "   ", null, undefined, "a b", "x".repeat(65)]) assert.equal(aliasKey(bad), "", String(bad));
});

test("别名：去首尾空白、压连续空白；控制字符、换行不收；最长 24 个字（按字符数，中文也算一个）", () => {
  assert.deepEqual(cleanAlias("  门口  1 号桩 "), { value: "门口 1 号桩", error: "" });
  assert.deepEqual(cleanAlias(""), { value: "", error: "" });
  assert.deepEqual(cleanAlias("   "), { value: "", error: "" });
  assert.equal(cleanAlias("a\nb").error, "名称不能有换行或控制字符");
  assert.equal(cleanAlias("a\u0007b").error, "名称不能有换行或控制字符");
  assert.equal(cleanAlias("a b").error, "名称不能有换行或控制字符");
  assert.equal(cleanAlias("充".repeat(ALIAS_MAX)).error, "");
  assert.equal(cleanAlias("充".repeat(ALIAS_MAX + 1)).error, "名称最长 24 个字");
  assert.equal(ALIAS_MAX, 24);
});

test("保存、读取、清空回退到广播名；App 重启（重新读 storage）以后还在", () => {
  const store = memStore();
  const item = { name: "EVC_A1B2C3", addr: "aa:bb:cc:dd:ee:01" };
  let got = setAlias(store, {}, item.addr, " 车库 ");
  assert.equal(got.error, "");
  assert.deepEqual(got.map, { "AA:BB:CC:DD:EE:01": "车库" });
  assert.deepEqual(JSON.parse(store.data[ALIAS_KEY]), got.map);
  assert.deepEqual(displayName(got.map, item), { name: "车库", real: "EVC_A1B2C3", aliased: true });
  /* 重启：从 storage 读回来一样；地址大小写不同也认。 */
  const again = loadAliases(store);
  assert.equal(aliasOf(again, "AA:BB:CC:DD:EE:01"), "车库");
  assert.equal(displayName(again, { name: "EVC_A1B2C3", addr: "AA:BB:CC:DD:EE:01" }).name, "车库");
  /* 另一台不受影响。 */
  assert.deepEqual(displayName(again, { name: "EVCM_X1Y2Z3", addr: "aa:bb:cc:dd:ee:02" }), { name: "EVCM_X1Y2Z3", real: "EVCM_X1Y2Z3", aliased: false });
  /* 清空：删掉这一条，回到广播名。 */
  got = setAlias(store, again, item.addr, "   ");
  assert.deepEqual(got.map, {});
  assert.deepEqual(loadAliases(store), {});
  assert.deepEqual(displayName(got.map, item), { name: "EVC_A1B2C3", real: "EVC_A1B2C3", aliased: false });
  /* 不合格的不存，原来的不动。 */
  got = setAlias(store, { "AA:BB:CC:DD:EE:01": "车库" }, item.addr, "x".repeat(30));
  assert.equal(got.error, "名称最长 24 个字");
  assert.deepEqual(got.map, { "AA:BB:CC:DD:EE:01": "车库" });
  assert.equal(setAlias(store, {}, "", "车库").error, "没有这台设备的蓝牙地址");
  /* storage 写不进去：报“没有保存”，不改内存里的。 */
  const broken = { getItem: () => null, setItem: () => { throw new Error("full"); } };
  assert.deepEqual(setAlias(broken, {}, item.addr, "车库"), { map: {}, error: "没有保存" });
});

test("坏的存储内容不崩；坏条目丢掉；条数有上限", () => {
  const store = memStore();
  store.data[ALIAS_KEY] = "{oops";
  assert.deepEqual(loadAliases(store), {});
  store.data[ALIAS_KEY] = JSON.stringify({ "aa:01": "ok", "": "x", "aa:02": "", "aa:03": 5, "aa:04": "a\nb", "aa:05": "x".repeat(25) });
  assert.deepEqual(loadAliases(store), { "AA:01": "ok" });
  assert.deepEqual(normalAliases([1, 2]), {});
  assert.deepEqual(loadAliases(null), {});
  let map = {};
  for (let i = 0; i < ALIAS_LIMIT + 5; i++) map = setAlias(store, map, "addr" + i, "n" + i).map;
  assert.equal(Object.keys(map).length, ALIAS_LIMIT);
  assert.equal(aliasOf(map, "addr" + (ALIAS_LIMIT + 4)), "n" + (ALIAS_LIMIT + 4), "最新的留着");
  assert.equal(aliasOf(map, "addr0"), "", "最早的被挤掉");
});

test("界面：扫描卡片显示别名、副标题留真实广播名；AC06、M01 设置里都有「设备名称」；不发命令", () => {
  const vue = ui("src/App.vue");
  assert.match(vue, /<strong dir="auto">\{\{ shownName\(item\)\.name \}\}<\/strong>/);
  assert.match(vue, /<template v-if="shownName\(item\)\.aliased"><bdi dir="ltr">\{\{ shownName\(item\)\.real \}\}<\/bdi> · <\/template>\{\{ item\.addr \}\}/);
  assert.ok(SETTINGS_GROUPS.find((g) => g.title === "关于").items.includes("openRename"));
  assert.ok(M01_GROUPS.find((g) => g.title === "关于").items.includes("openRename"));
  const m01 = ui("src/m01/M01App.vue");
  for (const [file, text] of [["App.vue", vue], ["M01App.vue", m01]]) {
    assert.match(text, /v-else-if="page === 'rename'"/, file);
    assert.match(text, /@click="openRename"/, file);
    const start = text.indexOf("\nfunction saveRename(");
    const body = text.slice(start, text.indexOf("\n}\n", start));
    assert.ok(start > 0 && /setAlias\(/.test(body), file);
    assert.ok(!/send\(|sendSet\(|ask\(|BLENAME|NAMESET/.test(body), file + " 改名不发任何命令");
  }
  /* M01 的标题显示别名，超级密码等仍用真实广播名 linkName。 */
  assert.ok(!m01.includes("{{ linkName || model }}"));
  assert.equal((m01.match(/\{\{ linkShown \|\| model \}\}/g) || []).length, 3);
  assert.match(vue, /rememberAfterSuperset\(have, pin, linkItem \? linkItem\.name : ""/, "超级密码仍按真实广播名");
});

test("12 种语言：设备名称那几句都有译文（M01 页面也查得到）", () => {
  const langs = languages.map((item) => item.code || item.id || item).filter((code) => code !== "zh");
  const keys = ["设备名称", "只在这台手机上显示，不改充电桩", "蓝牙广播名：{name}",
    "只在这台手机上显示，不改充电桩。最长 24 个字，留空保存就恢复成蓝牙广播名", "名称不能有换行或控制字符",
    "名称最长 24 个字", "没有这台设备的蓝牙地址", "没有保存", "保存"];
  for (const lang of langs) {
    for (const key of keys) {
      if (lang === "ja" && key === "保存") continue;      /* 日文也写「保存」 */
      assert.notEqual(translate(lang, key), key, lang + " " + key);
      assert.notEqual(m01Translate(lang, key), key, "M01 " + lang + " " + key);
    }
  }
});

test("AC Charger 只改显示，旧名称、默认名、编号、别名与 M 系列缓存", () => {
  const addr = "AA:BB:CC:DD:EE:01";
  for (const name of ["EVC_A1B2C3", "evc_A1B2C3", "AC06-A1B2C3", "汽车充电桩 AC06 A1B2C3", "AC Charger A1B2C3"]) {
    const item = Object.freeze({ name, addr, type: "ac06" });
    assert.equal(displayName({}, item).name, "AC Charger A1B2C3");
    assert.deepEqual(displayName({ [addr]: "车位 AC06" }, item),
      { name: "车位 AC06", real: "AC Charger A1B2C3", aliased: true });
  }
  for (const name of ["", "AC06", "汽车充电桩", "AC Charger", "EV charger"])
    assert.equal(displayName({}, { name, type: "ac06" }).name, "AC Charger");
  for (const type of ["m01", "m02", "unknown"])
    assert.equal(displayName({}, { name: "EVC_OLD001", type }).name, "EVC_OLD001");
});
