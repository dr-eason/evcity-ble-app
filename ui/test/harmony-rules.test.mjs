/* 鸿蒙壳 rules/*.ts 的行为（纯逻辑，node 直接跑；helpers/harmony-rules.mjs）：分帧、写队列、广播名、
 * 云端固件 / 联网充电桩的地址规则、热更新的解析和选版状态机（在临时目录里用 node:fs 实现 H5Fs）、zip 目录检查。
 * 用例对照 Android 的 MainActivity.java / H5Updater.java 和 iOS 的 Core/Tests/EVCCoreTests。
 *
 *     node --test APP/ui/test/harmony-rules.test.mjs
 *
 * 没有 APP/harmony（公开镜像仓、老提交）时整份跳过。 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRules, skipHarmony as skip } from "./helpers/harmony-rules.mjs";

const enc = (s) => new TextEncoder().encode(s);

test("text：UTF-8 编解码、base64、十六进制和 node 的结果一样；坏字节解成 U+FFFD", { skip }, async () => {
  const t = await loadRules("text");
  for (const s of ["", "HB", "充电桩 ✓", "😀x", "a\u0000b"]) {
    assert.deepEqual(Buffer.from(t.utf8Encode(s)), Buffer.from(s, "utf8"), s);
    assert.equal(t.utf8Decode(enc(s)), s);
  }
  assert.deepEqual([...t.utf8Encode("\uD800")], [0xEF, 0xBF, 0xBD]);
  for (const bad of [[0xFF], [0xC0, 0x80], [0xE0, 0x80, 0x80], [0xED, 0xA0, 0x80], [0xE4, 0xB8], [0xF5, 0x80, 0x80, 0x80]]) {
    assert.ok(t.utf8Decode(new Uint8Array(bad)).includes("�"), JSON.stringify(bad));
  }
  for (let n = 0; n < 7; n++) {
    const bytes = new Uint8Array([...Array(n).keys()].map((i) => (i * 97 + 13) & 0xFF));
    assert.equal(t.base64Encode(bytes), Buffer.from(bytes).toString("base64"));
  }
  assert.equal(t.hex(new Uint8Array([0, 15, 255])), "000fff");
  const js = t.jsString("a\"b\\c\n </script>");
  assert.equal(new Function("return " + js)(), "a\"b\\c\n </script>");
  assert.ok(!js.includes("</"));
});

test("frame：AC06 的行连在一起也切得开；WCFG 里的 CFG 不切；0x00 换回逗号；不认识的行丢掉；认出类型发一次 kind", { skip }, async () => {
  const f = await loadRules("frame");
  const p = new f.FrameParser();
  const out = p.feed(enc("\r\nSTAT A NONE 00:00:00 0 0 0 0 0 0 0 0 V3.07.00WCFG ssid\tpwACK WSAVE OK\nAT+BLESEND=hi\nOCPP ws://a\x00b\r\n"));
  assert.deepEqual(out.map((e) => [e.t, e.s]), [
    ["kind", "ac06"],
    ["line", "STAT A NONE 00:00:00 0 0 0 0 0 0 0 0 V3.07.00"],
    ["line", "WCFG ssid\tpw"],
    ["line", "ACK WSAVE OK"],
    ["line", "OCPP ws://a,b"],
  ]);
  assert.equal(p.pending(), 0);
  /* 第二行状态不再发 kind。 */
  assert.deepEqual(p.feed(enc("STAT B\n")).map((e) => e.t), ["line"]);
  /* 一行拆在两个通知里：先留着，下一段来了拼上。 */
  assert.deepEqual(p.feed(enc("LIVE 1 2")), []);
  assert.ok(p.pending() > 0);
  assert.deepEqual(p.feed(enc(" 3\n")).map((e) => e.s), ["LIVE 1 2 3"]);
  /* 凑不齐：120 ms 后整段收尾。 */
  p.feed(enc("IMAX 32"));
  assert.deepEqual(p.flush().map((e) => e.s), ["IMAX 32"]);
  /* 太长（> 380 字节）、不可显示的行丢掉。 */
  assert.deepEqual(p.feed(enc("ACK " + "x".repeat(400) + "\n")), []);
  assert.deepEqual(p.feed(enc("ACK \u0001\n")), []);
  assert.deepEqual(p.feed(new Uint8Array([0x41, 0x43, 0x4B, 0x20, 0xFF, 0x0A])), []);
  /* M01：ACK SYS 认成 m01、换表；M01 的表里没有 PLUG / ORD，订单行不被切开。 */
  const m = new f.FrameParser();
  const got = m.feed(enc("ACK SYS\t1.3.6\t10\nACK ORD\t1\tSTAT ORD PLUG\n"));
  assert.deepEqual(got.map((e) => [e.t, e.s]), [["kind", "m01"], ["line", "ACK SYS\t1.3.6\t10"], ["line", "ACK ORD\t1\tSTAT ORD PLUG"]]);
  assert.equal(m.profile, "m01");
  assert.equal(m.statSeen, true);
  /* resetLink 之后重新认。 */
  m.resetLink();
  assert.equal(m.statSeen, false);
  assert.equal(f.knownLine("CARD", "ac06"), true);
  assert.equal(f.knownLine("CARD", "m01"), false);
  assert.equal(f.knownLine("PLUG 1", "ac06"), true);
  assert.equal(f.knownLine("ACK X", "m01"), true);
  assert.equal(f.kindOfStatus("ACK PORTS\t10"), "m01");
  assert.equal(f.kindOfStatus("ACK SYS 1"), "");
});

