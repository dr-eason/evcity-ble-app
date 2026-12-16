/* OCPP 默认系统 / 自定义平台（3.05，src/ocpp-mode.js）：
 *   一、行的解析、要发的命令；页面上显示什么（默认藏地址框，老固件退回原来的地址框）。
 *   二、读、存（问两次没回 = 老固件；存完读回核对）。
 *   三、模式是粘的：拨开关只发 OCPPSWSET；默认系统不把默认地址用 OCPPSET 写回去。
 *   四、AC06 一键配置（profile.js）：新备份带模式，旧备份没有模式照样能导入、下发时不改桩上的模式。
 *   五、M01 一键配置（m01/profile.js、profile-file.js）：有 ocppMode 能力才读写，不动 WiFi IP 那一套。
 *   六、12 种语言；两款页面都用了这几句，M01 页面只问 can("ocppMode")；版本行标注「热更新」。 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  OCPP_MODE_CUSTOM, OCPP_MODE_DEFAULT, ocppModeCommand, ocppPageView, ocppSaveCommands, ocppSwitchCommand,
  parseOcppModeLine, readOcppMode, saveOcppMode,
} from "../src/ocpp-mode.js";
import { OCPP_MODE_KEYS, OCPP_MODE_LANGS, OCPP_MODE_ROWS, ocppModePacks } from "../src/packs-ocpp.js";
import { languages, translate } from "../src/i18n.js";
import { m01Translate } from "../src/m01/t.js";
import { hasKey as m01HasKey } from "../src/m01/i18n.js";
import {
  SECTIONS, blankBody, bodyProblem, readPlan, sameSection, sectionSkip, writePlan, quietSkip,
} from "../src/profile.js";
import * as m01 from "../src/m01/profile.js";
import { bodyOk as m01BodyOk } from "../src/m01/profile-file.js";
import { CAPS, fwState, supports } from "../src/m01/fw-compat.js";

const here = dirname(fileURLToPath(import.meta.url));
const ui = (path) => readFileSync(resolve(here, "..", path), "utf8");

/* ---- 一 ---- */
test("行：ACK OCPPMODE / ACK OCPPMODESET 认得出，别的不认", () => {
  assert.deepEqual(parseOcppModeLine("ACK OCPPMODE DEFAULT"), { kind: "get", mode: OCPP_MODE_DEFAULT });
  assert.deepEqual(parseOcppModeLine("ACK OCPPMODE CUSTOM\r\n"), { kind: "get", mode: OCPP_MODE_CUSTOM });
  assert.deepEqual(parseOcppModeLine("ACK OCPPMODESET OK"), { kind: "set", ok: true });
  assert.deepEqual(parseOcppModeLine("ACK OCPPMODESET FAIL"), { kind: "set", ok: false, word: "FAIL" });
  assert.deepEqual(parseOcppModeLine("ACK OCPPMODESET AUTH"), { kind: "set", ok: false, word: "AUTH" });
  assert.deepEqual(parseOcppModeLine("ACK OCPPMODESET BUSY"), { kind: "set", ok: false, word: "BUSY" });
  for (const bad of ["ACK OCPPMODE default", "ACK OCPPMODE", "OCPP -", "OCPPSW 1", "ACK OCPPSET OK",
    "ACK OCPPMODE DEFAULT X", "ACK OCPPMODEGET AUTH", null, undefined, 5]) {
    assert.equal(parseOcppModeLine(bad), null, String(bad));
  }
  assert.equal(ocppModeCommand(OCPP_MODE_DEFAULT), "OCPPMODESET\tDEFAULT");
  assert.equal(ocppModeCommand(OCPP_MODE_CUSTOM), "OCPPMODESET\tCUSTOM");
  assert.equal(ocppModeCommand("other"), null);
  /* 这几行在手机蓝牙层（Java / Swift）只放行已知行首：都以 ACK 开头，老壳子照样收得到。 */
  assert.ok("ACK OCPPMODE DEFAULT".startsWith("ACK "));
});

test("页面：默认系统藏地址框；自定义显示；老固件退回原来的地址框；还在读时都不显示", () => {
  assert.deepEqual(ocppPageView("ok", OCPP_MODE_DEFAULT), { showMode: true, showUrl: false, oldFw: false, reading: false });
  assert.deepEqual(ocppPageView("ok", OCPP_MODE_CUSTOM), { showMode: true, showUrl: true, oldFw: false, reading: false });
  assert.deepEqual(ocppPageView("silent", ""), { showMode: false, showUrl: true, oldFw: true, reading: false });
  assert.deepEqual(ocppPageView("reading", ""), { showMode: false, showUrl: false, oldFw: false, reading: true });
  assert.deepEqual(ocppPageView("idle", ""), { showMode: false, showUrl: false, oldFw: false, reading: true });
});

