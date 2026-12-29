import { pbkdf2Sync, randomBytes, randomInt } from "node:crypto";
/* 合并后的外壳（App.vue）：扫描页的类型标签、点了交给哪个模块、连上后按状态行核对和换模块、
 * 记住类型、M01 模块断开回扫描页、两个模块共用一个语言设置。
 *
 * 把真的 App.vue 和 m01/M01App.vue 在 node 里跑起来（helpers/mount-shell.mjs）。对面是两种假桩：
 * M01 用 helpers/m01-fw-versions.mjs（按 M01 固件的规矩回），AC06 只回状态和密码。手机那一层照
 * MainActivity：连上报 page "charge"、自己发 STATUS、看到第一行状态报 {t:"kind"}（kindFromNative
 * 为 false 时不报，验证界面自己也认）；断开报 page "scan" 和“蓝牙已断开”。 */
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { mountShell, textOf } from "./helpers/mount-shell.mjs";
import { createPile } from "./helpers/m01-fw-versions.mjs";
import { APP_VERSION } from "../src/m01/fw-compat.js";
import { typeFromStatus } from "../src/devtype.js";
import { LAYOUT_IDS } from "../src/skin.js";

mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1795000000000 });

async function flush() {
  for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r));
}
async function run(ms) {
  for (let t = 0; t < ms; t += 50) {
    mock.timers.tick(50);
    await flush();
  }
}

function ac06Pile() {
  const log = [];
  return {
    log,
    reply(command) {
      log.push(command);
      const part = command.split("\t");
      if (part[0] === "STATUS") return ["STAT A NONE 00:00:00 0 0 0 0 0 0 0 0 V2.8.1"];
      if (part[0] === "AUTH") return [part[1] === "123456" ? "ACK AUTH OK" : "ACK AUTH FAIL"];
      return [];
    },
  };
}

/* devices：[{ name, addr, kind: "ac06" | "m01" | "m02" }]。 */
async function setup(devices, opts = {}) {
  const piles = {};
  devices.forEach((d) => {
    piles[d.addr] = d.kind === "ac06" ? ac06Pile() : createPile(APP_VERSION, { caps: "FF" });
  });
  let app = null;
  let linked = "";
  let seq = 0;
  const kindFromNative = opts.kindFromNative !== false;
  const deliver = (addr, lines) => {
    const mySeq = seq;
    const device = devices.find((d) => d.addr === addr);
    lines.forEach((line, i) => setTimeout(() => {
      if (mySeq !== seq || linked !== addr) return;
      if (line.startsWith("ACK SYS\t") && (device.kind === "m02" || device.model)) {
        line += "\t" + (device.model || "M02");
      }
      const kind = typeFromStatus(line);
      if (kind && kindFromNative && !piles[addr].kindSent) {
        piles[addr].kindSent = true;
        app.vm.handle({ t: "kind", s: kind === "m02" ? "m01" : kind });
      }
      app.vm.handle({ t: "line", s: line });
    }, 40 + 30 * i));
  };
  app = await mountShell({
    pins: opts.pins || {},
    store: opts.store || {},
    onSend: (command) => { if (linked) deliver(linked, piles[linked].reply(command)); },
    onConnect: (addr) => {
      seq++;
      const mySeq = seq;
      setTimeout(() => {
        if (mySeq !== seq) return;
        linked = addr;
        piles[addr].kindSent = false;
        app.vm.handle({ t: "page", s: "charge" });
        deliver(addr, piles[addr].reply("STATUS"));
      }, 100);
    },
    onDisconnect: () => {
      seq++;
      linked = "";
      app.vm.handle({ t: "page", s: "scan" });
      app.vm.handle({ t: "note", s: "蓝牙已断开" });
    },
  });
  app.vm.handle({ t: "devs", list: devices.map((d, i) => ({ name: d.name, addr: d.addr, rssi: -50 - i })) });
  await flush();
  return { app, piles, linkedAddr: () => linked };
}

function profileCalls(app) {
  return app.calls.filter((c) => c[0] === "setProfile" || c[0] === "connect" || c[0] === "disconnect")
    .map((c) => c.join(" "));
}

