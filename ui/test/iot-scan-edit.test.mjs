/* t479u：联网充电桩扫码添加 + 扫描页联网卡长按菜单（修改 / 删除）。
 *   一、iot.js：extractSn（扫到的文本取 6 位 SN）、scanAdd、updatePile（改名称 / SN）、pileLabel、名称的存取和老数据兼容。
 *   二、qr-scan.js：桥（老壳子 unsupported、按 id 对回调、错误码、取消、抛异常）。
 *   三、页面：添加页的「扫码添加」（扫到就加、取不到 / 重复留在添加页、取消 / 没权限 / 老壳子）；
 *       长按（按下时不进详情、滑动 / 松手太早不弹、弹了以后那一下点击不进详情）；菜单的修改、删除确认、取消；
 *       改 SN 后轮询跟着换、删了以后不再查；系统返回先关菜单。
 *   四、原生：Android / iOS / shim 的桥名字一致，清单和 Info.plist 有相机，相机不是必需硬件。 */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  IOT_MAX_PILES, IOT_NAME_MAX, IOT_SCAN_MAX, IOT_STORE_KEY, addPile, extractSn, loadPiles, normalPiles, pileLabel, removePile,
  savePiles, scanAdd, updatePile,
} from "../src/iot.js";
import { SCAN_ERRORS, SCAN_TEXT_MAX, cancelScan, scanErrorText, scanSupported, startScan } from "../src/qr-scan.js";
import { IOT_KEYS, iotPacks } from "../src/packs-iot.js";
import { mountShell, textOf } from "./helpers/mount-shell.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const ui = (path) => readFileSync(resolve(here, "..", path), "utf8");
/* 公开镜像仓里没有 android/：读不到就跳过那一段。 */
function app(path) {
  const full = resolve(here, "../..", path);
  return existsSync(full) ? readFileSync(full, "utf8") : null;
}
function memStore() {
  const data = {};
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); } };
}

/* ---- 一 ---- */
test("extractSn：6 位原样（不改大小写）；EVC_ / EVCM_ / EVCM02_ 前缀不分大小写剥掉；网址看 sn 参数和路径最后一段；文字里单独的 6 位", () => {
  const cases = [
    ["A1B2C3", "A1B2C3"], ["  b60007 \n", "b60007"], ["019282", "019282"],
    ["EVC_A1B2C3", "A1B2C3"], ["evc_a1b2c3", "a1b2c3"], ["EVCM_00AB12", "00AB12"],
    ["EVCM02_00AB12", "00AB12"], ["SN:evcm02_a1bcD3", "a1bcD3"],
    ["https://example.com/?sn=EVCM02_A1B2C3", "A1B2C3"], ["设备 EVCM02_A1B2C3", "A1B2C3"], ["Evcm_Z9Y8X7", "Z9Y8X7"],
    ["ws://ocpp.evcity.cc:8899/ocpp16/A1B2C3", "A1B2C3"], ["http://x.example/dev/EVC_C3D4E5/", "C3D4E5"],
    ["https://x.example/p?SN=B60007", "B60007"], ["https://x.example/p/ZZZZZZZZ?sn=evc_a1b2c3", "a1b2c3"],
    ["https://x.example/a/A1%42B2C3", ""], ["https://x.example/a/A1B2C3?x=1#y", "A1B2C3"],
    ["SN:A1B2C3", "A1B2C3"], ["SN：A1B2C3", "A1B2C3"], ["sn = D4E5F6, port 2", "D4E5F6"],
    ["设备 019282 号", "019282"], ["EVCITY A1B2C3", "A1B2C3"], ["Charger EVC_A1B2C3 #2", "A1B2C3"],
  ];
  for (const [text, sn] of cases) assert.equal(extractSn(text), sn, JSON.stringify(text));
  /* 取不到：空、太短 / 太长、两个都像、没有。 */
  for (const bad of ["", "   ", null, undefined, "hello", "A1B2C", "A1B2C3D", "EVC_A1B2C3D", "EVC-A1B2C3X", "AAAAAA BBBBBB",
    "A1B2C3 D4E5F6", "http://x.example/", "http://x.example/a/", "x".repeat(IOT_SCAN_MAX + 1), "EVC_A1B2C3".padEnd(IOT_SCAN_MAX + 1, " ") + "z"]) {
    assert.equal(extractSn(bad), "", JSON.stringify(bad));
  }
});

test("scanAdd：取到了走 addPile（同一套规则、重复、上限）；取不到不加，给原因", () => {
  let got = scanAdd([], "EVC_A1B2C3", 10);
  assert.deepEqual(got, { list: [{ sn: "A1B2C3", addedAt: 10 }], error: "", sn: "A1B2C3" });
  got = scanAdd(got.list, "A1B2C3", 20);
  assert.equal(got.error, "这个 SN 已经在列表里");
  assert.equal(got.sn, "A1B2C3");
  assert.equal(got.list.length, 1);
  got = scanAdd(got.list, "hello world", 30);
  assert.deepEqual(got, { list: [{ sn: "A1B2C3", addedAt: 10 }], error: "二维码里没有找到 6 位设备 SN", sn: "" });
  let many = [];
  for (let i = 0; i < IOT_MAX_PILES; i++) many = addPile(many, "SN" + String(i).padStart(4, "0"), i).list;
  assert.equal(scanAdd(many, "ZZ9Z01", 1).error, "最多添加 50 台");
  /* 手动输入的规则不变：整段广播名照旧不收。 */
  assert.equal(addPile([], "EVC_A1B2C3", 1).error, "SN 不对：要正好 6 位英文字母或数字，不带 EVC_ / EVCM_ / EVCM02_");
});

