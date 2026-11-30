/* WiFi 的 IP 设置（3.05.00，src/wifi-ip.js；AC06 和 M01 的 WiFi 页共用）的主机测试：
 *
 *     node --test APP/ui/test/wifi-ip.test.mjs
 *
 * 校验规则和固件的 wifi_ip.c 同一套；假桩按固件 wb2.c 的规则应答（3.04 及更早一声不吭）；
 * 12 种语言配齐；两款固件认这两条命令、应答的写法和这里解析的一样（公开镜像仓里没有固件，跳过）。 */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  WIFI_IP_FIELDS, WIFI_IP_KEYS, WIFI_IP_WHY, blankWifiIp, checkWifiIp, maskPrefix, parseIpv4, parseWipLine,
  readWifiIp, sameWifiIp, saveWifiIp, wifiIpCommand,
} from "../src/wifi-ip.js";
import { WIFI_IP_LANGS, WIFI_IP_ROWS, wifiIpPacks } from "../src/packs-wifiip.js";
import { languages, translate } from "../src/i18n.js";
import { m01Translate } from "../src/m01/t.js";
import { hasKey as m01HasKey } from "../src/m01/i18n.js";
import { CAPS } from "../src/m01/fw-compat.js";
import { parseAuthLine } from "../src/auth.js";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../..");
const pick = (path) => {
  const full = resolve(root, path);
  return existsSync(full) ? readFileSync(full, "utf8") : null;
};
const ui = (path) => readFileSync(resolve(here, "..", path), "utf8");

const GOOD = { mode: "static", ip: "192.168.1.50", mask: "255.255.255.0", gw: "192.168.1.1", dns: "8.8.8.8" };

test("点分十进制：严格，和固件 wifi_ip_parse4 一样", () => {
  assert.deepEqual(parseIpv4("192.168.1.50"), [192, 168, 1, 50]);
  assert.deepEqual(parseIpv4("0.0.0.0"), [0, 0, 0, 0]);
  assert.deepEqual(parseIpv4("255.255.255.255"), [255, 255, 255, 255]);
  for (const bad of ["", "1.2.3", "1.2.3.4.5", "1.2.3.256", "01.2.3.4", "1.2.3.4 ", " 1.2.3.4", "1..3.4",
    "a.b.c.d", "1.2.3.-4", "1922.1.1.1", "1.2.3.4.", null, undefined, 12]) {
    assert.equal(parseIpv4(bad), null, String(bad));
  }
  assert.equal(maskPrefix("255.255.255.0"), 24);
  assert.equal(maskPrefix("255.255.255.252"), 30);
  assert.equal(maskPrefix("255.0.0.0"), 8);
  for (const bad of ["255.255.255.254", "255.255.255.255", "0.0.0.0", "255.0.255.0", "x"]) {
    assert.equal(maskPrefix(bad), 0, bad);
  }
});

test("整套设置的校验：DHCP 不看地址；手动时每一项各有原因，空着的提示填全", () => {
  assert.equal(checkWifiIp(blankWifiIp()), null);
  assert.equal(checkWifiIp({ mode: "dhcp", ip: "junk" }), null);
  assert.equal(checkWifiIp(GOOD), null);
  assert.equal(checkWifiIp({ ...GOOD, ip: " 192.168.1.50 " }), null, "首尾空白去掉");
  const cases = [
    [{ ...GOOD, ip: "" }, "ip", WIFI_IP_WHY.empty],
    [{ ...GOOD, dns: "" }, "dns", WIFI_IP_WHY.empty],
    [{ ...GOOD, ip: "192.168.1.256" }, "ip", WIFI_IP_WHY.ip],
    [{ ...GOOD, ip: "192.168.1.0" }, "ip", WIFI_IP_WHY.ip],
    [{ ...GOOD, ip: "192.168.1.255" }, "ip", WIFI_IP_WHY.ip],
    [{ ...GOOD, ip: "127.0.0.5", gw: "127.0.0.1", mask: "255.0.0.0" }, "ip", WIFI_IP_WHY.ip],
    [{ ...GOOD, ip: "224.1.1.5", gw: "224.1.1.1" }, "ip", WIFI_IP_WHY.ip],
    [{ ...GOOD, mask: "255.255.0.255" }, "mask", WIFI_IP_WHY.mask],
    [{ ...GOOD, mask: "255.255.255.255" }, "mask", WIFI_IP_WHY.mask],
    [{ ...GOOD, gw: "192.168.2.1" }, "gw", WIFI_IP_WHY.gw],
    [{ ...GOOD, gw: "192.168.1.50" }, "gw", WIFI_IP_WHY.gw],
    [{ ...GOOD, dns: "0.0.0.0" }, "dns", WIFI_IP_WHY.dns],
    [{ ...GOOD, dns: "255.255.255.255" }, "dns", WIFI_IP_WHY.dns],
  ];
  for (const [cfg, field, why] of cases) {
    assert.deepEqual(checkWifiIp(cfg), { field, why }, JSON.stringify(cfg));
    assert.equal(wifiIpCommand(cfg), null, "填错的不发");
  }
  /* DNS 可以不在本网段，可以就是网关。 */
  assert.equal(checkWifiIp({ ...GOOD, dns: "192.168.1.1" }), null);
  assert.equal(checkWifiIp({ mode: "static", ip: "10.20.30.40", mask: "255.0.0.0", gw: "10.0.0.1", dns: "114.114.114.114" }), null);
});