test("扫描页：每张卡写是哪种桩；EVC_ 的老 M01 按记住的类型写", async () => {
  const { app } = await setup([
    { name: "EVCMA1B2C3", addr: "AA:00:00:00:00:01", kind: "m01" },
    { name: "EVC_ABC123", addr: "AA:00:00:00:00:02", kind: "ac06" },
    { name: "EVC_OLD001", addr: "AA:00:00:00:00:03", kind: "m01" },
    { name: "EVC-XYZ", addr: "AA:00:00:00:00:04", kind: "ac06" },
  ], { store: { "dev-type:AA:00:00:00:00:03": "m01" } });
  const text = app.text();
  assert.equal((text.match(/摩托车充电桩/g) || []).length, 2, text);
  assert.equal((text.match(/AC Charger/g) || []).length, 1, text);
  assert.equal((text.match(/连接后识别/g) || []).length, 1, text);
  assert.equal(app.byClass("kind-m01").length, 2);
  assert.equal(app.byClass("kind-ac06").length, 1);
  assert.equal(app.byClass("kind-unknown").length, 1);
});

/* EVCM_ 加 6 位是 M01 现在的广播名（11 个字符），EVCM 加 6 位是 60fcf5d 那版测试固件，两种一样对待。 */
for (const m01Name of ["EVCM_A1B2C3", "EVCMA1B2C3"]) test("点 " + m01Name + " 的桩：先设 M01 的行首表再连，进 M01 模块（AC06 样式的标签栏），记住类型", async () => {
  const { app, piles } = await setup([{ name: m01Name, addr: "AA:00:00:00:00:11", kind: "m01" }],
    { pins: { "AA:00:00:00:00:11": "123456" } });
  app.click(m01Name);
  await run(8000);
  assert.deepEqual(profileCalls(app).slice(0, 2), ["setProfile m01", "connect AA:00:00:00:00:11"]);
  const text = app.text();
  assert.ok(text.includes("10 路充电桩"), text.slice(0, 300));
  assert.ok(text.includes("立即充电") && text.includes("充电记录") && text.includes("设置"), "标签栏");
  assert.ok(piles["AA:00:00:00:00:11"].log.includes("AUTH\t123456"));
  assert.equal(app.store.get("dev-type:AA:00:00:00:00:11"), "m01");
  assert.equal(app.calls.filter((c) => c[0] === "disconnect").length, 0, "名字对了不用换模块");
  app.close();
});

test("EVC_ 的老 M01（没重刷）：先按 AC06 连，状态行是 ACK SYS，断开、换 M01 模块重连；下次扫描写 M01", async () => {
  const addr = "AA:00:00:00:00:21";
  const { app, piles } = await setup([{ name: "EVC_OLD021", addr, kind: "m01" }], { pins: { [addr]: "123456" } });
  assert.ok(app.text().includes("AC Charger"));
  app.click("AC Charger OLD021");
  await run(10000);
  assert.deepEqual(profileCalls(app).slice(0, 5), [
    "setProfile ac06", "connect " + addr, "disconnect", "setProfile m01", "connect " + addr,
  ]);
  const text = app.text();
  assert.ok(text.includes("10 路充电桩"), text.slice(0, 300));
  assert.ok(!text.includes("最大电流"), "没有留在 AC06 的页面上");
  assert.ok(piles[addr].log.filter((c) => c === "AUTH\t123456").length >= 1);
  assert.equal(app.store.get("dev-type:" + addr), "m01");
  /* 断开回扫描页：这一台现在写摩托车充电桩。 */
  app.click("断开蓝牙");
  await run(500);
  assert.ok(app.text().includes("摩托车充电桩"), app.text().slice(0, 300));
  assert.ok(app.text().includes("扫描充电桩") || app.text().includes("停止扫描"));
  app.close();
});

test("手机那一层不报 kind（老 iOS 外壳）：界面自己看第一行状态，照样换到 M01", async () => {
  const addr = "AA:00:00:00:00:22";
  const { app } = await setup([{ name: "EVC_OLD022", addr, kind: "m01" }],
    { pins: { [addr]: "123456" }, kindFromNative: false });
  app.click("AC Charger OLD022");
  await run(10000);
  assert.ok(app.text().includes("10 路充电桩"));
  assert.equal(app.store.get("dev-type:" + addr), "m01");
  app.close();
});

