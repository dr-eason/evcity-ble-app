/* 双层多皮肤 × 四色系统引擎（8 套独立排版/交互布局 × 每套 4 种专属配色 = 32 套完整主题，AC06 + M01 + 联网桩共用）。
 *
 * 核心规则：
 *   1. 默认主题：超跑座舱（cockpit）+ 熔岩炭黑（ck-lava）
 *   2. 首次启动：localStorage 未记录 evc-skin-inited 时，进入首次启动选肤引导页，由客户确认皮肤后再进入扫描页
 *   3. 配色顺序：全部 8 套布局各自的 4 套配色均严格按「浅色在前、深色在后」（前 2 浅色 + 后 2 深色）排列
 *
 * 8 套独立界面皮肤（LAYOUT_SKINS）：
 *   1. cockpit  超跑座舱（默认）  悬浮胶囊导航岛 + 雷达扫描盘 + 220px 圆环功率表盘 + 分类双列磁贴
 *   2. classic  经典卡片          贴底三栏标签栏 + 单列卡片流 + 分组长列表
 *   3. nordic   极简触控          顶部分段胶囊栏（无底栏） + 大字看板 + 渐进折叠抽屉 + 手风琴设置
 *   4. matrix   极客矩阵          左侧竖向操控导轨 + 切角工业遥测屏 + 首页直达调参芯片 + 实时搜索设置
 *   5. retro    复古风尚          顶部带灯复古琴键 + 复古双线铭牌液晶窗 + 磁带刻度尺 + 编号铭牌设置
 *   6. fresh    小清新            底部微风悬浮露珠坞 + 水滴叶脉能量环 + 三视窗切换舞台 + 清新卡片网格
 *   7. cute     萌趣可爱          右侧糖果气泡拇指坞 + 3D 软糖立体云朵卡 + 萌感闪电魔方 + 甜系画板
 *   8. biz      商务稳重          沉稳金线行政底栏 + 严谨金融级 KPI 矩阵 + 左右双栏行政目录设置工作台 */

import { computed, reactive, ref } from "vue";

export const SKIN_STORE_KEY = "evc-skin";
export const LAYOUT_STORE_KEY = "evc-layout-skin";
export const LAYOUT_PALETTES_STORE_KEY = "evc-layout-palettes";
export const SKIN_INITED_KEY = "evc-skin-inited";

export const DEFAULT_LAYOUT = "cockpit";
export const DEFAULT_SKIN = "ck-lava";

/* 1. 经典卡片（classic）专属 4 配色（浅色在前，深色在后；保持 SKINS 导出兼容）。 */
export const SKINS = [
  {
    id: "daylight",
    layoutId: "classic",
    name: "晴空极简",
    desc: "纯净云白配晴空蓝，户外强光更清晰",
    scheme: "light",
    modeLabel: "浅色",
    statusBarBg: "#f2f6fc",
    preview: { bg: "#f2f6fc", card: "#ffffff", card2: "#e7eef9", accent: "#1d5eff", onAccent: "#ffffff", text: "#0f172a", sub: "#64748b", ok: "#159947" },
  },
  {
    id: "emerald",
    layoutId: "classic",
    name: "森系绿能",
    desc: "温润雾白配新能翠绿，清新自然护眼",
    scheme: "light",
    modeLabel: "浅色",
    statusBarBg: "#eef6f1",
    preview: { bg: "#eef6f1", card: "#ffffff", card2: "#e1f0e8", accent: "#059669", onAccent: "#ffffff", text: "#0f241c", sub: "#527062", ok: "#0d9f6e" },
  },
  {
    id: "obsidian",
    layoutId: "classic",
    name: "曜石黑金",
    desc: "深邃碳黑配流光金，经典座舱质感",
    scheme: "dark",
    modeLabel: "深色",
    statusBarBg: "#090b10",
    preview: { bg: "#090b10", card: "#131823", card2: "#1b2232", accent: "#f5c400", onAccent: "#090b10", text: "#f4f6fb", sub: "#8d96a8", ok: "#2fd068" },
  },
  {
    id: "aurora",
    layoutId: "classic",
    name: "极夜电光",
    desc: "深空夜蓝配电光青，科技数字仪表",
    scheme: "dark",
    modeLabel: "深色",
    statusBarBg: "#07111f",
    preview: { bg: "#07111f", card: "#0e1e35", card2: "#152b4a", accent: "#12d6e0", onAccent: "#04151e", text: "#eaf4ff", sub: "#82a0c2", ok: "#2ce083" },
  },
];