test("命令和应答：WIPSET 的写法、ACK WIP / ACK WIPSET 的解析", () => {
  assert.equal(wifiIpCommand(blankWifiIp()), "WIPSET\tDHCP");
  assert.equal(wifiIpCommand(GOOD), "WIPSET\tSTATIC\t192.168.1.50\t255.255.255.0\t192.168.1.1\t8.8.8.8");
  assert.deepEqual(parseWipLine("ACK WIP DHCP"), { kind: "get", cfg: blankWifiIp() });
  assert.deepEqual(parseWipLine("ACK WIP STATIC 192.168.1.50 255.255.255.0 192.168.1.1 8.8.8.8\r\n"),
    { kind: "get", cfg: GOOD });
  assert.deepEqual(parseWipLine("ACK WIPSET OK"), { kind: "set", ok: true });
  assert.deepEqual(parseWipLine("ACK WIPSET FAIL"), { kind: "set", ok: false, word: "FAIL" });
  assert.deepEqual(parseWipLine("ACK WIPSET AUTH"), { kind: "set", ok: false, word: "AUTH" });
  assert.deepEqual(parseWipLine("ACK WIPSET BUSY"), { kind: "set", ok: false, word: "BUSY" });
  for (const other of ["ACK WIP STATIC 1.2.3", "ACK WIP STATIC 192.168.1.50 255.255.255.0 10.0.0.1 8.8.8.8",
    "ACK WIPX", "WCFG UP shop", "ACK WSAVE OK", "", null]) {
    assert.equal(parseWipLine(other), null, String(other));
  }
  /* 没鉴权的应答由 auth.js 先认出来，补发这条命令。 */
  assert.deepEqual(parseAuthLine("ACK WIPSET AUTH"), { kind: "need", cmd: "WIPSET" });
  assert.ok(sameWifiIp({ mode: "dhcp", ip: "1.2.3.4" }, blankWifiIp()));
  assert.ok(!sameWifiIp(GOOD, { ...GOOD, dns: "1.1.1.1" }));
});

/* 假桩：按 wb2.c 的规矩。opts.old 是 3.04 及更早（不认，不回）；opts.fail 桩回 FAIL；
 * opts.drop 回 OK 但没存。 */
function makePile(opts = {}) {
  const pile = { cfg: blankWifiIp(), sent: [] };
  function answer(command) {
    if (opts.old) return null;
    if (command === "WIPGET") {
      const c = pile.cfg;
      return c.mode === "dhcp" ? "ACK WIP DHCP" : ["ACK WIP STATIC", c.ip, c.mask, c.gw, c.dns].join(" ");
    }
    if (!command.startsWith("WIPSET\t")) return null;
    const part = command.split("\t").slice(1);
    let want = null;
    if (part.length === 1 && part[0] === "DHCP") want = blankWifiIp();
    else if (part.length === 5 && part[0] === "STATIC") {
      want = { mode: "static", ip: part[1], mask: part[2], gw: part[3], dns: part[4] };
      if (checkWifiIp(want)) want = null;
    }
    if (!want || opts.fail) return "ACK WIPSET FAIL";
    if (!opts.drop) pile.cfg = want;
    return "ACK WIPSET OK";
  }
  pile.io = {
    waitMs: 5,
    alive: () => !opts.gone,
    ask: async (command, accept) => {
      pile.sent.push(command);
      const line = answer(command);
      return line != null && accept(line) ? line : null;
    },
  };
  return pile;
}

