import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { portQrSn, scannedPort } from "../src/m01/port-qr.js";
import { APP_VERSION } from "../src/m01/fw-compat.js";
import { createPile } from "./helpers/m01-fw-versions.mjs";
import { mountShell } from "./helpers/mount-shell.mjs";

const code = "EVCM:1;SN=A1B2C3;PORT=02";
const addr = "AA:00:00:00:00:11";
const name = "EVCM_A1B2C3";
const action = "扫码选择端口";

test("端口码校验版本、SN、逻辑路数、两位端口号，不把整桩码当作端口码", () => {
  for (const n of [2, 3, 5, 10]) {
    for (let i = 1; i <= 10; i++) {
      const qr = code.slice(0, -2) + String(i).padStart(2, "0");
      assert.equal(scannedPort(qr, name, n), i <= n ? i : 0);
      assert.equal(scannedPort(qr, "EVCM02_A1B2C3", n), i <= n ? i : 0);
    }
  }
  assert.equal(portQrSn(name), "A1B2C3");
  for (const bad of [0, 1, 4, 8, 16, undefined]) assert.equal(scannedPort(code, name, bad), 0);
  for (const bad of ["EVC_A1B2C3", "EVCM_123456", "EVCM02_123456", "EVCM_A1B2C3 ", "A1B2C3", null]) {
    assert.equal(scannedPort(code, bad, 10), 0);
  }
  for (const qr of [null, "", "A1B2C3", name, code + "\n", code + ";START", code.slice(0, -2) + "2",
    code.replace(":1", ":2"), code.replace("02", "00"), code.replace("02", "11"), code.toLowerCase()]) {
    assert.equal(scannedPort(qr, name, 10), 0);
  }
});

mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1795000000000 });
async function run(ms) {
  for (let t = 0; t < ms; t += 50) {
    mock.timers.tick(50);
    await new Promise((resolve) => setImmediate(resolve));
  }
}

/* 真实 Vue 页面 + 模拟的原生扫码和 BLE。每次扫码必须重新查 PORTGET，不信首页旧快照。 */
async function setup({ device = name, pin = "123456", camera = true } = {}) {
  const pile = createPile(APP_VERSION, { caps: "FF" });
  const io = { id: "", state: "P", fault: 0, cancel: "" };
  const app = await mountShell({
    pins: { [addr]: pin },
    evc: camera ? {
      scanQr(id, labels) {
        io.id = id;
        io.labels = JSON.parse(labels);
      },
      scanQrCancel(id) { io.cancel = id; },
    } : {},
    onConnect() {
      setTimeout(() => app.vm.handle({ t: "page", s: "charge" }), 50);
    },
    onSend(cmd) {
      let lines = pile.reply(cmd);
      if (cmd === "PORTGET\t2" && io.state) {
        lines = [["ACK PORT", 2, io.state, 230, 0, 0, 0, 0, 923, 800, "-", 0, "-", "-", io.fault].join("\t")];
      }
      for (const line of lines) setTimeout(() => app.vm.handle({ t: "line", s: line }), 50);
    },
  });
  app.vm.handle({ t: "devs", list: [{ name: device, addr, rssi: -50 }] });
  await run(100);
  app.click(device);
  await run(8000);
  io.app = app;
  io.scan = async (body, error = "") => {
    app.click(action);
    assert.equal(io.labels.title, action);
    assert.ok(io.labels.tip.includes("手动选择端口"));
    window.__evcScan.done(io.id, body, error);
    await run(500);
  };
  return io;
}

for (const device of [name, "EVCM02_A1B2C3"]) {
  test(device + " 扫屏仅进入详情，用户点击启动后才发送 START", async () => {
    const { app, scan } = await setup({ device });
    await scan(code);
    assert.ok(app.text().includes("请核对第 2 路"), app.text().slice(0, 250));
    assert.ok(app.sent.includes("PORTGET\t2"));
    assert.equal(app.sent.some((cmd) => /^(START|STOP|PORTSEL)\t/.test(cmd)), false);
    app.click("启动");
    await run(200);
    assert.equal(app.sent.filter((cmd) => cmd === "START\t2").length, 1);
    app.close();
  });
}

test("并充按逻辑口数限制，不能通过二维码访问合并前的物理口", async () => {
  for (const [mode, count] of [[2, 5], [3, 3], [5, 2]]) {
    const { app, scan } = await setup();
    app.vm.handle({ t: "line", s: ["ACK PAR", mode, count, mode].join("\t") });
    app.vm.handle({ t: "line", s: ["ACK PORTS", count, Array(count).fill("P,0,0,0").join(";")].join("\t") });
    await scan(code.replace("02", "10"));
    assert.ok(app.text().includes("请扫描当前充电桩"));
    assert.equal(app.sent.includes("PORTGET\t10"), false);
    await scan(code);
    assert.ok(app.text().includes("请核对第 2 路"));
    app.close();
  }
});

test("拒绝错误桩、非空闲端口、故障、超时和断开后的扫码回调", async () => {
  const io = await setup();
  const { app, scan } = io;
  await scan("", "denied");
  assert.ok(app.text().includes("相机权限"));
  await scan(code.replace("A1B2C3", "B2C3D4"));
  assert.ok(app.text().includes("请扫描当前充电桩"));
  assert.equal(app.sent.includes("PORTGET\t2"), false);
  for (const state of ["C", "X", "R", "U", "S", "F", "P"]) {
    io.state = state;
    io.fault = state === "P" ? 7 : 0;
    await scan(code);
    assert.ok(app.text().includes("该端口当前不可用"));
  }
  io.state = "";
  await scan(code);
  await run(2000);
  assert.ok(app.text().includes("充电桩没有应答"));
  app.click(action);
  app.vm.handle({ t: "page", s: "scan" });
  await run(50);
  assert.equal(io.cancel, io.id);
  const before = app.sent.length;
  window.__evcScan.done(io.id, code, "");
  await run(200);
  assert.equal(app.sent.length, before);
  assert.equal(app.sent.some((cmd) => /^(START|STOP|PORTSEL)\t/.test(cmd)), false);
  app.close();
});

test("未鉴权或旧壳没有扫码桥时不提供扫码选路入口", async () => {
  for (const options of [{ pin: "000000" }, { camera: false }]) {
    const { app } = await setup(options);
    assert.equal(app.text().includes(action), false);
    app.close();
  }
});
