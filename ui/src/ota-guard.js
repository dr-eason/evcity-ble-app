/* 固件升级时拦住“桩和文件不是同一种”、不是固件的乱文件。两种桩的 OTA 命令一样（OTAPREP、OTASTART……），
 * App 在发 OTAPREP 之前先认文件（AC06 页、M01 页、联网桩远程升级都用这里）：
 *
 * 1. 固件型号块（t443u，3.05 起编的镜像都有）：镜像偏移 0x138 起 16 字节
 *      'F','W','I','D' | 型号（AC06 = 'A','C','0','6'，M01 = 'M','0','1',0） | ~型号 | 版本字符串的地址
 *    格式和桩上的检查一样（AC06/app/inc/fw_id.h、M01/app/inc/fw_id.h）。有型号块就只认它：型号是另一款
 *    → 不发；取反不对、未知型号、版本字符串地址不对 → 型号块坏了，不发。
 * 2. 没有型号块的老格式镜像：照旧按字符串认——AC06 的镜像里有 "AC06VER=<版本>"，M01 的有
 *    "M01VER=<版本>"（各自的 app/src/ota.c），只有本型号的那个才算；两个都有、都没有都不发。
 *    新固件的桩收包时用同一条规则（降级到老测试包时用得上），老固件的桩不查型号，所以 App 这一关要严。
 *
 * 桩那边（新固件）还会再查一遍：蓝牙不对回 ACK OTAEND FAIL MODEL，OCPP 报 InstallationFailed。
 * 分区布局（fw-layout.js）、大小、向量表这些原来的检查照旧，在这之后。主机测试在 test/ota-guard.test.mjs。 */

import { TYPE_M02 } from "./devtype.js";

/* 与 M01/app/inc/fw_id.h 和 ota.c 一致。M02 还要求 0x130 起的兼容标记及取反值。 */
export const FW_M02_OFFSET = 0x130;
export const FW_M02_COMPAT = 0x0032304d;
export const FW_DIGITAL = 0x0232304d;

/* 老联调包两种 J7 用了同一个兼容字。新版迪文屏在 FWID 指向的版本串末尾再写入 J7DW。 */
export function imagePanel(bytes) {
  const id = fwIdOf(bytes);
  if (firmwareKind(bytes) !== "m01") return "";
  if (bytes.length < FW_M02_OFFSET + 8) return "legacy";
  const mark = u32(bytes, FW_M02_OFFSET);
  const inverse = u32(bytes, FW_M02_OFFSET + 4);
  if (!id.present) {
    return (mark & 0xffffff) === FW_M02_COMPAT || (~inverse & 0xffffff) === FW_M02_COMPAT ? "" : "legacy";
  }
  const legacy = mark === inverse && (mark === 0 || mark === 0xffffffff);
  if (!id.ok || (!legacy && inverse !== ((~mark) >>> 0))) return "";
  if (!legacy && mark !== FW_DIGITAL && mark !== FW_M02_COMPAT) return "";
  const off = u32(bytes, FW_ID_OFFSET + 12) - FW_ID_LINK_BASE.m01;
  for (let i = off + FILE_MARKS.m01.length; i < off + 32 && i + 4 < bytes.length; i++) {
    if (bytes[i]) continue;
    const dwin = u32(bytes, i + 1) === 0x5744374a;
    if (legacy) return dwin ? "" : "legacy";
    if (mark === FW_DIGITAL) return dwin ? "" : "digital";
    return dwin ? "dwin" : "";
  }
  return "";
}
export const PANEL_ERROR = "固件与屏幕类型不匹配，或无法确认屏幕类型";

export const FILE_MARKS = {
  ac06: "AC06VER=",
  m01: "M01VER=",
};

function hasMark(bytes, mark) {
  if (!bytes || !mark) return false;
  const first = mark.charCodeAt(0);
  const end = bytes.length - mark.length;
  for (let i = 0; i <= end; i++) {
    if (bytes[i] !== first) continue;
    let j = 1;
    while (j < mark.length && bytes[i + j] === mark.charCodeAt(j)) j++;
    if (j === mark.length) return true;
  }
  return false;
}

