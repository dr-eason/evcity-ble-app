import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { mountShell } from "./helpers/mount-shell.mjs";
import { createPile } from "./helpers/m01-fw-versions.mjs";
import { APP_VERSION } from "../src/m01/fw-compat.js";
import { defaultPortQr } from "../src/m01/port-qr.js";
import { LAYOUT_IDS } from "../src/skin.js";

mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1795000000000 });
async function advance(ms = 50) {
  for (let i = 0; i < ms; i += 25) {
    mock.timers.tick(25);
    await new Promise((resolve) => setImmediate(resolve));
  }
}
const hex = (s) => s ? Buffer.from(s).toString("hex").toUpperCase() : "-";
const raw = (s) => s === "-" ? "" : Buffer.from(s, "hex").toString();
const addr = "AA:00:00:00:00:62";
async function setup({ count = 10, type = "M02", caps = "100FF", layout = "classic" } = {}) {
  const name = type === "M02" ? "EVCM02_A1B2C3" : "EVCM_A1B2C3";
  const state = { count, current: Array(10).fill(""), stage: [], reject: "", scanner: null };
  const pile = createPile(APP_VERSION);
  const sys = () => ["ACK SYS", APP_VERSION + ".00", state.count, 230, 31, 1, "-", "DOWN", "OFF", "-", "-", caps, type].join("\t");
  const line = (s) => app.vm.handle({ t: "line", s });
  function replies(cmd) {
    const [verb, size, index, text] = cmd.split("\t");
    if (verb.startsWith("PQR")) {
      assert.equal(Number(size), state.count);
      if (state.reject === verb) return ["ACK " + verb + " AUTH"];
      if (verb === "PQRGET") return [["ACK PQR", size, index, hex(state.current[index - 1])].join("\t")];
      if (verb === "PQRSET") {
        state.stage[index - 1] = raw(text);
        return ["ACK PQRSET\t" + index + "\tOK"];
      }
      if (verb === "PQRSAVE") {
        if (!state.discard) state.current.splice(0, state.count, ...state.stage.slice(0, state.count));
        return ["ACK PQRSAVE OK"];
      }
      if (verb === "PQRLOOK") {
        const port = state.current.slice(0, state.count).findIndex((c,i) =>
          (c || defaultPortQr(name, i + 1)) === raw(index)) + 1;
        return [["ACK PQRLOOK", size, port].join("\t")];
      }
    }
    if (verb === "PORTGET") return [["ACK PORT",size,"P",230,0,0,0,0,0,1500,"-",0,"-","-",0].join("\t")];
    if (verb === "PARGET") return ["ACK PAR\t" + (state.count === 5 ? "2\t5\t2" : "1\t10\t1")];
    return pile.reply(cmd).map((r) => {
      if (r.startsWith("ACK SYS\t")) return sys();
      if (r.startsWith("ACK PORTS\t")) return ["ACK PORTS", state.count, Array(state.count).fill("P,0,0,0").join(";")].join("\t");
      return r;
    });
  }
  const app = await mountShell({
    pins: { [addr]: "123456" }, store: { "evc-layout-skin": layout },
    evc: { scanQr(id) { state.scanner = id; }, scanQrCancel() {} },
    onConnect() { setTimeout(() => app.vm.handle({ t: "page", s: "charge" }), 25); },
    onSend(cmd) { for (const r of replies(cmd)) setTimeout(() => line(r), 25); },
  });
  app.vm.handle({ t: "devs", list: [{ name, addr, rssi: -50 }] });
  await advance(100);
  app.click(name);
  await advance(5000);
  app.click("设置");
  await advance(800);
  async function open() {
    if (!app.text().includes("屏幕二维码")) { app.click("平台配置"); await advance(); }
    app.click("屏幕二维码");
    await advance(1000);
  }
  async function edit(i, value) {
    const input = app.inputs()[i];
    input.value = value;
    for (const fn of input.listeners.input || []) fn({ target: input });
    if (input.props.onInput) input.props.onInput({ target: input });
    await advance();
  }
  async function scan(text) {
    app.click("扫码选择端口");
    window.__evcScan.done(state.scanner, text, "");
    await advance(400);
  }
  return { app, state, open, edit, scan, report() { line(sys()); } };
}

