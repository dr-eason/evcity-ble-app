/* 屏幕上的端口码只定位已连接的桩和逻辑端口。整桩添加的 SN 扫描走原来的入口。 */
export function portQrSn(name) {
  const match = typeof name === "string" && /^EVCM(?:02)?_([A-Z0-9]{6})$/.exec(name);
  return match ? match[1] : "";
}

export function scannedPort(text, name, count) {
  const match = typeof text === "string" && /^EVCM:1;SN=([A-Z0-9]{6});PORT=(0[1-9]|10)$/.exec(text);
  if (!match || match[1] !== portQrSn(name) || ![2, 3, 5, 10].includes(count)) return 0;
  const port = Number(match[2]);
  return port <= count ? port : 0;
}

/* M02 按当前 5 路或 10 路写入自定义码。空串让主板按真实 SN 和逻辑口生成默认码。 */
const validCount = (count) => count === 5 || count === 10;
const portNumber = (port) => String(port).padStart(2, "0");
const printable = (s) => typeof s === "string" && /^[\x20-\x7e]{1,47}$/.test(s) && /\S/.test(s);

export function defaultPortQr(name, port) {
  const sn = portQrSn(name);
  if (!sn || !Number.isInteger(port) || port < 1 || port > 10) return "";
  return "EVCM:1;SN=" + sn + ";PORT=" + portNumber(port);
}

/* 只给末尾十进制串进位。长编号也保留全部有效数字和前导零。 */
function increment(digits) {
  let i = digits.length;
  while (i > 0 && digits[i - 1] === "9") i--;
  const next = i ? digits.slice(0, i - 1) + (Number(digits[i - 1]) + 1) : "1";
  return next + "0".repeat(digits.length - i);
}

export function fillPortQrs(template, name, count) {
  if (!validCount(count) || typeof template !== "string") return [];
  const sn = portQrSn(name);
  if (!sn && (!template || template.includes("{SN}"))) return [];
  const numbered = /\{(?:PORT|N)\}/.test(template);
  /* 先找模板里的数字，再填 SN，不能把序列号末尾的数字也递增。 */
  let end = template.length;
  while (!numbered && end && /\d/.test(template[end - 1])) end--;
  let serial = template.slice(end) || "01";
  const base = template.slice(0, end).replace(/\{SN\}/g, sn);
  return Array.from({ length: count }, (_, i) => {
    if (!template) return defaultPortQr(name, i + 1);
    if (numbered) return base.replace(/\{PORT\}/g, portNumber(i + 1)).replace(/\{N\}/g, String(i + 1));
    const value = base + serial;
    serial = increment(serial);
    return value;
  });
}

export function normalizePortQrs(values, name) {
  return values.map((value, i) => value == null || value === defaultPortQr(name, i + 1) ? "" : value);
}

export function validatePortQrs(values, name, count) {
  if (!validCount(count) || !Array.isArray(values) || values.length !== count) return "invalid";
  const seen = new Set();
  for (let i = 0; i < count; i++) {
    const value = values[i];
    if (value === "") continue;
    if (!printable(value)) return "invalid";
    if (value.startsWith("EVCM:") && value !== defaultPortQr(name, i + 1)) return "reserved";
    if (seen.has(value)) return "duplicate";
    seen.add(value);
  }
  return "";
}

/* 只编码通过校验的 ASCII。单个 '-' 自定义内容在总线上是 2D，不会被当成空串。 */
function encode(text) {
  if (!text) return "-";
  return Array.from(text, (c) => c.charCodeAt(0).toString(16)).join("").toUpperCase();
}

function decode(hex) {
  if (hex === "-") return "";
  if (!/^(?:[0-9A-F]{2}){1,47}$/.test(hex)) return null;
  const value = hex.replace(/../g, (pair) => String.fromCharCode(parseInt(pair, 16)));
  return printable(value) ? value : null;
}

/* 应答按整行匹配。成功的数据字段用 TAB，错误和最终落盘确认用空格。
 * 返回 null 表示非本次应答，空串（默认码）和 0（未匹配）都是正常数据。 */
async function exchange(ask, active, command, parse) {
  const verb = command.split("\t", 1)[0];
  const read = (line) => {
    if (typeof line !== "string") return null;
    const text = line.replace(/[\r\n]+$/, "");
    const err = /^ACK (PQRGET|PQRSET|PQRSAVE|PQRLOOK) (RANGE|FAIL|DUP|BUSY|AUTH)$/.exec(text);
    if (err && err[1] === verb) return { error: err[2] };
    const value = parse(text);
    return value === null ? null : { value };
  };
  if (active && !active()) throw new Error("cancel");
  const line = await ask(command, (reply) => read(reply) !== null, 3000);
  if (active && !active()) throw new Error("cancel");
  if (!line) throw new Error("timeout");
  const result = read(line);
  if (!result || result.error) throw new Error(result ? result.error : "FAIL");
  return result.value;
}

export async function readPortQrs(ask, count, active) {
  if (!validCount(count)) throw new Error("RANGE");
  const values = [];
  for (let port = 1; port <= count; port++) {
    const args = "\t" + count + "\t" + port;
    const prefix = "ACK PQR" + args + "\t";
    values.push(await exchange(ask, active, "PQRGET" + args,
      (line) => line.startsWith(prefix) ? decode(line.slice(prefix.length)) : null));
  }
  return values;
}

/* 调用方先按真实广播名归一化。整份数据校验、编码后才开始暂存，最后只落盘一次。 */
export async function savePortQrs(ask, count, values, active) {
  const problem = validatePortQrs(values, "", count);
  if (problem) throw new Error(problem === "duplicate" ? "DUP" : "RANGE");
  const hex = values.map(encode);
  for (let port = 1; port <= count; port++) {
    const cmd = "PQRSET\t" + count + "\t" + port + "\t" + hex[port - 1];
    await exchange(ask, active, cmd, (line) => line === "ACK PQRSET\t" + port + "\tOK" ? true : null);
  }
  return exchange(ask, active, "PQRSAVE\t" + count, (line) => line === "ACK PQRSAVE OK" ? true : null);
}

export async function lookupPortQr(ask, count, text, active) {
  if (!validCount(count)) throw new Error("RANGE");
  if (!printable(text)) return 0;
  return exchange(ask, active, "PQRLOOK\t" + count + "\t" + encode(text), (line) => {
    const match = /^ACK PQRLOOK\t(5|10)\t([0-9]|10)$/.exec(line);
    return match && Number(match[1]) === count && Number(match[2]) <= count ? Number(match[2]) : null;
  });
}
