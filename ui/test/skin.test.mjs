/* 双层多皮肤 × 四色架构（8 套独立布局 × 每套专属 4 配色 = 32 套主题）主机测试：
 *   一、纯逻辑与令牌表：8 套独立布局（超跑座舱 / 经典卡片 / 极简触控 / 极客矩阵 / 复古风尚 / 小清新 / 萌趣可爱 / 商务稳重）
 *       各自具备 4 套专属配色（共 32 套），全部配色严格遵循「浅色在前、深色在后」，默认使用「超跑座舱 · 熔岩炭黑」；
 *   二、双层存取、首次启动选肤状态（hasChosenSkin / markSkinPending / markSkinChosen）与按布局独立记忆配色；
 *   三、多语言：packs-skin.js 在全部 13 种语言（AC06 与 M01）中齐全，32 套配色与引导词条全覆盖，非中日语言不含残留汉字；
 *   四、页面挂载联调（mountShell）：
 *       - 首次启动强制先选皮肤：预选「超跑座舱 · 熔岩炭黑」，支持引导页切语言，未确认前不扫蓝牙、不可返回绕过，点「确认并进入使用」后落盘并进扫描页，二次启动直接进入；
 *       - 经典卡片、超跑座舱、极简触控、极客矩阵及各自 4 套专属色切换与颜色记忆；
 *       - 复古风尚（retro）、小清新（fresh）、萌趣可爱（cute）、商务稳重（biz）4 套风格及各自专属 4 色在 AC06 与 M01 上的交互；
 *   五、原生桥对齐：Android MainActivity、iOS Bridge.swift / MainViewController.swift、evc-shim.js 一致。 */
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ALL_PALETTES, ALL_PALETTE_IDS, DEFAULT_LAYOUT, DEFAULT_SKIN,
  LAYOUT_IDS, LAYOUT_PALETTES, LAYOUT_SKINS, LAYOUT_STORE_KEY,
  SKINS, SKIN_IDS, SKIN_INITED_KEY, SKIN_STORE_KEY,
  applySkinDom, applyThemeDom, defaultPaletteForLayout, effectiveTheme,
  hasChosenSkin, isValidLayout, isValidPalette, isValidSkin, layoutById, loadLayout, loadPaletteMap, loadSkin,
  markSkinChosen, markSkinPending, metricBarPercent, paletteById, palettesForLayout, phaseKwText, powerDialRatio,
  resolveLayout, resolvePalette, resolveSkin, rssiBars, rssiPercent, saveLayout, saveSkin,
  setActiveLayout, setActiveSkin, skinById, skinReturn, syncSkinFromStore,
} from "../src/skin.js";
import { SKIN_LANGS, SKIN_ROWS, skinPacks } from "../src/packs-skin.js";
import { languages, translate } from "../src/i18n.js";
import { m01HasText, m01Translate } from "../src/m01/t.js";
import { isTabPage } from "../src/tabs.js";
import { APP_VERSION } from "../src/m01/fw-compat.js";
import { typeFromStatus } from "../src/devtype.js";
import { mountShell } from "./helpers/mount-shell.mjs";
import { createPile } from "./helpers/m01-fw-versions.mjs";

mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1795000000000 });

const here = dirname(fileURLToPath(import.meta.url));
const ui = resolve(here, "..");
const read = (p) => readFileSync(p, "utf8");
const pick = (...paths) => paths.map((p) => resolve(ui, p)).find((p) => existsSync(p)) || "";
const JAVA = pick("../android/src/com/evcity/acv2/MainActivity.java");
const IOS_BRIDGE = pick("../ios/Core/Sources/EVCCore/Bridge.swift");
const IOS_VC = pick("../ios/App/Sources/MainViewController.swift");
const IOS_SHIM = pick("../ios/App/Resources/Bridge/evc-shim.js");

function memStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