/* ---- 二 ---- */
function makePile(opts = {}) {
  const pile = { mode: opts.mode || OCPP_MODE_DEFAULT, sent: [] };
  function answer(command) {
    if (opts.old) return null;
    if (command === "OCPPMODEGET") return "ACK OCPPMODE " + pile.mode.toUpperCase();
    if (!command.startsWith("OCPPMODESET\t")) return null;
    if (opts.auth) return "ACK OCPPMODESET AUTH";
    const word = command.slice(12);
    if ((word !== "DEFAULT" && word !== "CUSTOM") || opts.fail) return "ACK OCPPMODESET FAIL";
    if (!opts.drop) pile.mode = word === "CUSTOM" ? OCPP_MODE_CUSTOM : OCPP_MODE_DEFAULT;
    return "ACK OCPPMODESET OK";
  }
  pile.io = {
    waitMs: 5,
    alive: () => !opts.gone,
    ask: async (command, accept) => {
      pile.sent.push(command);
      const line = answer(command);
      return line !== null && accept(line) ? line : null;
    },
  };
  return pile;
}

test("读：读到模式；老固件问两次没回是 silent；连接没了是 gone", async () => {
  assert.deepEqual(await readOcppMode(makePile().io), { state: "ok", mode: OCPP_MODE_DEFAULT });
  assert.deepEqual(await readOcppMode(makePile({ mode: OCPP_MODE_CUSTOM }).io), { state: "ok", mode: OCPP_MODE_CUSTOM });
  const old = makePile({ old: true });
  assert.deepEqual(await readOcppMode(old.io), { state: "silent" });
  assert.deepEqual(old.sent, ["OCPPMODEGET", "OCPPMODEGET"], "问两次，不多问");
  assert.deepEqual(await readOcppMode(makePile({ gone: true }).io), { state: "gone" });
});

test("存：OCPPMODESET 再读回核对；FAIL、AUTH、读回不对、老固件都说清楚", async () => {
  const pile = makePile();
  assert.deepEqual(await saveOcppMode({ ...pile.io, mode: OCPP_MODE_CUSTOM }), { state: "ok", mode: OCPP_MODE_CUSTOM });
  assert.deepEqual(pile.sent, ["OCPPMODESET\tCUSTOM", "OCPPMODEGET"]);
  assert.deepEqual(await saveOcppMode({ ...makePile({ fail: true }).io, mode: OCPP_MODE_CUSTOM }),
    { state: "fail", mode: OCPP_MODE_DEFAULT });
  assert.deepEqual(await saveOcppMode({ ...makePile({ drop: true }).io, mode: OCPP_MODE_CUSTOM }),
    { state: "fail", mode: OCPP_MODE_DEFAULT });
  assert.deepEqual(await saveOcppMode({ ...makePile({ auth: true }).io, mode: OCPP_MODE_CUSTOM }), { state: "auth" });
  assert.deepEqual(await saveOcppMode({ ...makePile({ old: true }).io, mode: OCPP_MODE_CUSTOM }), { state: "silent" });
  assert.deepEqual(await saveOcppMode({ ...makePile().io, mode: "x" }), { state: "invalid" });
});