test("write-queue：末尾补 \\n、按 MTU-3（不小于 20）切片、放回队首", { skip }, async () => {
  const w = await loadRules("write-queue");
  const q = new w.WriteQueue();
  q.enqueue("A".repeat(25));
  q.enqueue("HB");
  const first = q.next(w.payloadOf(23));
  assert.equal(first.length, 20);
  const second = q.next(20);
  assert.equal(new TextDecoder().decode(second), "AAAAA\n");
  q.putBack(second);
  assert.equal(new TextDecoder().decode(q.next(244)), "AAAAA\n");
  assert.equal(new TextDecoder().decode(q.next(244)), "HB\n");
  assert.equal(q.next(244), null);
  assert.equal(w.sendable("STATUS"), true);
  for (const bad of ["", "A\nB", "A\rB"]) assert.equal(w.sendable(bad), false, JSON.stringify(bad));
});

test("adv-name：广播完整名优先于系统缓存名，再取简称；EVC 前缀不分大小写", { skip }, async () => {
  const a = await loadRules("adv-name");
  const adv = new Uint8Array([2, 0x01, 0x06, 6, 0x08, ...enc("EVC_S"), 9, 0x09, ...enc("EVCM_123")]);
  assert.equal(a.nameFromAdv(adv), "EVCM_123");
  assert.equal(a.nameFromAdv(new Uint8Array([6, 0x08, ...enc("EVC_S")])), "EVC_S");
  assert.equal(a.nameFromAdv(new Uint8Array([9, 0x09, 0x41])), "");
  assert.equal(a.deviceName("EVC_SYS", adv), "EVCM_123");
  for (const [cached, live] of [["EVCM_A1B2C3", "EVCM02_A1B2C3"], ["EVCM02_A1B2C3", "EVCM_A1B2C3"]]) {
    assert.equal(a.deviceName(cached, new Uint8Array([1 + live.length, 0x09, ...enc(live)])), live);
    assert.equal(a.deviceName(cached, new Uint8Array([6, 0x08, ...enc("EVC_S")])), cached);
    assert.ok(a.isEvcName(live));
  }
  assert.equal(a.deviceName("", adv), "EVCM_123");
  assert.equal(a.isEvcName("evc_abc"), true);
  assert.equal(a.isEvcName("XEVC"), false);
  assert.equal(a.isEvcName(""), false);
});

