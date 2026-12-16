/* 联网桩的远程升级（AC-71，src/remote-fw.js、IotPile.vue、CloudFw.vue 的 url-only）：
 *   一、UpdateFirmware 请求体：发到远程 OCPP 接口，location 只能是升级服务器上那一款目录下的 .bin 完整 http 地址；
 *       5 个字段都是字符串，retrieveDate 是 "YYYY-MM-DD HH:MM:SS"（平台 HTTP 接口文档 20261201）。
 *   二、云端选包得到的地址形状（和下载用的 cloudUrl 同一个）。
 *   三、手机上的文件：名字、CRC、是哪种桩的固件；升级服务器上真有同一个文件才用它的地址，否则不能发。
 *   四、桩的类型：从 SN 猜、记住用户选的；在线 / 离线；界面不经蓝牙传文件、不向 8896 查固件。 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  KIND_STORE_KEY, SENT_UPDATE, UPDATE_RETRIES, UPDATE_RETRY_INTERVAL_S, fwUrlOk, guessKind, kindFor, loadKinds, localCheck,
  locateOnServer, reqUpdateFirmware, retrieveDateOf, saveKind,
} from "../src/remote-fw.js";
import { CLOUD_BASE, cloudDirPath, cloudUrl, crcHex } from "../src/cloud-fw.js";
import { IOT_API_BASE, actionNote, iotUrlAllowed, parseAction } from "../src/iot.js";
import { IOT_KEYS } from "../src/packs-iot.js";

const here = dirname(fileURLToPath(import.meta.url));
const ui = (path) => readFileSync(resolve(here, "..", path), "utf8");

const AC06_URL = "http://ftp.evcity.cc:8088/files/AC06/V3.05.00/V3.05.00_0093E971.bin";
const M01_URL = "http://ftp.evcity.cc:8088/files/M01/V3.05.01/V3.05.01_1A2B3C4D.bin";

/* ---- 一 ---- */
test("UpdateFirmware：sn、location、retries、retrieveDate、retryInterval；地址不对不发", () => {
  const body = reqUpdateFirmware("EVC_ABC123", AC06_URL, "ac06", Date.UTC(2026, 10, 30, 8, 0, 5, 123));
  assert.deepEqual(JSON.parse(body), {
    cmd: "UpdateFirmware",
    data: { sn: "EVC_ABC123", location: AC06_URL, retries: "3", retrieveDate: "2026-11-30 08:00:05", retryInterval: "60" },
  });
  /* 文档 20261201：5 个字段都必须有、都是字符串（和别的命令相反）；retrieveDate 是 2006-01-02 15:04:05 的写法（UTC）。 */
  const data = JSON.parse(reqUpdateFirmware("A1B2C3", AC06_URL, "ac06", Date.UTC(2026, 0, 2, 3, 4, 5))).data;
  assert.deepEqual(Object.keys(data).sort(), ["location", "retries", "retrieveDate", "retryInterval", "sn"]);
  for (const key of Object.keys(data)) assert.equal(typeof data[key], "string", key);
  assert.match(data.retrieveDate, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  assert.equal(data.retrieveDate, "2026-01-02 03:04:05");
  assert.equal(retrieveDateOf(Date.UTC(2026, 11, 31, 23, 59, 59, 999)), "2026-12-31 23:59:59");
  assert.match(data.retries, /^\d+$/);
  assert.match(data.retryInterval, /^\d+$/);
  assert.equal(UPDATE_RETRIES, 3);
  assert.equal(UPDATE_RETRY_INTERVAL_S, 60);
  assert.ok(iotUrlAllowed(IOT_API_BASE) && IOT_API_BASE === "http://ocpp.evcity.cc:8896/api", "发到远程 OCPP 接口");
  /* location 必须是升级服务器上这一款目录下 .bin 的完整 http 地址。 */
  for (const bad of [
    "", "V3.05.00_0093E971.bin", "/files/AC06/V3.05.00/V3.05.00_0093E971.bin", "ftp://ftp.evcity.cc/x.bin",
    "https://ftp.evcity.cc:8088/files/AC06/V3.05.00/a.bin", "http://ftp.evcity.cc:8088/files/AC06/V3.05.00/notes.html",
    "http://ftp.evcity.cc:8088/files/AC06/../M01/a.bin", "http://ftp.evcity.cc:8088/files/AC06/V3.05.00/a b.bin",
    "http://ocpp.evcity.cc:8896/api", "http://ocpp.evcity.cc:8896/files/AC06/a.bin", "http://evil.example/files/AC06/a.bin",
    "http://ftp.evcity.cc:8088/upgrade-1.0.4.tar.gz", "file:///sdcard/a.bin",
  ]) {
    assert.equal(fwUrlOk(bad, "ac06"), false, bad);
    assert.equal(reqUpdateFirmware("EVC_ABC123", bad, "ac06", 0), null, bad);
  }
  /* 不把 AC06 的包发给 M01，反过来也一样。 */
  assert.equal(fwUrlOk(AC06_URL, "m01"), false);
  assert.equal(fwUrlOk(M01_URL, "ac06"), false);
  assert.ok(fwUrlOk(M01_URL, "m01"));
  assert.ok(fwUrlOk(M01_URL, "m02"));
  assert.equal(fwUrlOk(AC06_URL, "m02"), false);
  assert.equal(reqUpdateFirmware("", AC06_URL, "ac06", 0), null);
});

/* ---- 二 ---- */
test("云端选包：CloudFw 的 url-only 不下载，交出 cloudUrl(href) 那一个完整地址", () => {
  const href = "/files/AC06/V3.05.00/V3.05.00_0093E971.bin";
  assert.equal(cloudUrl(href), AC06_URL);
  assert.ok(cloudUrl(href).startsWith(CLOUD_BASE + cloudDirPath("ac06")));
  const vue = ui("src/CloudFw.vue");
  assert.match(vue, /urlOnly: \{ type: Boolean, default: false \}/);
  assert.match(vue, /if \(props\.urlOnly\) \{[\s\S]*?emit\("picked", \{ name: item\.name, url: cloudUrl\(item\.href\)/);
  /* 蓝牙升级那条路照旧：下载、校验、emit loaded。 */
  assert.match(vue, /emit\("loaded", \{ name: item\.name, bytes: got\.bytes \}\)/);
  const pile = ui("src/IotPile.vue");
  assert.match(pile, /<CloudFw v-if="fwKind" :key="fwKind" :kind="fwKind" url-only/);
});

/* ---- 三 ---- */
function image(mark, extra) {
  const text = "\x00\x01junk" + mark + "3.05.00\x00" + (extra || "");
  return new Uint8Array([...text].map((c) => c.charCodeAt(0) & 0xFF));
}
function named(bytes, version) {
  return "V" + version + "_" + crcHex(bytes) + ".bin";
}

test("手机上的文件：名字要是 V<版本>_<CRC>.bin、内容的 CRC 对得上、是这种桩的固件", () => {
  const ac = image("AC06VER=");
  const name = named(ac, "3.05.00");
  assert.deepEqual(localCheck(name, ac, "ac06"), { version: "3.05.00", crc: crcHex(ac) });
  assert.match(localCheck("firmware.bin", ac, "ac06").error, /不是升级服务器上的写法/);
  assert.equal(localCheck(name, image("AC06VER=", "x"), "ac06").error, "文件内容和文件名里的 CRC 对不上");
  assert.equal(localCheck(name, ac, "m01").error, "这个文件不是摩托车桩 M01 的固件");
  const m = image("M01VER=");
  assert.equal(localCheck(named(m, "3.05.01"), m, "ac06").error, "这个文件不是汽车桩 AC06 的固件");
  const none = image("NOPE=");
  assert.equal(localCheck(named(none, "3.05.00"), none, "ac06").error, "认不出这个文件是哪种充电桩的固件");
  assert.equal(localCheck(name, new Uint8Array(0), "ac06").error, "文件内容和文件名里的 CRC 对不上");
});

function listing(entries) {
  return "<table>" + entries.map((e) => `<tr><td><a href="${e.href}">${e.name}</a></td><td class="size">${e.size || "目录"}</td></tr>`).join("") + "</table>";
}
function fakeServer(tree) {
  const asked = [];
  const get = async (url, kind) => {
    asked.push(url);
    const html = tree[url];
    if (html === undefined) return { status: 404, bytes: new Uint8Array(0), error: "" };
    return { status: 200, bytes: new TextEncoder().encode(html), error: "", total: 0 };
  };
  return { get, asked };
}

test("手机上的文件在升级服务器上找得到：用服务器上那一份的地址；找不到、服务器连不上都不能发", async () => {
  const ac = image("AC06VER=");
  const name = named(ac, "3.05.00");
  const top = cloudUrl("/files/AC06/");
  const folderHref = "/files/AC06/V3.05.00/";
  const server = fakeServer({
    [top]: listing([{ name: "V3.04.00/", href: "/files/AC06/V3.04.00/" }, { name: "V3.05.00/", href: folderHref }]),
    [cloudUrl(folderHref)]: listing([{ name, href: folderHref + name, size: "196 KB" }, { name: "notes.html", href: folderHref + "notes.html", size: "1 KB" }]),
  });
  const got = await locateOnServer("ac06", name, server.get);
  assert.deepEqual(got, { url: cloudUrl(folderHref + name) });
  assert.ok(fwUrlOk(got.url, "ac06"));
  assert.ok(server.asked.every((u) => u.startsWith(CLOUD_BASE + "/files/")), "只问升级服务器，不问 8896");
  assert.ok(JSON.parse(reqUpdateFirmware("EVC_A", got.url, "ac06", 0)).data.location === got.url);

  /* 老写法的版本文件夹（V3.0.9）也认：3.0.9 = 3.00.09。 */
  const old = image("AC06VER=", "old");
  const oldName = named(old, "3.0.9");
  const oldServer = fakeServer({
    [top]: listing([{ name: "V3.0.9/", href: "/files/AC06/V3.0.9/" }]),
    [cloudUrl("/files/AC06/V3.0.9/")]: listing([{ name: oldName, href: "/files/AC06/V3.0.9/" + oldName }]),
  });
  assert.deepEqual(await locateOnServer("ac06", oldName, oldServer.get), { url: cloudUrl("/files/AC06/V3.0.9/" + oldName) });

  /* 版本文件夹没有、文件夹里没有这个名字（或者同名不同 CRC）：不能经 OCPP 升级。 */
  const nothing = "升级服务器上没有这个文件，手机上的文件不能经 OCPP 升级。请用云端固件，或用蓝牙连接后升级";
  const other = fakeServer({ [top]: listing([{ name: "V3.04.00/", href: "/files/AC06/V3.04.00/" }]) });
  assert.equal((await locateOnServer("ac06", name, other.get)).error, nothing);
  const missing = fakeServer({ [top]: listing([{ name: "V3.05.00/", href: folderHref }]), [cloudUrl(folderHref)]: listing([{ name: "V3.05.00_FFFFFFFF.bin", href: folderHref + "V3.05.00_FFFFFFFF.bin" }]) });
  assert.equal((await locateOnServer("ac06", name, missing.get)).error, nothing);
  /* 名字不对、服务器连不上：给原因，不发。 */
  assert.match((await locateOnServer("ac06", "my.bin", server.get)).error, /不是升级服务器上的写法/);
  const down = { get: async () => ({ status: 0, bytes: null, error: "network" }) };
  const fail = await locateOnServer("ac06", name, down.get);
  assert.ok(fail.error && !fail.url);
});

/* ---- 四 ---- */
test("桩的类型：EVCM 开头是 M01、EVC_ 开头是 AC06，猜不出让用户选；选过就记住（单独的键，不动已添加的列表）", () => {
  assert.equal(guessKind("EVCM_A1B2C3"), "m01");
  assert.equal(guessKind("evcm02_a1b2c3"), "m02");
  assert.equal(guessKind("EVCM02"), "");
  assert.equal(guessKind("evc_a1b2c3"), "ac06");
  assert.equal(guessKind("B60007"), "");
  const data = {};
  const store = { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v; } };
  assert.equal(kindFor("B60007", loadKinds(store)), "");
  saveKind(store, "B60007", "m02");
  assert.equal(kindFor("B60007", loadKinds(store)), "m02");
  saveKind(store, "B60007", "m01");
  assert.equal(kindFor("B60007", loadKinds(store)), "m01");
  assert.equal(kindFor("EVCM_X", loadKinds(store)), "m01");
  saveKind(store, "EVC_Y", "m01");
  assert.equal(kindFor("EVC_Y", loadKinds(store)), "m01", "用户选的优先于猜的");
  assert.deepEqual(Object.keys(data), [KIND_STORE_KEY]);
  data[KIND_STORE_KEY] = "{bad";
  assert.deepEqual(loadKinds(store), {});
});

test("界面：离线不能升级；发 UpdateFirmware 走 iotPost 到远程 OCPP 接口，不经蓝牙；12 种语言", () => {
  const pile = ui("src/IotPile.vue");
  assert.match(pile, /<p v-if="!online" class="note warn">\{\{ t\('充电桩离线，不能远程升级'\) \}\}<\/p>\s*<template v-else>/);
  assert.match(pile, /:disabled="fwBusy \|\| !online" @click="sendUpdate"/);
  const start = pile.indexOf("async function sendUpdate(");
  const body = pile.slice(start, pile.indexOf("\n}\n", start));
  assert.match(body, /if \(!pick \|\| fwBusy\.value \|\| !online\.value\) return;/);
  assert.match(body, /reqUpdateFirmware\(props\.sn, pick\.url, fwKind\.value/);
  assert.match(body, /iotPost\(IOT_API_BASE, body\)/);
  assert.ok(!/OTASTART|OTADATA|send\(|bridge\(\)/.test(pile), "不经蓝牙传文件");
  assert.ok(!/8896/.test(ui("src/remote-fw.js").replace(/\/\*[\s\S]*?\*\//g, "")), "不向 8896 查固件");
  /* 用到的中文都在 packs-iot.js 里（12 种语言在 iot.test.mjs 里核对）。 */
  const CJK = /[一-鿿]/;
  const used = new Set();
  for (const m of pile.matchAll(/\bt\('([^']+)'/g)) if (CJK.test(m[1])) used.add(m[1]);
  for (const m of pile.slice(pile.indexOf("<script")).replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/"([^"\n]+)"/g)) if (CJK.test(m[1])) used.add(m[1]);
  for (const m of ui("src/remote-fw.js").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/"([^"\n]+)"/g)) if (CJK.test(m[1])) used.add(m[1]);
  for (const key of used) assert.ok(IOT_KEYS.includes(key), "packs-iot.js 里没有：" + key);
  /* 应答（文档 20261201）：下发成功只说“已下发”；客户端不存在（data.type error）是离线；下发失败、字段错误照原文。 */
  assert.match(body, /actionNote\(parseAction\(result\.body\), SENT_UPDATE\)/);
  assert.match(SENT_UPDATE, /已下发/);
  assert.match(SENT_UPDATE, /不等充电桩确认/);
  assert.ok(IOT_KEYS.includes(SENT_UPDATE));
  const echo = { sn: "A1B2C3", location: AC06_URL, retries: "3", retrieveDate: "2026-12-01 12:00:00", retryInterval: "60" };
  assert.deepEqual(actionNote(parseAction(JSON.stringify({ success: true, message: "下发成功", data: echo })), SENT_UPDATE),
    { text: SENT_UPDATE, vars: null, warn: false });
  assert.equal(actionNote(parseAction(JSON.stringify({ success: false, message: "客户端不存在", data: { type: "error" } })), SENT_UPDATE).text,
    "平台上这台充电桩不在线，命令没有下发");
  for (const msg of ["下发失败", "retrieveDate字段格式错误", "retries字段错误", "Invalid value for location"]) {
    assert.deepEqual(actionNote(parseAction(JSON.stringify({ success: false, message: msg, data: msg === "下发失败" ? echo : {} })), SENT_UPDATE),
      { text: "服务器没有接受：{msg}", vars: { msg }, warn: true }, msg);
  }
});

/* ---- t443u：远程升级下发之前也核对型号 ---- */
import { verifyCloudPick } from "../src/remote-fw.js";
import { fwImage } from "./helpers/fw-image.mjs";

test("t443u 云端选的包：下载核对长度、CRC、型号，过了才能下发；错型号、坏块、下不到都不下发", async () => {
  const good = fwImage("ac06");
  const goodName = named(good, "3.05.00");
  const url = (name, dir = "AC06") => CLOUD_BASE + "/files/" + dir + "/V3.05.00/" + name;
  const serve = (bytes, status = 200) => async (u, type) => {
    assert.equal(type, "bin");
    return { status, bytes, error: "", total: bytes.length };
  };
  assert.deepEqual(await verifyCloudPick("ac06", { name: goodName, url: url(goodName) }, serve(good)), { ok: true });
  /* 服务器上的文件其实是 M01 的（放错了目录）。 */
  const m = fwImage("m01");
  const mName = named(m, "3.05.00");
  const m02 = fwImage("m02");
  const name02 = named(m02, "3.05.00");
  assert.match(localCheck(mName, m, "m02").error, /M02 兼容标记/);
  assert.equal(localCheck(name02, m02, "m02").crc, crcHex(m02));
  assert.match((await verifyCloudPick("m02", { name: mName, url: url(mName, "M01") }, serve(m))).error, /M02 兼容标记/);
  assert.deepEqual(await verifyCloudPick("m02", { name: name02, url: url(name02, "M01") }, serve(m02)), { ok: true });
  assert.match((await verifyCloudPick("ac06", { name: mName, url: url(mName) }, serve(m))).error, /M01 的固件，不能升级到汽车充电桩 AC06/);
  /* 型号块坏了。 */
  const bad = fwImage("ac06", { inv: 1 });
  const badName = named(bad, "3.05.00");
  assert.equal((await verifyCloudPick("ac06", { name: badName, url: url(badName) }, serve(bad))).error, "文件里的固件型号块坏了，不是能用的充电桩固件");
  /* 内容和文件名里的 CRC 对不上、下载失败：不下发。 */
  assert.ok((await verifyCloudPick("ac06", { name: goodName, url: url(goodName) }, serve(m))).error);
  assert.ok((await verifyCloudPick("ac06", { name: goodName, url: url(goodName) }, serve(new Uint8Array(0), 404))).error);
  /* 地址不在这一款的目录里：不去下载。 */
  let asked = 0;
  const r = await verifyCloudPick("ac06", { name: goodName, url: url(goodName, "M01") }, async () => { asked++; return {}; });
  assert.equal(r.error, "这个地址不是升级服务器上的固件，不能下发");
  assert.equal(asked, 0);
  /* 手机上的文件：型号块坏了直接拒。 */
  assert.equal(localCheck(badName, bad, "ac06").error, "文件里的固件型号块坏了，不是能用的充电桩固件");
  assert.deepEqual(localCheck(goodName, good, "ac06"), { version: "3.05.00", crc: crcHex(good) });
  assert.equal(localCheck(mName, m, "ac06").error, "这个文件不是汽车桩 AC06 的固件");
  /* 页面：云端选的包先核对再放进“已选”。 */
  const pile = ui("src/IotPile.vue");
  assert.match(pile, /async function onCloudPicked\(item\) \{[\s\S]*?verifyCloudPick\(kind, pick, \(url, type\) => cloudGet\(url, type\)\.promise\)[\s\S]*?fwPick\.value = pick;/);
  assert.ok(IOT_KEYS.includes("正在核对云端固件"));
});