test("老 M01 没存密码：AC06 的密码页上输的密码带到 M01 模块，不用再输", async () => {
  const addr = "AA:00:00:00:00:23";
  const { app, piles } = await setup([{ name: "EVC_OLD023", addr, kind: "m01" }]);
  app.click("AC Charger OLD023");
  await flush();
  assert.ok(app.text().includes("管理员密码") || app.text().includes("6 位"), app.text().slice(0, 300));
  /* 密码页没有输入框了：在自己画的数字键盘上按六个键，满 6 位自动核对，不用再点「连接」。 */
  assert.equal(app.inputs().length, 0);
  for (const digit of "123456") {
    app.click((n) => String(n.props.class || "").split(" ").includes("pin-key") && textOf(n) === digit);
    await flush();
  }
  await run(10000);
  assert.ok(app.text().includes("10 路充电桩"), app.text().slice(0, 300));
  assert.ok(piles[addr].log.includes("AUTH\t123456"));
  app.close();
});

test("名字是 EVCM 却回 STAT（AC06）：换回 AC06 的页面", async () => {
  const addr = "AA:00:00:00:00:31";
  const { app, piles } = await setup([{ name: "EVCMWRONG1", addr, kind: "ac06" }], { pins: { [addr]: "123456" } });
  app.click("EVCMWRONG1");
  await run(10000);
  assert.deepEqual(profileCalls(app).slice(0, 5), [
    "setProfile m01", "connect " + addr, "disconnect", "setProfile ac06", "connect " + addr,
  ]);
  assert.equal(app.store.get("dev-type:" + addr), "ac06");
  assert.ok(!app.text().includes("10 路充电桩"));
  assert.ok(piles[addr].log.includes("AUTH\t123456"));
  app.close();
});

test("名字认不出：先连上看状态行（不进密码页），认出来再交给对的模块", async () => {
  const addr = "AA:00:00:00:00:41";
  const { app } = await setup([{ name: "EVC-ODD", addr, kind: "m01" }], { pins: { [addr]: "123456" } });
  app.click("EVC-ODD");
  await run(50);
  assert.ok(app.text().includes("正在连接，识别充电桩类型"), app.text().slice(0, 300));
  assert.deepEqual(profileCalls(app), ["setProfile ac06", "connect " + addr]);
  await run(150);
  /* 连上了（page "charge"）也不进 AC06 的密码页。 */
  assert.ok(!app.text().includes("管理员密码"), app.text().slice(0, 300));
  await run(10000);
  assert.ok(app.text().includes("10 路充电桩"));
  assert.equal(app.store.get("dev-type:" + addr), "m01");
  app.close();
});

test("名字认不出、10 秒没认出类型：断开，提示重试", async () => {
  const addr = "AA:00:00:00:00:42";
  const { app } = await mountShellSilent(addr);
  app.click("EVC-MUTE");
  await run(11000);
  assert.ok(app.text().includes("没有识别出充电桩类型，请重试"), app.text().slice(0, 300));
  app.close();
});
async function mountShellSilent(addr) {
  const app = await mountShell({
    onConnect: () => setTimeout(() => app.vm.handle({ t: "page", s: "charge" }), 100),
    onDisconnect: () => {
      app.vm.handle({ t: "page", s: "scan" });
      app.vm.handle({ t: "note", s: "蓝牙已断开" });
    },
  });
  app.vm.handle({ t: "devs", list: [{ name: "EVC-MUTE", addr, rssi: -40 }] });
  await flush();
  return { app };
}

test("语言：M01 模块里选的语言存在 ac06-lang，两个模块共用；不再用 m01-lang", async () => {
  const addr = "AA:00:00:00:00:51";
  const { app } = await setup([{ name: "EVCMLANG01", addr, kind: "m01" }], { pins: { [addr]: "123456" } });
  app.click("EVCMLANG01");
  await run(8000);
  app.click((n) => (n.props.class || "") === "lang");
  await flush();
  app.click("English");
  await flush();
  assert.equal(app.store.get("ac06-lang"), "en");
  assert.equal(app.store.has("m01-lang"), false);
  assert.ok(app.text().includes("Charge now"), app.text().slice(0, 300));
  app.close();
});

/* t460u：M01 的密码页也是自己画的数字键盘（../PinPad.vue），没有密码输入框；满 6 位不自动核对，
 * 仍是点「连接」；「保存密码」仍是 checkbox，勾着就记住。 */
