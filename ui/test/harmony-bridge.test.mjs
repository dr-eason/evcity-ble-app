/* 鸿蒙壳（APP/harmony，HarmonyOS NEXT / ArkTS）和 Android、iOS 两个壳对得上：window.EVC 的方法（名字、参数、返回值）、
 * onBle 事件、提示原句、行首表、热更新的规则和上限、云端固件 / 联网充电桩的白名单、版本号、权限、签名不进仓库。
 *
 *     node --test APP/ui/test/harmony-bridge.test.mjs
 *
 * 本机没有 HarmonyOS SDK，只核对源码；rules/*.ts 用 node 直接跑（helpers/harmony-rules.mjs）。
 * 公开镜像仓（只有 ui/、ios/）和没有鸿蒙壳的老提交里整份跳过；没有 Android 壳时和 Java 对的那几条跳过。 */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { hasRepoPath, readRepoText } from "./helpers/repo-paths.mjs";
import { repoVersion } from "./helpers/repo-version.mjs";
import { HARMONY, loadRules, skipHarmony } from "./helpers/harmony-rules.mjs";

const ETS = "APP/harmony/entry/src/main/ets";
const JAVA = "APP/android/src/com/evcity/acv2/MainActivity.java";
const JAVA_H5 = "APP/android/src/com/evcity/acv2/H5Updater.java";
const JAVA_QR = "APP/android/src/com/evcity/acv2/QrScan.java";
const SHIM = "APP/ios/App/Resources/Bridge/evc-shim.js";
const skip = skipHarmony;
const skipJava = skip || (hasRepoPath(JAVA) ? false : "没有 Android 壳");
const read = (rel) => readRepoText(rel);

const JAVA_TYPE = { String: "string", boolean: "boolean", int: "number", void: "void" };

/* Android：@JavascriptInterface 的方法 → { name: { params: [类型], ret } } */
function javaBridge() {
  const java = read(JAVA);
  const out = {};
  for (const m of java.matchAll(/@JavascriptInterface\s+(?:@\w+(?:\([^)]*\))?\s+)*public\s+(\w+)\s+(\w+)\(([^)]*)\)/g)) {
    const params = m[3].trim() ? m[3].split(",").map((p) => JAVA_TYPE[p.trim().replace(/^final\s+/, "").split(/\s+/)[0]]) : [];
    out[m[2]] = { params, ret: JAVA_TYPE[m[1]] };
  }
  return out;
}

