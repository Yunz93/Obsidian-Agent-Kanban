import { App, FileSystemAdapter, normalizePath } from "obsidian";
import { revealVaultPathWithDeps } from "./revealVaultPathCore";

export type { RevealVaultPathDeps } from "./revealVaultPathCore";
export { revealVaultPathWithDeps } from "./revealVaultPathCore";

export async function revealVaultPath(app: App, vaultPath: string): Promise<void> {
  const adapter = app.vault.adapter;
  if (!(adapter instanceof FileSystemAdapter)) {
    throw new Error("当前环境无法在系统文件管理器中打开路径");
  }

  const { shell } = require("electron") as {
    shell: import("./revealVaultPathCore").RevealVaultPathDeps["shell"];
  };

  await revealVaultPathWithDeps(normalizePath(vaultPath), {
    exists: (path) => app.vault.adapter.exists(path),
    stat: (path) => app.vault.adapter.stat(path),
    getFullPath: (path) => adapter.getFullPath(path),
    shell,
  });
}