/* ---- 三 ---- */
test("模式是粘的：拨开关只发 OCPPSWSET；默认系统点保存不发 OCPPSET（不把默认地址写成自定义）", () => {
  assert.equal(ocppSwitchCommand(true), "OCPPSWSET\t1");
  assert.equal(ocppSwitchCommand(false), "OCPPSWSET\t0");
  assert.deepEqual(ocppSaveCommands({ mode: OCPP_MODE_DEFAULT, url: "ws://ocpp.evcity.cc:8899/ocpp16/ABCDEF" }), []);
  assert.deepEqual(ocppSaveCommands({ mode: OCPP_MODE_CUSTOM, url: " ws://csms.example/ocpp/A " }),
    ["OCPPSET\tws://csms.example/ocpp/A"]);
  assert.deepEqual(ocppSaveCommands({ mode: OCPP_MODE_CUSTOM, url: "" }), []);
  /* App 里也没有写死默认地址。 */
  for (const file of ["src/App.vue", "src/m01/M01App.vue", "src/ocpp-mode.js", "src/profile.js", "src/m01/profile.js"]) {
    const text = ui(file).replace(/\/\*[\s\S]*?\*\//g, "").replace(/<!--[\s\S]*?-->/g, "");
    assert.ok(!/ocpp\.evcity\.cc/.test(text), file + " 不该写默认地址");
  }
  /* 两款页面：拨开关的函数只发 OCPPSWSET（不碰模式、不碰地址）；存地址走 ocppSaveCommands。 */
  for (const file of ["src/App.vue", "src/m01/M01App.vue"]) {
    const text = ui(file);
    const start = text.indexOf("\nfunction setOcppOn(");
    const body = text.slice(start, text.indexOf("\n}\n", start));
    assert.ok(start >= 0 && /OCPPSWSET|ocppSwitchCommand/.test(body), file);
    assert.ok(!/OCPPMODESET|OCPPSET\\t|ocppModeCommand/.test(body), file + " 拨开关不改模式、不存地址");
    assert.match(text, /ocppSaveCommands\(/, file);
  }
});

/* ---- 四：AC06 一键配置 ---- */
const sectionOf = (key) => SECTIONS.find((s) => s.key === key);
/* 一份能通过导入检查的备份（安全参数要在范围里）。 */
function goodBody(extra) {
  const body = blankBody();
  body.safety = { over: 253, under: 207, ab: 12, bc: 9, cd: 6, ef: 3, earth: false, leak: false, earthMin: 100 };
  return Object.assign(body, extra || {});
}

test("AC06 一键配置：OCPP服务器类型排在 OCPP设置后面，3.05.00 起、可选、桩不回按不支持跳过", () => {
  const keys = SECTIONS.map((s) => s.key);
  assert.equal(keys.indexOf("ocppmode"), keys.indexOf("ocpp") + 1);
  const sec = sectionOf("ocppmode");
  assert.equal(sec.name, "OCPP服务器类型");
  assert.equal(sectionSkip(sec, "read", "3.04.00", blankBody()), "固件不支持");
  assert.equal(sectionSkip(sec, "read", "3.05.00", blankBody()), "");
  assert.ok(quietSkip(sec, null), "3.05.00 的早期测试固件不回：跳过，不算失败");
  /* 读：OCPPMODEGET。 */
  const plan = readPlan("ocppmode");
  assert.equal(plan.list.length, 1);
  assert.equal(plan.list[0].command, "OCPPMODEGET");
  const body = blankBody();
  assert.equal(body.ocppMode, null);
  assert.ok(plan.list[0].accept("ACK OCPPMODE CUSTOM") && plan.list[0].ok("ACK OCPPMODE CUSTOM", body));
  assert.equal(body.ocppMode, OCPP_MODE_CUSTOM);
  assert.ok(!plan.list[0].accept("OCPP -"));
});

test("AC06 一键配置：默认系统的备份发 OCPPMODESET⇥DEFAULT，不发 OCPPSET；旧备份不改模式", () => {
  /* 从默认系统的桩上读的：OCPPGET 回 "-"，地址是空的；模式是默认。 */
  const body = blankBody();
  body.ocpp = { on: true, url: "" };
  body.ocppMode = OCPP_MODE_DEFAULT;
  const ocpp = writePlan("ocpp", body).list.map((s) => s.command);
  assert.deepEqual(ocpp, ["OCPPSWSET\t1"], "没有地址就不发 OCPPSET");
  const mode = writePlan("ocppmode", body).list;
  assert.deepEqual(mode.map((s) => s.command), ["OCPPMODESET\tDEFAULT"]);
  assert.ok(mode[0].accept("ACK OCPPMODESET OK") && mode[0].ok("ACK OCPPMODESET OK"));
  assert.ok(!mode[0].ok("ACK OCPPMODESET FAIL"));
  assert.equal(sectionSkip(sectionOf("ocppmode"), "write", "3.05.00", body), "");
  assert.ok(sameSection("ocppmode", body, { ...blankBody(), ocppMode: OCPP_MODE_DEFAULT }));
  assert.ok(!sameSection("ocppmode", body, { ...blankBody(), ocppMode: OCPP_MODE_CUSTOM }));
  /* 自定义、有地址：先 OCPPSET（桩切到自定义），再 OCPPMODESET⇥CUSTOM。 */
  const custom = { ...blankBody(), ocpp: { on: false, url: "ws://csms.example/ocpp/A" }, ocppMode: OCPP_MODE_CUSTOM };
  assert.deepEqual(writePlan("ocpp", custom).list.map((s) => s.command), ["OCPPSET\tws://csms.example/ocpp/A", "OCPPSWSET\t0"]);
  assert.deepEqual(writePlan("ocppmode", custom).list.map((s) => s.command), ["OCPPMODESET\tCUSTOM"]);
  /* 旧备份：没有模式。有地址的照旧 OCPPSET（桩变自定义，预期）；没有地址的只发开关，模式这一项跳过。 */
  const oldWithUrl = goodBody({ ocpp: { on: true, url: "ws://old.example/x" } });
  delete oldWithUrl.ocppMode;
  assert.equal(bodyProblem(oldWithUrl), "");
  assert.deepEqual(writePlan("ocpp", oldWithUrl).list.map((s) => s.command), ["OCPPSET\tws://old.example/x", "OCPPSWSET\t1"]);
  assert.equal(sectionSkip(sectionOf("ocppmode"), "write", "3.05.00", oldWithUrl), "这份配置里没有这一项");
  const oldNoUrl = { ...blankBody(), ocpp: { on: true, url: "" } };
  delete oldNoUrl.ocppMode;
  assert.deepEqual(writePlan("ocpp", oldNoUrl).list.map((s) => s.command), ["OCPPSWSET\t1"]);
  assert.equal(sectionSkip(sectionOf("ocppmode"), "write", "3.05.00", oldNoUrl), "这份配置里没有这一项");
  /* 导入时模式要是认得的值。 */
  assert.equal(bodyProblem(goodBody({ ocppMode: "cloud" })), "OCPP服务器类型");
  assert.equal(bodyProblem(goodBody({ ocppMode: OCPP_MODE_DEFAULT })), "");
});

/* ---- 五：M01 一键配置 ---- */
const caps = (hex) => fwState("3.05.01", hex);
const can = (state) => (key) => supports(state, key);

test("M01 能力位：bit 14 ocppMode；7FFF 有，3FFF（3.05.00）没有", () => {
  const cap = CAPS.find((c) => c.key === "ocppMode");
  assert.ok(cap && cap.bit === 14);
  assert.ok(supports(caps("7FFF"), "ocppMode"));
  assert.ok(!supports(caps("3FFF"), "ocppMode"));
  assert.ok(supports(caps("3FFF"), "wifiIp"), "WiFi IP 那一位不受影响");
});

test("M01 一键配置：有 ocppMode 才读写服务器类型；默认系统不比地址；没有能力或旧备份不发", () => {
  const yes = can(caps("7FFF"));
  const no = can(caps("3FFF"));
  const readYes = m01.readPlan("ocpp", yes).list.map((s) => s.command);
  assert.deepEqual(readYes, ["OCPPSWGET", "OCPPGET", "OCPPMODEGET"]);
  assert.deepEqual(m01.readPlan("ocpp", no).list.map((s) => s.command), ["OCPPSWGET", "OCPPGET"]);
  /* 读：模式进 body.ocpp.mode。 */
  const body = m01.blankBody();
  const step = m01.readPlan("ocpp", yes).list[2];
  assert.ok(step.accept("ACK OCPPMODE DEFAULT") && step.ok("ACK OCPPMODE DEFAULT", body));
  assert.equal(body.ocpp.mode, OCPP_MODE_DEFAULT);
  /* 写：默认系统、没有地址 → OCPPMODESET⇥DEFAULT + 开关，不发 OCPPSET。 */
  body.ocpp.on = true;
  assert.deepEqual(m01.writePlan("ocpp", body, yes).list.map((s) => s.command), ["OCPPMODESET\tDEFAULT", "OCPPSWSET\t1"]);
  assert.deepEqual(m01.writePlan("ocpp", body, no).list.map((s) => s.command), ["OCPPSWSET\t1"], "老固件不发");
  /* 默认系统、备份里有地址（手改的）：先 OCPPSET 再切回默认；核对不比地址（OCPPGET 回 -）。 */
  const both = { ...m01.blankBody(), ocpp: { on: true, url: "ws://csms.example/x", mode: OCPP_MODE_DEFAULT } };
  assert.deepEqual(m01.writePlan("ocpp", both, yes).list.map((s) => s.command),
    ["OCPPSET\tws://csms.example/x", "OCPPMODESET\tDEFAULT", "OCPPSWSET\t1"]);
  const got = { ...m01.blankBody(), ocpp: { on: true, url: "", mode: OCPP_MODE_DEFAULT } };
  assert.ok(m01.sameSection("ocpp", both, got, yes));
  assert.ok(!m01.sameSection("ocpp", both, { ...got, ocpp: { ...got.ocpp, mode: OCPP_MODE_CUSTOM } }, yes));
  /* 旧备份没有 mode：不发、不比，桩上选定的模式不动。 */
  const old = { ...m01.blankBody(), ocpp: { on: false, url: "" } };
  assert.deepEqual(m01.writePlan("ocpp", old, yes).list.map((s) => s.command), ["OCPPSWSET\t0"]);
  assert.ok(m01.sameSection("ocpp", old, { ...m01.blankBody(), ocpp: { on: false, url: "", mode: OCPP_MODE_CUSTOM } }, yes));
  /* 文件导入：mode 可有可无，有就要认得。 */
  assert.ok(m01BodyOk(old));
  assert.ok(m01BodyOk(both));
  assert.ok(!m01BodyOk({ ...both, ocpp: { ...both.ocpp, mode: "cloud" } }));
  /* WiFi IP 那一套（AC-67）照旧：网络设置的读取步骤没变。 */
  assert.deepEqual(m01.readPlan("net", yes).list.map((s) => s.command), ["WIFISWGET", "WCFGGET", "WPASSGET", "WIPGET"]);
});

/* ---- 六 ---- */
test("12 种语言配齐；两款页面用到的都有译文；M01 只问 can(\"ocppMode\")；版本行标注「热更新」", () => {
  const langs = languages.map((item) => item.code || item.id || item).filter((code) => code !== "zh");
  for (const row of OCPP_MODE_ROWS) assert.equal(row.length, OCPP_MODE_LANGS.length + 1, row[0]);
  for (const lang of OCPP_MODE_LANGS) {
    assert.ok(langs.includes(lang), lang);
    for (const key of OCPP_MODE_KEYS) {
      assert.ok(ocppModePacks[lang][key], lang + " " + key);
      assert.notEqual(translate(lang, key), key, "没有译文：" + lang + " " + key);
      assert.notEqual(m01Translate(lang, key), key, "M01 页面：" + lang + " " + key);
      assert.ok(m01HasKey(lang, key), "M01 自己的表里也有：" + lang + " " + key);
    }
  }
  for (const file of ["src/App.vue", "src/m01/M01App.vue"]) {
    const text = ui(file);
    for (const key of ["默认系统", "自定义平台", "正在读取 OCPP 服务器类型",
      "这台充电桩的固件还没有默认系统 / 自定义平台的选择，升级固件后可以选择"]) {
      assert.ok(text.includes("t('" + key + "')"), file + " " + key);
    }
    assert.ok(text.includes("t('热更新') }} <bdi dir=\"ltr\">{{ h5RevText"), file + " 的版本行应标注「热更新」");
    assert.ok(!text.includes("t('通讯协议')"), file);
  }
  assert.match(ui("src/m01/M01App.vue"), /can\("ocppMode"\)/);
});

test("t439u：自定义地址框是多行框（AC06、M01 一样），长地址整条看得见；回车、换行去掉；默认系统仍不显示地址框", () => {
  const css = ui("src/App.vue");
  assert.match(css, /\.field\.url-field \{[^}]*overflow-wrap: anywhere/);
  assert.match(css, /\.field\.url-field \{[^}]*field-sizing: content/);
  for (const file of ["src/App.vue", "src/m01/M01App.vue"]) {
    const vue = ui(file);
    assert.match(vue, /<textarea v-model="ocppUrl" class="field url-field" rows="3" dir="ltr"[^>]*@keydown\.enter\.prevent><\/textarea>/, file);
    assert.ok(!/<input v-model="ocppUrl"/.test(vue), file + " 不再是单行框");
    assert.match(vue, /watch\(ocppUrl, \(text\) => \{\s*if \(\/\[\\r\\n\]\/\.test\(text\)\) ocppUrl\.value = text\.replace\(\/\[\\r\\n\]\+\/g, ""\);/, file);
    /* 地址框只在 showUrl 时出现（默认系统不画地址、不显示默认地址）。 */
    const box = vue.indexOf('<textarea v-model="ocppUrl"');
    assert.ok(vue.lastIndexOf('<template v-if="ocppView.showUrl">', box) > vue.lastIndexOf("</template>", box), file);
  }
});