/* 2. 超跑座舱（cockpit）专属 4 配色（浅色在前，深色在后；默认选中熔岩炭黑 ck-lava）。 */
export const COCKPIT_PALETTES = [
  {
    id: "ck-titanium",
    layoutId: "cockpit",
    name: "钛银氮蓝",
    desc: "冰钛金属灰白配勒芒竞速电蓝",
    scheme: "light",
    modeLabel: "浅色",
    statusBarBg: "#edf2f8",
    preview: { bg: "#edf2f8", card: "#ffffff", card2: "#dfe8f4", accent: "#1565ff", onAccent: "#ffffff", text: "#0f172a", sub: "#5b6b82", ok: "#00a389" },
  },
  {
    id: "ck-emerald",
    layoutId: "cockpit",
    name: "翡翠竞速",
    desc: "珠光银绿配英伦赛道翠绿",
    scheme: "light",
    modeLabel: "浅色",
    statusBarBg: "#ecf5f0",
    preview: { bg: "#ecf5f0", card: "#ffffff", card2: "#dceee5", accent: "#008f5d", onAccent: "#ffffff", text: "#0d231a", sub: "#4f6f61", ok: "#0284c7" },
  },
  {
    id: "ck-lava",
    layoutId: "cockpit",
    name: "熔岩炭黑",
    desc: "碳纤暗夜配熔岩橙与氮气青光弧",
    scheme: "dark",
    modeLabel: "深色",
    statusBarBg: "#080a10",
    preview: { bg: "#080a10", card: "#121622", card2: "#1b2234", accent: "#ff6b1a", onAccent: "#ffffff", text: "#f8fafc", sub: "#8a96ad", ok: "#00d4ff" },
  },
  {
    id: "ck-crimson",
    layoutId: "cockpit",
    name: "赤焰赛道",
    desc: "暗红碳舱配赛道赤红与流金仪表",
    scheme: "dark",
    modeLabel: "深色",
    statusBarBg: "#0f070b",
    preview: { bg: "#0f070b", card: "#1b0e15", card2: "#281520", accent: "#ff2e55", onAccent: "#ffffff", text: "#fff1f4", sub: "#b58b96", ok: "#ffb020" },
  },
];

/* 3. 极简触控（nordic）专属 4 配色（浅色在前，深色在后）。 */
export const NORDIC_PALETTES = [
  {
    id: "nd-linen",
    layoutId: "nordic",
    name: "暖石亚麻",
    desc: "温润暖米石白配皇家钴蓝",
    scheme: "light",
    modeLabel: "浅色",
    statusBarBg: "#f6f5f1",
    preview: { bg: "#f6f5f1", card: "#ffffff", card2: "#ebe9e2", accent: "#1d4ed8", onAccent: "#ffffff", text: "#111827", sub: "#6b7280", ok: "#15803d" },
  },
  {
    id: "nd-sage",
    layoutId: "nordic",
    name: "松雾晨光",
    desc: "清透晨雾白配北欧峡湾松绿",
    scheme: "light",
    modeLabel: "浅色",
    statusBarBg: "#f0f5f2",
    preview: { bg: "#f0f5f2", card: "#ffffff", card2: "#e1ece6", accent: "#157355", onAccent: "#ffffff", text: "#11221c", sub: "#5b736a", ok: "#15803d" },
  },
  {
    id: "nd-slate",
    layoutId: "nordic",
    name: "极夜冰湖",
    desc: "静谧深岩蓝灰配冰湖柔光蓝",
    scheme: "dark",
    modeLabel: "深色",
    statusBarBg: "#111621",
    preview: { bg: "#111621", card: "#19202e", card2: "#232c3f", accent: "#5b9cff", onAccent: "#071120", text: "#eef3fb", sub: "#8e9bb2", ok: "#34d399" },
  },
  {
    id: "nd-espresso",
    layoutId: "nordic",
    name: "暖咖夜读",
    desc: "醇厚烘焙深咖配柔和暖琥珀",
    scheme: "dark",
    modeLabel: "深色",
    statusBarBg: "#171311",
    preview: { bg: "#171311", card: "#221c19", card2: "#2e2622", accent: "#e59a54", onAccent: "#1a1108", text: "#f7efe8", sub: "#a8988c", ok: "#4ade80" },
  },
];