test("updatePile：改名称、改 SN、两样一起；重复（不算自己）、SN 不合格、名称不合格都不改；位置和 addedAt 不变", () => {
  const base = [{ sn: "A1B2C3", addedAt: 1 }, { sn: "B60007", addedAt: 2 }, { sn: "TEST0003", addedAt: 3 }];
  let got = updatePile(base, "A1B2C3", { sn: "A1B2C3", name: "  车库  1 号 " });
  assert.deepEqual(got, { list: [{ sn: "A1B2C3", addedAt: 1, name: "车库 1 号" }, base[1], base[2]], error: "", sn: "A1B2C3" });
  got = updatePile(got.list, "A1B2C3", { sn: " D4E5F6 ", name: "车库 1 号" });
  assert.equal(got.error, "");
  assert.equal(got.sn, "D4E5F6");
  assert.deepEqual(got.list.map((x) => x.sn), ["D4E5F6", "B60007", "TEST0003"], "位置不变");
  assert.deepEqual(got.list[0], { sn: "D4E5F6", addedAt: 1, name: "车库 1 号" });
  /* 名称留空：去掉名称字段。 */
  assert.deepEqual(updatePile(got.list, "D4E5F6", { sn: "D4E5F6", name: "   " }).list[0], { sn: "D4E5F6", addedAt: 1 });
  /* 不传 sn 就是不改 SN。 */
  assert.equal(updatePile(base, "B60007", { name: "x" }).sn, "B60007");
  /* 和别的重复：不收；和自己一样：不算重复。 */
  assert.equal(updatePile(base, "A1B2C3", { sn: "B60007", name: "" }).error, "这个 SN 已经在列表里");
  assert.equal(updatePile(base, "A1B2C3", { sn: "A1B2C3", name: "" }).error, "");
  for (const bad of ["EVC_A1B2C3", "A1B2C", "A1 2C3", ""]) {
    const r = updatePile(base, "A1B2C3", { sn: bad, name: "" });
    assert.equal(r.error, "SN 不对：要正好 6 位英文字母或数字，不带 EVC_ / EVCM_ / EVCM02_", bad);
    assert.deepEqual(r.list, base);
  }
  /* 老规则存下的长 SN：不改 SN 只改名称可以；要改就得是 6 位。 */
  assert.equal(updatePile(base, "TEST0003", { sn: "TEST0003", name: "旧桩" }).error, "");
  assert.equal(updatePile(base, "TEST0003", { sn: "TEST0004", name: "" }).error, "SN 不对：要正好 6 位英文字母或数字，不带 EVC_ / EVCM_ / EVCM02_");
  /* 名称：控制字符、超长。 */
  assert.equal(updatePile(base, "A1B2C3", { name: "a\nb" }).error, "名称不能有换行或控制字符");
  assert.equal(updatePile(base, "A1B2C3", { name: "字".repeat(IOT_NAME_MAX + 1) }).error, "名称最长 24 个字");
  assert.equal(updatePile(base, "A1B2C3", { name: "字".repeat(IOT_NAME_MAX) }).error, "");
  assert.equal(IOT_NAME_MAX, 24);
  /* 列表里没有。 */
  assert.equal(updatePile(base, "ZZZZZZ", { name: "x" }).error, "列表里没有这台桩");
});

test("名称的存取：存进 evc.iot.piles 的条目里；老的 { sn, addedAt } 照读；坏名称只丢名称；pileLabel 有名称时标题是名称", () => {
  const store = memStore();
  const list = [{ sn: "A1B2C3", addedAt: 1, name: "车库" }, { sn: "B60007", addedAt: 2 }];
  assert.ok(savePiles(store, list));
  assert.deepEqual(JSON.parse(store.data[IOT_STORE_KEY]), list);
  assert.deepEqual(loadPiles(store), list);
  store.data[IOT_STORE_KEY] = JSON.stringify([{ sn: "A1B2C3", addedAt: 1 }, { sn: "B60007", addedAt: 2, name: "a\u0007b" },
    { sn: "C3D4E5", name: "x".repeat(30) }, { sn: "D4E5F6", name: 5 }, { sn: "E5F6G7", name: " 带空格 " }]);
  assert.deepEqual(loadPiles(store), [{ sn: "A1B2C3", addedAt: 1 }, { sn: "B60007", addedAt: 2 }, { sn: "C3D4E5", addedAt: 0 },
    { sn: "D4E5F6", addedAt: 0 }, { sn: "E5F6G7", addedAt: 0 }]);
  assert.deepEqual(normalPiles(["A1B2C3"]), [{ sn: "A1B2C3", addedAt: 0 }]);
  assert.deepEqual(removePile(list, "A1B2C3"), [{ sn: "B60007", addedAt: 2 }]);
  assert.deepEqual(pileLabel({ sn: "A1B2C3", name: "车库" }), { title: "车库", sn: "A1B2C3", named: true });
  assert.deepEqual(pileLabel({ sn: "A1B2C3" }), { title: "A1B2C3", sn: "A1B2C3", named: false });
});

/* ---- 二 ---- */
function fakeWin(scanQr) {
  const calls = [];
  const win = { EVC: {} };
  if (scanQr !== null) {
    win.EVC.scanQr = scanQr || ((id, labels) => { calls.push(["scanQr", id, labels]); });
    win.EVC.scanQrCancel = (id) => { calls.push(["scanQrCancel", id]); };
  }
  return { win, calls };
}