test("仅支持屏幕码的 M02 可以读写，每套布局按 5 路显示", async () => {
  for (const params of [{ type: "M01" }, { caps: "4FFFF" }, { caps: "FFFF" }, { caps: "" }, { count: 3 }]) {
    const { app, open } = await setup(params);
    if (params.type === "M01") assert.ok(!app.text().includes("屏幕二维码"));
    else {
      await open();
      assert.ok(app.text().includes("需 M02 迪文屏固件支持"));
      assert.equal(app.inputs().length, 0);
    }
    assert.ok(!app.sent.some((cmd) => cmd.startsWith("PQR")));
    app.close();
  }
  for (const layout of LAYOUT_IDS) {
    const { app, open } = await setup({ layout, count: 5 });
    await open();
    assert.equal(app.byClass("qr-port").length, 5, layout);
    assert.equal(app.sent.filter((cmd) => cmd.startsWith("PQRGET")).length, 5);
    app.close();
  }
});

for (const count of [5,10]) test("M02 " + count + " 路一键填充、修改、整组保存回读、恢复默认", async () => {
  const { app, state, open, edit } = await setup({ count });
  state.current[0] = "old";
  state.current[9] = "retained";
  await open();
  assert.equal(app.byClass("qr-port").length, count);
  assert.equal(app.inputs()[1].value, "old");
  await edit(0, "https://q.example/{SN}/{PORT}");
  app.click("一键填充");
  await advance();
  assert.equal(app.inputs()[count].value, "https://q.example/A1B2C3/" + String(count).padStart(2,"0"));
  assert.equal(app.sent.filter((s) => s.startsWith("PQRSET")).length, 0);
  await edit(1, "test,#1");
  app.click("保存");
  await advance(1000);
  assert.ok(app.text().includes("保存成功"),app.text().slice(-250));
  assert.equal(state.current[0], "test,#1");
  if (count === 5) assert.equal(state.current[9], "retained");
  assert.equal(app.sent.filter((s) => s.startsWith("PQRSET")).length, count);
  assert.equal(app.sent.filter((s) => s.startsWith("PQRGET")).length, count * 2);
  assert.deepEqual(app.sent.filter((s) => s.startsWith("PQRSAVE")), ["PQRSAVE\t" + count]);
  app.click("恢复默认");
  await advance();
  assert.equal(app.inputs()[1].value, "");
  assert.equal(state.current[0], "test,#1");
  app.click("保存");
  await advance(1000);
  assert.deepEqual(state.current.slice(0,count), Array(count).fill(""));
  app.close();
});

test("模板填充与整组校验不覆盖原值，路数变化后废弃原编辑表单", async () => {
  const { app, open, state, edit, report } = await setup();
  await open();
  await edit(1,"p01");
  await edit(2,"p01");
  app.click("保存");
  await advance();
  assert.ok(app.text().includes("不同端口不能使用相同的二维码"));
  await edit(0,"a".repeat(47));
  app.click("一键填充");
  await advance();
  assert.equal(app.inputs()[1].value, "p01");
  assert.ok(app.text().includes("请检查二维码内容和长度"));
  state.count = 5;
  report();
  await advance(1000);
  assert.equal(app.byClass("qr-port").length, 5);
  assert.equal(app.inputs()[1].value, "");
  assert.ok(!app.sent.some((s) => s.startsWith("PQRSET")));
  app.close();
});

test("保存中返回或鉴权失效时不继续提交，也不单独重发写入", async () => {
  for (const stop of ["back","AUTH"]) {
    const { app, state, open, edit } = await setup();
    await open();
    await edit(1, "pending");
    if (stop === "AUTH") state.reject = "PQRSET";
    app.click("保存");
    if (stop === "back") app.click("返回");
    await advance(3800);
    assert.equal(app.sent.filter((c) => c.startsWith("PQRSET")).length, 1);
    assert.ok(!app.sent.some((c) => c.startsWith("PQRSAVE")));
    assert.equal(state.current[0], "");
    app.close();
  }
});