/* 4. 极客矩阵（matrix）专属 4 配色（浅色在前，深色在后）。 */
export const MATRIX_PALETTES = [
  {
    id: "mx-lab",
    layoutId: "matrix",
    name: "白昼工控",
    desc: "高反差工程灰白网格配精密仪器蓝",
    scheme: "light",
    modeLabel: "浅色",
    statusBarBg: "#eef2f6",
    preview: { bg: "#eef2f6", card: "#ffffff", card2: "#dfe7f0", accent: "#005fcc", onAccent: "#ffffff", text: "#0f1c2e", sub: "#566a82", ok: "#0f8a5f" },
  },
  {
    id: "mx-paper",
    layoutId: "matrix",
    name: "电纸墨水",
    desc: "电子墨水护眼浅灰网格配墨青绿",
    scheme: "light",
    modeLabel: "浅色",
    statusBarBg: "#eff3f1",
    preview: { bg: "#eff3f1", card: "#fafcfb", card2: "#dfe8e4", accent: "#0f766e", onAccent: "#ffffff", text: "#10211e", sub: "#56706b", ok: "#15803d" },
  },
  {
    id: "mx-phosphor",
    layoutId: "matrix",
    name: "荧光矩阵",
    desc: "经典示波器黑底配高敏荧光绿",
    scheme: "dark",
    modeLabel: "深色",
    statusBarBg: "#050a0e",
    preview: { bg: "#050a0e", card: "#0a141c", card2: "#10212e", accent: "#00e699", onAccent: "#03140d", text: "#e2f8f0", sub: "#6b9688", ok: "#ffb020" },
  },
  {
    id: "mx-amber",
    layoutId: "matrix",
    name: "琥珀终端",
    desc: "复古阴极射线暗褐配辐射琥珀金",
    scheme: "dark",
    modeLabel: "深色",
    statusBarBg: "#0d0904",
    preview: { bg: "#0d0904", card: "#171108", card2: "#241b0d", accent: "#ffb000", onAccent: "#180f00", text: "#fff4d9", sub: "#a88d56", ok: "#38e58c" },
  },
];

/* 5. 复古风尚（retro，复古风格）专属 4 配色（浅色在前，深色在后）。 */
export const RETRO_PALETTES = [
  {
    id: "rt-paper",
    layoutId: "retro",
    name: "羊皮暖纸",
    desc: "旧时光羊皮暖米纸配复古焦糖棕红",
    scheme: "light",
    modeLabel: "浅色",
    statusBarBg: "#f2eadc",
    preview: { bg: "#f2eadc", card: "#faf5eb", card2: "#e4d8c3", accent: "#b84a14", onAccent: "#ffffff", text: "#2b1d12", sub: "#6e5846", ok: "#2e7d32" },
  },
  {
    id: "rt-braun",
    layoutId: "retro",
    name: "百灵暖灰",
    desc: "经典收音机机身暖灰配信号朱橙",
    scheme: "light",
    modeLabel: "浅色",
    statusBarBg: "#e8e5df",
    preview: { bg: "#e8e5df", card: "#f4f2ed", card2: "#d8d4cc", accent: "#ea580c", onAccent: "#ffffff", text: "#1c1917", sub: "#57534e", ok: "#16a34a" },
  },
  {
    id: "rt-olive",
    layoutId: "retro",
    name: "复古军绿",
    desc: "老式电台橄榄暗绿配岁月黄铜金",
    scheme: "dark",
    modeLabel: "深色",
    statusBarBg: "#171b16",
    preview: { bg: "#171b16", card: "#222820", card2: "#2e362b", accent: "#eab308", onAccent: "#181402", text: "#eef2eb", sub: "#97a391", ok: "#4ade80" },
  },
  {
    id: "rt-cassette",
    layoutId: "retro",
    name: "黑胶铜金",
    desc: "留声机胡桃乌木配复古琥珀铜金",
    scheme: "dark",
    modeLabel: "深色",
    statusBarBg: "#161412",
    preview: { bg: "#161412", card: "#221e1b", card2: "#302a25", accent: "#d97706", onAccent: "#ffffff", text: "#f5efe9", sub: "#a39589", ok: "#22c55e" },
  },
];