test("桥：老壳子没有 scanQr → unsupported，不调原生；按 id 对回调；错误码；文本截断；取消；抛异常", async () => {
  const old = fakeWin(null);
  assert.equal(scanSupported(old.win), false);
  assert.deepEqual(await startScan({ win: old.win }).promise, { text: "", error: "unsupported" });
  assert.equal(old.win.__evcScan, undefined);

  const { win, calls } = fakeWin();
  assert.equal(scanSupported(win), true);
  const a = startScan({ win, labels: { title: "扫码添加", hint: "h", cancel: "取消" } });
  assert.equal(calls[0][0], "scanQr");
  assert.equal(calls[0][1], a.id);
  assert.deepEqual(JSON.parse(calls[0][2]), { title: "扫码添加", hint: "h", cancel: "取消" });
  const b = startScan({ win });
  assert.notEqual(a.id, b.id);
  win.__evcScan.done("nobody", "A1B2C3", "");               /* 没人等的 id：丢掉 */
  win.__evcScan.done(b.id, "", "cancel");
  win.__evcScan.done(a.id, " EVC_A1B2C3 ", "");
  assert.deepEqual(await a.promise, { text: " EVC_A1B2C3 ", error: "" });
  assert.deepEqual(await b.promise, { text: "", error: "cancel" });
  win.__evcScan.done(a.id, "again", "");                    /* 晚到的第二次：不理 */
  for (const err of ["denied", "nocamera", "busy", "failed", "weird"]) {
    const run = startScan({ win });
    win.__evcScan.done(run.id, "x", err);
    assert.deepEqual(await run.promise, { text: "", error: err === "weird" ? "failed" : err });
  }
  const empty = startScan({ win });
  win.__evcScan.done(empty.id, "", "");
  assert.deepEqual(await empty.promise, { text: "", error: "failed" }, "没错误也没文本算失败");
  const long = startScan({ win });
  win.__evcScan.done(long.id, "x".repeat(SCAN_TEXT_MAX + 50), "");
  assert.equal((await long.promise).text.length, SCAN_TEXT_MAX);
  /* 取消：只对还在等的 id 调原生。 */
  const c = startScan({ win });
  cancelScan(c.id, { win });
  cancelScan("gone", { win });
  assert.deepEqual(calls.filter((x) => x[0] === "scanQrCancel"), [["scanQrCancel", c.id]]);
  /* 原生抛异常：失败，不挂着。 */
  const boom = fakeWin(() => { throw new Error("x"); });
  assert.deepEqual(await startScan({ win: boom.win }).promise, { text: "", error: "failed" });
  /* 每个错误码都有一句话，而且在表里。 */
  for (const err of SCAN_ERRORS) {
    assert.ok(scanErrorText(err), err);
    assert.ok(IOT_KEYS.includes(scanErrorText(err)), scanErrorText(err));
  }
  assert.equal(scanErrorText(""), "");
  assert.ok(iotPacks.en[scanErrorText("unsupported")].includes("Update the app"));
});

/* ---- 三 ---- */
function iotServer() {
  const log = [];
  return {
    log,
    evc: {
      iotPost(id, url, body) {
        const req = JSON.parse(body);
        log.push({ at: Date.now(), cmd: req.cmd, data: req.data });
        const data = req.cmd === "GetClientListInfo" ? req.data.snList.map((sn) => ({ sn, online: true }))
          : { sn: req.data.sn, online: true, guns: 1, gunList: [{ connectorId: 1, status: "Available", errorCode: "NoError" }] };
        Promise.resolve().then(() => globalThis.__evcIot.done(id, 200, JSON.stringify({ success: true, data }), ""));
      },
    },
  };
}
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
function stepper(t) {
  return async (ms) => { await flush(); t.mock.timers.tick(ms); await flush(); };
}
const stored = (app) => JSON.parse(app.store.get(IOT_STORE_KEY) || "[]");
function rows(app) {
  return app.byClass("iot-row");
}
function rowOf(app, sn) {
  const hit = rows(app).find((x) => textOf(x).includes(sn));
  assert.ok(hit, "没有这张联网卡：" + sn);
  return hit;
}
function press(row, x = 100, y = 100) {
  row.props.onPointerdown({ clientX: x, clientY: y, pointerType: "touch" });
}
/* 真实的长按：按下、等够时间、松手（松手后紧跟的那一下点击被吞掉，400 ms 后恢复）。 */
async function longPress(app, step, sn) {
  press(rowOf(app, sn));
  await step(600);
  rowOf(app, sn).props.onPointerup({});
  await step(450);
}
function typeInto(input, value) {
  input.value = value;
  (input.listeners.input || []).forEach((fn) => fn({ target: input }));
}

