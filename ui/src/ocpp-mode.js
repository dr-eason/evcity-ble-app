/* OCPP 默认系统 / 自定义平台（3.05，AC06 固件 3.05.00 起；M01 固件有能力位 ocppMode 才有）。
 *
 * 蓝牙命令（应答都以 "ACK " 开头，老 App 壳照样放行）：
 *   OCPPMODEGET                    → ACK OCPPMODE DEFAULT | ACK OCPPMODE CUSTOM
 *   OCPPMODESET⇥DEFAULT|CUSTOM     → ACK OCPPMODESET OK | FAIL（没鉴权 AUTH，写入额度用完 BUSY）
 * 和原来的命令一起的规矩（固件那边一样）：
 *   - 默认系统：桩自己连 ws://ocpp.evcity.cc:8899/ocpp16/<6 位 SN>（蓝牙广播名去掉 EVC_ / EVCM_ 后的 6 位，
 *     不带前缀；广播名本身不变），每次连接按当前广播名现场拼。
 *     App 不显示、不保存这条地址；OCPPGET 在默认系统时回 "OCPP -"。
 *   - OCPPSET⇥<地址>：存地址并切到自定义。默认系统时不能为了“填上默认地址”去发 OCPPSET。
 *   - OCPPSWSET 只改开关，不改模式、不改地址；OCPPMODESET 不清已存的自定义地址。
 *   - 出厂（没存过联网开关）OCPP 开、默认系统；老固件升上来、已有地址的算自定义。
 * 老固件不认 OCPPMODEGET（一声不吭）：问两次没回就当不支持，页面退回原来只填地址的样子。 */

export const OCPP_MODE_DEFAULT = "default";
export const OCPP_MODE_CUSTOM = "custom";
export const OCPP_MODE_WAIT_MS = 2500;

/* 桩回的一行：
 *   { kind: "get", mode }            ACK OCPPMODE DEFAULT / CUSTOM
 *   { kind: "set", ok }              ACK OCPPMODESET OK / FAIL
 *   { kind: "set", ok: false, word } ACK OCPPMODESET AUTH / BUSY
 * 别的行返回 null。 */
export function parseOcppModeLine(line) {
  if (typeof line !== "string") return null;
  const text = line.replace(/[\r\n]+$/, "").trim();
  let m = /^ACK OCPPMODESET (OK|FAIL|AUTH|BUSY)$/.exec(text);
  if (m) return m[1] === "OK" ? { kind: "set", ok: true } : { kind: "set", ok: false, word: m[1] };
  m = /^ACK OCPPMODE (DEFAULT|CUSTOM)$/.exec(text);
  if (m) return { kind: "get", mode: m[1] === "CUSTOM" ? OCPP_MODE_CUSTOM : OCPP_MODE_DEFAULT };
  return null;
}

export function validOcppMode(mode) {
  return mode === OCPP_MODE_DEFAULT || mode === OCPP_MODE_CUSTOM;
}

/* 要发的 OCPPMODESET；模式不对返回 null。 */
export function ocppModeCommand(mode) {
  if (!validOcppMode(mode)) return null;
  return "OCPPMODESET\t" + (mode === OCPP_MODE_CUSTOM ? "CUSTOM" : "DEFAULT");
}

/* 只拨开关：就这一条，不碰模式和地址。 */
export function ocppSwitchCommand(on) {
  return "OCPPSWSET\t" + (on ? "1" : "0");
}

/* OCPP 页上「保存」要发的命令。默认系统没有地址可存（地址框藏着）：返回 []，不发 OCPPSET。
 * 自定义（或老固件没有模式命令）：发 OCPPSET⇥<地址>。 */
export function ocppSaveCommands(state) {
  const mode = state && state.mode;
  if (mode === OCPP_MODE_DEFAULT) return [];
  const url = String((state && state.url) || "").trim();
  return url ? ["OCPPSET\t" + url] : [];
}

/* OCPP 页上显示什么。modeState：idle / reading / ok / silent（老固件不回）。
 *   showMode   默认 / 自定义两个按钮
 *   showUrl    地址输入框和保存按钮：自定义，或者老固件（原来的样子）
 *   oldFw      写一句“固件还没有这项设置” */
export function ocppPageView(modeState, mode) {
  if (modeState === "ok") {
    const custom = mode === OCPP_MODE_CUSTOM;
    return { showMode: true, showUrl: custom, oldFw: false, reading: false };
  }
  if (modeState === "silent") return { showMode: false, showUrl: true, oldFw: true, reading: false };
  return { showMode: false, showUrl: false, oldFw: false, reading: true };
}

async function askTwice(io, command, accept, ms) {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!io.alive()) return null;
    const line = await io.ask(command, accept, ms);
    if (line != null && accept(line)) return line;
  }
  return null;
}

const isGet = (line) => { const got = parseOcppModeLine(line); return got !== null && got.kind === "get"; };
const isSet = (line) => { const got = parseOcppModeLine(line); return got !== null && got.kind === "set"; };

/* 读桩里的模式。io.ask(command, accept, ms) 返回等到的那一行或 null；io.alive() 这一轮还算不算。
 *   { state: "ok", mode } / { state: "silent" }（老固件）/ { state: "gone" } */
export async function readOcppMode(io) {
  const ms = io.waitMs || OCPP_MODE_WAIT_MS;
  const got = parseOcppModeLine(await askTwice(io, "OCPPMODEGET", isGet, ms));
  if (!io.alive()) return { state: "gone" };
  if (!got) return { state: "silent" };
  return { state: "ok", mode: got.mode };
}

/* OCPPMODESET，再 OCPPMODEGET 读回来核对。io.mode 是要存的模式。
 *   { state: "ok", mode } / { state: "fail", mode? } / { state: "auth" } / { state: "busy" } /
 *   { state: "silent" } / { state: "gone" } / { state: "invalid" } */
export async function saveOcppMode(io) {
  const command = ocppModeCommand(io.mode);
  if (!command) return { state: "invalid" };
  const ms = io.waitMs || OCPP_MODE_WAIT_MS;
  const ack = parseOcppModeLine(await askTwice(io, command, isSet, ms));
  if (!io.alive()) return { state: "gone" };
  if (!ack) return { state: "silent" };
  if (!ack.ok && ack.word === "AUTH") return { state: "auth" };
  if (!ack.ok && ack.word === "BUSY") return { state: "busy" };
  const back = parseOcppModeLine(await askTwice(io, "OCPPMODEGET", isGet, ms));
  if (!io.alive()) return { state: "gone" };
  if (!back) return ack.ok ? { state: "silent" } : { state: "fail" };
  if (ack.ok && back.mode === io.mode) return { state: "ok", mode: back.mode };
  return { state: "fail", mode: back.mode };
}

/* 一键配置里这一项的读、写（AC06 profile.js 和 M01 m01/profile.js 共用）。
 * 备份里是 body.ocppMode："default" / "custom"；读不到（老固件）是 null，下发时跳过。 */
export function acceptOcppModeGet(line) {
  return isGet(line);
}

export function takeOcppModeGet(line, body) {
  const got = parseOcppModeLine(line);
  if (!got || got.kind !== "get") return false;
  body.ocppMode = got.mode;
  return true;
}

export function acceptOcppModeSet(line) {
  return isSet(line);
}

export function ocppModeSetOk(line) {
  const got = parseOcppModeLine(line);
  return !!got && got.kind === "set" && got.ok === true;
}