test("8 套独立界面皮肤各自拥有 4 套配色（共 32 套），全部浅色在前、深色在后，默认超跑座舱 · 熔岩炭黑", () => {
  assert.equal(LAYOUT_SKINS.length, 8);
  assert.deepEqual(LAYOUT_IDS, ["cockpit", "classic", "nordic", "matrix", "retro", "fresh", "cute", "biz"]);
  assert.equal(DEFAULT_LAYOUT, "cockpit");
  assert.equal(DEFAULT_SKIN, "ck-lava");
  assert.equal(layoutById(DEFAULT_LAYOUT).name, "超跑座舱");
  assert.equal(paletteById(DEFAULT_SKIN).name, "熔岩炭黑");
  assert.equal(ALL_PALETTES.length, 32);
  assert.equal(new Set(ALL_PALETTE_IDS).size, 32, "32 套配色 ID 全局唯一");

  for (const lay of LAYOUT_SKINS) {
    assert.ok(isValidLayout(lay.id), lay.id);
    const pals = palettesForLayout(lay.id);
    assert.equal(pals.length, 4, `${lay.id} 拥有 4 套专属配色`);
    assert.equal(pals, LAYOUT_PALETTES[lay.id]);
    assert.ok(pals.some((p) => p.id === defaultPaletteForLayout(lay.id)), `${lay.id} 默认配色属于本套配色表`);

    /* 严格校验：全部配色方案浅色在前面，深色在后面 */
    let seenDark = false;
    const accents = new Set();
    for (const p of pals) {
      assert.equal(p.layoutId, lay.id);
      assert.ok(isValidPalette(p.id, lay.id), p.id);
      assert.match(p.statusBarBg, /^#[0-9a-fA-F]{6}$/, p.id);
      assert.match(p.preview.accent, /^#[0-9a-fA-F]{6}$/, p.id);
      assert.ok(p.name && p.desc, p.id);
      assert.equal(p.modeLabel, p.scheme === "light" ? "浅色" : "深色");
      if (p.scheme === "dark") seenDark = true;
      else assert.equal(seenDark, false, `${lay.id} 中浅色方案 ${p.id} 必须排在深色方案之前`);
      accents.add(p.preview.accent.toLowerCase());
    }
    assert.deepEqual(pals.map((p) => p.scheme), ["light", "light", "dark", "dark"], `${lay.id} 严格前 2 浅色 + 后 2 深色`);
    assert.equal(accents.size, 4, `${lay.id} 的 4 套配色主强调色互不相同`);
  }

  assert.equal(SKINS.length, 4);
  assert.deepEqual(SKIN_IDS, ["daylight", "emerald", "obsidian", "aurora"]);
  assert.equal(isValidLayout("unknown"), false);
  assert.equal(isValidSkin("unknown"), false);
  assert.equal(isValidPalette("unknown"), false);
  assert.equal(resolveLayout("unknown"), DEFAULT_LAYOUT);
  assert.equal(resolveSkin("unknown"), "obsidian");
  assert.equal(resolvePalette("obsidian", "cockpit"), "ck-lava");
  assert.equal(skinById("emerald").name, "森系绿能");
  assert.equal(paletteById("ck-lava").name, "熔岩炭黑");
  assert.equal(paletteById("ck-crimson").name, "赤焰赛道");
  assert.equal(paletteById("nd-sage").name, "松雾晨光");
  assert.equal(paletteById("mx-paper").name, "电纸墨水");
  assert.equal(paletteById("rt-paper").name, "羊皮暖纸");
  assert.equal(paletteById("rt-olive").name, "复古军绿");
  assert.equal(paletteById("fr-mint").name, "薄荷微风");
  assert.equal(paletteById("fr-forest").name, "萤火森夜");
  assert.equal(paletteById("ct-peach").name, "蜜桃奶昔");
  assert.equal(paletteById("ct-berry").name, "蓝莓软糖");
  assert.equal(paletteById("bz-ivory").name, "政务雅白");
  assert.equal(paletteById("bz-navy").name, "行政深蓝");
});

test("skins.css：全部 32 套视觉令牌与 7 套自定义布局几何覆盖选择器齐全", () => {
  const css = read(resolve(ui, "src/styles/skins.css"));
  for (const id of ALL_PALETTE_IDS) {
    assert.match(css, new RegExp(`\\[data-skin="${id}"\\]`), id);
  }
  for (const lid of ["cockpit", "nordic", "matrix", "retro", "fresh", "cute", "biz"]) {
    assert.match(css, new RegExp(`\\[data-layout="${lid}"\\]`), lid);
  }
  assert.match(css, /\.nordic-seg\b/);
  assert.match(css, /\.matrix-rail\b/);
  assert.match(css, /\.retro-keys\b/);
  assert.match(css, /\.bento-dock\b/);
  for (const token of [
    "--bg:", "--bg-glow:", "--surface:", "--surface-2:", "--surface-3:", "--surface-sheet:",
    "--border:", "--text:", "--text-2:", "--text-3:", "--accent:", "--accent-text:",
    "--accent-grad:", "--on-accent:", "--ok:", "--warn:", "--danger:", "--shadow-card:", "--shadow-hero:",
  ]) {
    assert.equal((css.match(new RegExp(token, "g")) || []).length, 32, token);
  }
});

test("按布局独立记忆配色、首次启动状态、DOM 属性与原生状态栏同步，以及仪表纯函数", () => {
  const store = memStore();
  assert.equal(hasChosenSkin(store), false);
  markSkinPending(store);
  assert.equal(store.getItem(SKIN_INITED_KEY), "0");
  assert.equal(hasChosenSkin(store), false);
  assert.equal(loadSkin(store), "ck-lava");
  assert.equal(loadLayout(store), "cockpit");
  assert.equal(saveSkin(store, "ck-crimson"), "ck-crimson");
  assert.equal(saveLayout(store, "cockpit"), "cockpit");
  assert.equal(hasChosenSkin(store), false, "未点确认前（inited=0）即使预览过也不算已完成首次引导");
  markSkinChosen(store);
  assert.equal(store.getItem(SKIN_INITED_KEY), "1");
  assert.equal(hasChosenSkin(store), true);

  /* 老版本升级兼容：没有 evc-skin-inited 但已存过合法皮肤时视为已选过 */
  const legacyStore = memStore({ [SKIN_STORE_KEY]: "obsidian" });
  assert.equal(hasChosenSkin(legacyStore), true);

  store.setItem(SKIN_STORE_KEY, "bad-skin");
  store.setItem(LAYOUT_STORE_KEY, "bad-layout");
  assert.equal(loadSkin(store), "ck-lava");
  assert.equal(loadLayout(store), "cockpit");

  assert.equal(effectiveTheme("classic", "emerald").tokenSkin, "emerald");
  assert.equal(effectiveTheme("cockpit", "emerald").tokenSkin, "ck-lava");
  assert.equal(effectiveTheme("cockpit", "ck-titanium").tokenSkin, "ck-titanium");
  assert.equal(effectiveTheme("cockpit", "ck-titanium").scheme, "light");
  assert.equal(effectiveTheme("retro", "rt-paper").scheme, "light");
  assert.equal(effectiveTheme("fresh", "fr-mint").scheme, "light");
  assert.equal(effectiveTheme("cute", "ct-peach").scheme, "light");
  assert.equal(effectiveTheme("biz", "bz-navy").scheme, "dark");

  const attrs = {};
  let metaColor = "";
  const barCalls = [];
  const fakeDoc = {
    documentElement: {
      dataset: {},
      style: {},
      setAttribute(k, v) { attrs[k] = v; },
    },
    querySelector(sel) {
      if (sel === 'meta[name="theme-color"]') return { setAttribute(k, v) { if (k === "content") metaColor = v; } };
      return null;
    },
  };
  const fakeApi = { setSystemBar(hex, light) { barCalls.push([hex, light]); } };

  applySkinDom("aurora", fakeDoc, fakeApi);
  assert.equal(attrs["data-layout"], "classic");
  assert.equal(attrs["data-skin"], "aurora");
  assert.equal(fakeDoc.documentElement.style.colorScheme, "dark");
  assert.equal(metaColor, "#07111f");
  assert.deepEqual(barCalls.at(-1), ["#07111f", false]);

  /* 测试每套布局各自记忆配色：超跑默认熔岩炭黑 → 选赤焰赛道 → 切复古风尚默认羊皮暖纸 → 切回超跑恢复赤焰赛道 */
  const mem = memStore();
  syncSkinFromStore(mem, fakeDoc, fakeApi);
  assert.equal(attrs["data-layout"], "cockpit");
  assert.equal(attrs["data-skin"], "ck-lava");
  setActiveSkin("ck-crimson", mem, fakeDoc, fakeApi);
  assert.equal(attrs["data-skin"], "ck-crimson");
  assert.deepEqual(barCalls.at(-1), ["#0f070b", false]);

  setActiveLayout("retro", mem, fakeDoc, fakeApi);
  assert.equal(attrs["data-layout"], "retro");
  assert.equal(attrs["data-skin"], "rt-paper");
  setActiveSkin("rt-cassette", mem, fakeDoc, fakeApi);
  assert.equal(attrs["data-skin"], "rt-cassette");

  setActiveLayout("cockpit", mem, fakeDoc, fakeApi);
  assert.equal(attrs["data-layout"], "cockpit");
  assert.equal(attrs["data-skin"], "ck-crimson", "切回超跑座舱自动恢复之前选过的赤焰赛道");
  assert.equal(loadPaletteMap(mem).retro, "rt-cassette");
  assert.equal(loadPaletteMap(mem).cockpit, "ck-crimson");

  applyThemeDom("matrix", "mx-lab", fakeDoc, fakeApi);
  assert.equal(attrs["data-layout"], "matrix");
  assert.equal(attrs["data-skin"], "mx-lab");
  assert.deepEqual(barCalls.at(-1), ["#eef2f6", true]);

  assert.equal(skinReturn("menu", true, isTabPage), "menu");
  assert.equal(skinReturn("charge", true, isTabPage), "charge");
  assert.equal(skinReturn("link", true, isTabPage), "link");
  assert.equal(skinReturn("menu", false, isTabPage), "scan");

  assert.equal(rssiBars(-48), 4);
  assert.equal(rssiBars(-62), 3);
  assert.equal(rssiBars(-76), 2);
  assert.equal(rssiBars(-91), 1);
  assert.ok(rssiPercent(-45) > rssiPercent(-85));
  assert.equal(powerDialRatio("—", 32), 0);
  assert.ok(powerDialRatio("7.2 kW", 32) > 0.9);
  assert.ok(powerDialRatio("3600 W", 32) > 0.4 && powerDialRatio("3600 W", 32) < 0.6);
  assert.equal(metricBarPercent("230", 260), 88);
  assert.equal(phaseKwText("230", "16"), "3.68 kW");
  assert.equal(phaseKwText("—", "0"), "—");

  syncSkinFromStore(memStore(), fakeDoc, fakeApi);
});

test("多语言：8 套界面皮肤、32 套专属配色与首次引导词条在 13 种语言里都齐全，非中日文不含汉字", () => {
  const CJK = /[一-鿿]/;
  const others = languages.map((l) => l.id).filter((id) => id !== "zh");
  assert.deepEqual(SKIN_LANGS.slice().sort(), others.slice().sort());
  for (const row of SKIN_ROWS) {
    const key = row[0];
    assert.equal(row.length, 13, key);
    SKIN_LANGS.forEach((lang, idx) => {
      const val = row[idx + 1];
      assert.ok(val && val.trim() === val, lang + ": " + key);
      if (lang !== "ja") assert.ok(!CJK.test(val), lang + " 残留中文: " + val);
      assert.equal(skinPacks[lang][key], val);
      assert.equal(translate(lang, key), val);
      assert.ok(m01HasText(lang, key), "M01 缺: " + lang + " " + key);
      assert.equal(m01Translate(lang, key), val);
    });
  }
  for (const lay of LAYOUT_SKINS) {
    for (const lang of others) {
      assert.notEqual(translate(lang, lay.name), lay.name, lang + ": " + lay.name);
      assert.notEqual(translate(lang, lay.tag), lay.tag, lang + ": " + lay.tag);
      assert.notEqual(translate(lang, lay.desc), lay.desc, lang + ": " + lay.desc);
    }
  }
  for (const pal of ALL_PALETTES) {
    for (const lang of others) {
      assert.notEqual(translate(lang, pal.name), pal.name, lang + ": " + pal.name);
      assert.notEqual(translate(lang, pal.desc), pal.desc, lang + ": " + pal.desc);
    }
  }
});

async function flush() {
  for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r));
}
async function run(ms) {
  for (let t = 0; t < ms; t += 50) {
    mock.timers.tick(50);
    await flush();
  }
}
function nodeText(n) {
  if (!n) return "";
  if (typeof n === "string") return n;
  return (n.text || "") + (n.children || []).map(nodeText).join("");
}

