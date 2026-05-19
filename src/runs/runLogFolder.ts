export interface RunLogFolderAdapter {
  stat(path: string): Promise<{ type: "file" | "folder" } | null>;
  mkdir(path: string): Promise<void>;
}

/** 判断 Obsidian 在路径已存在时抛出的建目录错误 */
export function isFolderAlreadyExistsError(message: string): boolean {
  return /folder already exists/i.test(message);
}

/** 使用 adapter 层创建目录，兼容隐藏目录不进入 vault 索引的场景 */
export async function ensureRunLogFolder(path: string, adapter: RunLogFolderAdapter): Promise<void> {
  if (!path) {
    return;
  }

  const parts = path.split("/");
  let current = "";

  for (const part of parts) {
    current = current ? `${current}/${part}` : part;

    const existing = await adapter.stat(current);
    if (existing?.type === "folder") {
      continue;
    }

    if (existing?.type === "file") {
      throw new Error(`路径已被文件占用，无法创建日志目录：${current}`);
    }

    try {
      await adapter.mkdir(current);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (isFolderAlreadyExistsError(message)) {
        const created = await adapter.stat(current);
        if (created?.type === "folder") {
          continue;
        }
      }

      throw error;
    }
  }
}