test("net-rules：云端固件地址（用例同 iOS 的 testCloudRulesAllowed / Blocked）", { skip }, async () => {
  const n = await loadRules("net-rules");
  for (const ok of [
    "http://ftp.evcity.cc:8088/files/AC06/",
    "http://ftp.evcity.cc:8088/files/M01/V1.0.0/",
    "http://ftp.evcity.cc:8088/files/AC06/V3.0.9/V3.0.9_0093E971.bin",
    "http://ftp.evcity.cc:8088/files/AC06/V3.0.9/%E7%89%88%E6%9C%AC%E5%8D%87%E7%BA%A7%E8%AF%B4%E6%98%8E.html",
    "http://ftp.evcity.cc:8088/files/Android%20APP/V3.07/latest.json",
  ]) assert.equal(n.cloudUrl(ok), ok, ok);
  assert.equal(n.cloudUrl("http://ftp.evcity.cc:8088/files/a.bin#x"), "http://ftp.evcity.cc:8088/files/a.bin");
  for (const bad of [
    "", "https://ftp.evcity.cc:8088/files/AC06/", "HTTP://ftp.evcity.cc:8088/files/AC06/", "ftp://ftp.evcity.cc:8088/files/AC06/",
    "file:///files/AC06/", "http://ftp.evcity.cc/files/AC06/", "http://ftp.evcity.cc:80/files/AC06/",
    "http://ftp.evcity.cc:8089/files/AC06/", "http://example.com:8088/files/AC06/", "http://8.210.219.113:8088/files/AC06/",
    "http://sub.ftp.evcity.cc:8088/files/AC06/", "http://evcity.cc:8088/files/AC06/",
    "http://ftp.evcity.cc.example.com:8088/files/AC06/", "http://ftp.evcity.cc:8088@example.com/files/AC06/",
    "http://user:pass@ftp.evcity.cc:8088/files/AC06/", "http://user@ftp.evcity.cc:8088/files/AC06/",
    "http://ftp.evcity.cc:8088", "http://ftp.evcity.cc:8088/", "http://ftp.evcity.cc:8088/files",
    "http://ftp.evcity.cc:8088/file/AC06/", "http://ftp.evcity.cc:8088/upload/files/",
    "http://ftp.evcity.cc:8088/files/../etc/passwd", "http://ftp.evcity.cc:8088/files/AC06/..",
    "http://ftp.evcity.cc:8088/files/%2e%2e/secret", "http://ftp.evcity.cc:8088/files/AC06/%2E./x",
    "http://ftp.evcity.cc:8088/files/AC06/..%2Fx", "http://ftp.evcity.cc:8088\\@example.com/files/",
    "http://ftp.evcity.cc:8088/files/a\\..\\b", "http://ftp.evcity.cc:8088/files/a b", "http://ftp.evcity.cc:8088/files/a\nb",
    " http://ftp.evcity.cc:8088/files/AC06/", "ftp.evcity.cc:8088/files/AC06/", "/files/AC06/",
    "http://ftp.evcity.cc:8088/files/%zz", "http://ftp.evcity.cc:8088/files/" + "a".repeat(2048),
  ]) assert.equal(n.cloudUrl(bad), null, bad);
});

test("net-rules：联网充电桩只认白名单里的那一个地址；请求体 1..4096 字节；回页面的脚本", { skip }, async () => {
  const n = await loadRules("net-rules");
  assert.equal(n.iotUrl("http://ocpp.evcity.cc:8896/api"), "http://ocpp.evcity.cc:8896/api");
  for (const bad of ["", "http://ocpp.evcity.cc:8896/api/", "https://ocpp.evcity.cc:8896/api", "http://ocpp.evcity.cc/api",
    "http://ocpp.evcity.cc:8899/api", "http://user@ocpp.evcity.cc:8896/api", "http://ocpp.evcity.cc:8896/api?x=1",
    "http://iot.cn.gcss.hk:8846/api", "http://ftp.evcity.cc:8088/files/"]) {
    assert.equal(n.iotUrl(bad), null, bad);
  }
  assert.equal(n.iotBodyError("{}"), "");
  assert.equal(n.iotBodyError(""), "too large");
  assert.equal(n.iotBodyError("a".repeat(4097)), "too large");
  assert.equal(n.iotBodyError("中".repeat(1366)), "too large");
  const calls = [];
  const window = { __evcIot: { done: (...a) => calls.push(["iot", ...a]) }, __evcCloud: { done: (...a) => calls.push(["done", ...a]), prog: (...a) => calls.push(["prog", ...a]) } };
  new Function("window", n.iotDoneScript("i1", 200, "{\"a\":1}", ""))(window);
  new Function("window", n.cloudDoneScript("c1", 0, "", "blocked"))(window);
  new Function("window", n.cloudProgScript("c1", 10, 100))(window);
  assert.deepEqual(calls, [["iot", "i1", 200, "{\"a\":1}", ""], ["done", "c1", 0, "", "blocked"], ["prog", "c1", 10, 100]]);
  assert.equal(n.cleanNetId("x".repeat(200)).length, 128);
});

