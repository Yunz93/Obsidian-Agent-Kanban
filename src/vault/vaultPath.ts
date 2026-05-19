import { App, normalizePath } from "obsidian";

/** vault 相对路径转本机绝对路径 */
export function resolveVaultAbsolutePath(app: App, vaultPath: string): string {
  const normalized = normalizePath(vaultPath);
  const adapter = app.vault.adapter;
  if ("getBasePath" in adapter && typeof adapter.getBasePath === "function") {
    return `${adapter.getBasePath()}/${normalized}`;
  }

  return normalized;
}
