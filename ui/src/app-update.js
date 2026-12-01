/* App 的更新检查：现在只有界面热更新（H5 热更新，规则在 h5-update.js）。界面在 UpdateDialog.vue，
 * 原生在 Android 的 H5Updater.java 和 iOS 的 H5Updater.swift / EVCCore 的 H5UpdateRules。
 *
 * 以前（3.0.9 – 3.05，AC-34）这里先查 OTA 文件站「Android APP/」里的安装包 EVCITY-AC_V*.apk：
 * 有比装着的新的就提示，Android 在 App 里下载并调起系统安装器，iOS 提示「请前往 App Store 更新」。
 * 因为上架审核不通过（t481u），这一整条已经去掉：页面不再调 updCheck / updDownload / updCancel /
 * updInstall，也不再挂 window.__evcUpd；两个原生壳也删了这几个方法。安装包只走应用商店或人工分发。
 * 界面热更新（latest.json、下载、核对 SHA-256、切换、退回）照旧。
 *
 * 什么时候查（都只查热更新，h5Check）：
 *   - 打开 App 约 2 秒后自动查一次（一次运行只自动查一次）。没查成（没网、超时、状态码不对、看不懂）、
 *     没有新的都不出声；有新的 rN 才弹窗。这次运行里取消过的 rN，自动检查不再弹。
 *   - 点版本号（扫描页底部、首页底部、设置 → 关于）手动查：先轻提示「正在检查更新」，结果是
 *     「已是最新版本」「检查更新失败，请检查网络」或弹窗。手动查不管之前取消过没有。
 *   - 壳没有 h5Check / h5Download（浏览器、iOS 把热更新编掉的包）：自动、手动都什么都不做。
 *
 * 弹窗（句子都在 h5-update.js 的 h5View）：
 *   - 有新的 rN：〔取消〕〔下载更新〕。
 *   - 同意：同一个窗口变进度条 → 原生下载、核对 SHA-256、解压、把磁盘上的界面切换成新的（onDone）。
 *     之后只差重新加载页面（会断开蓝牙、回到设备列表）：
 *       没连着桩（free）：马上 h5Apply()。
 *       连着桩（linked）：窗口变成「已准备好」〔下次生效〕〔立即切换〕。
 *       正在发固件 / 下发一键配置（busy）：不给「立即切换」，只轻提示下次打开 App 生效。
 *   - 磁盘上已经切换好、只差重新加载（选过「下次生效」）：手动检查直接回到「已准备好」，不重新下载。
 *
 * 这个文件里的规则都是纯函数（updStep 是状态机），test/app-update.test.mjs 不用手机就能测。 */

import {
  H5_CHECK_WATCHDOG_MS, H5_TOAST_STAGED, cleanRev, h5Platform, h5View, normalizeH5Check, parseH5Name,
} from "./h5-update.js";

export const AUTO_DELAY_MS = 2000;
/* 热更新进了「正在校验并解压」之后最多等这么久：原生一直不回（或者让它重新加载却没动）就收掉窗口。 */
export const H5_APPLY_WATCHDOG_MS = 20000;

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function updNew() {
  return {
    phase: "idle",      /* idle / h5-checking / h5-prompt / h5-downloading / h5-applying / h5-staged / h5-error */
    autoDone: false,    /* 这次运行已经自动查过 */
    pct: 0, done: 0, total: 0,
    error: "",          /* phase === "h5-error" 时的原因 */
    h5: false,          /* 这一轮开始时壳有没有热更新（h5Check / h5Download） */
    h5Base: "",         /* 这一页编译时的基座（__H5_BASE__） */
    h5Rev: 0,           /* 这一页编译时的修订号（__H5_REV__） */
    origin: "",         /* 这一轮是 "auto" 还是 "manual"；自动检查在路上时点了版本号会改成 "manual" */
    h5Latest: -1, h5Current: 0, h5File: "", h5Size: 0,
    h5Staged: -1,       /* 磁盘上已经切换好、页面还没重新加载的修订号；没有是 -1 */
    h5Dismissed: [],    /* 弹过并取消的修订号：自动检查不再弹 */
  };
}