test("页面联调（零）：首次启动强制先选皮肤，默认超跑座舱 · 熔岩炭黑，浅色排前深色排后，确认后才扫描蓝牙", async () => {
  const barCalls = [];
  const app = await mountShell({
    firstLaunch: true,
    evc: { setSystemBar: (hex, light) => barCalls.push([hex, light]) },
  });
  await flush();

  /* 1. 首次启动直接停在皮肤选择引导页，不提前启动蓝牙扫描 */
  assert.equal(app.calls.some((c) => c[0] === "scan"), false, "首次引导确认前不启动蓝牙扫描");
  assert.ok(app.text().includes("欢迎使用 · 请选择皮肤"));
  assert.ok(app.text().includes("确认并进入使用"));
  assert.equal(app.buttons((b) => nodeText(b).trim() === "返回").length, 0, "首次引导页隐藏返回按钮，不可跳过");
  assert.equal(window.evcTryBack(), false, "引导页按系统返回返回 false 交给系统退出，不绕过选肤");

  /* 2. 默认预选「超跑座舱 · 熔岩炭黑」，且界面上 4 个配色芯片严格浅色在前、深色在后 */
  const activeLayouts = app.byClass("layout-card").filter((n) => (n.props.class || "").includes("on"));
  assert.equal(activeLayouts.length, 1);
  assert.ok(nodeText(activeLayouts[0]).includes("超跑座舱"));
  const chips = app.byClass("palette-chip");
  assert.equal(chips.length, 4);
  assert.ok(nodeText(chips[0]).includes("钛银氮蓝") && nodeText(chips[0]).includes("浅色"));
  assert.ok(nodeText(chips[1]).includes("翡翠竞速") && nodeText(chips[1]).includes("浅色"));
  assert.ok(nodeText(chips[2]).includes("熔岩炭黑") && nodeText(chips[2]).includes("深色"));
  assert.ok(nodeText(chips[3]).includes("赤焰赛道") && nodeText(chips[3]).includes("深色"));
  assert.ok((chips[2].props.class || "").includes("on"), "默认选中熔岩炭黑");
  assert.deepEqual(barCalls.at(-1), ["#080a10", false]);

  /* 3. 首次引导页支持切换语言，切完仍回到选肤引导页 */
  app.click("中文");
  await flush();
  assert.equal(window.evcTryBack(), true, "语言页按系统返回回到首次选肤页");
  await flush();
  assert.ok(app.text().includes("确认并进入使用"));
  app.click("中文");
  await flush();
  app.click("English");
  await flush();
  assert.ok(app.text().includes("Confirm & Get Started"));
  app.click("English");
  await flush();
  app.click("中文");
  await flush();

  /* 4. 预览点选其他皮肤但未点「确认并进入使用」时，仍属于未完成首次确认 */
  app.click("复古风尚");
  await flush();
  assert.equal(app.store.get(SKIN_INITED_KEY), "0");
  app.click("超跑座舱");
  await flush();
  app.click("熔岩炭黑");
  await flush();

  /* 5. 点击「确认并进入使用」：记录 evc-skin-inited=1，进入超跑座舱扫描页并立即启动蓝牙扫描 */
  app.click("确认并进入使用");
  await flush();
  assert.equal(app.store.get(SKIN_INITED_KEY), "1");
  assert.equal(app.store.get(LAYOUT_STORE_KEY), "cockpit");
  assert.equal(app.store.get(SKIN_STORE_KEY), "ck-lava");
  assert.equal(app.byClass("ck-radar").length, 1, "确认后进入超跑座舱扫描页");
  assert.equal(app.calls.some((c) => c[0] === "scan"), true, "确认后立即开始扫描充电桩");

  const savedStore = Object.fromEntries(app.store);
  app.close();

  /* 6. 第二次启动（携带上次落盘的 localStorage）：不再弹出选肤页，直接进入扫描页 */
  const app2 = await mountShell({ firstLaunch: true, store: savedStore });
  await flush();
  assert.equal(app2.byClass("skin-confirm-btn").length, 0);
  assert.equal(app2.byClass("ck-radar").length, 1, "二次启动直接进入已选的超跑座舱扫描页");
  assert.equal(app2.calls.some((c) => c[0] === "scan"), true);
  app2.close();
  syncSkinFromStore(memStore());
});

