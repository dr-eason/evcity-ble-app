/* 屏幕二维码页的小字（t479u 追加，src/scr-qr.js）：AC06 固件 3.05.01 起留空显示设备的 6 位 SN，老固件留空不显示。
 * 按连上的固件版本选一句；两句 12 种语言都有；页面上真的显示对的那一句。 */
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { QR_HINT_OLD, QR_HINT_SN, qrEmptyHint, qrSnDefault } from "../src/scr-qr.js";
import { languages, translate } from "../src/i18n.js";
import { typeFromStatus } from "../src/devtype.js";
import { mountShell, textOf } from "./helpers/mount-shell.mjs";

test("按固件版本选：3.05.01 起写 6 位 SN；3.05.00、3.1.0、2.8.1 写老的那句；认不出按新固件", () => {
  for (const v of ["3.05.01", "V3.05.01", "3.5.1", "3.05.02", "3.06.00", "4.00.00"]) {
    assert.equal(qrSnDefault(v), true, v);
    assert.equal(qrEmptyHint(v), QR_HINT_SN, v);
  }
  for (const v of ["3.05.00", "V3.05.00", "3.04.00", "3.1.0", "3.0.9", "2.8.1"]) {
    assert.equal(qrSnDefault(v), false, v);
    assert.equal(qrEmptyHint(v), QR_HINT_OLD, v);
  }
  for (const v of ["", "—", null, undefined, "abc"]) {
    assert.equal(qrSnDefault(v), null, String(v));
    assert.equal(qrEmptyHint(v), QR_HINT_SN, String(v));
  }
  assert.equal(QR_HINT_SN, "留空则显示设备的 6 位 SN（蓝牙名 EVC_ 后面那 6 位）");
  const vue = readFileSync(new URL("../src/App.vue", import.meta.url), "utf8");
  assert.match(vue, /<small>\{\{ t\(qrEmptyHint\(fw\)\) \}\}<\/small>/);
  assert.ok(!vue.includes("t('内容为空时即使打开也不显示')"), "不再写死老的那句");
});

test("两句都有 11 种外语的译文（老的那句留给老固件）", () => {
  const langs = languages.map((x) => x.id).filter((id) => id !== "zh");
  assert.equal(langs.length, 12);
  for (const lang of langs) {
    for (const key of [QR_HINT_SN, QR_HINT_OLD]) {
      const got = translate(lang, key);
      assert.notEqual(got, key, lang + " " + key);
      assert.ok(got.length > 0, lang);
    }
    assert.match(translate(lang, QR_HINT_SN), /6/, lang);
    assert.match(translate(lang, QR_HINT_SN), /EVC_/, lang);
  }
});

/* ---- 页面：连一台 AC06，进设置 → 屏幕二维码 ---- */
const flush = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
async function run(ms) {
  for (let t = 0; t < ms; t += 50) {
    mock.timers.tick(50);
    await flush();
  }
}
async function openQrPage(fwVersion) {
  const addr = "AA:00:00:00:09:01";
  let app = null;
  let linked = false;
  const reply = (command) => {
    const part = command.split("\t");
    if (part[0] === "STATUS") {
      return ["STAT AVAILABLE NONE 0 230.1 229.8 231.0 0.00 0.00 0.00 NONE UP ON 0 0 0 0 " + fwVersion + " PW0 2026-12-01T01:30:00Z EVCITY-Office"];
    }
    if (part[0] === "AUTH") return ["ACK AUTH OK"];
    if (part[0] === "QRGET") return ["QR 1\tA1B2C3"];
    return [];
  };
  let kindSent = false;
  const deliver = (lines) => lines.forEach((line, i) => setTimeout(() => {
    if (!linked) return;
    const type = typeFromStatus(line);
    if (type && !kindSent) { kindSent = true; app.vm.handle({ t: "kind", s: type }); }
    app.vm.handle({ t: "line", s: line });
  }, 40 + 30 * i));
  app = await mountShell({
    pins: { [addr]: "123456" },
    onSend: (command) => { if (linked) deliver(reply(command)); },
    onConnect: () => setTimeout(() => {
      linked = true;
      app.vm.handle({ t: "page", s: "charge" });
      deliver(reply("STATUS"));
    }, 100),
    onDisconnect: () => { linked = false; },
  });
  app.vm.handle({ t: "devs", list: [{ name: "EVC_A1B2C3", addr, rssi: -50 }] });
  await flush();
  app.click("AC Charger A1B2C3");
  await run(3000);
  app.click((n) => n.props.class === "tab" && textOf(n).includes("设置"));
  await run(1500);
  app.click("屏幕二维码");
  await run(1000);
  return app;
}

test("页面：连 3.05.01 的桩写「留空则显示设备的 6 位 SN」；连 3.05.00 的桩照旧写「内容为空时即使打开也不显示」", async () => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1700000000000 });
  try {
    let app = await openQrPage("3.05.01");
    assert.match(app.text(), /开启屏幕二维码/);
    assert.ok(app.text().includes(QR_HINT_SN), app.text().slice(0, 300));
    assert.ok(!app.text().includes(QR_HINT_OLD));
    app.close();
    app = await openQrPage("3.05.00");
    assert.ok(app.text().includes(QR_HINT_OLD), app.text().slice(0, 600));
    assert.ok(!app.text().includes(QR_HINT_SN));
    app.close();
  } finally {
    mock.timers.reset();
  }
});
