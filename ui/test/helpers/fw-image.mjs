/* 测试用的固件镜像（t443u）：和编出来的镜像同一个样子——向量表开头，偏移 0x138 是固件型号块
 * （'FWID'、型号、~型号、版本字符串地址），版本字符串在 0x800。opts 用来做坏样本：
 * magic / model / inv / ver 改对应的字，mark 改 0x800 处的字符串，extra 在 0xC00 再塞一段文字。 */
import { FW_ID_LINK_BASE, FW_ID_MAGIC, FW_ID_MODELS, FW_ID_OFFSET } from "../../src/ota-guard.js";

function putU32(bytes, at, v) {
  bytes[at] = v & 0xFF; bytes[at + 1] = (v >>> 8) & 0xFF; bytes[at + 2] = (v >>> 16) & 0xFF; bytes[at + 3] = (v >>> 24) & 0xFF;
}

export function fwImage(kind, opts = {}) {
  const bytes = new Uint8Array(4096).fill(0xFF);
  bytes.set([0x00, 0x80, 0x01, 0x20, 0x01, 0xC1, 0x00, 0x08]);
  if (kind === "m01") bytes.fill(0, 0x130, 0x138);
  if (kind === "m02") {
    kind = "m01";
    const panel = opts.dwin || opts.pilot ? 0x0032304d : 0x0232304d;
    putU32(bytes, 0x130, panel);
    putU32(bytes, 0x134, ~panel);
  }
  const model = opts.model != null ? opts.model : FW_ID_MODELS[kind];
  const markAt = 0x800;
  const mark = opts.mark != null ? opts.mark : (kind === "m01" ? "M01VER=" : "AC06VER=") + "3.05.00";
  bytes.set(new TextEncoder().encode(mark + "\0" + (opts.dwin ? "J7DW" : "")), markAt);
  putU32(bytes, FW_ID_OFFSET, opts.magic != null ? opts.magic : FW_ID_MAGIC);
  putU32(bytes, FW_ID_OFFSET + 4, model);
  putU32(bytes, FW_ID_OFFSET + 8, opts.inv != null ? opts.inv : (~model) >>> 0);
  putU32(bytes, FW_ID_OFFSET + 12, opts.ver != null ? opts.ver : FW_ID_LINK_BASE[kind] + markAt);
  if (opts.extra) bytes.set(new TextEncoder().encode(opts.extra), 0xC00);
  return bytes;
}