/* 6. 小清新（fresh，小清新风格）专属 4 配色（浅色在前，深色在后）。 */
export const FRESH_PALETTES = [
  {
    id: "fr-mint",
    layoutId: "fresh",
    name: "薄荷微风",
    desc: "清透晨露薄荷白配鲜嫩春芽绿",
    scheme: "light",
    modeLabel: "浅色",
    statusBarBg: "#effaf5",
    preview: { bg: "#effaf5", card: "#ffffff", card2: "#dcf5e9", accent: "#10b981", onAccent: "#ffffff", text: "#112e24", sub: "#527a6c", ok: "#059669" },
  },
  {
    id: "fr-sky",
    layoutId: "fresh",
    name: "晴空海盐",
    desc: "海盐气泡微风浅蓝配清澈晴空蓝",
    scheme: "light",
    modeLabel: "浅色",
    statusBarBg: "#f0f8ff",
    preview: { bg: "#f0f8ff", card: "#ffffff", card2: "#dff0fe", accent: "#0ea5e9", onAccent: "#ffffff", text: "#0f2942", sub: "#547694", ok: "#10b981" },
  },
  {
    id: "fr-forest",
    layoutId: "fresh",
    name: "萤火森夜",
    desc: "静谧夏夜森林深绿配萤火虫柔绿",
    scheme: "dark",
    modeLabel: "深色",
    statusBarBg: "#0b1a15",
    preview: { bg: "#0b1a15", card: "#122921", card2: "#1a3a2f", accent: "#34d399", onAccent: "#041c13", text: "#ecfdf5", sub: "#86b8a5", ok: "#4ade80" },
  },
  {
    id: "fr-starry",
    layoutId: "fresh",
    name: "仲夏星夜",
    desc: "清透仲夏夜空蓝配星河微光青",
    scheme: "dark",
    modeLabel: "深色",
    statusBarBg: "#0d1626",
    preview: { bg: "#0d1626", card: "#15233b", card2: "#1e3252", accent: "#38bdf8", onAccent: "#051926", text: "#f0f9ff", sub: "#89a8c7", ok: "#34d399" },
  },
];

/* 7. 萌趣可爱（cute，可爱风格）专属 4 配色（浅色在前，深色在后）。 */
export const CUTE_PALETTES = [
  {
    id: "ct-peach",
    layoutId: "cute",
    name: "蜜桃奶昔",
    desc: "软萌草莓牛奶粉白配甜心蜜桃粉",
    scheme: "light",
    modeLabel: "浅色",
    statusBarBg: "#fff4f7",
    preview: { bg: "#fff4f7", card: "#ffffff", card2: "#ffe3ec", accent: "#f43f5e", onAccent: "#ffffff", text: "#3b1420", sub: "#8c5667", ok: "#10b981" },
  },
  {
    id: "ct-butter",
    layoutId: "cute",
    name: "奶油布丁",
    desc: "香草蛋奶布丁暖白配元气芒果黄",
    scheme: "light",
    modeLabel: "浅色",
    statusBarBg: "#fffbeb",
    preview: { bg: "#fffbeb", card: "#ffffff", card2: "#fef0c7", accent: "#f59e0b", onAccent: "#ffffff", text: "#382207", sub: "#87663a", ok: "#10b981" },
  },
  {
    id: "ct-taro",
    layoutId: "cute",
    name: "芋泥星云",
    desc: "甜酷香芋可可夜紫配软糖丁香紫",
    scheme: "dark",
    modeLabel: "深色",
    statusBarBg: "#1a1326",
    preview: { bg: "#1a1326", card: "#261c38", card2: "#35274d", accent: "#c084fc", onAccent: "#1c0b2e", text: "#faf5ff", sub: "#b39ec9", ok: "#4ade80" },
  },
  {
    id: "ct-berry",
    layoutId: "cute",
    name: "蓝莓软糖",
    desc: "蓝莓果酱夜空蓝配草莓果冻粉",
    scheme: "dark",
    modeLabel: "深色",
    statusBarBg: "#12172b",
    preview: { bg: "#12172b", card: "#1c2340", card2: "#273157", accent: "#fb7185", onAccent: "#ffffff", text: "#fff1f5", sub: "#9aa5cc", ok: "#38bdf8" },
  },
];

