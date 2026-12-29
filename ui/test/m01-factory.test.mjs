import test from "node:test";
import assert from "node:assert/strict";
import { proof, versionTap, fileHex, decodeName, safeFields } from "../src/m01/factory.js";
import { resendable } from "../src/m01/auth.js";
import { supports, fwState } from "../src/m01/fw-compat.js";

test("工装密钥应答与主板向量一致，敏感命令不重放", () => {
  const challenge = "000102030405060708090a0b00000000";
  assert.equal(proof("000102030405060708090a0b0c0d0e0f", challenge),
    "3d175bef4727a0e88b279f033ca318d954dbebf16adda1d09583aeac9f0f49df");
  assert.equal(proof("123456", challenge), "");
  for (const cmd of ["SBEGIN","SPROOF","SLOCK","PARSET","TELSET","FBEGIN","FSET","FPOWER","FRESTORE"])
    assert.equal(resendable(cmd + "\tx"), false);
  assert.equal(supports(fwState("3.10.00", "BFFFF"), "factory"), false);
  assert.equal(supports(fwState("3.10.01", "1BFFFF"), "factory"), true);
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
