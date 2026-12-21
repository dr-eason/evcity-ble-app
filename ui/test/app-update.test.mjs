/* App 的更新检查：现在只有界面热更新（t481u 去掉了「查安装包 → 下载安装 / 前往 App Store」那一整条）。
 * 这里测：不再查、不再下、不再装 APK（页面不调 updCheck / updDownload / updCancel / updInstall，不挂
 * window.__evcUpd，原生和清单里的安装包更新也删了）；状态机（启动自动查、点版本号手动查都直接查热更新，
 * 自动不出声、手动给提示）；12 种语言；扫描页底部的版本号和出品方；发布脚本的约定。
 *
 *     node --test APP/ui/test/app-update.test.mjs
 *
 * 没有手机：规则用 app-update.js 直接测；页面用 helpers/mount-shell.mjs 挂起来，window.EVC 是假的；
 * Android / iOS 原生只核对源码里的约定。公开仓（没有 Android）里找不到的文件那几条跳过。 */
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as appUpdate from "../src/app-update.js";
import { AUTO_DELAY_MS, UPDATE_TEXTS, createUpdater, updNew, updStep, updView } from "../src/app-update.js";
import { H5_APPLY_WATCHDOG_MS } from "../src/app-update.js";
import { H5_CHECK_WATCHDOG_MS } from "../src/h5-update.js";
import { updatePacks } from "../src/packs-update.js";
import { mountShell } from "./helpers/mount-shell.mjs";

mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });

const here = dirname(fileURLToPath(import.meta.url));
const ui = resolve(here, "..");
const read = (path) => readFileSync(path, "utf8");
/* OTA 文件站原来写死的 IP；现在只认域名 ftp.evcity.cc，下面核对它不再出现。 */
const OLD_IP = "8.210.219.113";
const pick = (...paths) => paths.map((p) => resolve(ui, p)).find((p) => existsSync(p)) || "";
const IOS = pick("../ios");
const ANDROID = pick("../android/src/com/evcity/acv2/MainActivity.java") ? resolve(ui, "../android") : "";
const UPLOAD = pick("../../tools/release/upload_release.sh");
/* 以前安装包更新用的四个桥方法：页面一个都不再调。 */
const UPD_METHODS = ["updCheck", "updDownload", "updCancel", "updInstall"];
/* 服务器「Android APP/」里有比装着的更新的安装包（以前会弹「发现新版本」）：现在不理。 */
const APK_NEW = { ok: true, latest: "3.06", current: "3.05", hasNew: true, file: "EVCITY-AC_V3.06.apk" };
/* 去掉注释：注释里讲历史可以提到这些名字，代码里不行。 */
const code = (text) => text.replace(/\/\*[^]*?\*\//g, "").replace(/<!--[^]*?-->/g, "").replace(/^\s*\/\/.*$/gm, "");

function drive(events, start) {
  let state = start || updNew();
  const effects = [];
  const toasts = [];
  for (const ev of events) {
    const out = updStep(state, ev);
    state = out.state;
    effects.push(...out.effects.map((e) => e.t + (e.file ? ":" + e.file : "")));
    if (out.toast) toasts.push(out.toast);
  }
  return { state, effects, toasts };
}

/* ---- 安装包更新已经去掉（t481u） ---- */

test("app-update.js：安装包那一套（文件名、目录列表、版本比较、updCheck 的结果、安装包弹窗）不再导出", () => {
  for (const name of ["APK_NAME_RE", "CHECK_WATCHDOG_MS", "apkVersion", "compareVersions", "versionCore", "parseListing",
    "latestApk", "normalizeCheck", "updPlatform", "updErrorText"]) {
    assert.equal(appUpdate[name], undefined, name);
  }
  /* 状态里也没有安装包那几个字段。 */
  const fresh = updNew();
  for (const key of ["platform", "latest", "current", "file", "dismissed", "apkDeclined", "hint", "manual"]) assert.ok(!(key in fresh), key);
  assert.equal(fresh.phase, "idle");
});

test("界面源码：哪儿都不再调 updCheck / updDownload / updCancel / updInstall，不挂 window.__evcUpd，没有下载安装包、前往 App Store 的句子", () => {
  const files = [];
  const walk = (dir) => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const p = resolve(dir, ent.name);
      if (ent.isDirectory()) walk(p);
      else if (/\.(js|vue|mjs)$/.test(ent.name)) files.push(p);
    }
  };
  walk(resolve(ui, "src"));
  assert.ok(files.length > 20);
  for (const file of files) {
    const body = code(read(file));
    for (const name of UPD_METHODS) assert.ok(!new RegExp("\\b" + name + "\\b").test(body), file + " 还在用 " + name);
    assert.ok(!body.includes("__evcUpd"), file + " 还在挂 __evcUpd");
  }
  const upd = code(read(resolve(ui, "src/app-update.js")) + read(resolve(ui, "src/UpdateDialog.vue")));
  assert.doesNotMatch(upd, /\.apk|EVCITY-AC_V\(|App Store|下载安装|安装未知应用|安装程序/);
  /* 热更新的桥照旧。 */
  for (const name of ["h5Check", "h5Download", "h5Cancel", "h5Apply"]) assert.ok(upd.includes("evc." + name + "("), name);
});

/* ---- 接到 window.EVC 上 ---- */

function fakeTimers() {
  const list = [];
  return {
    set: (fn, ms) => { const id = { fn, ms, live: true }; list.push(id); return id; },
    clear: (id) => { if (id) id.live = false; },
    fire: (ms) => list.filter((t) => t.live && t.ms === ms).forEach((t) => { t.live = false; t.fn(); }),
    live: () => list.filter((t) => t.live).length,
  };
}

/* ---- 语言 ---- */

test("i18n：检查更新的轻提示和热更新窗口共用的句子 12 种语言都有；安装包更新的句子已经去掉", async () => {
  const { languages, translate } = await import("../src/i18n.js");
  const others = languages.filter((item) => !/^zh/.test(item.id));
  assert.ok(others.length >= 12);
  assert.equal(new Set(UPDATE_TEXTS).size, UPDATE_TEXTS.length);
  for (const item of others) {
    assert.ok(updatePacks[item.id], item.id + " 没有包");
    assert.deepEqual(Object.keys(updatePacks[item.id]).sort(), UPDATE_TEXTS.slice().sort(), item.id);
    for (const key of UPDATE_TEXTS) {
      const text = translate(item.id, key);
      assert.ok(text && text !== key, item.id + " 没有翻译：" + key);
      for (const v of key.match(/\{[a-z]\}/g) || []) assert.ok(text.includes(v), item.id + " 丢了变量 " + v + "：" + key);
    }
  }
  for (const key of ["软件更新", "发现新版本 {v}（当前 {c}），是否下载并安装？", "下载安装", "下载完成，正在打开安装程序",
    "请在设置里允许本应用安装未知应用，返回后会自动继续安装。", "安装", "有软件更新，请前往 App Store 更新"]) {
    assert.ok(!UPDATE_TEXTS.includes(key), key);
    for (const item of others) assert.equal(updatePacks[item.id][key], undefined, item.id + " " + key);
  }
  /* 状态机和弹窗用到的每一句都登记了 */
  const src = read(resolve(ui, "src/app-update.js"));
  const body = src.slice(0, src.indexOf("export const UPDATE_TEXTS"));
  let seen = 0;
  for (const m of body.matchAll(/(?:label|text|toast): "([^"]+)"|\? "([^"]+)"|return "([^"]*[一-鿿][^"]*)"/g)) {
    const key = m[1] || m[2] || m[3];
    if (/[一-鿿]/.test(key)) { seen++; assert.ok(UPDATE_TEXTS.includes(key), "没登记：" + key); }
  }
  assert.ok(seen >= 4);
});