/* 8. 商务稳重（biz，商务稳重风格）专属 4 配色（浅色在前，深色在后）。 */
export const BIZ_PALETTES = [
  {
    id: "bz-ivory",
    layoutId: "biz",
    name: "政务雅白",
    desc: "严谨冷灰雅白配外交深海藏蓝",
    scheme: "light",
    modeLabel: "浅色",
    statusBarBg: "#f3f5f8",
    preview: { bg: "#f3f5f8", card: "#ffffff", card2: "#e3e8f0", accent: "#1e40af", onAccent: "#ffffff", text: "#0f172a", sub: "#526075", ok: "#15803d" },
  },
  {
    id: "bz-champagne",
    layoutId: "biz",
    name: "香槟铂银",
    desc: "尊享铂金暖白配沉稳古铜金棕",
    scheme: "light",
    modeLabel: "浅色",
    statusBarBg: "#f5f3ef",
    preview: { bg: "#f5f3ef", card: "#ffffff", card2: "#e8e3d9", accent: "#8c5a1b", onAccent: "#ffffff", text: "#1c1917", sub: "#665c52", ok: "#15803d" },
  },
  {
    id: "bz-navy",
    layoutId: "biz",
    name: "行政深蓝",
    desc: "头等舱午夜藏蓝配尊贵香槟哑金",
    scheme: "dark",
    modeLabel: "深色",
    statusBarBg: "#0b1324",
    preview: { bg: "#0b1324", card: "#121e36", card2: "#1a2b4c", accent: "#d4a853", onAccent: "#140e02", text: "#f1f5f9", sub: "#8fa1bd", ok: "#34d399" },
  },
  {
    id: "bz-onyx",
    layoutId: "biz",
    name: "黑檀钛金",
    desc: "旗舰黑檀木炭灰配商务冷钢蓝",
    scheme: "dark",
    modeLabel: "深色",
    statusBarBg: "#111317",
    preview: { bg: "#111317", card: "#191d24", card2: "#232933", accent: "#60a5fa", onAccent: "#061224", text: "#f3f4f6", sub: "#9ca3af", ok: "#34d399" },
  },
];

export const LAYOUT_PALETTES = {
  cockpit: COCKPIT_PALETTES,
  classic: SKINS,
  nordic: NORDIC_PALETTES,
  matrix: MATRIX_PALETTES,
  retro: RETRO_PALETTES,
  fresh: FRESH_PALETTES,
  cute: CUTE_PALETTES,
  biz: BIZ_PALETTES,
};

export const ALL_PALETTES = [
  ...COCKPIT_PALETTES,
  ...SKINS,
  ...NORDIC_PALETTES,
  ...MATRIX_PALETTES,
  ...RETRO_PALETTES,
  ...FRESH_PALETTES,
  ...CUTE_PALETTES,
  ...BIZ_PALETTES,
];

export const SKIN_IDS = SKINS.map((item) => item.id);
export const ALL_PALETTE_IDS = ALL_PALETTES.map((item) => item.id);

/* 8 套独立排版与交互皮肤（超跑座舱排首位且为默认皮肤）。 */
export const LAYOUT_SKINS = [
  {
    id: "cockpit",
    name: "超跑座舱",
    tag: "圆环仪表",
    desc: "动态能量圆盘、雷达扫描盘、双列磁贴与悬浮胶囊底栏",
    defaultPalette: "ck-lava",
    scheme: "dark",
    statusBarBg: "#080a10",
    accent: "#ff6b1a",
    mockKind: "cockpit",
    palettes: COCKPIT_PALETTES,
    preview: COCKPIT_PALETTES[2].preview,
  },
  {
    id: "classic",
    name: "经典卡片",
    tag: "贴底三栏",
    desc: "单列卡片流与贴底三栏导航，分组列表直观清晰",
    defaultPalette: "obsidian",
    scheme: "dark",
    statusBarBg: "#090b10",
    accent: "#f5c400",
    mockKind: "classic",
    palettes: SKINS,
    preview: SKINS[2].preview,
  },
  {
    id: "nordic",
    name: "极简触控",
    tag: "分段折叠",
    desc: "顶部分段导航无底栏、大字看板与手风琴折叠交互",
    defaultPalette: "nd-linen",
    scheme: "light",
    statusBarBg: "#f6f5f1",
    accent: "#1d4ed8",
    mockKind: "nordic",
    palettes: NORDIC_PALETTES,
    preview: NORDIC_PALETTES[0].preview,
  },
  {
    id: "matrix",
    name: "极客矩阵",
    tag: "侧栏终端",
    desc: "左侧竖向导轨、工程遥测屏、直达调参芯片与实时搜索",
    defaultPalette: "mx-phosphor",
    scheme: "dark",
    statusBarBg: "#050a0e",
    accent: "#00e699",
    mockKind: "matrix",
    palettes: MATRIX_PALETTES,
    preview: MATRIX_PALETTES[2].preview,
  },
  {
    id: "retro",
    name: "复古风尚",
    tag: "复古琴键",
    desc: "复古带灯机械琴键、旧式表头刻度窗与黄铜编号铭牌",
    defaultPalette: "rt-paper",
    scheme: "light",
    statusBarBg: "#f2eadc",
    accent: "#b84a14",
    mockKind: "retro",
    palettes: RETRO_PALETTES,
    preview: RETRO_PALETTES[0].preview,
  },
  {
    id: "fresh",
    name: "小清新",
    tag: "治愈微风",
    desc: "森系水滴呼吸能量环、三视窗微风舞台与轻盈留白卡片",
    defaultPalette: "fr-mint",
    scheme: "light",
    statusBarBg: "#effaf5",
    accent: "#10b981",
    mockKind: "fresh",
    palettes: FRESH_PALETTES,
    preview: FRESH_PALETTES[0].preview,
  },
  {
    id: "cute",
    name: "萌趣可爱",
    tag: "软糖气泡",
    desc: "圆润云朵软糖立体卡、右侧糖果悬浮坞与元气闪电魔方",
    defaultPalette: "ct-peach",
    scheme: "light",
    statusBarBg: "#fff4f7",
    accent: "#f43f5e",
    mockKind: "cute",
    palettes: CUTE_PALETTES,
    preview: CUTE_PALETTES[0].preview,
  },
  {
    id: "biz",
    name: "商务稳重",
    tag: "行政双栏",
    desc: "严谨金融级总览看板、沉稳细金线分割与左右双栏目录工作台",
    defaultPalette: "bz-navy",
    scheme: "dark",
    statusBarBg: "#0b1324",
    accent: "#d4a853",
    mockKind: "biz",
    palettes: BIZ_PALETTES,
    preview: BIZ_PALETTES[2].preview,
  },
];

