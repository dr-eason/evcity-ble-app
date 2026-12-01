/* 扫二维码（t479u，添加联网充电桩用）。页面是 file:// 的，网页自己开相机（getUserMedia）在两个壳里都不可靠：
 * Android 的 WebChromeClient 没有 onPermissionRequest、清单里原来没有 CAMERA，iOS 原来没有相机用途说明。
 * 所以由原生开相机、解码，页面只调桥：
 *   JS → 原生：window.EVC.scanQr(id, labelsJson)     labelsJson = {"title","hint","cancel"}，原生扫码界面上的字
 *              window.EVC.scanQrCancel(id)          收起还开着的扫码界面（回 cancel）
 *   原生 → JS：window.__evcScan.done(id, text, error)
 *              error：""（扫到了，text 是二维码里的文本）/ "cancel"（用户取消）/ "denied"（没给相机权限）/
 *                     "nocamera"（没有相机或打不开）/ "busy"（已经有一个在扫）/ "failed"（别的错）
 * 页面这边另有 "unsupported"：老壳子没有 scanQr（3.05 及以前的安装包），要升级 App，不假装在扫。
 * Android 是 MainActivity + QrScanActivity（Camera2 + ZXing core），iOS 是 MainViewController + QrScanner
 * （AVFoundation）。相机画面只在手机上解码，不保存、不上传。纯逻辑，node 里能测（test/qr-scan.test.mjs）。 */

export const SCAN_ERRORS = Object.freeze(["cancel", "denied", "nocamera", "busy", "failed", "unsupported"]);
/* 原生回来的文本最长这么多（原生也截一次）。 */
export const SCAN_TEXT_MAX = 1024;

let seq = 0;

export function scanSupported(win) {
  const w = win || (typeof window !== "undefined" ? window : null);
  return !!(w && w.EVC && typeof w.EVC.scanQr === "function");
}

function hub(win) {
  const h = win.__evcScan || (win.__evcScan = { waits: {} });
  if (!h.waits) h.waits = {};
  if (typeof h.done !== "function") {
    h.done = (id, text, error) => {
      const wait = h.waits[id];
      if (!wait) return;
      delete h.waits[id];
      const err = error ? String(error) : "";
      const body = text == null ? "" : String(text).slice(0, SCAN_TEXT_MAX);
      wait({ text: err ? "" : body, error: err ? (SCAN_ERRORS.includes(err) ? err : "failed") : (body ? "" : "failed") });
    };
  }
  return h;
}

/* 开一次扫码。返回 { id, promise }，promise 得到 { text, error }。opts.win 是 window（测试里给假的），
 * opts.labels 是 { title, hint, cancel }（已经翻译好的句子）。没有桥就直接是 unsupported。 */
export function startScan(opts) {
  const o = opts || {};
  const win = o.win || (typeof window !== "undefined" ? window : null);
  if (!scanSupported(win)) return { id: "", promise: Promise.resolve({ text: "", error: "unsupported" }) };
  const h = hub(win);
  const id = "scan" + (++seq) + "-" + Date.now();
  const promise = new Promise((resolve) => {
    h.waits[id] = resolve;
    try {
      win.EVC.scanQr(id, JSON.stringify(o.labels || {}));
    } catch (e) {
      delete h.waits[id];
      resolve({ text: "", error: "failed" });
    }
  });
  return { id, promise };
}

/* 收起还开着的扫码界面。原生会回一个 cancel；老壳子 / 没在等的 id 什么也不做。 */
export function cancelScan(id, opts) {
  const o = opts || {};
  const win = o.win || (typeof window !== "undefined" ? window : null);
  if (!id || !win || !win.__evcScan || !win.__evcScan.waits || !win.__evcScan.waits[id]) return;
  const api = win.EVC;
  if (api && typeof api.scanQrCancel === "function") {
    try { api.scanQrCancel(id); } catch (e) {}
  }
}

/* 扫码的结果 → 添加页上的一句话（中文是键）。扫到了返回 ""。 */
export function scanErrorText(error) {
  if (!error) return "";
  if (error === "cancel") return "已取消扫码";
  if (error === "denied") return "没有相机权限，不能扫码。请在手机设置里允许 EVCITY AC 使用相机，或手动输入 SN";
  if (error === "nocamera") return "打不开相机，请手动输入 SN";
  if (error === "busy") return "正在扫码";
  if (error === "unsupported") return "当前 APP 版本不能扫码，请升级 APP 后再试，或手动输入 SN";
  return "扫码失败，请重试或手动输入 SN";
}