test("页面联调（一）：经典皮肤下切换 4 种配色 → AC06 与 M01 跨模块继承，返回不断开蓝牙", async () => {
  const AC = "AA:00:00:00:08:01";
  const M1 = "AA:00:00:00:08:02";
  const piles = {
    [AC]: {
      reply(cmd) {
        const part = cmd.split("\t");
        if (part[0] === "STATUS") return ["STAT A NONE 00:00:00 0 0 0 0 0 0 0 0 V3.05.00"];
        if (part[0] === "AUTH") return ["ACK AUTH OK"];
        return [];
      },
    },
    [M1]: createPile(APP_VERSION, { caps: "FF" }),
  };
  const barCalls = [];
  const docAttrs = {};
  let app = null;
  let linked = "";
  let seq = 0;
  const deliver = (addr, lines) => {
    const mySeq = seq;
    lines.forEach((line, i) => setTimeout(() => {
      if (mySeq !== seq || linked !== addr) return;
      const kind = typeFromStatus(line);
      if (kind && !piles[addr].kindSent) {
        piles[addr].kindSent = true;
        app.vm.handle({ t: "kind", s: kind });
      }
      app.vm.handle({ t: "line", s: line });
    }, 30 + 20 * i));
  };
  app = await mountShell({
    pins: { [AC]: "123456", [M1]: "123456" },
    evc: { setSystemBar: (hex, light) => barCalls.push([hex, light]) },
    onSend: (cmd) => { if (linked) deliver(linked, piles[linked].reply(cmd)); },
    onConnect: (addr) => {
      seq++;
      const mySeq = seq;
      setTimeout(() => {
        if (mySeq !== seq) return;
        linked = addr;
        piles[addr].kindSent = false;
        app.vm.handle({ t: "page", s: "charge" });
        deliver(addr, piles[addr].reply("STATUS"));
      }, 60);
    },
    onDisconnect: () => {
      seq++;
      linked = "";
      setTimeout(() => {
        app.vm.handle({ t: "page", s: "scan" });
        app.vm.handle({ t: "note", s: "蓝牙已断开" });
      }, 20);
    },
  });
  globalThis.document.documentElement.setAttribute = (k, v) => { docAttrs[k] = v; };
  app.vm.handle({ t: "devs", list: [{ name: "EVC_AC0001", addr: AC, rssi: -46 }, { name: "EVCM_M00001", addr: M1, rssi: -52 }] });
  await flush();

  assert.equal(app.byClass("skin-btn").length, 1);
  app.click((n) => (n.props.class || "") === "skin-btn");
  await flush();
  assert.equal(app.byClass("layout-card").length, 8);
  assert.equal(app.byClass("palette-chip").length, 4);
  app.click("晴空极简");
  await flush();
  assert.equal(app.store.get("evc-skin"), "daylight");
  assert.equal(docAttrs["data-skin"], "daylight");
  assert.deepEqual(barCalls.at(-1), ["#f2f6fc", true]);
  assert.equal(window.evcTryBack(), true);
  await flush();

  app.click("AC Charger AC0001");
  await run(2500);
  app.click("设置");
  await run(200);
  assert.ok(app.text().includes("界面皮肤") && app.text().includes("晴空极简"));
  app.click("界面皮肤");
  await flush();
  app.click("极夜电光");
  await flush();
  assert.equal(app.store.get("evc-skin"), "aurora");
  assert.deepEqual(barCalls.at(-1), ["#07111f", false]);
  assert.equal(window.evcTryBack(), true);
  await run(200);
  assert.equal(linked, AC, "从皮肤页返回设置不断开蓝牙");
  assert.ok(app.text().includes("极夜电光"));

  app.click("断开蓝牙");
  await run(200);
  app.click("EVCM_M00001");
  await run(6000);
  assert.ok(app.text().includes("10 路充电桩"));
  app.click("设置");
  await run(200);
  assert.ok(app.text().includes("界面皮肤") && app.text().includes("极夜电光"));
  app.click("界面皮肤");
  await flush();
  app.click("森系绿能");
  await flush();
  assert.equal(app.store.get("evc-skin"), "emerald");
  assert.deepEqual(barCalls.at(-1), ["#eef6f1", true]);
  assert.equal(window.evcTryBack(), true);
  await run(200);
  assert.equal(linked, M1, "M01 从皮肤页返回设置不断开蓝牙");
  assert.ok(app.text().includes("森系绿能"));
  app.close();
  syncSkinFromStore(memStore());
});

