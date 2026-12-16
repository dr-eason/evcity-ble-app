import test from "node:test";
import assert from "node:assert/strict";
import { createQueue } from "../src/m01/ble-queue.js";
import {
  defaultPortQr, fillPortQrs, validatePortQrs, normalizePortQrs,
  readPortQrs, savePortQrs, lookupPortQr,
} from "../src/m01/port-qr.js";

const name = "EVCM02_A1B2C3";
const base = "EVCM:1;SN=A1B2C3;PORT=";
const empty = (count = 5) => Array(count).fill("");
const hex = (s) => s ? Buffer.from(s, "ascii").toString("hex").toUpperCase() : "-";
const error = (message) => ({ name: "Error", message });

test("默认码按真实广播名和两位端口生成，只有当前端口的默认码会还原为空串", () => {
  assert.equal(defaultPortQr(name, 2), base + "02");
  assert.equal(defaultPortQr("EVCM_A1B2C3", 10), base + "10");
  assert.equal(defaultPortQr("EVC_A1B2C3", 1), "");
  for (const port of [0, 11, 1.5, NaN]) assert.equal(defaultPortQr(name, port), "");
  for (const count of [5, 10]) {
    const codes = fillPortQrs("", name, count);
    assert.equal(codes.length, count);
    assert.equal(codes[count - 1], base + (count === 5 ? "05" : "10"));
    assert.equal(validatePortQrs(codes, name, count), "");
    assert.deepEqual(normalizePortQrs(codes, name), empty(count));
    assert.deepEqual(normalizePortQrs(["", base + "01", "X"], name), ["", base + "01", "X"]);
  }
});

test("模板支持重复占位符、连续数字进位、左侧补零和超过 JS 安全整数的编号", () => {
  const codes = fillPortQrs("https://{SN}/{PORT}/{N}?p={PORT}&n={N}", name, 10);
  assert.equal(codes[0], "https://A1B2C3/01/1?p=01&n=1");
  assert.equal(codes[9], "https://A1B2C3/10/10?p=10&n=10");
  assert.deepEqual(fillPortQrs("{SN}-008", name, 5),
    ["A1B2C3-008", "A1B2C3-009", "A1B2C3-010", "A1B2C3-011", "A1B2C3-012"]);
  assert.equal(fillPortQrs("ABC{SN}", name, 5)[1], "ABCA1B2C302");
  assert.equal(fillPortQrs("port", name, 10)[9], "port10");
  assert.equal(fillPortQrs("p99", name, 5)[1], "p100");
  assert.equal(fillPortQrs("99999999999999999999", name, 5)[4], "100000000000000000003");
  assert.equal(fillPortQrs("{N}-08", name, 5)[1], "2-08");
  assert.deepEqual(fillPortQrs("any", name, 3), []);
});

test("配置校验拒绝非打印字符、全空白、超长、重复、越界和冒用保留格式", () => {
  const check = (a, b = "") => validatePortQrs([a, b, "", "", ""], name, 5);
  assert.equal(check("", ""), "");
  assert.equal(check(" a ", "A"), "");
  assert.equal(check("~".repeat(47), "-"), "");
  for (const bad of [null, 123, undefined, " ", "  ", "仓", "a\tb", "\n", "\0", "a\x7F", "a".repeat(48)]) {
    assert.equal(check(bad), "invalid");
  }
  assert.equal(check("same", "same"), "duplicate");
  for (const bad of [base + "02", base + "00", "EVCM:", "EVCM:1;SN=333333;PORT=01"]) {
    assert.equal(check(bad), "reserved");
  }
  assert.equal(validatePortQrs(empty(5), name, 10), "invalid");
  assert.equal(validatePortQrs(empty(2), name, 2), "invalid");
});

/* 回一条匹配应答之前先喂错命令、错口、错组及损坏帧，检查 BLE 队列只消费本次应答。 */
function channel(reply) {
  const sent = [];
  const ask = async (command, accept, timeout) => {
    sent.push(command);
    assert.ok(timeout > 0);
    const result = reply(command, sent.length);
    for (const junk of [
      "ACK AUTH OK", "ACK PORT\t1\tP", "ACK PQRSET\t01\tOK", "ACK PQRSET\t1\tOK\textra",
      "ACK PQRSAVE\tOK", "ACK PQRSAVE OK ", "ACK PQRLOOK\t5\t10", "ACK PQRLOOK\t10\t11",
      "ACK PQRLOOK\t10\t02", "ACK PQRLOOK\t10\t2.5", "ACK PQRLOOK\t5\t1\t2", "ACK PQRSET\tOK",
    ]) assert.equal(accept(junk), false, junk);
    assert.equal(accept(result), true, result);
    return result;
  };
  return { sent, ask };
}

