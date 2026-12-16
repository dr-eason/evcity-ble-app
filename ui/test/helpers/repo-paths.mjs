/* 兼容单仓（AC-V2 根下有 APP/、AC06/）和独立 App / 公开镜像仓（仓库根就是 APP/，没有 AC06/）。 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(here, "../../..");
const monoRoot = resolve(here, "../../../..");

export function resolveRepoPath(rel) {
  if (rel.startsWith("APP/")) {
    const local = resolve(appRoot, rel.slice(4));
    if (existsSync(local)) return local;
  }
  const mono = resolve(monoRoot, rel);
  if (existsSync(mono)) return mono;
  return "";
}

export function hasRepoPath(rel) {
  return !!resolveRepoPath(rel);
}

export function readRepoText(rel) {
  const full = resolveRepoPath(rel);
  if (!full) throw new Error("ENOENT: " + rel);
  return readFileSync(full, "utf8");
}