test("页面联调（二）：超跑座舱 / 极简触控 / 极客矩阵及各自专属 4 种配套颜色与颜色记忆", async () => {
  const AC = "AA:00:00:00:09:01";
  const M1 = "AA:00:00:00:09:02";
  const piles = {
    [AC]: {
      reply(cmd) {
        const part = cmd.split("\t");
        if (part[0] === "STATUS") return ["STAT C NONE 00:18:42 231 15.8 7.30 2.24 230 15.6 232 15.7 V3.05.00"];
        if (part[0] === "AUTH") return ["ACK AUTH OK"];
        return [];
      },
    },
    [M1]: createPile(APP_VERSION, { caps: "FF" }),
  };
  const docAttrs = {};
  const barCalls = [];
  let app = null;
  let linked = "";
  let seq = 0;
  const deliver = (addr, lines) => {
    const mySeq = seq;
    lines.forEach((line, i) => setTimeout(() => {
      if (mySeq !== seq || linked !== addr) return;
      const kind = typeFromStatus(line);
      if (kind && !piles[addr].kindSent) {
        piles[addr].kindSent = true;
        app.vm.handle({ t: "kind", s: kind });
      }
      app.vm.handle({ t: "line", s: line });
    }, 30 + 20 * i));
  };
  app = await mountShell({
    pins: { [AC]: "123456", [M1]: "123456" },
    evc: { setSystemBar: (hex, light) => barCalls.push([hex, light]) },
    onSend: (cmd) => { if (linked) deliver(linked, piles[linked].reply(cmd)); },
    onConnect: (addr) => {
      seq++;
      const mySeq = seq;
      setTimeout(() => {
        if (mySeq !== seq) return;
        linked = addr;
        piles[addr].kindSent = false;
        app.vm.handle({ t: "page", s: "charge" });
        deliver(addr, piles[addr].reply("STATUS"));
      }, 60);
    },
    onDisconnect: () => {
      seq++;
      linked = "";
      setTimeout(() => {
        app.vm.handle({ t: "page", s: "scan" });
      }, 20);
    },
  });
  globalThis.document.documentElement.setAttribute = (k, v) => { docAttrs[k] = v; };
  app.vm.handle({ t: "devs", list: [{ name: "EVC_AC0009", addr: AC, rssi: -48 }, { name: "EVCM_M00009", addr: M1, rssi: -60 }] });
  await flush();

  /* ---- 1. 超跑座舱（cockpit）及专属 4 色切换 ---- */
  app.click((n) => (n.props.class || "") === "skin-btn");
  await flush();
  app.click("超跑座舱");
  await flush();
  assert.equal(docAttrs["data-layout"], "cockpit");
  assert.equal(docAttrs["data-skin"], "ck-lava");
  assert.ok(app.text().includes("钛银氮蓝") && app.text().includes("翡翠竞速") && app.text().includes("熔岩炭黑") && app.text().includes("赤焰赛道"));

  app.click("钛银氮蓝");
  await flush();
  assert.equal(docAttrs["data-skin"], "ck-titanium");
  assert.deepEqual(barCalls.at(-1), ["#edf2f8", true]);
  app.click("赤焰赛道");
  await flush();
  assert.equal(docAttrs["data-skin"], "ck-crimson");
  assert.deepEqual(barCalls.at(-1), ["#0f070b", false]);
  assert.equal(window.evcTryBack(), true);
  await flush();
  assert.equal(app.byClass("ck-radar").length, 1, "扫描页渲染超跑雷达盘");
  assert.equal(app.byClass("ck-pod").length, 2, "扫描页渲染双列座舱设备卡");

  app.click("AC Charger AC0009");
  await run(2500);
  assert.equal(app.byClass("ck-dial-svg").length, 1, "AC06 充电页渲染 220px 动态圆环能量盘");
  assert.equal(app.byClass("tabbar").length, 1, "超跑座舱保留悬浮胶囊底栏");

  app.click("设置");
  await run(200);
  assert.ok(app.text().includes("超跑座舱 · 赤焰赛道"));
  const allTiles = app.byClass("ck-tile").length;
  assert.ok(allTiles >= 10);
  app.click((n) => (n.props.class || "").includes("ck-cat-pill") && nodeText(n).trim() === "网络与平台");
  await flush();
  assert.ok(app.byClass("ck-tile").length > 0 && app.byClass("ck-tile").length < allTiles);
  app.click("全部");
  await flush();
  assert.equal(app.byClass("ck-tile").length, allTiles);

  /* ---- 2. 极简触控（nordic）及专属 4 色切换 ---- */
  app.click("界面皮肤");
  await flush();
  app.click("极简触控");
  await flush();
  assert.equal(docAttrs["data-layout"], "nordic");
  assert.equal(docAttrs["data-skin"], "nd-linen");
  assert.ok(app.text().includes("暖石亚麻") && app.text().includes("松雾晨光") && app.text().includes("极夜冰湖") && app.text().includes("暖咖夜读"));
  app.click("极夜冰湖");
  await flush();
  assert.equal(docAttrs["data-skin"], "nd-slate");
  assert.deepEqual(barCalls.at(-1), ["#111621", false]);
  assert.equal(window.evcTryBack(), true);
  await flush();

  assert.equal(app.byClass("nordic-seg").length, 1);
  assert.equal(app.byClass("tabbar").length, 0);
  assert.equal(app.byClass("nd-acc-card").length, 5);
  app.click("全部展开");
  await flush();
  assert.ok(app.text().includes("极简触控 · 极夜冰湖"));

  app.click((n) => (n.props.class || "").includes("nordic-seg-btn") && nodeText(n).includes("充电"));
  await flush();
  assert.equal(app.byClass("nd-poster").length, 1);
  assert.equal(app.byClass("nd-fold-body").length, 0);
  app.click("三相电参数");
  await flush();
  assert.equal(app.byClass("nd-fold-body").length, 1);

  /* ---- 3. 极客矩阵（matrix）及专属 4 色切换（含浅色电纸墨水） ---- */
  app.click((n) => (n.props.class || "") === "skin-btn");
  await flush();
  app.click("极客矩阵");
  await flush();
  assert.equal(docAttrs["data-layout"], "matrix");
  assert.equal(docAttrs["data-skin"], "mx-phosphor");
  assert.ok(app.text().includes("白昼工控") && app.text().includes("电纸墨水") && app.text().includes("荧光矩阵") && app.text().includes("琥珀终端"));
  app.click("电纸墨水");
  await flush();
  assert.equal(docAttrs["data-skin"], "mx-paper");
  assert.deepEqual(barCalls.at(-1), ["#eff3f1", true]);

  app.click("超跑座舱");
  await flush();
  assert.equal(docAttrs["data-skin"], "ck-crimson", "切回超跑座舱仍记住上次选中的赤焰赛道");
  app.click("极客矩阵");
  await flush();
  assert.equal(docAttrs["data-skin"], "mx-paper", "切回极客矩阵仍记住上次选中的电纸墨水");
  app.click("琥珀终端");
  await flush();
  assert.equal(window.evcTryBack(), true);
  await flush();

  assert.equal(app.byClass("matrix-rail").length, 1);
  assert.equal(app.byClass("tabbar").length, 0);
  assert.ok(app.text().includes("快捷调参") && app.byClass("mx-chip").length === 4);

  app.click((n) => (n.props.class || "").includes("matrix-rail-btn") && nodeText(n).includes("设置"));
  await flush();
  assert.ok(app.text().includes("极客矩阵 · 琥珀终端"));
  const searchBox = app.byClass("mx-search")[0];
  searchBox.value = "时区";
  (searchBox.listeners.input || []).forEach((fn) => fn({ target: searchBox }));
  await flush();
  assert.equal(app.byClass("mx-param-row").length, 1);

  app.click("断开蓝牙");
  await run(200);
  assert.equal(app.byClass("mx-dev-row").length, 2);
  app.click("EVCM_M00009");
  await run(6000);
  assert.equal(app.byClass("matrix-rail").length, 1);
  assert.equal(app.byClass("m01-mx-fpill").length, 4);

  app.close();
  syncSkinFromStore(memStore());
});

