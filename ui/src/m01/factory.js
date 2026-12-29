import { hmac } from "@noble/hashes/hmac";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils";

export function proof(pin, challenge) {
  if (!/^[a-f0-9]{32}$/i.test(pin) || !/^[a-f0-9]{32}$/.test(challenge)) return "";
  return bytesToHex(hmac(sha256, hexToBytes(pin), hexToBytes(challenge)));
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
