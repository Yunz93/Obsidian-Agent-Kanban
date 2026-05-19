import { App, Notice } from "obsidian";
import { revealVaultPath } from "../vault/revealVaultPath";

/** 在系统文件管理器中打开 run 日志目录（日志经 adapter 写入，不能依赖 openLinkText） */
export async function openRunLogDirectory(app: App, logPath: string): Promise<void> {
  const normalizedDir = logPath.replace(/\\/g, "/").replace(/\/+$/, "");
  if (!normalizedDir) {
    new Notice("日志路径无效。");
    return;
  }

  try {
    await revealVaultPath(app, normalizedDir);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    new Notice(`打开日志目录失败：${message}`);
  }
}