test("页面联调（三）：复古风尚 / 小清新 / 萌趣可爱 / 商务稳重 4 套风格与各自专属 4 色交互", async () => {
  const AC = "AA:00:00:00:10:01";
  const M1 = "AA:00:00:00:10:02";
  const piles = {
    [AC]: {
      reply(cmd) {
        const part = cmd.split("\t");
        if (part[0] === "STATUS") return ["STAT C NONE 00:12:08 229 14.2 6.80 1.45 230 14.0 231 14.1 V3.05.00"];
        if (part[0] === "AUTH") return ["ACK AUTH OK"];
        return [];
      },
    },
    [M1]: createPile(APP_VERSION, { caps: "FF" }),
  };
  const docAttrs = {};
  const barCalls = [];
  let app = null;
  let linked = "";
  let seq = 0;
  const deliver = (addr, lines) => {
    const mySeq = seq;
    lines.forEach((line, i) => setTimeout(() => {
      if (mySeq !== seq || linked !== addr) return;
      const kind = typeFromStatus(line);
      if (kind && !piles[addr].kindSent) {
        piles[addr].kindSent = true;
        app.vm.handle({ t: "kind", s: kind });
      }
      app.vm.handle({ t: "line", s: line });
    }, 30 + 20 * i));
  };
  app = await mountShell({
    pins: { [AC]: "123456", [M1]: "123456" },
    evc: { setSystemBar: (hex, light) => barCalls.push([hex, light]) },
    onSend: (cmd) => { if (linked) deliver(linked, piles[linked].reply(cmd)); },
    onConnect: (addr) => {
      seq++;
      const mySeq = seq;
      setTimeout(() => {
        if (mySeq !== seq) return;
        linked = addr;
        piles[addr].kindSent = false;
        app.vm.handle({ t: "page", s: "charge" });
        deliver(addr, piles[addr].reply("STATUS"));
      }, 60);
    },
    onDisconnect: () => {
      seq++;
      linked = "";
      setTimeout(() => { app.vm.handle({ t: "page", s: "scan" }); }, 20);
    },
  });
  globalThis.document.documentElement.setAttribute = (k, v) => { docAttrs[k] = v; };
  app.vm.handle({ t: "devs", list: [{ name: "EVC_AC0010", addr: AC, rssi: -47 }, { name: "EVCM_M00010", addr: M1, rssi: -56 }] });
  await flush();

  /* 1. 复古风尚（retro）+ 羊皮暖纸（默认浅色）& 复古军绿（深色）：带灯机械琴键 + 双线表尺视窗 + 黄铜编号铭牌 */
  app.click((n) => (n.props.class || "") === "skin-btn");
  await flush();
  app.click("复古风尚");
  await flush();
  assert.equal(docAttrs["data-layout"], "retro");
  assert.equal(docAttrs["data-skin"], "rt-paper");
  assert.deepEqual(barCalls.at(-1), ["#f2eadc", true]);
  app.click("复古军绿");
  await flush();
  assert.equal(docAttrs["data-skin"], "rt-olive");
  assert.deepEqual(barCalls.at(-1), ["#171b16", false]);
  assert.equal(window.evcTryBack(), true);
  await flush();
  assert.equal(app.byClass("rt-scan-panel").length, 1, "复古电台扫描状态框");
  assert.equal(app.byClass("rt-plate").length, 2, "复古编号铭牌设备卡");

  app.click("AC Charger AC0010");
  await run(2500);
  assert.equal(app.byClass("retro-keys").length, 1, "顶部带 LED 机械琴键栏");
  assert.equal(app.byClass("tabbar").length, 0, "复古风尚移除底栏");
  assert.equal(app.byClass("rt-lcd-screen").length, 1, "复古双线表尺视窗");

  app.click((n) => (n.props.class || "").includes("retro-key") && nodeText(n).includes("设置"));
  await flush();
  assert.ok(app.byClass("rt-menu-key").length >= 10, "复古黄铜编号铭牌设置项");

  /* 2. 小清新（fresh）+ 薄荷微风（浅色）：晨露水滴呼吸能量环 + 三视窗微风舞台 + 居中晨露悬浮坞 */
  app.click("界面皮肤");
  await flush();
  app.click("小清新");
  await flush();
  assert.equal(docAttrs["data-layout"], "fresh");
  assert.equal(docAttrs["data-skin"], "fr-mint");
  assert.deepEqual(barCalls.at(-1), ["#effaf5", true]);
  assert.equal(window.evcTryBack(), true);
  await flush();
  assert.equal(app.byClass("ck-cat-pill").length, 5, "小清新 5 组微风胶囊分类标签");
  assert.ok(app.byClass("pr-pane-item").length > 0, "小清新微风胶囊设置项");

  app.click((n) => n.props.role === "tab" && nodeText(n).includes("立即充电"));
  await flush();
  assert.equal(app.byClass("pr-orb-shell").length, 1, "晨露水滴呼吸能量环视窗");
  assert.equal(app.byClass("tabbar").length, 1, "小清新居中晨露悬浮底坞");
  app.click("三相电参数");
  await flush();
  assert.equal(app.byClass("pr-pillar").length, 3, "切换到清新叶脉三相参数视窗");

  /* 3. 萌趣可爱（cute）+ 蜜桃奶昔（浅色）& 芋泥星云（深色）：云朵软糖立体卡 + 右侧糖果气泡坞 */
  app.click((n) => (n.props.class || "") === "skin-btn");
  await flush();
  app.click("萌趣可爱");
  await flush();
  assert.equal(docAttrs["data-layout"], "cute");
  assert.equal(docAttrs["data-skin"], "ct-peach");
  assert.deepEqual(barCalls.at(-1), ["#fff4f7", true]);
  app.click("芋泥星云");
  await flush();
  assert.equal(docAttrs["data-skin"], "ct-taro");
  assert.deepEqual(barCalls.at(-1), ["#1a1326", false]);
  assert.equal(window.evcTryBack(), true);
  await flush();
  assert.equal(app.byClass("bento-dock").length, 1, "右侧糖果气泡悬浮导航坞");
  assert.equal(app.byClass("tabbar").length, 0);
  assert.equal(app.byClass("bt-main-tile").length, 1, "萌趣云朵软糖主卡");

  /* 4. 商务稳重（biz）+ 政务雅白（默认浅色）& 行政深蓝（深色）：行政细金线 KPI 矩阵 + 左右双栏行政目录工作台 */
  app.click((n) => (n.props.class || "").includes("bento-dock-btn") && nodeText(n).includes("皮肤"));
  await flush();
  app.click("商务稳重");
  await flush();
  assert.equal(docAttrs["data-layout"], "biz");
  assert.equal(docAttrs["data-skin"], "bz-navy");
  assert.deepEqual(barCalls.at(-1), ["#0b1324", false]);
  app.click("政务雅白");
  await flush();
  assert.equal(docAttrs["data-skin"], "bz-ivory");
  assert.deepEqual(barCalls.at(-1), ["#f3f5f8", true]);
  assert.equal(window.evcTryBack(), true);
  await flush();
  assert.equal(app.byClass("bz-hero-card").length, 1, "商务稳重行政总览顶卡");
  assert.equal(app.byClass("bz-kpi-grid").length, 1, "商务稳重 KPI 四格矩阵");

  app.click("设置");
  await flush();
  assert.equal(app.byClass("bz-dir-tab").length, 5, "商务稳重左侧 5 组行政目录导航");
  app.click((n) => (n.props.class || "").includes("bz-dir-tab") && nodeText(n).includes("关于"));
  await flush();
  assert.ok(app.text().includes("商务稳重 · 政务雅白"));

  /* 5. M01 十路桩验证商务稳重列表工位矩阵与小清新顶部焦点速控窗 */
  app.click("断开蓝牙");
  await run(200);
  assert.equal(app.byClass("bz-dev-row").length, 2, "扫描页商务稳重设备行");
  app.click("EVCM_M00010");
  await run(6000);
  assert.equal(app.byClass("p-biz").length, 10, "M01 商务稳重 10 路行政列表");

  app.click((n) => (n.props.class || "") === "skin-btn");
  await flush();
  app.click("小清新");
  await flush();
  assert.equal(docAttrs["data-skin"], "fr-mint", "切回小清新自动恢复上次选过的薄荷微风");
  assert.equal(window.evcTryBack(), true);
  await flush();
  assert.equal(app.byClass("m01-pr-orb").length, 10, "M01 小清新 10 路晨露球矩阵");
  assert.equal(app.byClass("m01-pr-inspector").length, 1, "M01 小清新顶部焦点端口速控窗");

  app.close();
  syncSkinFromStore(memStore());
});

