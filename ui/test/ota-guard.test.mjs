/* 固件升级拦住“桩和文件不是同一种”（src/ota-guard.js）：AC06 模块只收带 AC06VER= 的文件，
 * M01 模块只收带 M01VER= 的文件；选错了说清楚，不发 OTAPREP。 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FILE_MARKS, firmwareKind, firmwareTypeError } from "../src/ota-guard.js";
import { translate, languages } from "../src/i18n.js";

const src = (path) => readFileSync(new URL("../src/" + path, import.meta.url), "utf8");

function image(mark) {
  const bytes = new Uint8Array(4096).fill(0xFF);
  bytes.set([0x00, 0x80, 0x01, 0x20, 0x01, 0xC1, 0x00, 0x08]);
  if (mark) bytes.set(new TextEncoder().encode(mark + "\0"), 1000);
  return bytes;
}

test("认文件：AC06VER= 是 AC06，M01VER= 是 M01，都没有或都有是认不出", () => {
  assert.equal(firmwareKind(image("AC06VER=2.8.1")), "ac06");
  assert.equal(firmwareKind(image("M01VER=1.3.6")), "m01");
  assert.equal(firmwareKind(image("")), "");
  const both = image("AC06VER=2.8.1");
  both.set(new TextEncoder().encode("M01VER=1.3.6"), 2000);
  assert.equal(firmwareKind(both), "");
  /* 标记在文件最末尾也认。 */
  const tail = new Uint8Array(32).fill(0xFF);
  tail.set(new TextEncoder().encode("M01VER="), 32 - 7);
  assert.equal(firmwareKind(tail), "m01");
  assert.equal(firmwareKind(null), "");
  assert.deepEqual(FILE_MARKS, { ac06: "AC06VER=", m01: "M01VER=" });
});

test("选错了的提示：两个方向各一句，没有标记也说清楚；对的文件没有提示", () => {
  assert.equal(firmwareTypeError("ac06", image("AC06VER=2.8.1")), "");
  assert.equal(firmwareTypeError("m01", image("M01VER=1.3.6")), "");
  const toAc06 = firmwareTypeError("ac06", image("M01VER=1.3.6"));
  const toM01 = firmwareTypeError("m01", image("AC06VER=2.8.1"));
  assert.match(toAc06, /M01 的固件，不能升级到汽车充电桩 AC06/);
  assert.match(toM01, /AC06 的固件，不能升级到摩托车充电桩 M01/);
  assert.match(firmwareTypeError("ac06", image("")), /AC06VER=/);
  assert.match(firmwareTypeError("m01", image("")), /M01VER=/);
  for (const text of [toAc06, toM01, firmwareTypeError("ac06", image("")), firmwareTypeError("m01", image(""))]) {
    for (const { id } of languages) {
      if (id === "zh") continue;
      const out = translate(id, text);
      assert.notEqual(out, text, id + ": " + text);
      assert.ok(out.includes("AC06") && out.includes("M01") || out.includes("VER="), id + ": " + out);
    }
  }
});

test("AC06 页面（App.vue）：选文件时先查类型，不对就不进“已选文件”；开始升级前再查一次", () => {
  const vue = src("App.vue");
  const pick = vue.slice(vue.indexOf("function onFirmwareFile("), vue.indexOf("function acceptDowngrade("));
  assert.ok(pick.indexOf('firmwareTypeError("ac06", image)') > 0);
  assert.ok(pick.indexOf('firmwareTypeError("ac06", image)') < pick.indexOf("firmwareLayout(image)"), "类型在分区布局之前查");
  assert.ok(pick.indexOf('otaPhase.value = "file"') > pick.indexOf("if (typeError)"));
  const begin = vue.slice(vue.indexOf("async function beginUpgrade("), vue.indexOf("async function beginUpgrade(") + 200);
  assert.match(begin, /if \(!otaImage \|\| firmwareTypeError\("ac06", otaImage\)\) return;/);
  assert.ok(begin.indexOf("firmwareTypeError") < begin.indexOf("OTAPREP") || begin.indexOf("OTAPREP") < 0);
});

test("M01 / M02 共用页面（m01/M01App.vue）：同样先查类型，只收 M01VER=", () => {
  const vue = src("m01/M01App.vue");
  const pick = vue.slice(vue.indexOf("function onFirmwareFile("), vue.indexOf("function acceptDowngrade("));
  assert.ok(pick.indexOf('firmwareTypeError(props.deviceType, image, otaPanel.value)') > 0);
  assert.ok(pick.indexOf('firmwareTypeError(props.deviceType, image, otaPanel.value)') < pick.indexOf("firmwareLooksValid(image)"));
  const begin = vue.slice(vue.indexOf("async function beginUpgrade("), vue.indexOf('roundTrip("OTAPREP"'));
  assert.match(begin, /const typeError = firmwareTypeError\(props\.deviceType, otaImage, otaPanel\.value\);\s*if \(typeError\) \{[^}]*return;/);
  /* M01 自己的版本标记还是 M01VER=。 */
  assert.match(vue, /const mark = "M01VER=";/);
});

