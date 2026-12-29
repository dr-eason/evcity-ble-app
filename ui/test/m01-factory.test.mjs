import test from "node:test";
import assert from "node:assert/strict";
import { verifyPin, versionTap, fileHex, decodeName, safeFields } from "../src/m01/factory.js";
import { resendable } from "../src/m01/auth.js";
import { supports, fwState } from "../src/m01/fw-compat.js";

test("无校验值时不能进入，敏感命令不重放", () => {
  assert.equal(verifyPin("0".repeat(6)), false);
  assert.equal(supports(fwState("3.11.00", "1BFFFF"), "factory"), true);
  for (const cmd of ["SLOCK","PARSET","TELSET","FBEGIN","FSET","FPOWER","FRESTORE"])
    assert.equal(resendable(cmd + "\tx"), false);
  assert.equal(supports(fwState("3.10.00", "BFFFF"), "factory"), false);
  assert.equal(supports(fwState("3.10.01", "1BFFFF"), "factory"), false);
});
test("仅显示安全的文件名，拒绝控制字符注入", () => {
  assert.equal(decodeName(fileHex("配置 A.json")), "配置 A.json");
  for (const name of ["../x", "x\nSBEGIN", "x".repeat(81)]) assert.equal(fileHex(name), "");
  assert.equal(safeFields({ wifi: { pass: "x\r\nTELSET\t1" }}), false);
});
test("快速五次只进超管，单击只查更新", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let updates = 0, unlocks = 0;
  const gesture = versionTap(() => updates++, () => unlocks++);
  gesture.tap();
  t.mock.timers.tick(500);
  for (let i = 0; i < 5; i++) { gesture.tap(); t.mock.timers.tick(100); }
  t.mock.timers.tick(500);
  assert.deepEqual([updates, unlocks], [1, 1]);
});