test("读：新固件回设置；老固件不回 = 不支持；断了 = gone", async () => {
  const pile = makePile();
  assert.deepEqual(await readWifiIp(pile.io), { state: "ok", cfg: blankWifiIp() });
  pile.cfg = { ...GOOD };
  assert.deepEqual(await readWifiIp(pile.io), { state: "ok", cfg: GOOD });
  const old = makePile({ old: true });
  assert.deepEqual(await readWifiIp(old.io), { state: "silent" });
  assert.deepEqual(old.sent, ["WIPGET", "WIPGET"], "问两次，不多问");
  assert.deepEqual(await readWifiIp(makePile({ gone: true }).io), { state: "gone" });
});

test("存：先校验，不对不发；对了 WIPSET 再读回核对；FAIL、没存、老固件各有结果", async () => {
  const pile = makePile();
  assert.deepEqual(await saveWifiIp({ ...pile.io, cfg: { ...GOOD, gw: "10.0.0.1" } }),
    { state: "invalid", field: "gw", why: WIFI_IP_WHY.gw });
  assert.deepEqual(pile.sent, [], "填错的一条命令都不发");
  assert.deepEqual(await saveWifiIp({ ...pile.io, cfg: GOOD }), { state: "ok", cfg: GOOD });
  assert.deepEqual(pile.sent, [wifiIpCommand(GOOD), "WIPGET"]);
  assert.deepEqual(pile.cfg, GOOD);
  assert.deepEqual(await saveWifiIp({ ...pile.io, cfg: blankWifiIp() }), { state: "ok", cfg: blankWifiIp() });
  assert.equal(pile.cfg.mode, "dhcp");
  const fail = makePile({ fail: true });
  assert.deepEqual(await saveWifiIp({ ...fail.io, cfg: GOOD }), { state: "fail", cfg: blankWifiIp() });
  const drop = makePile({ drop: true });
  assert.deepEqual(await saveWifiIp({ ...drop.io, cfg: GOOD }), { state: "fail", cfg: blankWifiIp() });
  assert.deepEqual(await saveWifiIp({ ...makePile({ old: true }).io, cfg: GOOD }), { state: "silent" });
  assert.deepEqual(await saveWifiIp({ ...makePile({ gone: true }).io, cfg: GOOD }), { state: "gone" });
});

test("12 种语言配齐，键和 wifi-ip.js 的一致；两款页面上用到的都有译文", () => {
  assert.deepEqual(WIFI_IP_ROWS.map((row) => row[0]), WIFI_IP_KEYS);
  for (const row of WIFI_IP_ROWS) assert.equal(row.length, WIFI_IP_LANGS.length + 1, row[0]);
  const langs = languages.map((item) => item.code || item.id || item).filter((code) => code !== "zh");
  for (const lang of WIFI_IP_LANGS) {
    assert.ok(langs.includes(lang), lang);
    for (const key of WIFI_IP_KEYS) {
      assert.ok(wifiIpPacks[lang][key], lang + " " + key);
      assert.ok(translate(lang, key), lang + " " + key);
      if (key !== "DNS") assert.notEqual(translate(lang, key), key, "没有译文：" + lang + " " + key);
      assert.ok(m01Translate(lang, key), "M01 页面也查得到：" + lang + " " + key);
      assert.ok(m01HasKey(lang, key), "M01 自己的表里也有：" + lang + " " + key);
    }
  }
  for (const why of Object.values(WIFI_IP_WHY)) assert.ok(WIFI_IP_KEYS.includes(why), why);
  assert.deepEqual(WIFI_IP_FIELDS, ["ip", "mask", "gw", "dns"]);
  /* 两个页面里 t('…') 用到的这一块的文字都在表里。 */
  for (const file of ["src/App.vue", "src/m01/M01App.vue"]) {
    const text = ui(file);
    for (const key of ["IP 设置", "自动获取（DHCP）", "手动设置", "保存 IP 设置", "正在读取 IP 设置",
      "这台充电桩的固件还没有 IP 设置，升级固件后可以设置",
      "默认自动获取。只用于 WiFi 联网，断电后仍然有效。保存后充电桩会按新设置重新连接 WiFi"]) {
      assert.ok(text.includes("t('" + key + "')"), file + " " + key);
    }
  }
});