test("M01 密码页：数字键盘输入、点「连接」才核对；保存密码是 checkbox", async () => {
  const addr = "AA:00:00:00:00:61";
  const { app, piles } = await setup([{ name: "EVCM_A1B2C3", addr, kind: "m01" }]);
  app.click("EVCM_A1B2C3");
  await flush();
  const isKey = (n) => String(n.props.class || "").split(" ").includes("pin-key");
  const padKey = (label) => app.click((n) => isKey(n) &&
    (label === "退格" ? n.props["aria-label"] === "退格" : textOf(n) === label));
  const filled = () => app.byClass("pin-cell").filter((n) => textOf(n) === "●").length;
  assert.ok(app.text().includes("请输入充电桩的 6 位管理员密码"), app.text().slice(0, 300));
  /* 只剩一个 checkbox，没有密码框。 */
  assert.deepEqual(app.inputs().map((n) => n.props.type), ["checkbox"]);
  assert.equal(app.byClass("pinpad").length, 1);
  /* 输 7 位只留 6 位；退格、清空管用。 */
  for (const digit of "1239") { padKey(digit); await flush(); }
  assert.equal(filled(), 4);
  padKey("退格"); await flush();
  assert.equal(filled(), 3);
  padKey("清空"); await flush();
  assert.equal(filled(), 0);
  for (const digit of "1234567") { padKey(digit); await flush(); }
  assert.equal(filled(), 6);
  await run(3000);
  /* 满 6 位不自动核对。 */
  assert.ok(!piles[addr].log.some((c) => c.startsWith("AUTH")), piles[addr].log.join("|"));
  app.click("连接");
  await run(10000);
  assert.ok(piles[addr].log.includes("AUTH\t123456"), piles[addr].log.join("|"));
  assert.ok(app.text().includes("10 路充电桩"), app.text().slice(0, 300));
  /* checkbox 默认勾着：记住了。 */
  assert.equal(app.evc.loadGate(addr), "123456");
  app.close();
});

test("M01 密码页：外接键盘的数字、退格、回车也能用；回车等于点「连接」", async () => {
  const addr = "AA:00:00:00:00:62";
  const { app, piles } = await setup([{ name: "EVCM_D4E5F6", addr, kind: "m01" }]);
  app.click("EVCM_D4E5F6");
  await flush();
  assert.ok(app.text().includes("请输入充电桩的 6 位管理员密码"), app.text().slice(0, 300));
  let prevented = 0;
  const press = async (key) => {
    app.fire("keydown", { key, target: null, preventDefault() { prevented++; } });
    await flush();
  };
  const filled = () => app.byClass("pin-cell").filter((n) => textOf(n) === "●").length;
  for (const key of "1233") await press(key);
  await press("Backspace");
  assert.equal(filled(), 3);
  /* 带 Ctrl 的不管。 */
  app.fire("keydown", { key: "5", ctrlKey: true, target: null, preventDefault() { prevented++; } });
  await flush();
  assert.equal(filled(), 3);
  for (const key of "456") await press(key);
  assert.equal(filled(), 6);
  await run(2000);
  assert.ok(!piles[addr].log.some((c) => c.startsWith("AUTH")), "满 6 位不自动核对");
  await press("Enter");
  await run(10000);
  assert.ok(piles[addr].log.includes("AUTH\t123456"), piles[addr].log.join("|"));
  assert.equal(prevented, 9);
  /* 离开密码页以后按键不再改密码。 */
  await press("7");
  assert.ok(app.text().includes("10 路充电桩"));
  app.close();
});

test("所有皮肤在有别名时仍明确写出 M02，缓存的 M01 不覆盖广播", async () => {
  const addr = "AA:00:00:00:00:81";
  for (const layout of LAYOUT_IDS) {
    const { app } = await setup([{ name: "EVCM02_A1B2C3", addr, kind: "m02" }], {
      store: {
        "evc-layout-skin": layout,
        ["dev-type:" + addr]: "m01",
        "evc.deviceAliases": JSON.stringify({ [addr]: "停车区" }),
      },
    });
    const text = app.text();
    assert.ok(text.includes("停车区"), layout + " " + text.slice(0, 300));
    assert.ok(text.includes("摩托车充电桩 M02"), layout + " " + text.slice(0, 300));
    assert.ok(!text.includes("M01"), layout);
    app.close();
  }
});