const SHA = "a".repeat(64);
const latest = (o) => JSON.stringify({ kind: "evcity-ac-h5", base: "3.07", rev: 3, file: "EVCITY-AC_H5_V3.07.r3.zip", sha256: SHA, size: 1000, ...o });

test("h5-rules：包名、manifest、latest.json、.sha256、目录列表的解析和 Java 一样严", { skip }, async () => {
  const h = await loadRules("h5-rules");
  assert.deepEqual({ ...h.parseName("EVCITY-AC_H5_V3.07.r12.zip") }, { base: "3.07", rev: 12 });
  for (const bad of ["EVCITY-AC_H5_V3.07.r03.zip", "EVCITY-AC_H5_V3.07.r1234567.zip", "EVCITY-AC_H5_V3.7.0.r1.zip", "x.zip"]) {
    assert.equal(h.parseName(bad), null, bad);
  }
  assert.equal(h.folderUrl("3.07"), "http://ftp.evcity.cc:8088/files/Android%20APP/V3.07/");
  assert.equal(h.folderUrl("3"), null);
  assert.deepEqual({ ...h.parseManifest('{"kind":"evcity-ac-h5","base":"3.07","rev":2}') }, { base: "3.07", rev: 2 });
  for (const bad of ['{"kind":"evcity-ac-h5","base":"3.07","rev":"2"}', '{"kind":"evcity-ac-h5","base":"3.07","rev":2.0}',
    '{"kind":"x","base":"3.07","rev":2}', '{"kind":"evcity-ac-h5","base":"3.07","rev":-1}', "[]", "{", '{"kind":"evcity-ac-h5","base":"3.07","rev":01}']) {
    assert.equal(h.parseManifest(bad), null, bad);
  }
  assert.equal(h.parseLatest(latest({}), "3.07").rev, 3);
  assert.equal(h.parseLatest(latest({ extra: [1, { a: null }] }), "3.07").size, 1000);
  for (const o of [{ base: "3.06" }, { file: "EVCITY-AC_H5_V3.07.r4.zip" }, { sha256: "A".repeat(64) }, { size: 0 },
    { size: 8 * 1024 * 1024 + 1 }, { size: "1000" }, { rev: "3" }, { kind: "evcity" }]) {
    assert.equal(h.parseLatest(latest(o), "3.07"), null, JSON.stringify(o));
  }
  assert.equal(h.parseShaLine(SHA + "  EVCITY-AC_H5_V3.07.r3.zip\n", "EVCITY-AC_H5_V3.07.r3.zip"), SHA);
  assert.equal(h.parseShaLine(SHA + " EVCITY-AC_H5_V3.07.r3.zip\n", "EVCITY-AC_H5_V3.07.r3.zip"), null);
  assert.equal(h.parseShaLine(SHA + "  other.zip\n", "EVCITY-AC_H5_V3.07.r3.zip"), null);
  const html = "<table>" + ["EVCITY-AC_H5_V3.07.r1.zip", "EVCITY-AC_H5_V3.07.r5.zip", "EVCITY-AC_H5_V3.06.r9.zip", "sub", "a.apk"]
    .map((n, i) => `<tr><td><a href="${n}">${n}</a></td><td class="size">${i === 3 ? "目录" : "1 KB"}</td></tr>`).join("") + "</table>";
  const names = h.parseListing(html);
  assert.deepEqual(names, ["EVCITY-AC_H5_V3.07.r1.zip", "EVCITY-AC_H5_V3.07.r5.zip", "EVCITY-AC_H5_V3.06.r9.zip"]);
  assert.equal(h.latestNameOf(names, "3.07"), "EVCITY-AC_H5_V3.07.r5.zip");
  assert.equal(h.parseListing("<html>nothing</html>"), null);
  assert.deepEqual(h.parseListing("<table></table>"), []);
  const st = h.parseState('{"rev":3,"size":10,"pending":3,"boots":1,"bad":[2,2,"x",4]}');
  assert.deepEqual({ rev: st.rev, size: st.size, pending: st.pending, boots: st.boots, bad: st.bad }, { rev: 3, size: 10, pending: 3, boots: 1, bad: [2, 4] });
  assert.equal(h.stateJson(st), '{"rev":3,"size":10,"pending":3,"boots":1,"bad":[2,4]}\n');
  assert.equal(h.parseState("garbage").rev, -1);
  assert.equal(h.checkJson("3.07", null, 0, -1, false), '{"ok":true,"base":"3.07","latest":-1,"current":0,"staged":-1,"hasNew":false,"file":"","size":0}');
  assert.deepEqual(JSON.parse(h.infoJson(2, true, true, false)), { rev: 2, src: "hot", reloaded: true, rolledBack: false });
  assert.equal(h.progressPercent(50, 100), 50);
  assert.equal(h.progressPercent(100, 100), 99);
  assert.equal(h.insideDir("file:///d/h5/current/index.html", "/d/h5/current"), true);
  for (const bad of ["file:///d/h5/current/../x.html", "file:///d/h5/currentx/index.html", "file://host/d/h5/current/a",
    "file:///d/h5/current/%2e%2e/x", "file:///d/h5/current", "https://d/h5/current/a", "file:///d/h5/current\\a"]) {
    assert.equal(h.insideDir(bad, "/d/h5/current"), false, bad);
  }
});