test("页面：添加页有「扫码添加」；老壳子写要升级 App，不加；有桥时扫到 EVC_ 开头的二维码直接加进列表、回扫描页、马上查", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1700000000000 });
  const step = stepper(t);
  const srv = iotServer();
  /* 老壳子：有 iotPost 没有 scanQr。 */
  let app = await mountShell({ store: { [IOT_STORE_KEY]: JSON.stringify([{ sn: "A1B2C3", addedAt: 1 }]) }, evc: srv.evc });
  await step(1);
  app.click("添加联网充电桩");
  await step(1);
  assert.match(app.text(), /扫码添加/);
  assert.match(app.text(), /对准充电桩屏幕上的二维码/);
  app.click((x) => String(x.props.class || "").includes("iot-scan"));
  await step(1);
  assert.match(app.text(), /当前 APP 版本不能扫码，请升级 APP 后再试/);
  assert.deepEqual(stored(app).map((x) => x.sn), ["A1B2C3"]);
  app.close();

  /* 新壳子。 */
  const scans = [];
  const evc = Object.assign({}, srv.evc, {
    scanQr(id, labels) { scans.push({ id, labels: JSON.parse(labels) }); },
    scanQrCancel() {},
  });
  app = await mountShell({ store: { [IOT_STORE_KEY]: JSON.stringify([{ sn: "A1B2C3", addedAt: 1 }]) }, evc });
  await step(1);
  app.click("添加联网充电桩");
  await step(1);
  const before = srv.log.filter((r) => r.cmd === "GetClientListInfo").length;
  app.click("扫码添加");
  await step(1);
  assert.equal(scans.length, 1);
  assert.deepEqual(scans[0].labels, { title: "扫码添加", hint: "把充电桩屏幕上的二维码放进框里", cancel: "取消",
    tip: "扫不出来？手机离屏幕 15～30 厘米，等画面清楚；也可以点取消，手动输入 SN" });
  assert.match(app.text(), /正在打开相机…/, "等结果时按钮不能再点");
  assert.equal(app.buttons((x) => String(x.props.class || "").includes("iot-scan"))[0].props.disabled, true);
  globalThis.__evcScan.done(scans[0].id, "EVC_D4E5F6", "");
  await step(1);
  assert.deepEqual(stored(app).map((x) => x.sn), ["A1B2C3", "D4E5F6"]);
  assert.match(app.text(), /选择充电桩|D4E5F6/);
  assert.ok(rows(app).some((x) => textOf(x).includes("D4E5F6")), "回到扫描页，列表里有新桩");
  const after = srv.log.filter((r) => r.cmd === "GetClientListInfo");
  assert.ok(after.length > before);
  assert.deepEqual([...after[after.length - 1].data.snList].sort(), ["A1B2C3", "D4E5F6"]);
  app.close();
});

test("页面：扫到的取不到 SN / 重复 → 留在添加页写原因和原文；取消、没权限、没相机：只写一句，不加", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1700000000000 });
  const step = stepper(t);
  const srv = iotServer();
  const scans = [];
  const evc = Object.assign({}, srv.evc, { scanQr(id) { scans.push(id); }, scanQrCancel() {} });
  const app = await mountShell({ store: { [IOT_STORE_KEY]: JSON.stringify([{ sn: "A1B2C3", addedAt: 1 }]) }, evc });
  await step(1);
  app.click("添加联网充电桩");
  await step(1);
  const scanOnce = async (text, error) => {
    app.click("扫码添加");
    await step(1);
    globalThis.__evcScan.done(scans[scans.length - 1], text, error);
    await step(1);
  };
  await scanOnce("hello world", "");
  assert.match(app.text(), /二维码里没有找到 6 位设备 SN/);
  assert.match(app.text(), /扫到的内容：hello world/);
  assert.match(app.text(), /添加后通过服务器查看和控制/, "还在添加页");
  await scanOnce("EVC_A1B2C3", "");
  assert.match(app.text(), /这个 SN 已经在列表里/);
  assert.equal(app.inputs().find((x) => x.props.placeholder === "A1B2C3").value, "A1B2C3", "SN 框填上取到的 SN");
  await scanOnce("", "cancel");
  assert.match(app.text(), /已取消扫码/);
  assert.ok(!/扫到的内容/.test(app.text()));
  await scanOnce("", "denied");
  assert.match(app.text(), /没有相机权限，不能扫码/);
  await scanOnce("", "nocamera");
  assert.match(app.text(), /打不开相机，请手动输入 SN/);
  assert.deepEqual(stored(app).map((x) => x.sn), ["A1B2C3"], "一台都没多加");
  /* 扫码界面开着时离开添加页（系统返回先到页面）：让原生收起来，晚到的结果不加。 */
  const cancels = [];
  globalThis.EVC.scanQrCancel = (id) => cancels.push(id);
  app.click("扫码添加");
  await step(1);
  app.click("返回");
  await step(1);
  assert.deepEqual(cancels, [scans[scans.length - 1]]);
  globalThis.__evcScan.done(scans[scans.length - 1], "D4E5F6", "");
  await step(1);
  assert.deepEqual(stored(app).map((x) => x.sn), ["A1B2C3"]);
  app.close();
});