for (const kindFromNative of [true, false]) test("同地址 M02 ↔ M01 切换，协议共用、状态不串，原生 kind=" + kindFromNative, async () => {
  const addr = "AA:00:00:00:00:82";
  const device = { name: "EVCM02_A1B2C3", addr, kind: "m02", model: "M02" };
  const { app, piles } = await setup([device], { kindFromNative, pins: { [addr]: "123456" } });
  for (const model of ["M02", "M01", "M02"]) {
    device.model = model;
    device.name = model === "M02" ? "EVCM02_A1B2C3" : "EVCM_A1B2C3";
    app.vm.handle({ t: "devs", list: [{ name: device.name, addr, rssi: -60 }] });
    await flush();
    assert.ok(app.text().includes("摩托车充电桩 " + model));
    app.click(device.name);
    await run(5000);
    assert.deepEqual(profileCalls(app).slice(-2), ["setProfile m01", "connect " + addr]);
    assert.ok(app.text().includes("10 路充电桩"));
    assert.equal(app.store.get("dev-type:" + addr), model.toLowerCase());
    assert.ok(piles[addr].log.includes("AUTH\t123456"));
    app.click("断开蓝牙");
    await run(500);
  }
  assert.equal(profileCalls(app).filter((c) => c === "disconnect").length, 3);
  app.close();
});

test("原生先报 m01 且 PORTS 先到，随后 SYS 可以双向校准机型，不重连", async () => {
  const addr = "AA:00:00:00:00:83";
  const { app } = await setup([{ name: "EVCM_A1B2C3", addr, kind: "m01" }]);
  app.click("EVCM_A1B2C3");
  await flush();
  app.vm.handle({ t: "kind", s: "m01" });
  app.vm.handle({ t: "line", s: "ACK PORTS\t10\tP,0,0,0" });
  for (const model of ["M02", "M01"]) {
    app.vm.handle({ t: "line", s: "ACK SYS\t" + APP_VERSION + ".00\t10\t230.4\t31\t1\t-\tDOWN\tOFF\t-\t-\tFF\t" + model });
    app.vm.handle({ t: "kind", s: "m01" });
    app.vm.handle({ t: "line", s: "ACK PORTS\t10\tP,0,0,0" });
    await flush();
    assert.equal(app.store.get("dev-type:" + addr), model.toLowerCase());
    assert.ok(app.text().includes("摩托车充电桩 " + model), app.text().slice(0, 250));
  }
  assert.equal(profileCalls(app).includes("disconnect"), false);
  app.close();
});

test("可热更新的普通壳五连击不出现超管输入框", async () => {
  const addr = "AA:00:00:00:00:85";
  const name = "EVCM_A1B2C3";
  const { app, piles } = await setup([{ name, addr, kind: "m01" }], { pins: { [addr]: "123456" } });
  const reply = piles[addr].reply;
  piles[addr].reply = cmd => reply(cmd).map(line => line.startsWith("ACK SYS\t") ? line.split("\t").slice(0,11).concat("1BFFFF").join("\t") : line);
  app.click(name);
  await run(5000);
  app.click("设置");
  await run(500);
  for (let i = 0; i < 5; i++) app.click("App 版本");
  await run(100);
  assert.ok(app.text().includes("请使用内置界面的受控安装包"));
  assert.ok(!app.inputs().some(el => el.props.type === "password"));
  app.close();
});