const none = (state) => ({ state, effects: [], toast: "" });
function h5Idle(state, extra) {
  return Object.assign({}, state, { phase: "idle", error: "", pct: 0, done: 0, total: 0 }, extra || null);
}
function h5Dismiss(state) {
  const h5Dismissed = state.h5Latest >= 0 && state.h5Dismissed.indexOf(state.h5Latest) < 0
    ? state.h5Dismissed.concat([state.h5Latest]) : state.h5Dismissed;
  return h5Idle(state, { h5Dismissed });
}
/* 磁盘上已经是新界面，只差重新加载：按当时连没连着桩决定怎么收尾（方案 7.5）。 */
function h5Finish(state, link, auto) {
  if (link === "busy") return { state: h5Idle(state), effects: [], toast: H5_TOAST_STAGED };
  if (link === "linked" || !auto) return none(Object.assign({}, state, { phase: "h5-staged", error: "" }));
  return { state: Object.assign({}, state, { phase: "h5-applying", error: "" }), effects: [{ t: "h5apply" }], toast: "" };
}

/* 状态机。ev：
 *   {t:"auto", h5, h5Base, h5Rev} {t:"manual", h5, h5Base, h5Rev}   开始查（h5：壳有没有热更新，h5Platform 的结果；
 *                                                                    h5Base / h5Rev：这一页的基座和修订号）
 *   {t:"h5check", res, link} {t:"h5timeout"}          window.__evcH5.onCheck / 等太久
 *   {t:"accept"} {t:"cancel"} {t:"retry"}             弹窗上的按钮
 *   {t:"h5progress", pct, done, total} {t:"h5done", rev, link} {t:"h5error", reason}   原生的回调
 *   {t:"apply", link} {t:"later"}                     「已准备好」窗口上的「立即切换」「下次生效」
 *   link 是当时的 "free" / "linked" / "busy"（createUpdater 从 opts.linkState() 取了带上）。
 * 返回 { state, effects, toast }。effects：{t:"h5check"} {t:"h5download", file} {t:"h5cancel"} {t:"h5apply"}，
 * 由 createUpdater 去调 window.EVC；toast 是要轻提示的句子（中文键），没有是 ""。
 * 以前安装包那一套的事件（check / timeout / ack / progress / done / error / install / install-tap）
 * 都不认了，来了也不动。 */