test("页面：长按联网卡——按下时不进详情；松手太早当单击进详情；滑动 / 系统取消不弹；按够时间弹菜单，那一下点击不进详情", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1700000000000 });
  const step = stepper(t);
  const srv = iotServer();
  const app = await mountShell({
    store: { [IOT_STORE_KEY]: JSON.stringify([{ sn: "A1B2C3", addedAt: 1 }, { sn: "B60007", addedAt: 2 }]) }, evc: srv.evc,
  });
  await step(1);
  const inDetail = () => /从列表删除/.test(app.text());
  /* 按下：什么都不发生。 */
  press(rowOf(app, "A1B2C3"));
  await step(100);
  assert.ok(!inDetail() && !app.byClass("iot-sheet").length);
  /* 松手太早：当单击，进详情。 */
  rowOf(app, "A1B2C3").props.onPointerup({});
  await step(1000);
  assert.ok(!app.byClass("iot-sheet").length, "松手后不再弹");
  app.click((x) => textOf(x).includes("A1B2C3") && String(x.props.class || "").includes("iot-row"));
  await step(1);
  assert.ok(inDetail(), "单击进详情");
  app.click("返回");
  await step(1);
  /* 滑动：移动超过 10 像素，不弹。 */
  press(rowOf(app, "A1B2C3"), 100, 100);
  rowOf(app, "A1B2C3").props.onPointermove({ clientX: 102, clientY: 104 });
  rowOf(app, "A1B2C3").props.onPointermove({ clientX: 100, clientY: 130 });
  await step(1000);
  assert.ok(!app.byClass("iot-sheet").length, "在滑就不弹");
  /* 滚动时浏览器取消指针：不弹。 */
  press(rowOf(app, "A1B2C3"));
  rowOf(app, "A1B2C3").props.onPointercancel({});
  await step(1000);
  assert.ok(!app.byClass("iot-sheet").length);
  /* 按住 550 ms：弹菜单；页面还在扫描页。 */
  press(rowOf(app, "B60007"));
  await step(549);
  assert.ok(!app.byClass("iot-sheet").length);
  await step(1);
  assert.equal(app.byClass("iot-sheet").length, 1);
  assert.ok(!inDetail());
  const sheet = textOf(app.byClass("iot-sheet")[0]);
  assert.match(sheet, /B60007/);
  for (const word of ["修改", "删除", "取消"]) assert.ok(sheet.includes(word), word);
  /* 松手后的那一下点击：吞掉，不进详情。 */
  rowOf(app, "B60007").props.onPointerup({});
  app.click((x) => textOf(x).includes("B60007") && String(x.props.class || "").includes("iot-row"));
  await step(1);
  assert.ok(!inDetail(), "长按后的点击不进详情");
  /* 取消：关菜单。 */
  app.click((x) => String(x.props.class || "").includes("iot-act") && textOf(x) === "取消");
  await step(1);
  assert.ok(!app.byClass("iot-sheet").length);
  /* 系统返回：菜单开着时先关菜单，不退出。 */
  press(rowOf(app, "B60007"));
  await step(600);
  assert.equal(app.byClass("iot-sheet").length, 1);
  assert.equal(globalThis.evcTryBack(), true);
  await step(1);
  assert.ok(!app.byClass("iot-sheet").length);
  assert.equal(globalThis.evcTryBack(), false, "停在扫描列表上才退出");
  /* 蓝牙卡没有长按。 */
  app.vm.handle({ t: "devs", list: [{ name: "EVC_ABCDEF", addr: "AA:BB:CC:DD:EE:FF", rssi: -50 }] });
  await step(1000);
  const ble = app.buttons((x) => textOf(x).includes("AC Charger ABCDEF"));
  assert.ok(ble.length && !ble[0].props.onPointerdown, "蓝牙卡没有 pointerdown 菜单");
  app.close();
});

test("页面：菜单 →「修改」改名称和 SN；列表显示名称 + SN；存回 evc.iot.piles；轮询换成新 SN；错误留在修改页", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1700000000000 });
  const step = stepper(t);
  const srv = iotServer();
  const app = await mountShell({
    store: { [IOT_STORE_KEY]: JSON.stringify([{ sn: "A1B2C3", addedAt: 1 }, { sn: "B60007", addedAt: 2 }]) }, evc: srv.evc,
  });
  await step(1);
  await longPress(app, step, "A1B2C3");
  app.click((x) => String(x.props.class || "").includes("iot-act") && textOf(x) === "修改");
  await step(1);
  assert.match(app.text(), /修改联网充电桩/);
  assert.match(app.text(), /名称（可不填）/);
  const [nameBox, snBox] = app.inputs();
  assert.equal(nameBox.value, "");
  assert.equal(snBox.value, "A1B2C3");
  /* 重复、格式不对、名称太长：留在这页写原因，存储不变。 */
  typeInto(snBox, "B60007");
  await flush();
  app.click((x) => textOf(x) === "保存");
  await step(1);
  assert.match(app.text(), /这个 SN 已经在列表里/);
  /* 保存按钮走 save-btn.js 的状态机：失败的结果在按钮上停 2.5 秒，原因写在按钮下面。 */
  assert.match(app.text(), /保存失败/);
  await step(2600);
  typeInto(snBox, "EVC_A1");
  await flush();
  app.click((x) => textOf(x) === "保存");
  await step(1);
  assert.match(app.text(), /SN 不对/);
  await step(2600);
  typeInto(snBox, "D4E5F6");
  typeInto(nameBox, "x".repeat(25));
  await flush();
  app.click((x) => textOf(x) === "保存");
  await step(1);
  assert.match(app.text(), /名称最长 24 个字/);
  await step(2600);
  assert.deepEqual(stored(app), [{ sn: "A1B2C3", addedAt: 1 }, { sn: "B60007", addedAt: 2 }]);
  /* 合格：存回去、回扫描页；卡片标题是名称、副标题是 SN。 */
  typeInto(nameBox, " 车库 1 号 ");
  await flush();
  const lists = () => srv.log.filter((r) => r.cmd === "GetClientListInfo");
  const n = lists().length;
  app.click((x) => textOf(x) === "保存");
  await step(1);
  assert.deepEqual(stored(app), [{ sn: "D4E5F6", addedAt: 1, name: "车库 1 号" }, { sn: "B60007", addedAt: 2 }]);
  const card = rowOf(app, "D4E5F6");
  assert.equal(textOf(card.children.find((x) => x.tag === "span").children.find((x) => x.tag === "strong")), "车库 1 号");
  assert.match(textOf(card), /D4E5F6/);
  assert.ok(!rows(app).some((x) => textOf(x).includes("A1B2C3")));
  assert.ok(lists().length > n, "改了 SN 马上查一轮");
  assert.deepEqual([...lists()[lists().length - 1].data.snList].sort(), ["B60007", "D4E5F6"], "轮询用新 SN，不再查旧的");
  /* 只改名称：SN 不变。 */
  await longPress(app, step, "B60007");
  app.click((x) => String(x.props.class || "").includes("iot-act") && textOf(x) === "修改");
  await step(1);
  typeInto(app.inputs()[0], "门口");
  await flush();
  app.click((x) => textOf(x) === "保存");
  await step(1);
  assert.deepEqual(stored(app)[1], { sn: "B60007", addedAt: 2, name: "门口" });
  /* 点有名称的卡：详情页用的还是 SN。 */
  app.click((x) => textOf(x).includes("门口") && String(x.props.class || "").includes("iot-row"));
  await step(1);
  const infos = srv.log.filter((r) => r.cmd === "GetClientInfo");
  assert.equal(infos[infos.length - 1].data.sn, "B60007");
  app.close();
});