test("M02 并充页面只有 10 路和 5 路，M01 保留四个选项", async () => {
  for (const kind of ["m01", "m02"]) {
    const addr = "AA:00:00:00:00:85";
    const name = kind === "m02" ? "EVCM02_A1B2C3" : "EVCM_A1B2C3";
    const { app, piles } = await setup([{ name, addr, kind }], { pins: { [addr]: "123456" } });
    const reply = piles[addr].reply;
    piles[addr].reply = cmd => {
      if (cmd === "FGET") return ["ACK FGET 612e6a736f6e"];
      return reply(cmd).map(line => line.startsWith("ACK SYS\t") ? line.split("\t").slice(0,11).concat("1BFFFF").join("\t") : line);
    };
    app.click(name);
    await run(5000);
    app.click("设置");
    await run(500);
    assert.ok(!app.text().includes("并充"));
    app.evc.factoryTrusted = () => true;
    for (let i = 0; i < 5; i++) app.click("App 版本");
    await run(100);
    const field = app.inputs().find(el => el.props.type === "password");
    const pin = String(randomInt(1000000)).padStart(6, "0");
    const salt = randomBytes(16);
    globalThis.__FACTORY_CHECK__ = salt.toString("hex") + pbkdf2Sync(pin, salt, 60000, 32, "sha256").toString("hex");
    field.value = String((Number(pin) + 1) % 1000000).padStart(6, "0");
    for (const fn of field.listeners.input || []) fn({ target: field });
    await run(100);
    app.click("确认");
    await run(100);
    assert.ok(!app.text().includes("a.json"));
    field.value = pin;
    for (const fn of field.listeners.input || []) fn({ target: field });
    await run(100);
    app.click("确认");
    await run(2000);
    delete globalThis.__FACTORY_CHECK__;
    assert.ok(app.text().includes("a.json"), app.text());
    app.click("并充");
    await run(500);
    const text = app.text();
    assert.ok(text.includes("关闭：10 路独立") && text.includes("两路并充：5 路"), text.slice(0, 280));
    assert.equal(text.includes("三路并充：3 路"), kind === "m01");
    assert.equal(text.includes("五路并充：2 路"), kind === "m01");
    app.close();
  }
});

/* 在真实 Vue 表单里输入，不绕过 v-model 和保存按钮。假桩报 50–2000 W，保存值 800 W。 */
async function powerForm(single) {
  const addr = "AA:00:00:00:00:86";
  const name = "EVCM02_A1B2C3";
  const { app } = await setup([{ name, addr, kind: "m02" }], { pins: { [addr]: "123456" } });
  app.click(name);
  await run(5000);
  if (single) {
    app.byClass("port")[0].props.onClick();
  } else {
    app.click("设置");
    await run(500);
    app.click("功率上限");
  }
  await run(1500);
  assert.ok(app.text().includes("出厂默认 1500 W"), app.text().slice(0, 380));
  const fields = () => app.inputs().filter((el) => el.props.inputmode === "numeric");
  assert.equal(fields().length, single ? 1 : 11);
  assert.equal(fields()[0].value, "800", "已有较低设置原样显示");
  async function write(index, value) {
    const el = fields()[index];
    el.value = String(value);
    for (const fn of el.listeners.input || []) fn({ target: el });
    if (el.props.onInput) el.props.onInput({ target: el });
    await flush();
  }
  const commands = () => app.sent.filter((cmd) => cmd.startsWith("PLIMSET\t"));
  async function submit(all) {
    app.byClass("save")[all ? 1 : 0].props.onClick();
    await run(500);
  }
  return { app, fields, write, commands, submit };
}

for (const form of ["单路", "列表", "全部"]) test("M02 功率输入 " + form + " 接受 1500 W，拒绝 1501 W", async () => {
  const single = form === "单路";
  const all = form === "全部";
  const index = single ? 0 : all ? 10 : 5;
  for (const value of [1501, 1500]) {
    const { app, fields, write, commands, submit } = await powerForm(single);
    assert.equal(fields()[index].props.placeholder, "1500");
    await write(index, value);
    await submit(all);
    assert.deepEqual(commands(), value > 1500 ? [] : ["PLIMSET\t" + (all ? 0 : index + 1) + "\t1500"]);
    app.close();
  }
});

test("M02 输入后 SYS 更正为 M01，原先能填的 1500 W 不得发给 M01", async () => {
  const { app, fields, write, commands, submit } = await powerForm(false);
  await write(10, 1500);
  app.vm.handle({ t: "line", s: "ACK SYS\t" + APP_VERSION + ".00\t10\t230.4\t31\t1\t-\tDOWN\tOFF\t-\t-\tFF\tM01" });
  await flush();
  assert.ok(app.text().includes("出厂默认 800 W"));
  assert.equal(fields()[10].props.placeholder, "800");
  await submit(true);
  assert.deepEqual(commands(), []);
  app.close();
});

test("M02 并充时按端口数折算，固件报告更低上限时三个控件都按小值", async () => {
  const { app, fields, write, commands, submit } = await powerForm(false);
  app.vm.handle({ t: "line", s: "ACK PLIM\t5\t100\t4000\t1200,1200,1200,1200,1200" });
  await flush();
  assert.equal(fields().length, 6);
  assert.ok(app.text().includes("出厂默认 3000 W"));
  assert.ok(fields().every((el) => el.props.placeholder === "3000"));
  app.vm.handle({ t: "line", s: "ACK PLIM\t5\t100\t2400\t1200,1200,1200,1200,1200" });
  await flush();
  assert.ok(app.text().includes("出厂默认 2400 W"));
  assert.ok(fields().every((el) => el.props.placeholder === "2400"));
  await write(5, 2401);
  await submit(true);
  assert.deepEqual(commands(), []);
  app.close();
});