/* ---- t443u：固件型号块（偏移 0x138：'FWID'、型号、~型号、版本字符串地址） ---- */
import { FW_ID_MAGIC, FW_ID_MODELS, FW_ID_OFFSET, fwIdOf } from "../src/ota-guard.js";
import { fwImage } from "./helpers/fw-image.mjs";

test("t443u 型号块：格式和固件一致（AC06 / M01 的 fw_id.h 同样的数）", () => {
  assert.equal(FW_ID_OFFSET, 0x138);
  assert.equal(FW_ID_MAGIC, 0x44495746);
  assert.deepEqual({ ...FW_ID_MODELS }, { ac06: 0x36304341, m01: 0x0031304d });
  for (const file of ["../../../AC06/app/inc/fw_id.h", "../../../M01/app/inc/fw_id.h"]) {
    let h = "";
    try { h = readFileSync(new URL(file, import.meta.url), "utf8"); } catch (e) { continue; }   /* 公开镜像仓没有固件 */
    assert.match(h, /#define FW_ID_OFFSET\s+0x138u/);
    assert.match(h, /#define FW_ID_MAGIC\s+0x44495746u/);
    assert.match(h, /#define FW_ID_MODEL_AC06\s+0x36304341u/);
    assert.match(h, /#define FW_ID_MODEL_M01\s+0x0031304Du/);
  }
});

test("t443u 型号块：本型号通过，另一款、坏块、乱文件都不发；有型号块时只认型号块", () => {
  assert.deepEqual(fwIdOf(fwImage("ac06")), { present: true, ok: true, kind: "ac06" });
  assert.deepEqual(fwIdOf(fwImage("m01")), { present: true, ok: true, kind: "m01" });
  assert.equal(firmwareTypeError("ac06", fwImage("ac06")), "");
  assert.equal(firmwareTypeError("m01", fwImage("m01")), "");
  /* 错型号：两个方向。 */
  assert.match(firmwareTypeError("ac06", fwImage("m01")), /M01 的固件，不能升级到汽车充电桩 AC06/);
  assert.match(firmwareTypeError("m01", fwImage("ac06")), /AC06 的固件，不能升级到摩托车充电桩 M01/);
  /* 型号块说是 M01，文件里却夹着 AC06VER=：以型号块为准（老规则会因为两个都有而认不出）。 */
  assert.equal(firmwareKind(fwImage("m01", { extra: "AC06VER=9.99.99" })), "m01");
  /* 坏块：取反不对、未知型号、版本字符串地址指错 / 指出文件 / 那里是另一款的字符串。 */
  const broken = [
    fwImage("ac06", { inv: 0 }),
    fwImage("ac06", { model: 0x12345678 }),
    fwImage("ac06", { ver: 0x08004000 + 0x900 }),
    fwImage("ac06", { ver: 0x08100000 }),
    fwImage("ac06", { ver: 0x08000000 }),
    fwImage("ac06", { mark: "M01VER=3.05.01" }),
  ];
  for (const b of broken) {
    assert.equal(fwIdOf(b).ok, false);
    assert.equal(firmwareKind(b), "");
    assert.equal(firmwareTypeError("ac06", b), "文件里的固件型号块坏了，不是能用的充电桩固件");
    assert.equal(firmwareTypeError("m01", b), "文件里的固件型号块坏了，不是能用的充电桩固件");
  }
  /* 乱文件（没有型号块、没有版本标记）。 */
  const junk = new Uint8Array(8192);
  for (let i = 0; i < junk.length; i++) junk[i] = (i * 131 + 7) & 0xFF;
  assert.equal(fwIdOf(junk).present, false);
  assert.match(firmwareTypeError("ac06", junk), /AC06VER=/);
  assert.match(firmwareTypeError("m01", junk), /M01VER=/);
  assert.equal(firmwareTypeError("ac06", new Uint8Array(0x140)), firmwareTypeError("ac06", image("")));
});

test("t443u 老格式（没有型号块）：只凭本型号的版本标记放行；另一款的、什么都没有的不放", () => {
  assert.equal(fwIdOf(image("AC06VER=3.05.00")).present, false);
  assert.equal(firmwareTypeError("ac06", image("AC06VER=3.05.00")), "");
  assert.equal(firmwareTypeError("m01", image("M01VER=3.05.01")), "");
  assert.notEqual(firmwareTypeError("ac06", image("M01VER=3.05.01")), "");
  assert.notEqual(firmwareTypeError("m01", image("AC06VER=3.05.00")), "");
  assert.notEqual(firmwareTypeError("ac06", image("")), "");
});

test("t443u 两页：桩回 ACK OTAEND FAIL MODEL 时不重试，写清是桩拒收；新句子 12 种语言", () => {
  for (const file of ["App.vue", "m01/M01App.vue"]) {
    const vue = src(file);
    const end = vue.slice(vue.indexOf('roundTrip("OTAEND"') - 200, vue.indexOf('otaPhase.value = "done"'));
    assert.match(end, /if \(line && \/\\bMODEL\\b\/\.test\(line\)\) \{\s*refused = true;\s*break;/, file);
    assert.ok(end.indexOf("MODEL") < end.indexOf('line.indexOf("OK")'), file + "：MODEL 先于 OK 判断");
    assert.match(end, /refused \? "充电桩拒收：这个文件不是这种充电桩的固件，没有升级" : "传输文件错误，请靠近充电桩重试"/, file);
  }
  for (const key of ["充电桩拒收：这个文件不是这种充电桩的固件，没有升级", "文件里的固件型号块坏了，不是能用的充电桩固件"]) {
    for (const { id } of languages) {
      if (id === "zh") continue;
      assert.notEqual(translate(id, key), key, id + ": " + key);
    }
  }
});

test("M02 升级要求 M01 型号块和 0x130 处完整 M02 正反标记", () => {
  assert.equal(firmwareTypeError("m02", fwImage("m02")), "");
  assert.equal(firmwareTypeError("m01", fwImage("m02")), "");
  assert.equal(firmwareTypeError("m01", fwImage("m01")), "");
  assert.match(firmwareTypeError("m02", fwImage("ac06")), /AC06.*M02/);
  const missing = firmwareTypeError("m02", fwImage("m01"));
  assert.match(missing, /M02 兼容标记/);
  for (const { id } of languages) if (id !== "zh") assert.notEqual(translate(id, missing), missing, id);
  for (const bytes of [image("M01VER=3.05.01"), image("M02VER=3.05.01"), fwImage("m02", { magic: 0 }), null]) {
    assert.equal(firmwareTypeError("m02", bytes), missing);
  }
  for (let pos = 0x130; pos < 0x138; pos++) {
    const bad = fwImage("m02");
    bad[pos] ^= 1;
    assert.equal(firmwareTypeError("m02", bad), missing, "0x" + pos.toString(16));
  }
  assert.match(firmwareTypeError("m02", fwImage("m02", { inv: 0 })), /型号块坏了/);
});

import { reportedPanel, fwState } from "../src/m01/fw-compat.js";
import { imagePanel, PANEL_ERROR } from "../src/ota-guard.js";

test("J7 两种外设互斥，老联调固件须确认，不能按 3.08 或二维码位猜外设", () => {
  assert.equal(reportedPanel(fwState("3.07.05", "FFFF"), "m01"), "digital");
  assert.equal(reportedPanel(fwState("3.08.00", "1FFFF"), "m02"), "pilot");
  assert.equal(reportedPanel(fwState("3.08.00", "7FFFF"), "m02"), "");
  assert.equal(reportedPanel(fwState("3.08.00", "2FFFF"), "m01"), "dwin");
  assert.equal(reportedPanel(fwState("3.08.00", "3FFFF"), "m02"), "dwin");
  assert.equal(reportedPanel(fwState("3.08.00", "4FFFF"), "m02"), "digital");
  assert.equal(reportedPanel(fwState("3.09.00", ""), "m01"), "");
  const dwin = fwImage("m02", { dwin: true });
  const digital = fwImage("m02");
  for (const kind of ["m01", "m02"]) {
    for (const [image, panel] of [[dwin, "dwin"], [digital, "digital"]]) {
      assert.equal(imagePanel(image), panel);
      for (const actual of ["dwin", "digital", "pilot", ""]) {
        assert.equal(firmwareTypeError(kind, image, actual), panel === actual ? "" : PANEL_ERROR);
      }
    }
    assert.ok(firmwareTypeError(kind, fwImage("m02", { pilot: true }), "dwin"));
    assert.ok(firmwareTypeError(kind, fwImage("m01"), "dwin"));
  }
  const off = dwin.indexOf(0, 0x800) + 1;
  for (let i = 0; i < 4; i++) {
    const corrupt = dwin.slice();
    corrupt[off + i] ^= 1;
    assert.equal(imagePanel(corrupt), "");
    assert.equal(imagePanel(dwin.slice(0, off + i)), "");
  }
  const ambiguous = dwin.slice();
  ambiguous.set(digital.slice(0x130, 0x138), 0x130);
  assert.equal(imagePanel(ambiguous), "");
});
