import { pbkdf2 } from "@noble/hashes/pbkdf2";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils";

// 仅限制本 App 的入口，无法阻止其他已认证客户端直接下发。
export function verifyPin(pin) {
  const value = typeof __FACTORY_CHECK__ === "string" ? __FACTORY_CHECK__ : "";
  if (!/^[0-9]{6}$/.test(pin) || !/^[0-9a-f]{96}$/.test(value)) return false;
  const digest = pbkdf2(sha256, pin, hexToBytes(value.slice(0, 32)), { c: 60000 });
  return bytesToHex(digest) === value.slice(32);
}

export function fileHex(name) {
  if (!name || /[\\/\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(name)) return "";
  const bytes = new TextEncoder().encode(name);
  return bytes.length <= 80 ? bytesToHex(bytes) : "";
}

export function decodeName(hex) {
  try {
    const name = new TextDecoder("utf-8", { fatal: true }).decode(hexToBytes(hex));
    return fileHex(name) === hex ? name : "";
  } catch { return ""; }
}

export function safeFields(value) {
  if (value && typeof value === "object") return Object.values(value).every(safeFields);
  return typeof value !== "string" || !/[\x00-\x1f\x7f]/.test(value);
}

export function versionTap(single, five) {
  let count = 0, timer;
  function reset() { clearTimeout(timer); count = 0; }
  function tap() {
    clearTimeout(timer);
    if (++count === 5) { reset(); five(); return; }
    timer = setTimeout(() => { reset(); single(); }, 420);
  }
  return { tap, reset };
}