export function updStep(state, ev) {
  const type = ev && ev.t;
  if (type === "auto" || type === "manual") {
    const manual = type === "manual";
    if (ev.h5 !== true) return none(manual ? state : Object.assign({}, state, { autoDone: true }));
    /* 这一轮的底子：这一页是哪个基座的第几版。一轮开始时定下来，中途不变。 */
    const round = {
      h5: true, h5Base: typeof ev.h5Base === "string" ? ev.h5Base : "",
      h5Rev: cleanRev(ev.h5Rev) < 0 ? 0 : ev.h5Rev, error: "", pct: 0, done: 0, total: 0,
    };
    if (!manual) {
      if (state.autoDone || state.phase !== "idle") return none(Object.assign({}, state, { autoDone: true }));
      return { state: Object.assign({}, state, round, { phase: "h5-checking", origin: "auto", autoDone: true }), effects: [{ t: "h5check" }], toast: "" };
    }
    if (state.phase === "idle") {
      return { state: Object.assign({}, state, round, { phase: "h5-checking", origin: "manual" }), effects: [{ t: "h5check" }], toast: "正在检查更新" };
    }
    /* 自动检查还在路上：不重发，只把这一次改成「用户在等结果」。 */
    if (state.phase === "h5-checking") return { state: Object.assign({}, state, { origin: "manual" }), effects: [], toast: "正在检查更新" };
    return none(state);     /* 弹窗开着：不理 */
  }
  if (type === "cancel") {
    if (state.phase === "h5-downloading") return { state: h5Dismiss(state), effects: [{ t: "h5cancel" }], toast: "" };
    if (state.phase === "h5-prompt" || state.phase === "h5-error") return none(h5Dismiss(state));
    if (state.phase === "h5-staged") return none(h5Idle(state));
    return none(state);
  }
  const h5Download = () => {
    if (!state.h5 || !parseH5Name(state.h5File)) return none(state);
    return {
      state: Object.assign({}, state, { phase: "h5-downloading", pct: 0, done: 0, total: 0, error: "" }),
      effects: [{ t: "h5download", file: state.h5File }], toast: "",
    };
  };
  if (type === "h5check" || type === "h5timeout") {
    if (state.phase === "h5-applying" && type === "h5timeout") {
      /* 「正在校验并解压」等太久：磁盘上已经切换好就收掉窗口、下次打开生效；还没有就按失败算。 */
      if (state.h5Staged >= 0 && state.h5Staged === state.h5Latest) return { state: h5Idle(state), effects: [], toast: H5_TOAST_STAGED };
      return none(Object.assign({}, state, { phase: "h5-error", error: "offline" }));
    }
    if (state.phase !== "h5-checking") return none(state);
    const res = type === "h5timeout" ? normalizeH5Check({ ok: false, reason: "timeout" }, state.h5Base, state.h5Rev)
      : normalizeH5Check(ev.res, state.h5Base, state.h5Rev);
    /* 出不出声：只有手动检查。 */
    const manual = state.origin === "manual";
    if (!res.ok) return { state: h5Idle(state), effects: [], toast: manual ? "检查更新失败，请检查网络" : "" };
    if (!res.hasNew) {
      /* 磁盘上已经切换好、只差重新加载：手动检查直接回到「已准备好」，不重新下载。 */
      if (res.staged >= 0 && manual) return h5Finish(Object.assign({}, state, { h5Staged: res.staged, h5Latest: res.staged }), ev.link, false);
      return { state: h5Idle(state, { h5Staged: res.staged }), effects: [], toast: manual ? "已是最新版本" : "" };
    }
    if (!manual && state.h5Dismissed.indexOf(res.latest) >= 0) return none(h5Idle(state, { h5Staged: res.staged }));
    return none(Object.assign({}, state, {
      phase: "h5-prompt", h5Latest: res.latest, h5Current: res.current, h5File: res.file, h5Size: res.size,
      h5Staged: res.staged, pct: 0, done: 0, total: 0, error: "",
    }));
  }
  if (type === "h5progress") {
    if (state.phase !== "h5-downloading") return none(state);
    const pct = Math.max(0, Math.min(100, Math.floor(num(ev.pct))));
    /* 下完了：原生接着核对 SHA-256、解压、切换，这一段没有按钮。 */
    return none(Object.assign({}, state, { phase: pct >= 100 ? "h5-applying" : "h5-downloading", pct, done: num(ev.done), total: num(ev.total) }));
  }
  if (type === "h5done") {
    if (state.phase !== "h5-downloading" && state.phase !== "h5-applying") return none(state);
    const rev = cleanRev(ev.rev) >= 0 ? ev.rev : state.h5Latest;
    return h5Finish(Object.assign({}, state, { pct: 100, h5Staged: rev, h5Latest: rev }), ev.link, true);
  }
  if (type === "h5error") {
    if ((state.phase !== "h5-downloading" && state.phase !== "h5-applying") || ev.reason === "cancel") return none(state);
    return none(Object.assign({}, state, { phase: "h5-error", error: typeof ev.reason === "string" && ev.reason ? ev.reason : "offline" }));
  }
  if (type === "apply") {
    if (state.phase !== "h5-staged") return none(state);
    /* 正在发固件：不允许立即切换。 */
    if (ev.link === "busy") return { state: h5Idle(state), effects: [], toast: H5_TOAST_STAGED };
    return { state: Object.assign({}, state, { phase: "h5-applying" }), effects: [{ t: "h5apply" }], toast: "" };
  }
  if (type === "later") {
    if (state.phase !== "h5-staged") return none(state);
    return none(h5Idle(state));
  }
  if (type === "accept") {
    if (state.phase === "h5-prompt") return h5Download();
    return none(state);
  }
  if (type === "retry") {
    if (state.phase === "h5-error") return h5Download();
    return none(state);
  }
  return none(state);
}

/* 字节 → "4.2"（MB，一位小数）。 */
export function fmtMB(bytes) {
  return (num(bytes) / 1048576).toFixed(1);
}

/* 弹窗上显示什么：都是热更新的窗口（h5-update.js 的 h5View）。buttons 的 id 就是发给 updStep 的事件名。
 * link：现在的 "free" / "linked" / "busy"，只有热更新「已准备好」的窗口看它。 */
export function updView(state, link) {
  return h5View(state, link) || { open: false, title: "", text: "", vars: null, hint: "", progress: false, buttons: [] };
}

/* 检查更新的轻提示、版本号上的 aria-label，以及热更新窗口和别的地方共用的几个按钮 / 句子（中文键）。
 * packs-update.js 给每种语言都配齐，测试核对；h5-update.js 的 H5_TEXTS 里和这里重复的几句
 * （取消、取消下载、重试、知道了、下载失败……）由这里的包提供，packs-h5.js 不重复。 */