export const FW_ID_OFFSET = 0x138;
export const FW_ID_SIZE = 16;
export const FW_ID_MAGIC = 0x44495746;          /* 'F','W','I','D' */
export const FW_ID_MODELS = Object.freeze({ ac06: 0x36304341, m01: 0x0031304d });
/* 版本字符串地址按各自的链接地址换成文件里的偏移。 */
export const FW_ID_LINK_BASE = Object.freeze({ ac06: 0x08004000, m01: 0x0800c000 });

function u32(bytes, at) {
  return (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0;
}

/* 读固件型号块。没有（老格式）返回 { present: false }；有返回 { present: true, ok, kind }：
 * ok 为真时 kind 是 "ac06" / "m01"；坏了（取反不对、未知型号、版本字符串地址不对）ok 为假、kind 是 ""。 */
export function fwIdOf(bytes) {
  if (!bytes || bytes.length < FW_ID_OFFSET + FW_ID_SIZE || u32(bytes, FW_ID_OFFSET) !== FW_ID_MAGIC) {
    return { present: false, ok: false, kind: "" };
  }
  const model = u32(bytes, FW_ID_OFFSET + 4);
  const inv = u32(bytes, FW_ID_OFFSET + 8);
  const ver = u32(bytes, FW_ID_OFFSET + 12);
  const kind = Object.keys(FW_ID_MODELS).find((k) => FW_ID_MODELS[k] === model) || "";
  if (inv !== ((~model) >>> 0) || !kind) return { present: true, ok: false, kind: "" };
  const mark = FILE_MARKS[kind];
  const off = ver - FW_ID_LINK_BASE[kind];
  if (!(off >= 0 && off + mark.length <= bytes.length)) return { present: true, ok: false, kind: "" };
  for (let i = 0; i < mark.length; i++) {
    if (bytes[off + i] !== mark.charCodeAt(i)) return { present: true, ok: false, kind: "" };
  }
  return { present: true, ok: true, kind };
}

/* 文件是哪种桩的固件："ac06"、"m01"；认不出（型号块坏了，或者老格式两个标记都没有 / 都有）返回 ""。 */
export function firmwareKind(bytes) {
  const id = fwIdOf(bytes);
  if (id.present) return id.ok ? id.kind : "";
  const ac06 = hasMark(bytes, FILE_MARKS.ac06);
  const m01 = hasMark(bytes, FILE_MARKS.m01);
  if (ac06 && !m01) return "ac06";
  if (m01 && !ac06) return "m01";
  return "";
}

/* 这个文件能不能发给 type 这种桩。能发返回 ""，不能返回提示（中文是翻译的键）。 */
export function firmwareTypeError(type, bytes, panel = "digital") {
  const id = fwIdOf(bytes);
  if (id.present && !id.ok) return "文件里的固件型号块坏了，不是能用的充电桩固件";
  const kind = firmwareKind(bytes);
  if (type === TYPE_M02) {
    if (kind === "ac06") return "这是汽车充电桩 AC06 的固件，不能升级到摩托车充电桩 M02";
    const target = imagePanel(bytes);
    if (!target || target === "legacy") {
      return "固件缺少有效的 M02 兼容标记，请选择支持 M02 的固件";
    }
    return target === panel ? "" : PANEL_ERROR;
  }
  if (type === "m01" && kind === type) {
    const target = imagePanel(bytes);
    if (panel === "digital" && target === "legacy") return "";
    return target && panel === target ? "" : PANEL_ERROR;
  }
  if (kind === type) return "";
  if (type === "ac06" && kind === "m01") return "这是摩托车充电桩 M01 的固件，不能升级到汽车充电桩 AC06";
  if (type === "m01" && kind === "ac06") return "这是汽车充电桩 AC06 的固件，不能升级到摩托车充电桩 M01";
  /* 没有型号块的老格式文件，也认不出本型号的版本标记。 */
  return type === "m01"
    ? "文件里没有 M01 固件标记（M01VER=），不是摩托车充电桩 M01 的固件"
    : "文件里没有 AC06 固件标记（AC06VER=），不是汽车充电桩 AC06 的固件";
}
