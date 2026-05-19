export interface RevealVaultPathDeps {
  exists(path: string): Promise<boolean>;
  stat(path: string): Promise<{ type: "file" | "folder" } | null>;
  getFullPath(path: string): string;
  shell: {
    openPath(fullPath: string): Promise<string>;
    showItemInFolder(fullPath: string): void;
  };
}

function normalizeVaultPath(vaultPath: string): string {
  return vaultPath.replace(/\\/g, "/").replace(/\/+$/, "");
}

/** 在系统文件管理器中打开 vault 内路径（支持 adapter 写入、未进入索引的隐藏目录） */
export async function revealVaultPathWithDeps(
  vaultPath: string,
  deps: RevealVaultPathDeps,
): Promise<void> {
  const normalized = normalizeVaultPath(vaultPath);
  if (!normalized) {
    throw new Error("路径无效");
  }

  if (!(await deps.exists(normalized))) {
    throw new Error(`路径不存在：${normalized}`);
  }

  const fullPath = deps.getFullPath(normalized);
  const entry = await deps.stat(normalized);

  if (entry?.type === "folder") {
    const error = await deps.shell.openPath(fullPath);
    if (error) {
      throw new Error(error);
    }
    return;
  }

  deps.shell.showItemInFolder(fullPath);
}