test("页面：菜单 →「删除」先确认；取消不删；确认后从存储和轮询里去掉；详情页的「从列表删除」照旧能用", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1700000000000 });
  const step = stepper(t);
  const srv = iotServer();
  const app = await mountShell({
    store: { [IOT_STORE_KEY]: JSON.stringify([{ sn: "A1B2C3", addedAt: 1, name: "车库" }, { sn: "B60007", addedAt: 2 }, { sn: "C3D4E5", addedAt: 3 }]) },
    evc: srv.evc,
  });
  await step(1);
  await longPress(app, step, "A1B2C3");
  app.click((x) => String(x.props.class || "").includes("iot-act") && textOf(x) === "删除");
  await step(1);
  assert.ok(!app.byClass("iot-sheet").length, "菜单收起，换成确认框");
  const box = textOf(app.byClass("iot-confirm")[0]);
  assert.match(box, /从列表删除「车库」？/);
  assert.match(box, /不影响充电桩和服务器/);
  /* 取消：不删。 */
  app.click((x) => textOf(x) === "取消" && !String(x.props.class || "").includes("iot-act"));
  await step(1);
  assert.equal(stored(app).length, 3);
  /* 再来一次，确认。 */
  await longPress(app, step, "A1B2C3");
  app.click((x) => String(x.props.class || "").includes("iot-act") && textOf(x) === "删除");
  await step(1);
  app.click((x) => textOf(x) === "删除" && String(x.props.class || "") === "go");
  await step(1);
  assert.deepEqual(stored(app).map((x) => x.sn), ["B60007", "C3D4E5"]);
  assert.ok(!app.byClass("iot-confirm").length);
  assert.ok(!rows(app).some((x) => textOf(x).includes("A1B2C3")));
  await step(1100);
  const lists = srv.log.filter((r) => r.cmd === "GetClientListInfo");
  assert.deepEqual([...lists[lists.length - 1].data.snList].sort(), ["B60007", "C3D4E5"], "删了的不再查");
  /* 详情页的删除（共用 dropIot）。 */
  app.click((x) => textOf(x).includes("C3D4E5") && String(x.props.class || "").includes("iot-row"));
  await step(1);
  app.click("从列表删除");
  await step(1);
  app.click((x) => textOf(x) === "删除");
  await step(1);
  assert.deepEqual(stored(app).map((x) => x.sn), ["B60007"]);
  assert.ok(rows(app).length === 1);
  app.close();
});

/* t489u：真机上「相机出来了、对着码完全没反应」。原生每一种回法页面都要有动静，不能安静地什么都不写。 */
test("页面：原生不管回什么，添加页都有反应（加上了，或者写一句）；failed、没见过的错误码、空文本、带空白 / 换行的 SN、超长文本", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1700000000000 });
  const step = stepper(t);
  const srv = iotServer();
  const scans = [];
  const evc = Object.assign({}, srv.evc, { scanQr(id) { scans.push(id); }, scanQrCancel() {} });
  const app = await mountShell({ store: { [IOT_STORE_KEY]: JSON.stringify([]) }, evc });
  await step(1);
  const note = () => app.text().match(/扫码失败，请重试或手动输入 SN|二维码里没有找到 6 位设备 SN|正在扫码|已取消扫码|打不开相机|没有相机权限/);
  const scanOnce = async (text, error) => {
    if (!/添加后通过服务器查看和控制/.test(app.text())) {
      app.click("添加联网充电桩");
      await step(1);
    }
    app.click("扫码添加");
    await step(1);
    assert.ok(!note(), "新的一次扫码开始时旧的那一句要清掉");
    globalThis.__evcScan.done(scans[scans.length - 1], text, error);
    await step(1);
    assert.ok(!/正在打开相机…/.test(app.text()), "按钮恢复");
  };
  /* 相机开了 4 秒没有一帧到解码（Android 新加的）回 failed；没见过的错误码、扫到了但文本是空的，也按 failed 写。 */
  for (const [text, error] of [["", "failed"], ["", "weird-new-code"], ["", ""], [null, null], ["", "busy"]]) {
    await scanOnce(text, error);
    assert.ok(note(), "回 " + JSON.stringify([text, error]) + " 时要写一句");
    assert.deepEqual(stored(app), []);
  }
  /* 解出来了但取不到 SN：写原因和原文（超长的原文只显示开头）。 */
  for (const text of ["https://example.com/", "x".repeat(600), "A1B2C3 D4E5F6", "\u0000\u0001"]) {
    await scanOnce(text, "");
    assert.match(app.text(), /二维码里没有找到 6 位设备 SN|扫码失败/, "取不到 SN：" + text.slice(0, 20));
    assert.deepEqual(stored(app), []);
  }
  /* 桩屏默认的内容就是 6 位 SN；前后带空白、换行的也认，直接加上、回扫描页。 */
  await scanOnce(" A1B2C3\r\n", "");
  assert.deepEqual(stored(app).map((x) => x.sn), ["A1B2C3"]);
  assert.ok(rows(app).some((x) => textOf(x).includes("A1B2C3")), "回到扫描页，列表里有新桩");
  /* 重复回同一个 id、回一个没在等的 id：不抛、不重复加。 */
  globalThis.__evcScan.done(scans[scans.length - 1], "D4E5F6", "");
  globalThis.__evcScan.done("no-such-id", "D4E5F6", "");
  await step(1);
  assert.deepEqual(stored(app).map((x) => x.sn), ["A1B2C3"]);
  app.close();
});