export const LAYOUT_IDS = LAYOUT_SKINS.map((item) => item.id);

export function isValidSkin(id) {
  return typeof id === "string" && SKIN_IDS.indexOf(id) >= 0;
}

export function isValidPalette(id, layoutId) {
  if (typeof id !== "string") return false;
  if (layoutId && LAYOUT_PALETTES[layoutId]) {
    return LAYOUT_PALETTES[layoutId].some((item) => item.id === id);
  }
  return ALL_PALETTE_IDS.indexOf(id) >= 0;
}

export function isValidLayout(id) {
  return typeof id === "string" && LAYOUT_IDS.indexOf(id) >= 0;
}

export function skinById(id) {
  return SKINS.find((item) => item.id === id) || SKINS.find((item) => item.id === "obsidian") || SKINS[0];
}

export function paletteById(id) {
  return ALL_PALETTES.find((item) => item.id === id) || ALL_PALETTES.find((item) => item.id === DEFAULT_SKIN) || ALL_PALETTES[0];
}

export function layoutById(id) {
  return LAYOUT_SKINS.find((item) => item.id === id) || LAYOUT_SKINS[0];
}

export function palettesForLayout(layoutId) {
  const lay = layoutById(layoutId);
  return LAYOUT_PALETTES[lay.id] || COCKPIT_PALETTES;
}

export function defaultPaletteForLayout(layoutId) {
  return layoutById(layoutId).defaultPalette;
}

export function resolveSkin(id) {
  return isValidSkin(id) ? id : "obsidian";
}

export function resolvePalette(id, layoutId) {
  const list = palettesForLayout(layoutId);
  const hit = list.find((item) => item.id === id);
  if (hit) return hit.id;
  const def = defaultPaletteForLayout(layoutId);
  const defHit = list.find((item) => item.id === def);
  return defHit ? defHit.id : list[0].id;
}

export function resolveLayout(id) {
  return layoutById(id).id;
}

function defaultStore() {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch (e) {
    return null;
  }
}

/* 判断客户是否已完成首次启动的皮肤选择（若老版本已存过 evc-layout-skin 或 evc-skin 也视为已选过）。 */
export function hasChosenSkin(store = defaultStore()) {
  try {
    if (!store || typeof store.getItem !== "function") return false;
    const inited = store.getItem(SKIN_INITED_KEY);
    if (inited === "1") return true;
    if (inited === "0") return false;
    const savedLayout = store.getItem(LAYOUT_STORE_KEY);
    const savedSkin = store.getItem(SKIN_STORE_KEY);
    return isValidLayout(savedLayout) || isValidPalette(savedSkin);
  } catch (e) {
    return false;
  }
}

