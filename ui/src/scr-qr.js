/* 屏幕二维码页的小字（t479u 追加）：内容留空时桩上显示什么，按固件版本说。
 * AC06 固件 3.05.01 起（t478u）：二维码出厂默认开、默认内容是设备的 6 位 SN（蓝牙名 EVC_ 后面那 6 位，和「添加联网
 * 充电桩」用的是同一串）；保存空内容时固件存成这 6 位 SN。3.05.00 及更早：内容为空时即使打开也不显示。
 * App 要向下兼容固件，所以连老固件时照旧写老的那句。纯逻辑，node 里能测（test/scr-qr.test.mjs）。 */

export const QR_SN_DEFAULT_MIN = [3, 5, 1];
export const QR_HINT_SN = "留空则显示设备的 6 位 SN（蓝牙名 EVC_ 后面那 6 位）";
export const QR_HINT_OLD = "内容为空时即使打开也不显示";

/* 固件版本（"3.05.01"、"V3.5.1"、"3.1.0"…）是不是 3.05.01 或更新：是 true，更老 false，认不出 null。 */
export function qrSnDefault(fwVersion) {
  const m = String(fwVersion == null ? "" : fwVersion).trim().replace(/^[Vv]/, "")
    .match(/^(\d+)\.(\d+)(?:\.(\d+))?(?![\d.])/);
  if (!m) return null;
  const have = [Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : 0];
  for (let i = 0; i < 3; i++) {
    if (have[i] !== QR_SN_DEFAULT_MIN[i]) return have[i] > QR_SN_DEFAULT_MIN[i];
  }
  return true;
}

/* 页面上的那一句（中文键）。认不出版本时按新固件写（这一页总是连上桩以后才进得来，版本一般已经有了）。 */
export function qrEmptyHint(fwVersion) {
  return qrSnDefault(fwVersion) === false ? QR_HINT_OLD : QR_HINT_SN;
}
