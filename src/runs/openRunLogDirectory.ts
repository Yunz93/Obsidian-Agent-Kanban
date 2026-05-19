import { App, Notice, TFolder } from "obsidian";
import { resolveRunLogOpenPath, RUN_LOG_OPEN_CANDIDATES } from "./openRunLog";

/** 打开 run 日志：打开代表性日志文件，避免对目录路径调用 openLinkText */
export async function openRunLogDirectory(app: App, logPath: string): Promise<void> {
  const normalizedDir = logPath.replace(/\\/g, "/").replace(/\/+$/, "");
  if (!normalizedDir) {
    new Notice("日志路径无效。");
    return;
  }

  const existingPaths = await collectExistingLogPaths(app, normalizedDir);
  const openPath = resolveRunLogOpenPath(normalizedDir, existingPaths);

  if (openPath) {
    await app.workspace.openLinkText(openPath, "", false);
    return;
  }

  const folder = app.vault.getAbstractFileByPath(normalizedDir);
  if (folder instanceof TFolder && folder.children.length > 0) {
    new Notice(`日志目录已存在，请从文件列表打开：${normalizedDir}`);
    return;
  }

  new Notice(`日志目录不存在或暂无可打开的文件：${normalizedDir}`);
}

async function collectExistingLogPaths(app: App, logDir: string): Promise<Set<string>> {
  const paths = new Set<string>();

  for (const fileName of RUN_LOG_OPEN_CANDIDATES) {
    const candidate = `${logDir}/${fileName}`;
    if (await app.vault.adapter.exists(candidate)) {
      paths.add(candidate);
    }
  }

  return paths;
}