/* 鸿蒙：Bridge.ets 的 EVC_METHODS 和 EvcBridge 类的方法。 */
function harmonyList() {
  const text = read(ETS + "/shell/Bridge.ets");
  const block = /export const EVC_METHODS: string\[\] = \[([\s\S]*?)\];/.exec(text);
  assert.ok(block, "Bridge.ets 里要有 EVC_METHODS");
  return [...block[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
}
function harmonyClass() {
  const text = read(ETS + "/shell/Bridge.ets");
  const body = text.slice(text.indexOf("export class EvcBridge {"));
  const out = {};
  for (const m of body.matchAll(/^ {2}(\w+)\(([^)]*)\): (\w+) \{/gm)) {
    const params = m[2].trim() ? m[2].split(",").map((p) => p.split(":")[1].trim()) : [];
    out[m[1]] = { params, ret: m[3] };
  }
  return out;
}
/* iOS：evc-shim.js 拼出来的 window.EVC。 */
function shimMethods() {
  const shim = read(SHIM);
  const names = new Set();
  const obj = shim.slice(shim.indexOf("window.EVC = {"), shim.indexOf("\n  };\n", shim.indexOf("window.EVC = {")));
  for (const m of obj.matchAll(/^ {4}(\w+): function/gm)) names.add(m[1]);
  for (const m of shim.matchAll(/window\.EVC\.(\w+) = function/g)) names.add(m[1]);
  return names;
}

test("Bridge.ets：EVC_METHODS 正好 27 个、不重复；EvcBridge 正好实现这 27 个", { skip }, () => {
  const list = harmonyList();
  assert.equal(list.length, 27);
  assert.equal(new Set(list).size, 27);
  assert.deepEqual(Object.keys(harmonyClass()).sort(), [...list].sort());
  /* 3.06 起删掉的安装包更新接口不能回来（app-update.test.mjs 同一条规矩）。 */
  for (const gone of ["updCheck", "updDownload", "updCancel", "updInstall", "pickFile"]) {
    assert.ok(!list.includes(gone), gone);
  }
});

test("和 Android 的 @JavascriptInterface 一一对应：同名、同参数个数和类型、同返回类型", { skip: skipJava }, () => {
  const java = javaBridge();
  assert.deepEqual(java.factoryTrusted, { params: [], ret: "boolean" });
  delete java.factoryTrusted; // 仅 Android 和 iOS 的受控包支持
  const mine = harmonyClass();
  assert.deepEqual(Object.keys(mine).sort(), Object.keys(java).sort());
  for (const [name, sig] of Object.entries(java)) {
    assert.deepEqual(mine[name], sig, name);
  }
});

test("和 iOS 的 evc-shim.js 方法集合一致（iOS 的 pickFile 是原生消息，不是 window.EVC 的方法）", { skip: skip || (hasRepoPath(SHIM) ? false : "没有 iOS 壳") }, () => {
  assert.deepEqual([...shimMethods()].sort(), [...harmonyList(), "factoryTrusted"].sort());
  assert.ok(!shimMethods().has("pickFile"));
});

test("Index.ets：javaScriptProxy 挂 name \"EVC\"，methodList 用 evcMethods()；热更新开关关着时少掉的正好是 h5* 六个", { skip }, async () => {
  const index = read(ETS + "/pages/Index.ets");
  assert.match(index, /\.javaScriptProxy\(\{\s*object: this\.bridge,\s*name: 'EVC',\s*methodList: this\.methods,\s*controller: this\.controller\s*\}\)/);
  assert.match(index, /this\.methods = evcMethods\(shell\.hotUpdate\);/);
  assert.match(index, /\.javaScriptAccess\(true\)/);
  assert.match(index, /\.domStorageAccess\(true\)/);
  assert.match(index, /\.fileAccess\(true\)/);
  assert.match(index, /\.onPageBegin\(/);
  assert.match(index, /\.onPageEnd\(/);
  assert.match(index, /\.onLoadIntercept\(/);
  assert.match(index, /\.onShowFileSelector\(/);
  assert.match(index, /onBackPress\(\): boolean \{[\s\S]*?this\.shell\.onBack\(\);[\s\S]*?return true;/);
  const bridge = read(ETS + "/shell/Bridge.ets");
  assert.match(bridge, /export const H5_METHODS: string\[\] = \['h5Info', 'h5Check', 'h5Download', 'h5Cancel', 'h5Apply', 'h5Ready'\];/);
  assert.match(bridge, /return hotUpdate \? EVC_METHODS : EVC_METHODS\.filter\(/);
  /* 开关：entry/build-profile.json5 默认开，Features.ets 读它。 */
  assert.match(read("APP/harmony/entry/build-profile.json5"), /"H5_HOT_UPDATE": true/);
  assert.match(read(ETS + "/shell/Features.ets"), /export const H5_HOT_UPDATE: boolean = BuildProfile\.H5_HOT_UPDATE === true;/);
});

test("onBle 的七种事件和 Android 一致；字段名一样", { skip: skipJava }, async () => {
  const java = read(JAVA);
  const javaTypes = new Set([...java.matchAll(/obj\.put\("t", "(\w+)"\);/g)].map((m) => m[1]));
  const rules = await loadRules("bridge-rules");
  assert.deepEqual([...javaTypes].sort(), [...rules.EVENT_TYPES].sort());
  assert.equal(rules.EVENT_TYPES.length, 7);
  const parse = (js) => {
    const m = /^onBle\((.*)\)$/s.exec(js);
    assert.ok(m, js);
    return JSON.parse(m[1]);
  };
  assert.deepEqual(parse(rules.noteEvent("蓝牙已断开")), { t: "note", s: "蓝牙已断开" });
  assert.deepEqual(parse(rules.pageEvent("scan")), { t: "page", s: "scan" });
  assert.deepEqual(parse(rules.scanEvent(true)), { t: "scan", on: true });
  assert.deepEqual(parse(rules.lineEvent("STAT A\t</script>\u2028x\"\\")), { t: "line", s: "STAT A\t</script>\u2028x\"\\" });
  assert.deepEqual(parse(rules.kindEvent("m01")), { t: "kind", s: "m01" });
  assert.deepEqual(parse(rules.exportEvent(false, "cancel")), { t: "export", ok: false, s: "cancel" });
  assert.deepEqual(parse(rules.devsEvent([new rules.FoundDevice("EVC_A1", "AA:BB", -61)])),
    { t: "devs", list: [{ name: "EVC_A1", addr: "AA:BB", rssi: -61 }] });
  /* Java 里放进 JSON 的字段。 */
  for (const key of ["name", "addr", "rssi", "list", "on", "ok", "s"]) assert.match(java, new RegExp('\\.put\\("' + key + '"'));
});

test("提示原句和 Android 的 note(\"…\") 逐字一致（页面按原句翻译），每一句鸿蒙都用到", { skip: skipJava }, async () => {
  const java = read(JAVA);
  const javaNotes = new Set([...java.matchAll(/note\("([^"]*)"/g)].map((m) => m[1]));
  const rules = await loadRules("bridge-rules");
  assert.deepEqual([...new Set(rules.NOTES)].sort(), [...javaNotes].sort());
  const ble = read(ETS + "/shell/BleLink.ets");
  const src = read(ETS + "/rules/bridge-rules.ts");
  for (const m of src.matchAll(/export const (NOTE_\w+): string = /g)) {
    assert.match(ble, new RegExp("\\b" + m[1] + "\\b"), m[1] + " 在 BleLink.ets 里没用到");
  }
});

test("行首表、可显示行、认类型和 Java 一样；用 M01 的表切行和 Java 的参照实现结果相同", { skip: skipJava }, async () => {
  const phone = await import("./helpers/m01-phone-layer.mjs");
  const f = await loadRules("frame");
  assert.deepEqual(f.FRAME_HEADS_AC06, phone.FRAME_HEADS_AC06);
  assert.deepEqual(f.FRAME_HEADS_M01, phone.FRAME_HEADS);
  assert.deepEqual([...f.KNOWN_AC06_PREFIXES].sort(), [...phone.AC06_KNOWN.prefixes].sort());
  assert.deepEqual([...f.KNOWN_AC06_EXACT].sort(), [...phone.AC06_KNOWN.exact].sort());
  assert.deepEqual([...f.KNOWN_M01_PREFIXES].sort(), [...phone.KNOWN_PREFIXES].sort());
  assert.deepEqual([...f.KNOWN_M01_EXACT].sort(), [...phone.KNOWN_EXACT].sort());
  const java = read(JAVA);
  assert.match(java, /private final byte\[\] rxBuf = new byte\[2048\];/);
  assert.equal(f.RX_CAPACITY, 2048);
  assert.match(java, /end - start > 380/);
  assert.equal(f.MAX_LINE_BYTES, 380);
  assert.match(java, /handler\.postDelayed\(flushIncoming, 120\);/);
  assert.equal(f.FLUSH_DELAY_MS, 120);
  assert.match(java, /line\.startsWith\("ACK SYS\\t"\) \|\| line\.startsWith\("ACK PORTS\\t"\)/);
  const enc = (s) => new TextEncoder().encode(s);
  for (const stream of [
    "ACK SYS\t1.3.6\t10\r\nACK PORTS\t10\t0000000000ACK PORT\t1\tIDLE\n",
    "ACK ORD\t3\t2\t1795000000\t1795003600\t1200\t800\tNONE\t3600\tCARD\tSTAT ORD PLUG 7\t-\r\n",
    "WCFG a\tbFLT 0\nAPDONE\nORDDONE\nTEL x\x00yOCFW 1\n",
    "\r\n\x00ACK AUTH OK\r\nACK CARDSET OK\nnot a line\n",
  ]) {
    const p = new f.FrameParser();
    p.setProfile("m01");
    const got = p.feed(enc(stream)).concat(p.pending() ? p.flush() : []).filter((e) => e.t === "line").map((e) => e.s);
    assert.deepEqual(got, phone.splitFrames(stream), JSON.stringify(stream));
  }
});

test("BLE 的服务和特征 UUID、先停扫等 200 ms、心跳 1 秒、STATUS 700 ms 最多 5 次、MTU 247 / 23、写失败 200 ms 再试", { skip: skipJava }, async () => {
  const java = read(JAVA);
  const ble = read(ETS + "/shell/BleLink.ets");
  for (const name of ["SERVICE", "TX", "RX"]) {
    const uuid = new RegExp("UUID " + name + ' = UUID\\.fromString\\("([0-9a-f-]+)"\\)').exec(java)[1];
    assert.match(ble, new RegExp("export const " + name + "_UUID: string = '" + uuid + "';"), name);
  }
  const b = await loadRules("bridge-rules");
  const w = await loadRules("write-queue");
  assert.match(java, /\}, 200\);\s*\}\s*private void closeGatt/);
  assert.equal(b.CONNECT_DELAY_MS, 200);
  assert.match(java, /handler\.postDelayed\(this, 1000\);/);
  assert.equal(b.HEARTBEAT_MS, 1000);
  assert.match(java, /statusTries >= 5/);
  assert.equal(b.STATUS_TRIES_MAX, 5);
  assert.match(java, /\}, 700\);/);
  assert.equal(b.STATUS_RETRY_MS, 700);
  assert.match(java, /gatt\.requestMtu\(247\);/);
  assert.equal(w.MTU_REQUEST, 247);
  assert.match(java, /private volatile int negotiatedMtu = 23;/);
  assert.equal(w.MTU_BASE, 23);
  assert.equal(w.WRITE_RETRY_MS, 200);
  assert.equal(w.payloadOf(23), 20);
  assert.equal(w.payloadOf(247), 244);
  /* 广播名前缀 EVC。 */
  assert.match(java, /private static final String PREFIX = "EVC";/);
  assert.equal((await loadRules("adv-name")).NAME_PREFIX, "EVC");
});

test("心跳一行和 Java 的 heartbeatLine 同样的分支", { skip }, async () => {
  const { heartbeatLine } = await loadRules("bridge-rules");
  const now = 1795000000123;
  assert.equal(heartbeatLine(false, false, now, 480), "HB");
  assert.equal(heartbeatLine(true, true, now, 480), "HB");
  assert.equal(heartbeatLine(true, false, now, 480), "HB\t1795000000\t480");
  assert.equal(heartbeatLine(true, false, now, -300), "HB\t1795000000\t-300");
  assert.equal(heartbeatLine(true, false, now, 0), "HB\t1795000000\t0");
  assert.equal(heartbeatLine(true, false, now, 900), "HB\t1795000000");
  assert.equal(heartbeatLine(true, false, now, -721), "HB\t1795000000");
  assert.equal(heartbeatLine(true, false, 1577836799000, 480), "HB");
  assert.equal(heartbeatLine(true, false, 2145916800000, 480), "HB");
});

test("界面热更新：包名正则、kind、上限、地址、超时和 Android 的 H5Updater.java 相同", { skip: skip || (hasRepoPath(JAVA_H5) ? false : "没有 Android 壳") }, async () => {
  const java = read(JAVA_H5);
  const h = await loadRules("h5-rules");
  const e = await loadRules("endpoints");
  const jstr = (name) => {
    const m = new RegExp("static final String " + name + ' = "((?:[^"\\\\]|\\\\.)*)";').exec(java);
    assert.ok(m, name);
    return m[1].replace(/\\\\/g, "\\").replace(/\\"/g, '"');
  };
  assert.equal(h.H5_NAME.source, /Pattern H5_NAME = Pattern\.compile\("(.*)"\);/.exec(java)[1].replace(/\\\\/g, "\\"));
  assert.equal(h.KIND, jstr("KIND"));
  assert.equal(e.H5_ROOT_URL, jstr("ROOT_URL"));
  assert.equal(h.LATEST_NAME, jstr("LATEST_NAME"));
  assert.equal(h.INDEX_NAME, jstr("INDEX_NAME"));
  assert.equal(h.MANIFEST_NAME, jstr("MANIFEST_NAME"));
  const jint = (name) => {
    const m = new RegExp("static final (?:int|long) " + name + " = ([0-9* ]+);").exec(java);
    assert.ok(m, name);
    return m[1].split("*").reduce((a, x) => a * Number(x.trim()), 1);
  };
  for (const name of ["REV_MAX", "ZIP_MAX_BYTES", "INDEX_MAX_BYTES", "MANIFEST_MAX_BYTES", "LATEST_MAX_BYTES",
    "LIST_MAX_BYTES", "SHA_MAX_BYTES", "META_HEAD_BYTES", "CHECK_TIMEOUT_MS", "DOWNLOAD_TIMEOUT_MS", "READY_TIMEOUT_MS",
    "UNCONFIRMED_BOOTS_MAX"]) {
    assert.equal(h[name], jint(name), name);
  }
  assert.equal(h.ZIP_MAX_BYTES, 8 * 1024 * 1024);
  assert.equal(h.INDEX_MAX_BYTES, 16 * 1024 * 1024);
  assert.equal(h.READY_TIMEOUT_MS, 10000);
  /* 目录列表那一行的正则和 Java 的 ROW 一样。 */
  const row = /Pattern ROW = Pattern\.compile\(\s*"([^"]*(?:\\"[^"]*)*)"\);/.exec(java);
  assert.ok(row);
  const src = read(ETS + "/rules/h5-rules.ts");
  const mine = /const ROW_SOURCE: string =\s*'([^']*)';/.exec(src)[1].replace(/\\\\/g, "\\");
  assert.equal(mine, row[1].replace(/\\\\/g, "\\").replace(/\\"/g, '"'));
  /* 回页面的原因码：Java 的 onError 里出现过的，鸿蒙都有。 */
  const shell = read(ETS + "/shell/H5Updater.ets");
  for (const reason of ["badfile", "busy", "storage", "offline", "http", "size", "sha", "zip", "base", "rev"]) {
    assert.ok(java.includes('"' + reason + '"'), reason);
    assert.ok(shell.includes("'" + reason + "'") || shell.includes('"' + reason + '"') || src.includes("'" + reason + "'"), reason);
  }
});

test("云端固件、联网充电桩：主机、端口、白名单、上限和 Android 相同；明文只放行这两个域名", { skip: skipJava }, async () => {
  const java = read(JAVA);
  const e = await loadRules("endpoints");
  const n = await loadRules("net-rules");
  assert.equal(e.CLOUD_HOST, /CLOUD_HOST = "([^"]+)";/.exec(java)[1]);
  assert.equal(e.CLOUD_PORT, Number(/CLOUD_PORT = (\d+);/.exec(java)[1]));
  assert.match(java, /CLOUD_MAX_BYTES = 1024 \* 1024;/);
  assert.equal(n.CLOUD_MAX_BYTES, 1024 * 1024);
  assert.match(java, /Executors\.newFixedThreadPool\(2\)/);
  assert.equal(n.NET_CONCURRENCY, 2);
  const allowed = /IOT_ALLOWED = \{([\s\S]*?)\};/.exec(java)[1];
  assert.deepEqual(e.IOT_ALLOWED, [...allowed.matchAll(/"([^"]+)"/g)].map((m) => m[1]));
  assert.match(java, /IOT_MAX_REQUEST = 4096;/);
  assert.equal(n.IOT_MAX_REQUEST, 4096);
  assert.match(java, /IOT_MAX_BYTES = 256 \* 1024;/);
  assert.equal(n.IOT_MAX_BYTES, 256 * 1024);
  /* 明文：Android 的 network_security_config.xml、鸿蒙的 network_config.json、endpoints.ts 同一组域名。 */
  const xml = read("APP/android/res/xml/network_security_config.xml");
  const androidHosts = [...xml.matchAll(/<domain includeSubdomains="false">([^<]+)<\/domain>/g)].map((m) => m[1]).sort();
  const cfg = JSON.parse(read("APP/harmony/entry/src/main/resources/base/profile/network_config.json"))["network-security-config"];
  assert.equal(cfg["base-config"].cleartextTrafficPermitted, false);
  const harmonyHosts = cfg["domain-config"].flatMap((d) => {
    assert.equal(d.cleartextTrafficPermitted, true);
    return d.domains.map((x) => {
      assert.equal(x["include-subdomains"], false);
      return x.name;
    });
  }).sort();
  assert.deepEqual(harmonyHosts, androidHosts);
  assert.deepEqual([...e.CLEARTEXT_HOSTS].sort(), androidHosts);
  /* 服务器地址只写在 endpoints.ts：shell/ 里不出现。 */
  for (const name of readdirSync(join(HARMONY, "entry/src/main/ets/shell"))) {
    const text = readFileSync(join(HARMONY, "entry/src/main/ets/shell", name), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
    assert.doesNotMatch(text, /evcity\.cc/, name);
  }
});

test("扫码：error 只有 Android QrScan 的那五种；回页面的写法一样", { skip: skip || (hasRepoPath(JAVA_QR) ? false : "没有 Android 壳") }, async () => {
  const java = read(JAVA_QR);
  const javaErrors = ["CANCEL", "DENIED", "NO_CAMERA", "BUSY", "FAILED"].map((k) => new RegExp("static final String " + k + ' = "(\\w+)";').exec(java)[1]);
  const b = await loadRules("bridge-rules");
  assert.deepEqual(b.SCAN_ERRORS, javaErrors);
  assert.equal(b.SCAN_TEXT_MAX, Number(/TEXT_MAX = (\d+);/.exec(java)[1]));
  assert.equal(b.SCAN_ID_MAX, Number(/ID_MAX = (\d+);/.exec(java)[1]));
  const calls = [];
  const window = { __evcScan: { done: (...a) => calls.push(a) } };
  new Function("window", b.scanDoneScript("q1", "SN123", ""))(window);
  new Function("window", b.scanDoneScript("q2", "", "weird"))(window);
  new Function("window", b.scanDoneScript("q3", "", ""))(window);
  new Function("window", b.scanDoneScript("q4", "a\u0000b", ""))(window);
  assert.deepEqual(calls, [["q1", "SN123", ""], ["q2", "", "failed"], ["q3", "", "failed"], ["q4", "ab", ""]]);
  /* 用系统默认扫码界面：不声明相机权限。 */
  assert.match(read(ETS + "/shell/QrScan.ets"), /scanBarcode\.startScanForResult\(this\.ctx, options\)/);
  assert.match(read(ETS + "/shell/QrScan.ets"), /scanTypes: \[scanCore\.ScanType\.QR_CODE\]/);
});

test("返回键：和 Android 同一句 evcTryBack 脚本、250 ms 防抖", { skip: skipJava }, async () => {
  const java = read(JAVA);
  const b = await loadRules("bridge-rules");
  const script = /evaluateJavascript\(\s*"(\(function\(\)\{try\{return !!\(window\.evcTryBack[^"]*)"/.exec(java)[1];
  assert.equal(b.BACK_SCRIPT, script);
  assert.match(java, /now - backHandledAt < 250/);
  assert.equal(b.BACK_DEBOUNCE_MS, 250);
  assert.equal(b.backHandled("true"), true);
  assert.equal(b.backHandled("false"), false);
  assert.equal(b.backHandled("null"), false);
});

test("导出文件名、状态栏颜色、密码表名和 Android 一样", { skip: skipJava }, async () => {
  const java = read(JAVA);
  const b = await loadRules("bridge-rules");
  assert.equal(b.EXPORT_DEFAULT_NAME, /clean = "([^"]+)";/.exec(java)[1]);
  assert.match(java, /text\.length\(\) > 2 \* 1024 \* 1024/);
  assert.equal(b.EXPORT_MAX_CHARS, 2 * 1024 * 1024);
  assert.equal(b.exportName("../a<b>.txt"), "ab.txt.json");
  assert.equal(b.exportName("C:\\x\\配置 1.JSON"), "配置 1.JSON");
  assert.equal(b.exportName(".hidden"), "evcity-ac06-oneclick.json");
  assert.equal(b.exportName(""), "evcity-ac06-oneclick.json");
  assert.equal(b.exportName("a".repeat(100)).length, 85);
  assert.equal(b.parseHexColor("#0a0B10"), 0x0a0b10);
  for (const bad of ["", "#fff", "0a0b10x", "#0a0b1g", "#0a0b100"]) assert.equal(b.parseHexColor(bad), -1, bad);
  assert.equal(b.colorText(0x0a0b10), "#0A0B10");
  assert.match(java, /getSharedPreferences\("evc_gate", MODE_PRIVATE\)/);
  assert.equal(b.GATE_STORE, "evc_gate");
  assert.equal(b.gateKeep("123456"), true);
  assert.equal(b.gateKeep("12345"), false);
});

test("app.json5：bundleName 是 com.evcity.acv2，versionName / versionCode 和 VERSION 一致", { skip }, () => {
  const app = read("APP/harmony/AppScope/app.json5");
  assert.match(app, /"bundleName": "com\.evcity\.acv2"/);
  const ver = repoVersion();
  if (!ver) return;
  assert.equal(/"versionName"\s*:\s*"([^"]*)"/.exec(app)[1], ver.app);
  assert.equal(/"versionCode"\s*:\s*(\d+)/.exec(app)[1], ver.build);
  /* 版本工具管着它（文件不在时跳过）。 */
  if (hasRepoPath("tools/version/versions.py")) {
    const py = read("tools/version/versions.py");
    assert.match(py, /'APP\/harmony\/AppScope\/app\.json5', 'HarmonyOS versionName'/);
    assert.match(py, /'APP\/harmony\/AppScope\/app\.json5', 'HarmonyOS versionCode'/);
    assert.match(py, /OPTIONAL_FILES = frozenset\(\[\s*'APP\/harmony\/AppScope\/app\.json5',/);
  }
});

test("module.json5：蓝牙权限带 reason / usedScene、有网络权限、不声明相机；reason 有中英文", { skip }, () => {
  const mod = read("APP/harmony/entry/src/main/module.json5");
  assert.match(mod, /"name": "ohos\.permission\.ACCESS_BLUETOOTH",\s*"reason": "\$string:reason_bluetooth",\s*"usedScene": \{/);
  assert.match(mod, /"name": "ohos\.permission\.INTERNET"/);
  assert.doesNotMatch(mod, /"name": "ohos\.permission\.CAMERA"/);
  assert.match(mod, /"pages": "\$profile:main_pages"/);
  for (const dir of ["base", "zh_CN", "en_US"]) {
    const res = JSON.parse(read("APP/harmony/entry/src/main/resources/" + dir + "/element/string.json"));
    const names = res.string.map((s) => s.name);
    for (const key of ["reason_bluetooth", "module_desc", "EntryAbility_desc", "EntryAbility_label"]) assert.ok(names.includes(key), dir + " " + key);
  }
  assert.deepEqual(JSON.parse(read("APP/harmony/entry/src/main/resources/base/profile/main_pages.json")).src, ["pages/Index"]);
});

test("签名材料不进仓库：build-profile.json5 的 signingConfigs 是空的；APP/harmony 里没有证书、密钥文件；界面产物被忽略", { skip }, () => {
  const profile = read("APP/harmony/build-profile.json5");
  assert.match(profile, /"signingConfigs": \[\]/);
  assert.doesNotMatch(profile, /storePassword|keyPassword|\.p12|\.p7b|\.cer/);
  const walk = (dir) => readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (["node_modules", "oh_modules", "build", ".hvigor"].includes(name)) return [];
    return statSync(full).isDirectory() ? walk(full) : [relative(HARMONY, full)];
  });
  for (const file of walk(HARMONY)) {
    assert.doesNotMatch(file, /\.(p12|cer|p7b|csr|jks|keystore|pem|key)$/i, file);
  }
  const ignore = read("APP/harmony/.gitignore");
  for (const line of ["/entry/src/main/resources/rawfile/web/", "build/", "oh_modules/", ".hvigor/", "*.p12", "*.p7b", "*.cer"]) {
    assert.ok(ignore.split("\n").includes(line), line);
  }
  /* 构建脚本不写 APP/android/assets、不碰签名目录。 */
  const sh = read("APP/harmony/build.sh");
  assert.match(sh, /EVC_UI_ASSETS_DIR="\$SRC" EVC_UI_DIST_DIR="\$TMP\/dist" npm run build --prefix "\$UI"/);
  assert.doesNotMatch(sh, /android\/signing/);
  assert.match(sh, /assembleHap --mode module -p product=default -p buildMode="\$MODE" --no-daemon/);
  /* 公开镜像只带 ui/ 和 ios/。 */
  if (hasRepoPath("APP/ios/mirror/mirror_ble.sh")) assert.doesNotMatch(read("APP/ios/mirror/mirror_ble.sh"), /harmony/);
});

test("ArkTS 严格模式的几条硬规矩：不用 any / unknown、不用 Function.apply / call / bind、不用 var", { skip }, () => {
  const dir = join(HARMONY, "entry/src/main/ets");
  const files = [];
  for (const sub of readdirSync(dir)) {
    for (const name of readdirSync(join(dir, sub))) files.push(join(dir, sub, name));
  }
  assert.ok(files.length >= 15);
  for (const file of files) {
    const code = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
    const rel = relative(HARMONY, file);
    assert.doesNotMatch(code, /:\s*any\b|\bas any\b|<any>|:\s*unknown\b/, rel);
    /* this.call(...) 是 H5Updater 自己的方法，不算。 */
    assert.doesNotMatch(code, /(?<!this)\.(apply|call|bind)\(/, rel);
    assert.doesNotMatch(code, /^\s*var\s/m, rel);
    if (rel.includes("/rules/")) assert.doesNotMatch(code, /@ohos\.|@kit\./, rel + "：rules/ 不能碰系统 API");
  }
});

test("APP/CLAUDE.md 的桥对齐规矩写上了鸿蒙的 Bridge.ets", { skip: skip || (hasRepoPath("APP/CLAUDE.md") ? false : "没有 APP/CLAUDE.md") }, () => {
  assert.match(read("APP/CLAUDE.md"), /APP\/harmony\/entry\/src\/main\/ets\/shell\/Bridge\.ets/);
});