for (const count of [5, 10]) {
  test(count + " 路逐口读取和写入，默认、短横线、首尾空格和 47 字节无损，最后仅落盘一次", async () => {
    const values = empty(count);
    values[1] = "-";
    values[2] = " ~ ";
    values[count - 1] = "Z".repeat(47);
    const read = channel((cmd, i) => {
      assert.equal(cmd, "PQRGET\t" + count + "\t" + i);
      return ["ACK PQR", count, i, hex(values[i - 1])].join("\t") + "\r\n";
    });
    assert.deepEqual(await readPortQrs(read.ask, count, () => true), values);
    assert.equal(read.sent.length, count);
    const save = channel((cmd, i) => {
      if (i === count + 1) {
        assert.equal(cmd, "PQRSAVE\t" + count);
        return "ACK PQRSAVE OK";
      }
      assert.equal(cmd, ["PQRSET", count, i, hex(values[i - 1])].join("\t"));
      return "ACK PQRSET\t" + i + "\tOK";
    });
    const edit = values.slice();
    const saving = savePortQrs(save.ask, count, edit, () => true);
    edit[count - 1] = "must not be sent";
    assert.equal(await saving, true);
    assert.equal(save.sent.length, count + 1);
    assert.equal(save.sent[1], "PQRSET\t" + count + "\t2\t2D");
    assert.equal(save.sent[2], "PQRSET\t" + count + "\t3\t207E20");
    for (const port of [0, 1, count]) {
      const lookup = channel(() => "ACK PQRLOOK\t" + count + "\t" + port);
      assert.equal(await lookupPortQr(lookup.ask, count, " ~ "), port);
      assert.deepEqual(lookup.sent, ["PQRLOOK\t" + count + "\t207E20"]);
    }
  });
}

test("长短错误和串口杂帧不成为有效读回。真实 BLE 队列等到预期的端口号才前进", async () => {
  const sends = [];
  const q = createQueue({ send(cmd) { sends.push(cmd); } });
  const pending = readPortQrs(q.ask, 5);
  for (const body of ["", "1", "00", "20", "7F", "0A", "a0", "7e", "12x4", "414", "41".repeat(48), "-\t42"]) {
    q.feed("ACK PQR\t5\t1\t" + body);
  }
  for (const bad of ["ACK PQR\t10\t1\t41", "ACK PQR\t5\t2\t41", "ACK PQRSET FAIL"]) q.feed(bad);
  await Promise.resolve();
  assert.deepEqual(sends, ["PQRGET\t5\t1"]);
  for (let i = 1; i <= 5; i++) {
    q.feed("ACK PQR\t5\t" + i + "\t3" + i);
    await new Promise((r) => setImmediate(r));
  }
  assert.deepEqual(await pending, ["1", "2", "3", "4", "5"]);
  assert.equal(sends.length, 5);
  assert.ok(q.idle());
});

test("校验失败时一条指令都不发送", async () => {
  const ask = () => assert.fail("unexpected command");
  for (const count of [0, 2, 3, 6, 11, "5"]) {
    await assert.rejects(readPortQrs(ask, count), error("RANGE"));
    await assert.rejects(savePortQrs(ask, count, empty()), error("RANGE"));
    await assert.rejects(lookupPortQr(ask, count, "1"), error("RANGE"));
  }
  await assert.rejects(savePortQrs(ask, 5, ["a", "", "", "", "a"]), error("DUP"));
  await assert.rejects(savePortQrs(ask, 5, ["a", "", "", "", "\r"]), error("RANGE"));
  for (const text of ["", " ", "\t", "a\n", "x".repeat(48), "端口"]) assert.equal(await lookupPortQr(ask, 5, text), 0);
});

test("错误应答、取消与超时立即终止，暂存不完整时不保存", async () => {
  for (const status of ["DUP", "RANGE", "FAIL", "BUSY", "AUTH"]) {
    const ask = (cmd, accept) => {
      const line = "ACK " + cmd.split("\t")[0] + " " + status;
      assert.ok(accept(line));
      return line;
    };
    await assert.rejects(readPortQrs(ask, 5), error(status));
    await assert.rejects(lookupPortQr(ask, 5, "x"), error(status));
    await assert.rejects(savePortQrs(ask, 5, empty()), error(status));
    const last = channel((cmd, i) => i < 6 ? "ACK PQRSET\t" + i + "\tOK" : "ACK PQRSAVE " + status);
    await assert.rejects(savePortQrs(last.ask, 5, empty()), error(status));
    assert.equal(last.sent.length, 6);
  }
  await assert.rejects(readPortQrs(() => null, 10), error("timeout"));
  await assert.rejects(lookupPortQr(() => "", 5, "x"), error("timeout"));
  let sent = 0;
  const ack = () => "ACK PQRSET\t" + (++sent) + "\tOK";
  await assert.rejects(savePortQrs(ack, 5, empty(), () => sent < 5), error("cancel"));
  assert.equal(sent, 5);
  await assert.rejects(readPortQrs(ack, 5, () => false), error("cancel"));
  await assert.rejects(lookupPortQr(ack, 5, "abc", () => false), error("cancel"));
  assert.equal(sent, 5);
  sent = 0;
  await assert.rejects(savePortQrs(() => sent === 2 ? null : ack(), 5, empty()), error("timeout"));
  assert.equal(sent, 2);
});