export function markSkinPending(store = defaultStore()) {
  try {
    if (store && typeof store.setItem === "function" && !hasChosenSkin(store)) {
      store.setItem(SKIN_INITED_KEY, "0");
    }
  } catch (e) {}
}

export function markSkinChosen(store = defaultStore()) {
  try {
    if (store && typeof store.setItem === "function") {
      store.setItem(SKIN_INITED_KEY, "1");
      store.setItem(LAYOUT_STORE_KEY, activeLayoutId.value);
      store.setItem(SKIN_STORE_KEY, activeSkinId.value);
    }
  } catch (e) {}
}

export function loadSkin(store = defaultStore()) {
  try {
    const raw = store && typeof store.getItem === "function" ? store.getItem(SKIN_STORE_KEY) : "";
    return isValidPalette(raw) ? raw : DEFAULT_SKIN;
  } catch (e) {
    return DEFAULT_SKIN;
  }
}

export function loadLayout(store = defaultStore()) {
  try {
    const raw = store && typeof store.getItem === "function" ? store.getItem(LAYOUT_STORE_KEY) : "";
    return isValidLayout(raw) ? raw : DEFAULT_LAYOUT;
  } catch (e) {
    return DEFAULT_LAYOUT;
  }
}

function defaultMap() {
  const m = {};
  for (const lay of LAYOUT_SKINS) m[lay.id] = lay.defaultPalette;
  return m;
}

export function loadPaletteMap(store = defaultStore()) {
  const base = defaultMap();
  try {
    const legacy = store && typeof store.getItem === "function" ? store.getItem(SKIN_STORE_KEY) : "";
    if (isValidPalette(legacy)) {
      const p = paletteById(legacy);
      base[p.layoutId] = p.id;
    }
    const raw = store && typeof store.getItem === "function" ? store.getItem(LAYOUT_PALETTES_STORE_KEY) : "";
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        for (const lid of LAYOUT_IDS) {
          if (isValidPalette(parsed[lid], lid)) base[lid] = parsed[lid];
        }
      }
    }
  } catch (e) {}
  return base;
}

function savePaletteMap(store, map) {
  try {
    if (store && typeof store.setItem === "function") {
      store.setItem(LAYOUT_PALETTES_STORE_KEY, JSON.stringify(map));
    }
  } catch (e) {}
}

export function saveSkin(store, id) {
  const next = isValidPalette(id) ? paletteById(id).id : DEFAULT_SKIN;
  try {
    if (store && typeof store.setItem === "function") store.setItem(SKIN_STORE_KEY, next);
  } catch (e) {}
  return next;
}

export function saveLayout(store, id) {
  const next = resolveLayout(id);
  try {
    if (store && typeof store.setItem === "function") store.setItem(LAYOUT_STORE_KEY, next);
  } catch (e) {}
  return next;
}

export function skinReturn(from, linked, isTab) {
  if (!linked) return "scan";
  if (from === "link") return "link";
  if (typeof isTab === "function" && isTab(from)) return from;
  return "scan";
}

export function effectiveTheme(layoutId, paletteId) {
  const lay = layoutById(layoutId);
  const palId = resolvePalette(paletteId, lay.id);
  const pal = paletteById(palId);
  return {
    layoutId: lay.id,
    tokenSkin: pal.id,
    scheme: pal.scheme,
    statusBarBg: pal.statusBarBg,
    accent: pal.preview.accent,
    layout: lay,
    palette: pal,
  };
}

export function applyThemeDom(layoutId, paletteId, doc, api) {
  const info = effectiveTheme(layoutId, paletteId);
  const d = doc || (typeof document !== "undefined" ? document : null);
  if (d && d.documentElement) {
    const root = d.documentElement;
    if (typeof root.setAttribute === "function") {
      root.setAttribute("data-layout", info.layoutId);
      root.setAttribute("data-skin", info.tokenSkin);
    }
    if (root.dataset) {
      root.dataset.layout = info.layoutId;
      root.dataset.skin = info.tokenSkin;
    }
    if (root.style) root.style.colorScheme = info.scheme;
    if (typeof d.querySelector === "function") {
      const meta = d.querySelector('meta[name="theme-color"]');
      if (meta && typeof meta.setAttribute === "function") meta.setAttribute("content", info.statusBarBg);
    }
  }
  const evc = api !== undefined ? api : (typeof window !== "undefined" && window.EVC ? window.EVC : null);
  try {
    if (evc && typeof evc.setSystemBar === "function") {
      evc.setSystemBar(info.statusBarBg, info.scheme === "light");
    }
  } catch (e) {}
  return info;
}