/* ---- 页面 ---- */

async function flush() {
  for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r));
}

test("扫描页：scan-dock 里隐私协议下面是 App 版本（能点）和不显眼的 Power by 一行", async () => {
  const vue = read(resolve(ui, "src/App.vue"));
  const scan = vue.slice(vue.indexOf(`<section v-if="page === 'scan'"`), vue.indexOf(`<section v-else-if="page === 'charge'"`));
  assert.match(scan, /<button class="privacy-link"[^>]*>[^<]*<\/button>\s*(?:<!--[^]*?-->\s*)?<p class="appver scan-ver" role="button" tabindex="0"[^>]*@click="checkAppUpdate"[^>]*>\{\{ t\('App 版本'\) \}\} <bdi dir="ltr">\{\{ appVersionShort \}\}<\/bdi> <bdi dir="ltr">·<\/bdi> \{\{ t\('热更新'\) \}\} <bdi dir="ltr">\{\{ h5RevTextFooter \}\}<\/bdi><\/p>\s*<p class="powerby"[^>]*>Power by EVCITY &amp;&amp; GCSS<\/p>\s*<\/div>\s*<\/section>/);
  /* 设备列表在 dock 外面：dock 不滚、不 fixed，列表自己滚 */
  assert.ok(scan.indexOf('class="scan-list"') < scan.indexOf('class="scan-dock"'));
  assert.match(vue, /\.scan-dock \{ flex: none;[^}]*\}/);
  assert.match(vue, /\.scan-list \{ flex: 1 1 auto; min-height: 0; overflow-y: auto;/);
  const css = /\.powerby \{([^}]*)\}/.exec(vue);
  assert.ok(css, ".powerby 样式");
  assert.match(css[1], /color: #5f6368/);
  assert.match(css[1], /font-size: 10px/);
  assert.doesNotMatch(css[1], /position\s*:\s*(fixed|absolute|sticky)/);
  /* 出品方不翻译：不过 t() */
  assert.doesNotMatch(vue, /t\('Power by/);
  /* 弹窗在最外层，M01 的页面上也在；M01 自己不用另加 */
  assert.match(vue, /<\/main>\s*(?:<!--[^]*?-->\s*)?<UpdateDialog ref="updRef" :t="t" \/>\s*<\/template>/);

  const app = await mountShell({});
  await flush();
  const ver = app.byClass("scan-ver");
  assert.equal(ver.length, 1);
  assert.match(app.text(), /App 版本 V\d|App 版本 —/);
  const by = app.byClass("powerby");
  assert.equal(by.length, 1);
  assert.match(app.text(), /Power by EVCITY && GCSS/);
  const dock = app.byClass("scan-dock")[0];
  assert.deepEqual(dock.children.filter((n) => n.tag === "button" || n.tag === "p").map((n) => n.tag), ["button", "button", "button", "p", "p"]);
  assert.equal(typeof ver[0].props.onClick, "function");
  /* 假的手机那一层没有 h5Check：点了、等了都没事 */
  ver[0].props.onClick({});
  mock.timers.tick(AUTO_DELAY_MS + 100);
  await flush();
  assert.equal(app.byClass("upd-mask").length, 0);
  assert.equal(app.byClass("upd-toast").length, 0);
  app.close();
});

/* ---- 原生和发布脚本的约定 ---- */

test("Android：安装包更新的原生代码、权限、provider 都删了；热更新和云端固件照旧", { skip: !ANDROID && "没有 Android 源码" }, () => {
  const main = read(resolve(ANDROID, "src/com/evcity/acv2/MainActivity.java"));
  for (const name of UPD_METHODS) assert.ok(!new RegExp("public void " + name + "\\(").test(main), name);
  assert.doesNotMatch(code(main), /AppUpdater|UpdateFileProvider|__evcUpd|updater\(\)/);
  assert.equal(existsSync(resolve(ANDROID, "src/com/evcity/acv2/AppUpdater.java")), false, "AppUpdater.java 删了");
  assert.equal(existsSync(resolve(ANDROID, "src/com/evcity/acv2/UpdateFileProvider.java")), false, "UpdateFileProvider.java 删了");
  /* 热更新的桥还在。 */
  for (const name of ["h5Check()", "h5Download(String file)", "h5Cancel()", "h5Apply()"]) {
    assert.ok(main.includes("@JavascriptInterface\n        public void " + name), name);
  }
  assert.ok(!main.includes(OLD_IP), "旧 IP 不再用");
  assert.match(main, /CLOUD_HOST = "ftp\.evcity\.cc";/);
  const manifest = read(resolve(ANDROID, "AndroidManifest.xml"));
  assert.equal((manifest.match(/android\.permission\.INTERNET"/g) || []).length, 1);
  assert.doesNotMatch(manifest, /REQUEST_INSTALL_PACKAGES/, "不再要「安装未知应用」");
  assert.doesNotMatch(manifest, /UpdateFileProvider|updatefiles|<provider/);
  assert.match(manifest, /android:networkSecurityConfig="@xml\/network_security_config"/);
  for (const script of ["build.sh", "build.ps1"]) {
    const text = read(resolve(ANDROID, script));
    assert.doesNotMatch(text, /AppUpdater\.java/, script);
    assert.doesNotMatch(text, /UpdateFileProvider\.java/, script);
    assert.match(text, /H5Updater\.java/, script);
  }
});

test("Android：明文只放行 OTA 文件站和远程 OCPP 接口，不放开全局明文", { skip: !ANDROID && "没有 Android 源码" }, () => {
  const net = read(resolve(ANDROID, "res/xml/network_security_config.xml"));
  assert.match(net, /<domain-config cleartextTrafficPermitted="true">\s*<domain includeSubdomains="false">ftp\.evcity\.cc<\/domain>/);
  const domains = [...net.matchAll(/<domain[^>]*>([^<]+)<\/domain>/g)].map((m) => m[1]).sort();
  assert.deepEqual(domains, ["ftp.evcity.cc", "ocpp.evcity.cc"]);
  assert.ok(!net.includes(OLD_IP), "旧 IP 不再放行明文");
  assert.doesNotMatch(net, /<base-config[^>]*cleartextTrafficPermitted="true"/);
});

test("iOS：shim 不再有 updCheck，原生不再查安装包（AppUpdate.swift / AppUpdateCheck.swift 删了）；ATS 照旧", { skip: !IOS && "没有 iOS 工程" }, () => {
  const source = read(resolve(IOS, "App/Resources/Bridge/evc-shim.js"));
  const posted = [];
  const win = {
    __evcInit: { appVersion: "3.0.8" },
    webkit: { messageHandlers: { evc: { postMessage: (m) => posted.push(m) } } },
  };
  const doc = { readyState: "complete", querySelector: () => null, addEventListener() {} };
  new Function("window", "document", source)(win, doc);
  for (const name of UPD_METHODS) assert.equal(win.EVC[name], undefined, name);
  assert.deepEqual(posted, []);
  assert.doesNotMatch(code(source), /updCheck|__evcUpd/);
  assert.equal(existsSync(resolve(IOS, "Core/Sources/EVCCore/AppUpdate.swift")), false);
  assert.equal(existsSync(resolve(IOS, "App/Sources/AppUpdateCheck.swift")), false);
  assert.equal(existsSync(resolve(IOS, "Core/Tests/EVCCoreTests/AppUpdateTests.swift")), false);
  const vc = read(resolve(IOS, "App/Sources/MainViewController.swift"));
  assert.doesNotMatch(code(vc), /AppUpdateRules|AppUpdateCheck|appUpdate|updCheck/);
  assert.doesNotMatch(vc, /itms-apps|apps\.apple\.com/, "也没有换成跳商店的提示");
  assert.match(read(resolve(IOS, "Core/Sources/EVCCore/Bridge.swift")), /enum CloudRules \{\s*public static let host = "ftp\.evcity\.cc"\s*public static let port = 8088/);
  const plist = read(resolve(IOS, "App/Resources/Info.plist"));
  assert.match(plist, /<key>NSAppTransportSecurity<\/key>\s*<dict>\s*<key>NSExceptionDomains<\/key>\s*<dict>[^]*?<key>ftp\.evcity\.cc<\/key>\s*<dict>[^]*?<key>NSExceptionAllowsInsecureHTTPLoads<\/key>\s*<true\/>/);
  assert.ok(!plist.includes(OLD_IP), "旧 IP 的 ATS 例外已去掉");
  assert.doesNotMatch(plist, /NSAllowsArbitraryLoads<\/key>\s*<true\/>/);
});

test("发布脚本：上传行为没改（正式 APK 仍以 EVCITY-AC_V<大版本.APP版本>.apk 传到「Android APP/」，测试签名的不传）；写明 3.06 起 App 不再自动检查它", { skip: !UPLOAD && "没有发布脚本" }, () => {
  const sh = read(UPLOAD);
  assert.match(sh, /^APK_DIR="Android APP"$/m);
  /* 文件名用 App 的版本（zip 版本的前两段，规范写法），不是固件的三段版本。 */
  assert.match(sh, /^APK_NAME="EVCITY-AC_V\$\{APP_VERSION\}\.apk"$/m);
  assert.match(sh, /^APP_VERSION="\$\(app_part_of "\$VERSION"\)"$/m);
  assert.doesNotMatch(sh, /EVCITY-AC_V\$\{VERSION\}\.apk/);
  /* 只发固件（范围里没有 APP）时不传 APK。 */
  assert.match(sh, /^if \[\[ "\$SC_APP" -eq 1 && \( "\$PRODUCT" == "AC06" \|\| "\$PRODUCT" == "APP" \) \]\]; then\n  HAS_APK=1$/m);
  assert.match(sh, /测试签名/);
  assert.match(sh, /-F "dir=\$\{APK_DIR\}" -F "file=@\$\{APK_PATH\};filename=\$\{APK_NAME\}"/);
  /* 说明写清楚：3.06 起 App 不再读这个文件夹；还会读它的是已经装着的 3.0.9 – 3.05。 */
  assert.match(sh, /3\.06 起 App 不再/);
});

/* ==== 界面热更新（方案 7.1–7.5）：现在是检查更新唯一的一步 ==== */

const H5_FILE = "EVCITY-AC_H5_V3.04.r3.zip";
const H5_NEW = { ok: true, base: "3.04", latest: 3, current: 0, staged: -1, hasNew: true, file: H5_FILE, size: 512345 };
const H5_NONE = { ok: true, base: "3.04", latest: -1, current: 0, staged: -1, hasNew: false, file: "", size: 0 };
const H5_SAME = { ok: true, base: "3.04", latest: 0, current: 0, staged: -1, hasNew: false, file: "EVCITY-AC_H5_V3.04.r0.zip", size: 400000 };
const H5_STAGED = Object.assign({}, H5_NEW, { staged: 3, hasNew: false });
const H5_NOTHING = [H5_NONE, H5_SAME];
const H5_FAILURES = [{ ok: false, reason: "offline" }, { ok: false, reason: "http" }, { ok: false, reason: "parse" }, null, "{",
  /* 别的基座的包、文件名对不上：都按没查成算 */
  Object.assign({}, H5_NEW, { base: "3.05", file: "EVCITY-AC_H5_V3.05.r3.zip" }), Object.assign({}, H5_NEW, { latest: 4 })];
/* 壳有热更新（h5Check / h5Download）；这一页是基座 3.04 的 r0。 */
const start = (t) => ({ t, h5: true, h5Base: "3.04", h5Rev: 0 });
const H_AUTO = start("auto");
const H_MANUAL = start("manual");
const h5res = (res, link) => ({ t: "h5check", res, link: link || "free" });
const noH5 = (out, why) => assert.ok(!out.effects.some((e) => /^h5/.test(e)), (why || "") + " 不该有热更新的动作：" + out.effects.join(","));
/* 以前安装包那一套的事件（updCheck 的结果、超时、下载进度、安装结果、iOS 的「知道了」……）。 */
const APK_EVENTS = [{ t: "check", res: APK_NEW }, { t: "check", res: { ok: false, reason: "offline" } }, { t: "timeout" }, { t: "ack" },
  { t: "progress", pct: 50, done: 5, total: 10 }, { t: "done" }, { t: "error", reason: "offline" }, { t: "install", s: "started" },
  { t: "install", s: "perm" }, { t: "install-tap" }];

test("只查热更新：启动自动查、点版本号手动查，第一步就是 h5check；不再有查安装包那一步", () => {
  let out = drive([H_AUTO]);
  assert.deepEqual(out.effects, ["h5check"]);
  assert.equal(out.state.phase, "h5-checking");
  assert.equal(out.state.autoDone, true);
  assert.deepEqual(out.toasts, []);
  assert.equal(updView(out.state).open, false);
  out = drive([H_MANUAL]);
  assert.deepEqual(out.effects, ["h5check"]);
  assert.equal(out.state.phase, "h5-checking");
  assert.deepEqual(out.toasts, ["正在检查更新"]);
  /* 服务器上有新安装包、安装包那一套的回调来了：都不理——不弹、不下、不装，也不出声。 */
  const prompt = drive([H_MANUAL, h5res(H5_NEW)]).state;
  const downloading = drive([{ t: "accept" }], prompt).state;
  for (const from of [updNew(), drive([H_AUTO]).state, drive([H_MANUAL]).state, prompt, downloading]) {
    for (const ev of APK_EVENTS) {
      const res = drive([ev], from);
      assert.deepEqual(res.effects, [], from.phase + " " + JSON.stringify(ev));
      assert.deepEqual(res.toasts, [], from.phase + " " + JSON.stringify(ev));
      assert.equal(res.state.phase, from.phase, from.phase + " " + JSON.stringify(ev));
    }
  }
  /* 在热更新的窗口上：〔取消〕〔下载更新〕，没有「下载安装」「知道了」那种安装包按钮。 */
  assert.deepEqual(updView(prompt).buttons.map((b) => b.id), ["cancel", "accept"]);
  assert.ok(!updView(prompt).buttons.some((b) => b.id === "ack" || b.id === "install-tap"));
});

test("壳没有热更新（浏览器、iOS 把热更新编掉的包；只有 updCheck 的老壳也一样）：自动、手动都什么都不做", () => {
  for (const t of ["auto", "manual"]) {
    for (const begin of [{ t }, { t, h5: false, h5Base: "3.04", h5Rev: 0 }, { t, platform: "android" }, { t, platform: "ios" }]) {
      const out = drive([begin, h5res(H5_NEW), { t: "check", res: APK_NEW }]);
      assert.deepEqual(out.effects, [], JSON.stringify(begin));
      assert.deepEqual(out.toasts, [], JSON.stringify(begin));
      assert.equal(out.state.phase, "idle");
      assert.equal(updView(out.state).open, false);
      assert.equal(out.state.autoDone, t === "auto");
    }
  }
});

test("热更新（方案 7.2 的表）：没查成 / 没有新的 —— 自动不出声；手动提示失败 / 已是最新", () => {
  /* 自动检查 */
  for (const res of [...H5_FAILURES, ...H5_NOTHING]) {
    const out = drive([H_AUTO, h5res(res)]);
    assert.deepEqual(out.toasts, [], JSON.stringify(res));
    assert.equal(out.state.phase, "idle");
    assert.equal(updView(out.state).open, false);
  }
  assert.deepEqual(drive([H_AUTO, { t: "h5timeout" }]).toasts, []);
  /* 手动检查 */
  for (const res of H5_FAILURES) {
    const out = drive([H_MANUAL, h5res(res)]);
    assert.deepEqual(out.toasts, ["正在检查更新", "检查更新失败，请检查网络"], JSON.stringify(res));
    assert.equal(out.state.phase, "idle");
  }
  for (const res of H5_NOTHING) {
    const out = drive([H_MANUAL, h5res(res)]);
    assert.deepEqual(out.toasts, ["正在检查更新", "已是最新版本"], JSON.stringify(res));
    assert.equal(out.state.phase, "idle");
  }
  /* 查询 30 秒没回：按没查成算 */
  const late = drive([H_MANUAL, { t: "h5timeout" }]);
  assert.deepEqual(late.toasts, ["正在检查更新", "检查更新失败，请检查网络"]);
  assert.equal(late.state.phase, "idle");
});

test("热更新：有新的 rN → 弹热更新提示（自动、手动都弹）；取消过的 rN 自动不再弹、手动照弹", () => {
  for (const events of [
    [H_AUTO, h5res(H5_NEW)],
    [H_MANUAL, h5res(H5_NEW)],
    [H_AUTO, h5res(JSON.stringify(H5_NEW))],
  ]) {
    const out = drive(events);
    assert.equal(out.state.phase, "h5-prompt");
    const view = updView(out.state);
    assert.equal(view.open, true);
    assert.equal(view.title, "界面热更新");
    assert.equal(view.text, "发现界面热更新 {v}（当前 {c}），是否下载并更新？");
    assert.deepEqual(view.vars, { v: "r3", c: "r0" });
    assert.deepEqual(view.buttons.map((b) => [b.id, b.label]), [["cancel", "取消"], ["accept", "下载更新"]]);
    noH5({ effects: out.effects.filter((e) => e !== "h5check") }, "还没同意");
  }
  /* 取消：关掉，什么都不下载；这个 rN 这次运行里自动检查不再弹。 */
  let out = drive([H_MANUAL, h5res(H5_NEW), { t: "cancel" }]);
  assert.deepEqual(out.effects, ["h5check"]);
  assert.equal(out.state.phase, "idle");
  assert.deepEqual(out.state.h5Dismissed, [3]);
  const dismissed = out.state;
  out = drive([H_AUTO, h5res(H5_NEW)], dismissed);
  assert.equal(out.state.phase, "idle", "自动：不弹");
  assert.deepEqual(out.toasts, []);
  /* 手动：照弹。 */
  out = drive([H_MANUAL, h5res(H5_NEW)], dismissed);
  assert.equal(out.state.phase, "h5-prompt");
  /* 更大的修订号：自动也弹。 */
  out = drive([H_AUTO, h5res(Object.assign({}, H5_NEW, { latest: 4, file: "EVCITY-AC_H5_V3.04.r4.zip" }))], dismissed);
  assert.equal(out.state.phase, "h5-prompt");
  /* 本页已经是 r3（热更新过了）：不提示；原生说的 hasNew 不信。 */
  out = drive([{ t: "manual", h5: true, h5Base: "3.04", h5Rev: 3 }, h5res(H5_NEW)]);
  assert.deepEqual(out.toasts, ["正在检查更新", "已是最新版本"]);
});

test("同意热更新：h5download → 进度 → 校验解压 → 磁盘切换完（onDone）；free 马上重新加载，linked 让用户选，busy 只提示", () => {
  const prompt = drive([H_AUTO, h5res(H5_NEW)]).state;
  let out = drive([{ t: "accept" }], prompt);
  assert.deepEqual(out.effects, ["h5download:" + H5_FILE]);
  assert.equal(out.state.phase, "h5-downloading");
  let view = updView(out.state);
  assert.equal(view.text, "正在下载界面热更新 {v}");
  assert.equal(view.progress, true);
  assert.deepEqual(view.buttons.map((b) => [b.id, b.label]), [["cancel", "取消下载"]]);
  out = drive([{ t: "h5progress", pct: 42.9, done: 219801, total: 512345 }], out.state);
  assert.deepEqual([out.state.phase, out.state.pct, out.state.done, out.state.total], ["h5-downloading", 42, 219801, 512345]);
  /* 以前安装包那一套的回调（__evcUpd 的 onProgress / onDone / onError）串不到热更新上。 */
  assert.equal(drive([{ t: "progress", pct: 99 }, { t: "done" }, { t: "error", reason: "offline" }], out.state).state.phase, "h5-downloading");
  out = drive([{ t: "h5progress", pct: 100, done: 512345, total: 512345 }], out.state);
  assert.equal(out.state.phase, "h5-applying");
  view = updView(out.state);
  assert.equal(view.text, "正在校验并解压");
  assert.deepEqual(view.buttons, [], "这一段没有按钮");
  const applying = out.state;
  /* 没连着桩：马上重新加载。 */
  out = drive([{ t: "h5done", rev: 3, link: "free" }], applying);
  assert.deepEqual(out.effects, ["h5apply"]);
  assert.equal(out.state.phase, "h5-applying");
  assert.deepEqual(out.toasts, []);
  /* 连着桩：不自动重新加载，让用户选。 */
  out = drive([{ t: "h5done", rev: 3, link: "linked" }], applying);
  assert.deepEqual(out.effects, []);
  assert.equal(out.state.phase, "h5-staged");
  assert.equal(out.state.h5Staged, 3);
  view = updView(out.state, "linked");
  assert.match(view.text, /已准备好。现在切换会断开蓝牙并回到设备列表；也可以下次打开 App 时自动生效。/);
  assert.deepEqual(view.buttons.map((b) => [b.id, b.label]), [["later", "下次生效"], ["apply", "立即切换"]]);
  const staged = out.state;
  /* 立即切换 */
  out = drive([{ t: "apply", link: "linked" }], staged);
  assert.deepEqual(out.effects, ["h5apply"]);
  /* 下次生效：关掉，不重新加载。 */
  out = drive([{ t: "later", link: "linked" }], staged);
  assert.deepEqual(out.effects, []);
  assert.equal(out.state.phase, "idle");
  assert.equal(out.state.h5Staged, 3);
  /* 窗口开着的时候开始发固件了：点「立即切换」也不切，只提示。 */
  out = drive([{ t: "apply", link: "busy" }], staged);
  assert.deepEqual(out.effects, []);
  assert.deepEqual(out.toasts, ["界面热更新已下载，下次打开 App 生效"]);
  assert.equal(out.state.phase, "idle");
  assert.ok(!updView(staged, "busy").buttons.some((b) => b.id === "apply"));
  /* 正在发固件 / 下发一键配置：不给「立即切换」，只轻提示下次打开生效，不重新加载。 */
  out = drive([{ t: "h5done", rev: 3, link: "busy" }], applying);
  assert.deepEqual(out.effects, []);
  assert.deepEqual(out.toasts, ["界面热更新已下载，下次打开 App 生效"]);
  assert.equal(out.state.phase, "idle");
  assert.equal(updView(out.state, "busy").open, false);
  /* 进度没报到 100 就直接 onDone 也一样。 */
  out = drive([{ t: "accept" }, { t: "h5done", rev: 3, link: "free" }], prompt);
  assert.deepEqual(out.effects, ["h5download:" + H5_FILE, "h5apply"]);
  /* 让原生重新加载却一直没动：收掉窗口，提示下次打开生效。 */
  out = drive([{ t: "h5done", rev: 3, link: "free" }, { t: "h5timeout" }], applying);
  assert.equal(out.state.phase, "idle");
  assert.deepEqual(out.toasts, ["界面热更新已下载，下次打开 App 生效"]);
  /* 校验解压一直没回：按失败算，可以重试。 */
  out = drive([{ t: "h5timeout" }], applying);
  assert.equal(out.state.phase, "h5-error");
});

test("热更新出错 / 取消下载：给原因和「重试」，原界面不动；取消下载告诉原生停，迟到的回调不理", () => {
  const downloading = drive([H_MANUAL, h5res(H5_NEW), { t: "accept" }]).state;
  for (const [reason, text] of [["offline", "下载失败，请检查网络后重试"], ["http", "下载失败，请检查网络后重试"],
    ["sha", "热更新包校验失败，请重试"], ["size", "热更新包校验失败，请重试"], ["zip", "热更新包校验失败，请重试"],
    ["base", "热更新包校验失败，请重试"], ["rev", "热更新包校验失败，请重试"], ["badfile", "热更新包校验失败，请重试"]]) {
    for (const from of [downloading, drive([{ t: "h5progress", pct: 100 }], downloading).state]) {
      const out = drive([{ t: "h5error", reason }], from);
      assert.equal(out.state.phase, "h5-error", reason);
      const view = updView(out.state);
      assert.equal(view.text, text, reason);
      assert.equal(view.title, "界面热更新");
      assert.deepEqual(view.buttons.map((b) => [b.id, b.label]), [["cancel", "取消"], ["retry", "重试"]]);
      noH5(out, reason);
      const again = drive([{ t: "retry" }], out.state);
      assert.deepEqual(again.effects, ["h5download:" + H5_FILE]);
      assert.equal(again.state.phase, "h5-downloading");
      const closed = drive([{ t: "cancel" }], out.state);
      assert.deepEqual(closed.effects, []);
      assert.equal(closed.state.phase, "idle");
    }
  }
  /* 原生自己报的 cancel 不算错 */
  assert.equal(drive([{ t: "h5error", reason: "cancel" }], downloading).state.phase, "h5-downloading");
  /* 取消下载 */
  const out = drive([{ t: "h5progress", pct: 10, done: 1, total: 10 }, { t: "cancel" },
    { t: "h5progress", pct: 20 }, { t: "h5done", rev: 3, link: "free" }, { t: "h5error", reason: "offline" }], downloading);
  assert.deepEqual(out.effects, ["h5cancel"]);
  assert.equal(out.state.phase, "idle");
  assert.equal(updView(out.state).open, false);
  /* 名字不合规矩的文件不下载（状态被弄坏也一样）。 */
  const forced = Object.assign(updNew(), { h5: true, phase: "h5-prompt", h5File: "../x.zip", h5Latest: 3 });
  assert.deepEqual(drive([{ t: "accept" }], forced).effects, []);
  assert.deepEqual(drive([{ t: "accept" }], Object.assign({}, forced, { h5: false, h5File: H5_FILE })).effects, []);
});

test("磁盘上已经切换好、只差重新加载（选过「下次生效」）：手动检查直接回到「已准备好」，不重新下载", () => {
  for (const events of [
    [H_MANUAL, h5res(H5_STAGED, "linked")],
    [H_MANUAL, h5res(H5_STAGED, "free")],
  ]) {
    const out = drive(events);
    assert.equal(out.state.phase, "h5-staged");
    assert.equal(out.state.h5Staged, 3);
    assert.ok(!out.effects.includes("h5download:" + H5_FILE));
    assert.deepEqual(updView(out.state, "linked").vars, { v: "r3" });
    assert.deepEqual(drive([{ t: "apply", link: "linked" }], out.state).effects, ["h5apply"]);
  }
  /* 正在发固件时点版本号：只提示，不弹「立即切换」。 */
  let out = drive([H_MANUAL, h5res(H5_STAGED, "busy")]);
  assert.equal(out.state.phase, "idle");
  assert.deepEqual(out.toasts, ["正在检查更新", "界面热更新已下载，下次打开 App 生效"]);
  /* 自动检查：不弹、不出声。 */
  out = drive([H_AUTO, h5res(H5_STAGED, "linked")]);
  assert.equal(out.state.phase, "idle");
  assert.deepEqual(out.toasts, []);
  /* 服务器上又有了更大的修订号：照常提示新的。 */
  out = drive([H_MANUAL, h5res(Object.assign({}, H5_STAGED, { latest: 4, file: "EVCITY-AC_H5_V3.04.r4.zip" }), "linked")]);
  assert.equal(out.state.phase, "h5-prompt");
  assert.deepEqual(updView(out.state).vars, { v: "r4", c: "r0" });
});

test("现有规则不变：一次运行只自动查一次；弹窗开着、热更新在查时再点版本号不重发", () => {
  let out = drive([H_AUTO, h5res(H5_NONE), H_AUTO, H_AUTO]);
  assert.deepEqual(out.effects, ["h5check"]);
  assert.equal(out.state.autoDone, true);
  /* 自动检查还在路上时点了版本号：不重发，结果按手动的给。 */
  out = drive([H_AUTO, H_MANUAL, h5res(H5_NONE)]);
  assert.deepEqual(out.effects, ["h5check"]);
  assert.deepEqual(out.toasts, ["正在检查更新", "已是最新版本"]);
  /* 热更新的窗口开着：再点不理。 */
  const prompt = drive([H_AUTO, h5res(H5_NEW)]).state;
  out = drive([H_MANUAL, H_AUTO], prompt);
  assert.deepEqual(out.effects, []);
  assert.equal(out.state.phase, "h5-prompt");
  /* 迟到的、多出来的 onCheck 不理（以前安装包的 onCheck 也一样）。 */
  out = drive([h5res(H5_NONE), { t: "check", res: APK_NEW }], prompt);
  assert.equal(out.state.phase, "h5-prompt");
});

/* ---- 接到 window.EVC / window.__evcH5 上 ---- */

/* 假的壳上故意还留着 updCheck 那四个（像 3.05 的安装包）：证明页面一个都不调。 */
const H5_METHODS = ["updCheck", "updDownload", "updCancel", "updInstall", "h5Check", "h5Download", "h5Cancel", "h5Apply"];
function h5rig(methods, link) {
  const calls = [];
  const api = {};
  for (const name of methods) api[name] = (...args) => { calls.push([name, ...args]); };
  const win = {};
  const toasts = [];
  const timers = fakeTimers();
  const box = { link: link || "free" };
  const upd = createUpdater({
    api: () => api, win, onToast: (k) => toasts.push(k), setTimeout: timers.set, clearTimeout: timers.clear,
    linkState: () => box.link, h5Base: "3.04", h5Rev: 0,
  });
  return { upd, win, calls, toasts, timers, api, box };
}
const names = (r) => r.calls.map((c) => c[0]);
const noUpd = (list, why) => assert.ok(!list.some((n) => UPD_METHODS.includes(Array.isArray(n) ? n[0] : n)), (why || "") + " 调了安装包的桥：" + JSON.stringify(list));

test("整条路（没连着桩）：h5Check → 提示 → h5Download → 进度 → onDone → h5Apply；壳上有 updCheck 也不调，也不挂 __evcUpd", () => {
  const r = h5rig(H5_METHODS);
  assert.equal(r.win.__evcUpd, undefined);
  assert.equal(typeof r.win.__evcH5.onCheck, "function");
  r.upd.auto();
  assert.deepEqual(names(r), ["h5Check"]);
  assert.equal(r.timers.live(), 1, "等热更新结果的计时器");
  r.win.__evcH5.onCheck(JSON.stringify(H5_NEW));
  assert.equal(r.timers.live(), 0);
  assert.equal(r.upd.state().phase, "h5-prompt");
  r.upd.act("accept");
  assert.deepEqual(r.calls[1], ["h5Download", H5_FILE]);
  r.win.__evcH5.onProgress(50, 256172, 512345);
  assert.equal(r.upd.state().pct, 50);
  r.win.__evcH5.onProgress(100, 512345, 512345);
  assert.equal(r.upd.state().phase, "h5-applying");
  r.win.__evcH5.onDone(3);
  assert.deepEqual(names(r), ["h5Check", "h5Download", "h5Apply"]);
  assert.deepEqual(r.toasts, []);
  noUpd(names(r));
  r.upd.stop();
  assert.equal(r.timers.live(), 0);
});

test("整条路（连着桩 / 正在发固件）：onDone 之后不自动 h5Apply；立即切换才调；busy 时怎么点都不调", () => {
  const r = h5rig(H5_METHODS, "linked");
  r.upd.manual();
  assert.deepEqual(names(r), ["h5Check"]);
  r.win.__evcH5.onCheck(H5_NEW);
  r.upd.act("accept");
  r.win.__evcH5.onDone(3);
  assert.equal(r.upd.state().phase, "h5-staged");
  assert.deepEqual(names(r), ["h5Check", "h5Download"]);
  /* 这时候开始发固件：点「立即切换」不切。 */
  r.box.link = "busy";
  r.upd.act("apply");
  assert.deepEqual(names(r), ["h5Check", "h5Download"]);
  assert.deepEqual(r.toasts, ["正在检查更新", "界面热更新已下载，下次打开 App 生效"]);
  /* 再点版本号：原生说磁盘上已经切换好 → 直接「已准备好」，不重新下载；连着桩时点立即切换才 h5Apply。 */
  r.box.link = "linked";
  r.upd.manual();
  r.win.__evcH5.onCheck(H5_STAGED);
  assert.equal(r.upd.state().phase, "h5-staged");
  r.upd.act("later");
  assert.equal(r.upd.state().phase, "idle");
  r.upd.manual();
  r.win.__evcH5.onCheck(H5_STAGED);
  r.upd.act("apply");
  assert.deepEqual(names(r), ["h5Check", "h5Download", "h5Check", "h5Check", "h5Apply"]);
  /* 发固件途中下载完：只提示。 */
  const b = h5rig(H5_METHODS, "busy");
  b.upd.auto();
  b.win.__evcH5.onCheck(H5_NEW);
  b.upd.act("accept");
  b.win.__evcH5.onDone(3);
  assert.deepEqual(names(b), ["h5Check", "h5Download"]);
  assert.deepEqual(b.toasts, ["界面热更新已下载，下次打开 App 生效"]);
  assert.equal(b.upd.state().phase, "idle");
});

test("接口层：安装包的桥一次都不调；查询 30 秒超时；取消下载调 h5Cancel；桥抛异常按失败算；没有热更新的壳什么都不做", () => {
  /* 自动、手动、各种按钮：updCheck / updDownload / updCancel / updInstall 一次都不调。 */
  let r = h5rig(H5_METHODS);
  r.upd.auto();
  r.win.__evcH5.onCheck(H5_NEW);
  for (const id of ["ack", "install-tap", "accept", "cancel", "retry"]) r.upd.act(id);
  r.upd.manual();
  r.win.__evcH5.onCheck(H5_NONE);
  noUpd(names(r));
  assert.deepEqual(names(r), ["h5Check", "h5Download", "h5Cancel", "h5Check"]);
  /* 30 秒超时 */
  r = h5rig(H5_METHODS);
  r.upd.manual();
  assert.equal(r.upd.state().phase, "h5-checking");
  r.timers.fire(H5_CHECK_WATCHDOG_MS);
  assert.deepEqual(r.toasts, ["正在检查更新", "检查更新失败，请检查网络"]);
  assert.equal(r.upd.state().phase, "idle");
  assert.equal(H5_CHECK_WATCHDOG_MS, 30000);
  /* 自动检查超时：不出声 */
  r = h5rig(H5_METHODS);
  r.upd.auto();
  r.timers.fire(H5_CHECK_WATCHDOG_MS);
  assert.deepEqual(r.toasts, []);
  /* 取消下载 */
  r = h5rig(H5_METHODS);
  r.upd.auto();
  r.win.__evcH5.onCheck(H5_NEW);
  r.upd.act("accept");
  r.upd.act("cancel");
  assert.deepEqual(names(r), ["h5Check", "h5Download", "h5Cancel"]);
  /* 让它重新加载却没动：过一会儿收掉窗口。 */
  r = h5rig(H5_METHODS);
  r.upd.auto();
  r.win.__evcH5.onCheck(H5_NEW);
  r.upd.act("accept");
  r.win.__evcH5.onDone(3);
  assert.equal(r.upd.state().phase, "h5-applying");
  r.timers.fire(H5_APPLY_WATCHDOG_MS);
  assert.equal(r.upd.state().phase, "idle");
  assert.deepEqual(r.toasts, ["界面热更新已下载，下次打开 App 生效"]);
  /* 桥抛异常 */
  const bad = h5rig(["h5Download"]);
  bad.api.h5Check = () => { throw new Error("bridge gone"); };
  bad.upd.manual();
  assert.deepEqual(bad.toasts, ["正在检查更新", "检查更新失败，请检查网络"]);
  assert.equal(bad.timers.live(), 0);
  /* 只有 h5Check、没有 h5Download 的壳，只有 updCheck 的老壳：不算有热更新，自动、手动都什么都不做。 */
  for (const methods of [["updCheck", "h5Check"], UPD_METHODS, ["appVersion"]]) {
    const half = h5rig(methods);
    half.upd.auto();
    half.upd.manual();
    assert.deepEqual(names(half), [], JSON.stringify(methods));
    assert.deepEqual(half.toasts, [], JSON.stringify(methods));
    assert.equal(half.win.__evcUpd, undefined);
  }
});

/* ---- 页面 ---- */

test("页面：扫描页和充电页底部用「热更新 (rN)」，括号在同一个 bdi 里，关于页不变", async () => {
  const app = await mountShell({});
  await flush();
  const ver = app.byClass("scan-ver")[0];
  assert.match(app.text(), /App 版本 (V\d[\d.]*|—) · 热更新 \(r0\)/);
  const bdis = ver.children.filter((n) => n.tag === "bdi");
  assert.equal(bdis.length, 3);
  for (const b of bdis) assert.equal(b.props.dir, "ltr");
  assert.equal(bdis[1].children[0].text, "·");
  assert.equal(bdis[2].children[0].text, "(r0)");
  /* 点了仍然是检查更新。 */
  assert.equal(typeof ver.props.onClick, "function");
  app.close();
  const vue = read(resolve(ui, "src/App.vue"));
  const tail = ` <bdi dir="ltr">·</bdi> {{ t('热更新') }} <bdi dir="ltr">{{ h5RevText }}</bdi>`;
  const footer = tail.replace("h5RevText", "h5RevTextFooter");
  assert.equal(vue.split(footer).length, 3, "经典皮肤的扫描页和充电页底部");
  assert.equal(vue.split(':h5-rev-text="h5RevTextFooter"').length, 3, "其他皮肤的扫描页和充电页底部");
  assert.ok(vue.includes(`<p class="appver" @click="checkAppUpdate">{{ t('App 版本') }} <bdi dir="ltr">{{ appVersionShort }}</bdi>` + footer + `</p>`));
  assert.ok(vue.includes(`<div class="card device" role="button" tabindex="0" @click="checkAppUpdate" @keydown.enter="checkAppUpdate">`));
  assert.ok(vue.includes(`<em class="ver"><bdi dir="ltr">{{ appVersionLong }}</bdi>` + tail + `</em>`));
  assert.ok(vue.includes('const revision = h5Rev(typeof __H5_REV__ === "number" ? __H5_REV__ : 0);'));
  assert.ok(vue.includes('const h5RevTextFooter = h5FooterLabel(revision);'));
  assert.ok(vue.includes('const h5RevText = h5RevLabel(revision);'));
  const m01 = read(resolve(ui, "src/m01/M01App.vue"));
  assert.ok(m01.includes(`<em class="ver"><bdi dir="ltr">{{ appVersion ? verLabel(appVersion) : '—' }}</bdi>` + tail + `</em>`));
  /* 连没连着桩由 App.vue 给（inject），<UpdateDialog> 的写法不变。 */
  assert.match(vue, /provide\("evcUpdLinkState", updLinkState\);/);
  assert.match(read(resolve(ui, "src/UpdateDialog.vue")), /inject\("evcUpdLinkState", \(\) => "free"\)/);
});

test("页面（壳有热更新）：自动检查直接查热更新 → 弹热更新提示；取消后版本不变；点版本号再问；同意后进度条，下完马上 h5Apply", async () => {
  const app = await mountShell({});
  const calls = [];
  for (const name of H5_METHODS) app.evc[name] = (...a) => { calls.push([name, ...a]); };
  await flush();
  mock.timers.tick(AUTO_DELAY_MS + 50);
  assert.deepEqual(calls, [["h5Check"]]);
  assert.equal(window.__evcUpd, undefined, "不再挂安装包的回调");
  assert.equal(app.byClass("upd-mask").length, 0);
  /* 这一页（测试里没有编译时常量）是 r0，基座不比。 */
  window.__evcH5.onCheck(H5_NEW);
  await flush();
  assert.equal(app.byClass("upd-mask").length, 1);
  assert.match(app.text(), /界面热更新/);
  assert.match(app.text(), /发现界面热更新 r3（当前 r0），是否下载并更新？/);
  app.click("取消");
  await flush();
  assert.equal(app.byClass("upd-mask").length, 0);
  assert.equal(calls.length, 1, "取消后什么都没调");
  assert.match(app.text(), /热更新 \(r0\)/);
  /* 点版本号：直接查热更新，照样再问。 */
  app.byClass("scan-ver")[0].props.onClick({});
  await flush();
  assert.deepEqual(calls[calls.length - 1], ["h5Check"]);
  assert.match(app.text(), /正在检查更新/);
  assert.doesNotMatch(app.text(), /已是最新版本/, "结果没回来之前不说已是最新");
  window.__evcH5.onCheck(H5_NEW);
  await flush();
  assert.equal(app.byClass("upd-mask").length, 1);
  app.click("下载更新");
  await flush();
  assert.deepEqual(calls[calls.length - 1], ["h5Download", H5_FILE]);
  window.__evcH5.onProgress(42, 219801, 512345);
  await flush();
  assert.match(app.text(), /正在下载界面热更新 r3/);
  assert.match(app.text(), /42%/);
  assert.equal(app.byClass("upd-bar")[0].props["aria-valuenow"], 42);
  window.__evcH5.onProgress(100, 512345, 512345);
  await flush();
  assert.match(app.text(), /正在校验并解压/);
  assert.equal(app.byClass("upd-btn").length, 0, "校验解压时没有按钮");
  /* 在扫描页（没连着桩）：切换完马上重新加载。 */
  window.__evcH5.onDone(3);
  await flush();
  assert.deepEqual(calls[calls.length - 1], ["h5Apply"]);
  noUpd(calls);
  app.close();
});

test("页面：不再弹安装包提示——壳上还有 updCheck 也不调；只弹热更新提示，没有「下载安装」「前往 App Store」", async () => {
  const app = await mountShell({});
  const calls = [];
  for (const name of H5_METHODS) app.evc[name] = (...a) => { calls.push(name); };
  await flush();
  mock.timers.tick(AUTO_DELAY_MS + 50);
  assert.deepEqual(calls, ["h5Check"]);
  window.__evcH5.onCheck(H5_NEW);
  await flush();
  assert.match(app.text(), /发现界面热更新 r3（当前 r0），是否下载并更新？/);
  assert.doesNotMatch(app.text(), /发现新版本|下载安装|App Store|安装未知应用/);
  assert.deepEqual(app.byClass("upd-btn").map((b) => b.children.map((c) => c.text).join("")), ["取消", "下载更新"]);
  app.click("取消");
  await flush();
  noUpd(calls);
  app.close();
});

test("页面：点版本号手动查热更新——没有新的提示「已是最新版本」，真的没查成才提示失败；自动检查不出声；不调安装包的桥", async () => {
  const app = await mountShell({});
  const calls = [];
  for (const name of H5_METHODS) app.evc[name] = (...a) => { calls.push(name); };
  await flush();
  /* 自动检查没查成：不出声，也不弹窗 */
  mock.timers.tick(AUTO_DELAY_MS + 50);
  assert.deepEqual(calls, ["h5Check"]);
  window.__evcH5.onCheck({ ok: false, reason: "offline" });
  await flush();
  assert.doesNotMatch(app.text(), /已是最新版本|检查更新失败/);
  assert.equal(app.byClass("upd-mask").length, 0);
  const tap = async (res) => {
    app.byClass("scan-ver")[0].props.onClick({});
    await flush();
    window.__evcH5.onCheck(res);
    await flush();
    const text = app.text();
    mock.timers.tick(3000);       /* 轻提示自己消失 */
    await flush();
    return text;
  };
  for (const res of [H5_NONE, H5_SAME, JSON.stringify(H5_NONE)]) {
    const text = await tap(res);
    assert.match(text, /已是最新版本/, JSON.stringify(res));
    assert.doesNotMatch(text, /检查更新失败/);
    assert.equal(app.byClass("upd-mask").length, 0);
  }
  for (const res of [{ ok: false, reason: "offline" }, { ok: false, reason: "http" }, { ok: false, reason: "parse" }]) {
    const text = await tap(res);
    assert.match(text, /检查更新失败，请检查网络/, JSON.stringify(res));
    assert.doesNotMatch(text, /已是最新版本/);
  }
  assert.deepEqual(calls, Array(7).fill("h5Check"));
  app.close();
});

test("页面：这一页是热更新后重新加载出来的（h5Info().reloaded）→ 不再自动检查，提示「界面已更新到 rN」；退回来的提示已恢复", async () => {
  let checks = 0;
  let app = await mountShell({ evc: { h5Info: () => JSON.stringify({ rev: 3, src: "hot", reloaded: true, rolledBack: false }), h5Check() { checks++; }, h5Download() {} } });
  await flush();
  assert.match(app.text(), /界面已更新到 r\d/);
  mock.timers.tick(AUTO_DELAY_MS + 500);
  await flush();
  assert.equal(checks, 0, "这次运行已经自动查过");
  /* 手动检查照常。 */
  app.byClass("scan-ver")[0].props.onClick({});
  assert.equal(checks, 1);
  app.close();
  checks = 0;
  app = await mountShell({ evc: { h5Info: () => JSON.stringify({ rev: 0, src: "builtin", reloaded: true, rolledBack: true }), h5Check() { checks++; }, h5Download() {} } });
  await flush();
  assert.match(app.text(), /界面热更新没有成功，已恢复原来的界面/);
  mock.timers.tick(AUTO_DELAY_MS + 500);
  assert.equal(checks, 0);
  app.close();
  /* 冷启动（没有重新加载过）：照常自动查。 */
  checks = 0;
  app = await mountShell({ evc: { h5Info: () => JSON.stringify({ rev: 0, src: "builtin", reloaded: false, rolledBack: false }), h5Check() { checks++; }, h5Download() {} } });
  await flush();
  mock.timers.tick(AUTO_DELAY_MS + 50);
  assert.equal(checks, 1);
  app.close();
});
