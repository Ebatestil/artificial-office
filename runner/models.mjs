import { readFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

export function listedModels(cache) {
  if (!Array.isArray(cache?.models)) return [];
  return cache.models.filter((item) => item?.visibility === "list" && item.supported_in_api === true && typeof item.slug === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(item.slug))
    .sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999))
    .map((item) => ({ id: item.slug, name: typeof item.display_name === "string" ? item.display_name : item.slug }));
}

export async function localModels(env = process.env) {
  const codexHome = env.CODEX_HOME || path.join(env.USERPROFILE || env.HOME || os.homedir(), ".codex");
  try { return listedModels(JSON.parse(await readFile(path.join(codexHome, "models_cache.json"), "utf8"))); }
  catch { return []; }
}