export function applySkinDom(id, doc, api) {
  const item = paletteById(id);
  applyThemeDom(item.layoutId, item.id, doc, api);
  return item;
}

/* ---- 可视化仪表与信号辅助纯函数 ---- */

export function rssiBars(rssi) {
  const n = Number(rssi);
  if (!Number.isFinite(n)) return 2;
  if (n >= -55) return 4;
  if (n >= -68) return 3;
  if (n >= -82) return 2;
  return 1;
}

export function rssiPercent(rssi) {
  const n = Number(rssi);
  if (!Number.isFinite(n)) return 40;
  return Math.max(10, Math.min(100, Math.round(((n + 100) / 55) * 100)));
}

export function powerDialRatio(powerText, imaxText) {
  const s = String(powerText || "").trim();
  const m = /^(\d+(?:\.\d+)?)\s*(kW|W)?$/i.exec(s);
  if (!m) return 0;
  let kw = Number(m[1]);
  if (!Number.isFinite(kw) || kw <= 0) return 0;
  if ((m[2] || "").toUpperCase() === "W") kw = kw / 1000;
  const maxA = Math.max(6, Number(imaxText) || 32);
  const fullKw = kw > maxA * 0.26 ? (maxA * 230 * 3) / 1000 : (maxA * 230) / 1000;
  return Math.max(0.04, Math.min(1, kw / Math.max(1, fullKw)));
}

export function metricBarPercent(valText, fullScale) {
  const n = parseFloat(String(valText || "").replace(/[^\d.]/g, ""));
  if (!Number.isFinite(n) || n <= 0 || !(fullScale > 0)) return 0;
  return Math.max(4, Math.min(100, Math.round((n / fullScale) * 100)));
}

export function phaseKwText(voltText, ampText) {
  const v = parseFloat(String(voltText || ""));
  const a = parseFloat(String(ampText || ""));
  if (!Number.isFinite(v) || !Number.isFinite(a)) return "—";
  return ((v * a) / 1000).toFixed(2) + " kW";
}

/* ---- 全局响应式状态 ---- */
const activeLayoutId = ref(DEFAULT_LAYOUT);
const activeSkinId = ref(DEFAULT_SKIN);
const activePaletteByLayout = reactive(defaultMap());

export function syncSkinFromStore(store = defaultStore(), doc, api) {
  const lid = loadLayout(store);
  const map = loadPaletteMap(store);
  for (const k of LAYOUT_IDS) activePaletteByLayout[k] = map[k];
  const pid = resolvePalette(map[lid], lid);
  activeLayoutId.value = lid;
  activeSkinId.value = pid;
  applyThemeDom(lid, pid, doc, api);
  return pid;
}

export function setActiveSkin(id, store = defaultStore(), doc, api) {
  const pal = paletteById(id);
  const lid = pal.layoutId;
  activePaletteByLayout[lid] = pal.id;
  activeLayoutId.value = saveLayout(store, lid);
  activeSkinId.value = saveSkin(store, pal.id);
  savePaletteMap(store, { ...activePaletteByLayout });
  applyThemeDom(lid, pal.id, doc, api);
  return pal.id;
}

export function setActiveLayout(id, store = defaultStore(), doc, api) {
  const lid = saveLayout(store, id);
  const pid = resolvePalette(activePaletteByLayout[lid], lid);
  activeLayoutId.value = lid;
  activeSkinId.value = saveSkin(store, pid);
  savePaletteMap(store, { ...activePaletteByLayout, [lid]: pid });
  applyThemeDom(lid, pid, doc, api);
  return lid;
}

export function useSkin() {
  const layout = computed(() => layoutById(activeLayoutId.value));
  const palettes = computed(() => palettesForLayout(activeLayoutId.value));
  const skin = computed(() => paletteById(resolvePalette(activeSkinId.value, activeLayoutId.value)));
  const theme = computed(() => effectiveTheme(activeLayoutId.value, activeSkinId.value));
  return {
    skins: SKINS,
    layouts: LAYOUT_SKINS,
    palettes,
    paletteMap: activePaletteByLayout,
    skinId: activeSkinId,
    layoutId: activeLayoutId,
    skin,
    layout,
    theme,
    setSkin: (id) => setActiveSkin(id),
    setLayout: (id) => setActiveLayout(id),
    markChosen: () => markSkinChosen(),
    syncSkin: () => syncSkinFromStore(),
  };
}