test("原生状态栏桥：Android、iOS 与 evc-shim.js 三端一致", { skip: !IOS_BRIDGE || !IOS_SHIM }, () => {
  if (JAVA) {
    assert.match(read(JAVA), /@JavascriptInterface\s+public void setSystemBar\(final String hex, final boolean lightBar\)/);
    assert.match(read(JAVA), /APPEARANCE_LIGHT_STATUS_BARS/);
  }
  assert.match(read(IOS_BRIDGE), /case setSystemBar\(rgb: Int, lightBar: Bool\)/);
  assert.match(read(IOS_BRIDGE), /case "setSystemBar":/);
  assert.match(read(IOS_VC), /case \.setSystemBar\(let rgb, let lightBar\):/);
  assert.match(read(IOS_VC), /setNeedsStatusBarAppearanceUpdate\(\)/);

  const posted = [];
  const win = {
    __evcInit: { locale: "zh-CN", gate: {}, mock: false, nativeFilePicker: false },
    webkit: { messageHandlers: { evc: { postMessage: (msg) => posted.push(msg) } } },
  };
  const doc = { readyState: "complete", addEventListener() {}, querySelector: () => null };
  new Function("window", "document", read(IOS_SHIM))(win, doc);
  assert.equal(typeof win.EVC.setSystemBar, "function");
  win.EVC.setSystemBar("#f2f6fc", true);
  win.EVC.setSystemBar("#090b10", 0);
  assert.deepEqual(posted, [
    { m: "setSystemBar", a: ["#f2f6fc", true] },
    { m: "setSystemBar", a: ["#090b10", false] },
  ]);
});