/* H5Fs 在 node 里的实现。 */
function nodeFs() {
  return {
    isDir: (p) => existsSync(p) && statSync(p).isDirectory(),
    isFile: (p) => existsSync(p) && statSync(p).isFile(),
    exists: (p) => existsSync(p),
    size: (p) => (existsSync(p) && statSync(p).isFile() ? statSync(p).size : -1),
    readSmall: (p, limit) => (existsSync(p) && statSync(p).isFile() && statSync(p).size <= limit ? new Uint8Array(readFileSync(p)) : null),
    readHead: (p, n) => (existsSync(p) ? new Uint8Array(readFileSync(p).subarray(0, n)) : null),
    writeFile: (p, d) => { writeFileSync(p, d); return true; },
    mkdirs: (p) => { mkdirSync(p, { recursive: true }); return true; },
    rename: (a, b) => { try { renameSync(a, b); return true; } catch (e) { return false; } },
    deleteTree: (p) => rmSync(p, { recursive: true, force: true }),
    list: (p) => (existsSync(p) && statSync(p).isDirectory() ? readdirSync(p) : null),
  };
}
function putUi(dir, base, rev, extra = "") {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), `<!doctype html><meta name="evc-h5" content="${base}.r${rev}">${extra}`);
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({ kind: "evcity-ac-h5", base, rev }));
}