test("M01 的能力位 wifiIp 和 ble_caps.h 对得上", () => {
  const cap = CAPS.find((item) => item.key === "wifiIp");
  assert.ok(cap && cap.bit === 13 && cap.since === "3.05.00");
  const header = ui("test/fixtures/m01/ble_caps.h");
  assert.match(header, /#define BLE_CAP_WIFI_IP\s+13u\s+\/\* 3\.05\.00 /);
  assert.match(header, /1uL << BLE_CAP_WIFI_IP/);
  assert.match(ui("src/m01/M01App.vue"), /can\("wifiIp"\)/);
});

test("两款固件认 WIPGET / WIPSET，应答的写法和这里解析的一样（公开仓没有固件就跳过）", (t) => {
  const files = ["AC06/app/src/wb2.c", "M01/app/src/wb2.c"].map((path) => [path, pick(path)]);
  const lib = [pick("AC06/service/src/wifi_ip.c"), pick("M01/service/src/wifi_ip.c")];
  if (files.some(([, text]) => text === null) || lib.some((text) => text === null)) {
    t.skip("没有固件源码（公开镜像仓）");
    return;
  }
  for (const [path, wb2] of files) {
    assert.match(wb2, /strcmp\(text, "WIPGET"\) == 0 \|\| strncmp\(text, "WIPSET\\t", 7\) == 0/, path);
    for (const reply of ["ACK WIPSET OK", "ACK WIPSET FAIL"]) assert.ok(wb2.includes('"' + reply + '"'), path + " " + reply);
  }
  for (const text of lib) {
    assert.ok(text.includes('"ACK WIP DHCP"') && text.includes('"ACK WIP STATIC %s %s %s %s"'));
    /* 安信可 WB2（Combo 指令）：AT+WSDHCP 设 IP，DNS 另用 AT+WDNS；不再用庆科的 AT+WJAPIP。 */
    assert.ok(text.includes('"AT+WSDHCP=0,%s,%s,%s"') && text.includes('"AT+WSDHCP=1"'));
    assert.ok(text.includes('"AT+WDNS=%s"') && !text.includes("AT+WJAPIP="));
  }
  assert.equal(lib[0], lib[1], "AC06 和 M01 的 wifi_ip.c 是同一份规则");
  /* 协议文档里的样例行，App 都解析得了。 */
  const doc = pick("M01/文档/04-协议/M01蓝牙协议.md");
  const samples = [...doc.matchAll(/`(ACK WIP(?:SET)? [^`<]+)`/g)].map((m) => m[1]);
  assert.ok(samples.length >= 3, "协议文档里没有 ACK WIP 的样例");
  for (const line of samples) assert.notEqual(parseWipLine(line), null, line);
});

test("t439u：手动 IP 的四格是一张两列表（AC06、M01 一样），说明紧跟在 DHCP / 手动两个选项下面", () => {
  const css = ui("src/App.vue");
  assert.match(css, /\.wip-grid \{ display: grid; grid-template-columns: minmax\(0, max-content\) minmax\(0, 1fr\);/);
  assert.match(css, /\.wip-row \{ display: contents; \}/);
  for (const file of ["src/App.vue", "src/m01/M01App.vue"]) {
    const vue = ui(file);
    const pair = vue.indexOf("@click=\"setWipMode('static')\"");
    const note = vue.indexOf("t('默认自动获取。只用于 WiFi 联网，断电后仍然有效。保存后充电桩会按新设置重新连接 WiFi')");
    const grid = vue.indexOf('<div v-if="wipForm.mode === \'static\'" class="wip-grid">');
    const save = vue.indexOf('@click="saveWip"');
    assert.ok(pair > 0 && pair < note && note < grid && grid < save, file + ": " + [pair, note, grid, save].join(","));
    assert.match(vue.slice(grid, save), /<label v-for="key in WIFI_IP_FIELDS" :key="key" class="wip-row">/);
  }
});