test("久扫不出时原生写在屏上的那一句：12 种语言都有，都不超过原生的 120 个字符上限", () => {
  const key = "扫不出来？手机离屏幕 15～30 厘米，等画面清楚；也可以点取消，手动输入 SN";
  assert.ok(ui("src/App.vue").includes('tip: t("' + key + '")'), "页面把这一句传给原生");
  assert.ok(IOT_KEYS.includes(key));
  assert.ok(key.length <= 120);
  const packs = iotPacks;
  const langs = Object.keys(packs);
  assert.equal(langs.length, 12);
  for (const lang of langs) {
    const text = packs[lang][key];
    assert.ok(typeof text === "string" && text.length > 0 && text !== key, lang + " 有翻译");
    assert.ok(text.length <= 120, lang + " 不超过 120 个字符（原生会截断）：" + text.length);
    assert.match(text, /SN/, lang + " 提到可以手动输入 SN");
  }
});

/* ---- 四 ---- */
test("原生：Android / iOS / shim 都有 scanQr / scanQrCancel，回调 __evcScan.done；相机权限在点扫码时才要；相机不是必需硬件", (t) => {
  const shim = app("ios/App/Resources/Bridge/evc-shim.js");
  const swift = app("ios/Core/Sources/EVCCore/Bridge.swift");
  const plist = app("ios/App/Resources/Info.plist");
  const vc = app("ios/App/Sources/MainViewController.swift");
  const scanner = app("ios/App/Sources/QrScanner.swift");
  assert.match(shim, /scanQr: function \(id, labels\) \{\s*post\("scanQr"/);
  assert.match(shim, /scanQrCancel: function \(id\) \{\s*post\("scanQrCancel"/);
  assert.match(swift, /case "scanQr":/);
  assert.match(swift, /case "scanQrCancel":/);
  assert.match(app("ios/Core/Sources/EVCCore/Scan.swift"), /window\.__evcScan&&window\.__evcScan\.done&&window\.__evcScan\.done\.apply\(null,/);
  assert.match(plist, /<key>NSCameraUsageDescription<\/key>\s*<string>[^<]*QR code[^<]*<\/string>/);
  assert.match(vc, /case \.scanQr\(let id, let labels\):/);
  assert.match(vc, /AVCaptureDevice\.requestAccess\(for: \.video\)/);
  assert.match(scanner, /AVCaptureMetadataOutput/);
  assert.match(scanner, /\.qr/);
  /* t489u：识别器不认二维码时不再照样开相机干等；久扫不出写一句（页面传的 labels.tip，没传有默认的）。 */
  assert.match(scanner, /guard output\.availableMetadataObjectTypes\.contains\(\.qr\) else \{[^}]*failedToOpen = true/);
  assert.match(scanner, /tipLabel\.text = labels\.tip/);
  assert.match(scanner, /ScanRules\.slowTipSeconds/);
  assert.match(app("ios/Core/Sources/EVCCore/Scan.swift"), /tip: pick\("tip", ScanRules\.tipFallback\)/);
  const java = app("android/src/com/evcity/acv2/MainActivity.java");
  if (java === null) {
    t.diagnostic("公开镜像仓没有 android/，跳过 Android 部分");
    return;
  }
  const manifest = app("android/AndroidManifest.xml");
  const activity = app("android/src/com/evcity/acv2/QrScanActivity.java");
  const rules = app("android/src/com/evcity/acv2/QrScan.java");
  const build = app("android/build.sh");
  const buildPs = app("android/build.ps1");
  assert.match(java, /@JavascriptInterface\s+public void scanQr\(final String id, final String labels\)/);
  assert.match(java, /@JavascriptInterface\s+public void scanQrCancel\(final String id\)/);
  assert.match(rules, /window\.__evcScan&&window\.__evcScan\.done&&window\.__evcScan\.done\(/);
  /* 相机权限：点扫码时才要，不和启动时的蓝牙权限放在一起。 */
  const ensure = java.slice(java.indexOf("private boolean ensurePermission()"), java.indexOf("public void onRequestPermissionsResult"));
  assert.ok(!ensure.includes("CAMERA"), "蓝牙权限那里不要相机");
  assert.match(java, /requestPermissions\(new String\[\]\{Manifest\.permission\.CAMERA\}, REQUEST_CAMERA\)/);
  assert.match(manifest, /<uses-permission android:name="android\.permission\.CAMERA" \/>/);
  assert.match(manifest, /<uses-feature android:name="android\.hardware\.camera" android:required="false" \/>/);
  assert.match(manifest, /<uses-feature android:name="android\.hardware\.camera\.autofocus" android:required="false" \/>/);
  assert.ok(!/android\.hardware\.camera[^"]*" android:required="true"/.test(manifest), "没有相机也能装");
  assert.match(manifest, /android:name="\.QrScanActivity"\s+android:exported="false"/);
  assert.match(activity, /new QrScan\.Decoder\(\)/);
  assert.match(rules, /new QRCodeReader\(\)/);
  /* t489u（真机上相机出来了、对着码完全没反应）：桩屏的码没有白边、底是深色，ZXing 原样解不出，要补白边；
   * 反色的也试；只解屏幕上看得见的中间那一块；相机放大；没有帧到解码线程不能一直等；久扫不出要写一句。 */
  assert.match(rules, /static BitMatrix addQuietZone\(/);
  assert.match(rules, /addQuietZone\(matrix, dist, QUIET_STEPS\[i\]\)/);
  assert.match(rules, /inverted\.flip\(\)/);
  assert.match(activity, /QrScan\.visibleSquare\(width, height, viewW, viewH\)/);
  assert.match(activity, /QrScan\.cropLuma\(/);
  assert.match(activity, /CaptureRequest\.CONTROL_ZOOM_RATIO, zoom/);
  assert.match(activity, /framesSeen == 0\) \{\s*finishWith\(RESULT_CANCELED, null, QrScan\.FAILED\)/);
  assert.match(activity, /main\.postDelayed\(noFrameCheck, NO_FRAME_MS\)/);
  assert.match(activity, /main\.postDelayed\(slowTip, SLOW_TIP_MS\)/);
  assert.match(activity, /frame\.setTip\(tip\)/);
  /* 解码那一路不超过 1080p（Camera2 保证能和预览同时开）；配不上时退回小尺寸再开一次，不是直接报打不开相机。 */
  assert.match(activity, /DECODE_MAX_W = 1920;\s*private static final int DECODE_MAX_H = 1080;/);
  assert.match(activity, /onConfigureFailed\(CameraCaptureSession s\) \{\s*if \(!lowRes && !done && resumed\) \{[^}]*lowRes = true;\s*closeCamera\(\);\s*openCamera\(\);/);
  assert.match(java, /labels\.optString\("tip", ""\)/);
  assert.match(rules, /static final String TIP_FALLBACK = "[^"]+"/);
  /* ZXing core 是 jar，build.sh 和 build.ps1 都核对 SHA-256、编进 dex。 */
  for (const script of [build, buildPs]) {
    assert.match(script, /zxing-core-3\.5\.3\.jar/);
    assert.match(script, /QrScanActivity\.java/);
    assert.match(script, /QrScan\.java/);
  }
  const sha = app("android/libs/zxing-core-3.5.3.jar.sha256");
  assert.ok(sha && /^[0-9a-f]{64}\b/.test(sha));
  assert.ok(build.includes(sha.slice(0, 64)) && buildPs.includes(sha.slice(0, 64)), "两个脚本核对同一个 SHA-256");
});

test("iOS shim 真跑一遍：scanQr / scanQrCancel 发出 {m, a}，Mock 模式也不走假桩；页面的 qr-scan.js 能用它", async () => {
  const source = app("ios/App/Resources/Bridge/evc-shim.js");
  const posted = [];
  const mockCalls = [];
  const win = {
    __evcInit: { locale: "zh-CN", gate: {}, mock: true, nativeFilePicker: false },
    webkit: { messageHandlers: { evc: { postMessage: (msg) => posted.push(msg) } } },
  };
  new Function("window", "document", source)(win, { readyState: "complete", addEventListener() {}, querySelector: () => null });
  win.__evcNative.useLink({ call: (name, args) => mockCalls.push([name, args]), mtu: () => 247 });
  assert.equal(scanSupported(win), true);
  const run = startScan({ win, labels: { title: "扫码添加", hint: "h", cancel: "取消" } });
  cancelScan(run.id, { win });
  win.EVC.scanQr(null, undefined);
  assert.deepEqual(posted, [
    { m: "scanQr", a: [run.id, JSON.stringify({ title: "扫码添加", hint: "h", cancel: "取消" })] },
    { m: "scanQrCancel", a: [run.id] },
    { m: "scanQr", a: ["", ""] },
  ]);
  assert.deepEqual(mockCalls, []);
  /* 原生回的那一句（ScanRules.doneScript 的样子）。 */
  new Function("window", `window.__evcScan&&window.__evcScan.done&&window.__evcScan.done.apply(null,${JSON.stringify([run.id, "", "cancel"])})`)(win);
  assert.deepEqual(await run.promise, { text: "", error: "cancel" });
});

test("隐私协议：不再写「不收集摄像头图像」那一项，改成写明相机只在扫码添加时用、画面不保存不上传；12 种语言和安卓的英文副本都改了", async () => {
  const vue = ui("src/PrivacyPolicy.vue");
  assert.ok(!vue.includes("麦克风音频、摄像头图像") && !vue.includes("microphone audio, camera images"));
  assert.match(vue, /相机只在你点「扫码添加」时打开[^<]*不保存，也不上传/);
  assert.match(vue, /<p><b>相机。<\/b> CAMERA。只在你点「扫码添加」时申请/);
  assert.match(vue, /The camera is opened only when you tap Scan to add[^<]*not saved or uploaded/);
  assert.match(vue, /<p><b>Camera\.<\/b> CAMERA\. Requested only when you tap Scan to add/);
  const { policyOf } = await import("../src/policy-extra.js");
  for (const lang of ["fr", "ja", "de", "es", "pt", "ru", "hi", "ar", "bn", "id", "ur"]) {
    const p = policyOf(lang);
    assert.ok(p.sections[2].ps.some((x) => x.includes("QR") && x.includes("SN")), lang + " 第 2 节写了相机怎么用");
    assert.ok(p.sections[3].ps.some((x) => x.startsWith("CAMERA") || x.includes("إذن CAMERA")), lang + " 第 3 节有 CAMERA");
    /* 按钮名和界面上的一样。 */
    assert.ok(p.sections[3].ps.join(" ").includes(iotPacks[lang]["扫码添加"]), lang + " 按钮名");
  }
  const html = app("android/EVCITY-AC-privacy-policy.en.html");
  if (html !== null) {
    assert.ok(!html.includes("<li>Microphone audio or camera images.</li>"));
    assert.match(html, /<td>Camera<\/td>\s*<td><code>CAMERA<\/code><\/td>/);
  }
});