export const UPDATE_TEXTS = [
  "取消",
  "取消下载",
  "下载失败，请检查网络后重试",
  "重试",
  "知道了",
  "正在检查更新",
  "已是最新版本",
  "检查更新失败，请检查网络",
  "检查更新",
];

/* 把状态机接到 window.EVC 和 window.__evcH5 上。
 *   opts.api()       现在的 window.EVC（每次现取：浏览器、编掉热更新的 iOS 包没有 h5Check）
 *   opts.win         挂 __evcH5 的对象（window）
 *   opts.onState(s)  状态变了
 *   opts.onToast(k)  要轻提示一句
 *   opts.setTimeout / clearTimeout   可以换成假的
 *   opts.linkState() 现在是 "free"（没连着桩）/ "linked"（连着）/ "busy"（正在发固件、下发一键配置）；没给当 "free"
 *   opts.h5Base / opts.h5Rev   这一页编译时的基座和修订号（__H5_BASE__ / __H5_REV__）
 * 只调 h5Check / h5Download / h5Cancel / h5Apply；updCheck 那一套一个都不调，window.__evcUpd 也不挂。
 * 返回 { auto(), manual(), act(id), state() }。 */
export function createUpdater(opts) {
  const later = opts.setTimeout || ((fn, ms) => setTimeout(fn, ms));
  const unlater = opts.clearTimeout || ((id) => clearTimeout(id));
  let state = updNew();
  let watchdog = null;
  let applyTimer = null;
  const api = () => {
    try { return opts.api ? opts.api() : null; } catch (e) { return null; }
  };
  const link = () => {
    let now = "free";
    try { if (opts.linkState) now = opts.linkState(); } catch (e) { now = "free"; }
    return now === "linked" || now === "busy" ? now : "free";
  };
  function stopWatchdog() {
    if (watchdog !== null) { unlater(watchdog); watchdog = null; }
  }
  function stopApplyTimer() {
    if (applyTimer !== null) { unlater(applyTimer); applyTimer = null; }
  }
  function run(fx) {
    const evc = api();
    try {
      if (fx.t === "h5check") {
        stopWatchdog();
        watchdog = later(() => { watchdog = null; apply({ t: "h5timeout" }); }, H5_CHECK_WATCHDOG_MS);
        evc.h5Check();
      } else if (fx.t === "h5download") evc.h5Download(fx.file);
      else if (fx.t === "h5cancel") evc.h5Cancel();
      else if (fx.t === "h5apply") evc.h5Apply();
    } catch (e) {
      if (fx.t === "h5check") { stopWatchdog(); apply({ t: "h5check", res: { ok: false, reason: "bridge" }, link: link() }); }
      else if (fx.t === "h5download") apply({ t: "h5error", reason: "bridge" });
      else if (fx.t === "h5apply") apply({ t: "h5timeout" });
    }
  }
  function apply(ev) {
    const out = updStep(state, ev);
    const changed = out.state !== state;
    state = out.state;
    if (changed && opts.onState) opts.onState(state);
    if (out.toast && opts.onToast) opts.onToast(out.toast);
    /* 「正在校验并解压」没有按钮：原生一直不回就自己收掉。 */
    if (state.phase !== "h5-applying") stopApplyTimer();
    else if (applyTimer === null) applyTimer = later(() => { applyTimer = null; apply({ t: "h5timeout" }); }, H5_APPLY_WATCHDOG_MS);
    out.effects.forEach(run);
  }
  if (opts.win) {
    opts.win.__evcH5 = {
      onCheck(res) { stopWatchdog(); apply({ t: "h5check", res, link: link() }); },
      onProgress(pct, done, total) { apply({ t: "h5progress", pct, done, total }); },
      onDone(rev) { apply({ t: "h5done", rev, link: link() }); },
      onError(reason) { apply({ t: "h5error", reason }); },
    };
  }
  const start = (t) => {
    apply({ t, h5: h5Platform(api()), h5Base: opts.h5Base, h5Rev: opts.h5Rev });
  };
  return {
    auto() { start("auto"); },
    manual() { start("manual"); },
    act(id) { apply({ t: id, link: link() }); },
    state: () => state,
    link,
    stop() { stopWatchdog(); stopApplyTimer(); },
  };
}