test("OCPP Basic 设置在三款桩上遮罩、校验、原文写入、保留和清除，旧固件提示升级", async () => {
  for (const [kind, prefix, legacy] of [["ac06", "EVC_"], ["m01", "EVCM_"], ["m02", "EVCM02_"], ["m01", "EVCM_", true]]) {
    const name = prefix + "A1B2C3", addr = "AA:00:00:00:00:87";
    const { app, piles } = await setup([{ name, addr, kind }], { pins: { [addr]: "123456" } });
    const pile = piles[addr], reply = pile.reply.bind(pile);
    const writes = [];
    let status = "ACK BASIC 0 0 -";
    pile.reply = cmd => {
      if (cmd === "OCPPMODEGET") return ["ACK OCPPMODE DEFAULT"];
      if (cmd === "BASICGET") return [status];
      if (cmd.startsWith("BASICSET\t")) {
        writes.push(cmd);
        const [, flag, user, op] = cmd.split("\t");
        status = "ACK BASIC " + flag + " " + (op === "C" ? 0 : 1) + " " + (user ? "U" + user : "-");
        return ["ACK BASICSET OK"];
      }
      return reply(cmd).map(line => line.startsWith("ACK SYS\t") ? line.split("\t").slice(0,11).concat(legacy ? "FFFF" : "BFFFF").join("\t") : line);
    };
    app.click(kind === "ac06" ? "AC Charger A1B2C3" : name);
    await run(5000);
    app.click("设置");
    await run(500);
    app.click("OCPP 服务器");
    await run(1500);
    if (legacy) {
      assert.match(app.text(), /升级充电桩固件至 3\.09\.00/);
      app.close();
      continue;
    }
    assert.match(app.text(), /ws:\/\/ 明文/);
    app.click("认证已关闭");
    await flush();
    const [user, pass] = app.inputs().filter(i => i.props.autocomplete);
    assert.equal(pass.props.type, "password");
    async function input(field, value) {
      field.value = value;
      for (const fn of field.listeners.input || []) fn({ target: field });
      await flush();
    }
    await input(user, "a:b");
    app.click("保存认证设置");
    await flush();
    assert.equal(writes.length, 0);
    await input(user, "unit");
    await input(pass, "1234");
    app.click("保存认证设置");
    await run(700);
    assert.equal(writes[0], "BASICSET\t1\tunit\tS1234");
    assert.equal(pass.value, "");
    app.click("认证已开启");
    await flush();
    app.click("保存认证设置");
    await run(700);
    assert.equal(writes[1], "BASICSET\t0\tunit\tK");
    app.inputs().findLast(i => i.props.type === "checkbox").props.onChange({ target: { checked: true } });
    await flush();
    app.click("保存认证设置");
    await run(700);
    assert.equal(writes[2], "BASICSET\t0\tunit\tC");
    app.close();
  }
});

test("AC Charger 连接提示和历史机型只在界面换名，保留连接地址及原始编号", async () => {
  const addr = "AA:00:00:00:00:89";
  const {app} = await setup([{name:"EVC_A1B2C3",addr,kind:"ac06"}], {pins: { [addr]: "123456" }, store:{
    "evc.iot.piles": JSON.stringify([{sn:"EVC_OLD999",addedAt:1},{sn:"ABC456",addedAt:2}]),
    "evc.iot.kinds": JSON.stringify({ABC456:"ac06"}),
  }});
  assert.ok(app.text().includes("AC Charger OLD999"));
  assert.ok(app.text().includes("AC Charger ABC456"));
  app.click("AC Charger A1B2C3");
  app.vm.handle({t:"note",s:"正在连接 EVC_A1B2C3"});
  await flush();
  assert.ok(app.text().includes("正在连接 AC Charger A1B2C3"), app.text());
  assert.ok(!app.text().includes("EVC_A1B2C3"));
  assert.ok(profileCalls(app).includes("connect " + addr));
  app.close();
});