test("提交后读回不一致时提示失败，保留草稿直至重新读取", async () => {
  const { app, state, open, edit } = await setup({ count: 5 });
  state.discard = true;
  await open();
  await edit(2, "A1B2C3-02");
  app.click("保存");
  await advance(1000);
  assert.ok(app.text().includes("二维码保存失败，请重新读取"));
  assert.equal(app.inputs()[2].value, "A1B2C3-02");
  app.click("重新读取");
  await advance(500);
  assert.equal(app.inputs()[2].value, "");
  app.close();
});

test("扫码以本机当前配置为准，旧默认码无效，自定义码只打开详情", async () => {
  const { app, state, scan } = await setup({ count: 5 });
  state.current[1] = "charge:A1B2C3-2";
  app.click("立即充电");
  await advance(200);
  await scan("EVCM:1;SN=A1B2C3;PORT=02");
  assert.ok(app.text().includes("请扫描当前充电桩"));
  await scan(state.current[1]);
  assert.ok(app.text().includes("请核对第 2 路"));
  assert.ok(app.sent.includes("PORTGET\t2"));
  assert.ok(!app.sent.some((s) => s.startsWith("START\t")));
  app.close();
});

test("M02 迪文屏 10 路扫码只填对应草稿，整组保存后逐口核对", async () => {
  const { app, state, open } = await setup({ caps: "3FFFF" });
  state.current[4] = "keep";
  await open();
  assert.equal(app.byClass("qr-scan").length, 10);
  async function capture(port, text, error = "") {
    app.byClass("qr-scan")[port - 1].props.onClick();
    window.__evcScan.done(state.scanner, text, error);
    await advance();
  }
  await capture(1, "first");
  await capture(10, "last");
  await capture(10, "first");
  assert.ok(app.text().includes("不同端口不能使用相同的二维码"));
  await capture(10, "a".repeat(48));
  assert.ok(app.text().includes("请检查二维码内容和长度"));
  await capture(10, "", "denied");
  assert.ok(app.text().includes("请检查相机权限"));
  await capture(10, "", "cancel");
  assert.equal(app.inputs()[10].value, "last");
  assert.ok(!app.sent.some((s) => s.startsWith("PQRSET")));
  app.click("保存");
  await advance(1500);
  assert.ok(app.text().includes("保存成功"));
  assert.deepEqual(state.current, ["first", "", "", "", "keep", "", "", "", "", "last"]);
  assert.deepEqual(app.sent.filter((s) => s.startsWith("PQRSAVE")), ["PQRSAVE\t10"]);
  assert.deepEqual(app.sent.filter((s) => s.startsWith("PQRGET")).slice(10),
    Array.from({ length: 10 }, (_, i) => "PQRGET\t10\t" + (i + 1)));
  app.click("重新读取");
  await advance(1000);
  assert.equal(app.inputs()[1].value, "first");
  assert.equal(app.inputs()[10].value, "last");
  app.byClass("qr-scan")[9].props.onClick();
  app.click("返回");
  window.__evcScan.done(state.scanner, "late", "");
  await advance();
  await open();
  assert.equal(app.inputs()[10].value, "last");
  app.close();
});

test("M02 屏幕二维码仅在平台配置，M01 保留网络与平台", async () => {
  const { app } = await setup();
  assert.match(app.text(), /充电设置.*平台配置.*OCPP上报版本号.*屏幕二维码.*保护与时间/s);
  assert.equal(app.text().split("屏幕二维码").length, 2);
  app.close();
  const cockpit = (await setup({ layout: "cockpit" })).app;
  cockpit.click("充电设置");
  await advance();
  assert.ok(!cockpit.text().includes("屏幕二维码"));
  cockpit.click("平台配置");
  await advance();
  cockpit.click("屏幕二维码");
  await advance(1000);
  assert.equal(cockpit.byClass("qr-port").length, 10);
  cockpit.close();
  const m01 = (await setup({ type: "M01" })).app;
  assert.ok(m01.text().includes("网络与平台") && !m01.text().includes("平台配置"));
  m01.close();
});