test("h5-rules 状态机：切换、报到、两次启动没报到退回、坏名单、换了基座清空（builtin/ 留着）", { skip }, async () => {
  const h = await loadRules("h5-rules");
  const fs = nodeFs();
  const root = mkdtempSync(join(tmpdir(), "evc-h5-"));
  const h5 = join(root, "h5");
  try {
    /* 没有热更新：用内置的。 */
    assert.equal(h.resolvePick(fs, h5, "3.07", 0, true).hot(), false);
    /* 切到 r1：current/ 是 r1，还没报到。 */
    putUi(join(h5, "staging/new"), "3.07", 1);
    assert.equal(h.commitDir(fs, h5, join(h5, "staging/new"), 1), true);
    let st = h.readState(fs, h5);
    assert.equal(st.pending, 1);
    let pick = h.resolvePick(fs, h5, "3.07", 0, true);
    assert.equal(pick.hot(), true);
    assert.equal(pick.rev, 1);
    h.confirmRev(fs, h5, 1);
    assert.equal(h.readState(fs, h5).pending, -1);
    /* 再切到 r2：r1 留成 previous/。连着两次启动没报到 → 第三次退回 r1，r2 进坏名单。 */
    putUi(join(h5, "staging/new"), "3.07", 2);
    assert.equal(h.commitDir(fs, h5, join(h5, "staging/new"), 2), true);
    assert.ok(existsSync(join(h5, "previous/index.html")));
    assert.equal(h.resolvePick(fs, h5, "3.07", 0, true).rev, 2);
    assert.equal(h.resolvePick(fs, h5, "3.07", 0, true).rev, 2);
    pick = h.resolvePick(fs, h5, "3.07", 0, true);
    assert.equal(pick.rolledBack, true);
    assert.equal(pick.rev, 1);
    st = h.readState(fs, h5);
    assert.deepEqual(st.bad, [2]);
    /* 10 秒没报到的退回：没有 previous/ 就回内置。 */
    pick = h.rollbackRev(fs, h5, "3.07", 0, 1);
    assert.equal(pick.hot(), false);
    assert.deepEqual(h.readState(fs, h5).bad, [2, 1]);
    /* index.html 被改过（大小不对）：不合格，删掉回内置。 */
    putUi(join(h5, "staging/new"), "3.07", 3);
    assert.equal(h.commitDir(fs, h5, join(h5, "staging/new"), 3), true);
    writeFileSync(join(h5, "current/index.html"), readFileSync(join(h5, "current/index.html"), "utf8") + "tampered");
    assert.equal(h.resolvePick(fs, h5, "3.07", 0, true).hot(), false);
    assert.ok(!existsSync(join(h5, "current")));
    /* 装了别的基座的安装包：热更新全清，builtin/ 留着。 */
    putUi(join(h5, "builtin"), "3.08", 0);
    putUi(join(h5, "staging/new"), "3.07", 4);
    assert.equal(h.commitDir(fs, h5, join(h5, "staging/new"), 4), true);
    assert.equal(h.resolvePick(fs, h5, "3.08", 0, true).hot(), false);
    assert.deepEqual(readdirSync(h5), ["builtin"]);
    /* 修订号不大于内置的不算数。 */
    putUi(join(h5, "current"), "3.08", 0);
    assert.equal(h.qualify(fs, join(h5, "current"), "3.08", 0, [], -1), h.NOT_OK);
    assert.equal(h.qualify(fs, join(h5, "current"), "3.09", 0, [], -1), h.OTHER_BASE);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

/* 最小的 STORED zip（够 zip-dir 检查用）。 */
function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function makeZip(entries, opts = {}) {
  const locals = [];
  const cens = [];
  let offset = 0;
  for (const [name, text, localName] of entries) {
    const data = Buffer.from(text);
    const nm = Buffer.from(name);
    const lnm = Buffer.from(localName || name);
    const crc = crc32(data);
    const loc = Buffer.alloc(30);
    loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(20, 4); loc.writeUInt16LE(opts.flags || 0, 6); loc.writeUInt16LE(0, 8);
    loc.writeUInt32LE(crc, 14); loc.writeUInt32LE(data.length, 18); loc.writeUInt32LE(data.length, 22);
    loc.writeUInt16LE(lnm.length, 26);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(opts.flags || 0, 8);
    cen.writeUInt16LE(opts.method || 0, 10); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nm.length, 28); cen.writeUInt32LE(offset, 42);
    locals.push(loc, lnm, data);
    cens.push(cen, nm);
    offset += 30 + lnm.length + data.length;
  }
  const cd = Buffer.concat(cens);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, end]));
}

test("zip-dir：只收正好 index.html + manifest.json 两个条目的包", { skip }, async () => {
  const z = await loadRules("zip-dir");
  const good = makeZip([["index.html", "<meta>"], ["manifest.json", "{}"]]);
  const r = z.checkH5Zip(good);
  assert.equal(r.ok, true);
  assert.deepEqual(r.entries.map((e) => e.name), ["index.html", "manifest.json"]);
  const bad = {
    "三个条目": makeZip([["index.html", "a"], ["manifest.json", "{}"], ["x.js", "1"]]),
    "一个条目": makeZip([["index.html", "a"]]),
    "带路径": makeZip([["../index.html", "a"], ["manifest.json", "{}"]]),
    "子目录": makeZip([["web/index.html", "a"], ["manifest.json", "{}"]]),
    "重名": makeZip([["index.html", "a"], ["index.html", "b"]]),
    "空文件": makeZip([["index.html", ""], ["manifest.json", "{}"]]),
    "manifest 太大": makeZip([["index.html", "a"], ["manifest.json", "x".repeat(4097)]]),
    "加密": makeZip([["index.html", "a"], ["manifest.json", "{}"]], { flags: 1 }),
    "压缩方式不认": makeZip([["index.html", "a"], ["manifest.json", "{}"]], { method: 12 }),
    "本地头名字不一样": makeZip([["index.html", "a", "evil.html"], ["manifest.json", "{}"]]),
    "截断": good.slice(0, good.length - 30),
    "不是 zip": enc("hello world, definitely not a zip file"),
  };
  for (const [what, bytes] of Object.entries(bad)) assert.equal(z.checkH5Zip(bytes).ok, false, what);
  /* 真的热更新包的样子：sha256 和 node 算的一样（壳里用 cryptoFramework 算，这里只核 hex）。 */
  const t = await loadRules("text");
  assert.equal(t.hex(new Uint8Array(createHash("sha256").update(good).digest())), createHash("sha256").update(good).digest("hex"));
});
