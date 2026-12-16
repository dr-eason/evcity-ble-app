/* 鸿蒙壳（APP/harmony）的纯逻辑 rules/*.ts 在 node 里跑：拷到临时目录，把相对 import 补上 .ts 后缀
 * （ArkTS 工程里写的是不带后缀的 './text'），再用 node 24 自带的类型剥离直接 import。
 * 公开镜像仓（只有 ui/、ios/）和没有鸿蒙壳的老提交里 rulesDir 是 ""，测试整份跳过。 */
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { resolveRepoPath } from "./repo-paths.mjs";

export const HARMONY = resolveRepoPath("APP/harmony/AppScope/app.json5") ? resolveRepoPath("APP/harmony") : "";
export const rulesDir = HARMONY ? join(HARMONY, "entry/src/main/ets/rules") : "";
export const skipHarmony = HARMONY ? false : "没有 APP/harmony（公开镜像仓或老提交）";

let staged = "";
function stage() {
  if (staged) return staged;
  staged = mkdtempSync(join(tmpdir(), "evc-harmony-rules-"));
  for (const name of readdirSync(rulesDir)) {
    if (!name.endsWith(".ts")) continue;
    const text = readFileSync(join(rulesDir, name), "utf8").replace(/from '(\.\/[^']+)'/g, "from '$1.ts'");
    writeFileSync(join(staged, name), text);
  }
  return staged;
}

/* loadRules("frame") → frame.ts 的导出。 */
export async function loadRules(name) {
  return import(pathToFileURL(join(stage(), name + ".ts")).href);
}
