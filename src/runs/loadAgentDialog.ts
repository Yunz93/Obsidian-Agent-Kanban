import { App, normalizePath } from "obsidian";
import { dialogLinesToMessages, DIALOG_FILE, loadDialogLines } from "../session/dialogIO";

export type { AgentDialogMessage } from "../session/dialogTypes";

export interface AgentDialogContent {
  messages: import("../session/dialogTypes").AgentDialogMessage[];
  error?: string;
}

/** 从 run 目录加载会话对话（优先 dialog.jsonl，回退 prompt/summary） */
export async function loadAgentDialogFromLog(
  app: App,
  logPath: string | undefined,
): Promise<AgentDialogContent> {
  if (!logPath?.trim()) {
    return { messages: [] };
  }

  const base = normalizePath(logPath);
  const adapter = app.vault.adapter;

  const dialogLines = await loadDialogLines(app, base);
  if (dialogLines.length > 0) {
    const stderr = await readLogFile(adapter, `${base}/stderr.log`);
    const resultError = await readResultError(adapter, `${base}/result.json`);
    return {
      messages: dialogLinesToMessages(dialogLines),
      error: resultError || stderr,
    };
  }

  const messages: import("../session/dialogTypes").AgentDialogMessage[] = [];
  const prompt = await readLogFile(adapter, `${base}/prompt.md`);
  if (prompt) {
    messages.push({ role: "user", content: prompt });
  }

  const summary = await readLogFile(adapter, `${base}/summary.md`);
  if (summary) {
    messages.push({ role: "assistant", content: summary });
  }

  const stderr = await readLogFile(adapter, `${base}/stderr.log`);
  const resultError = await readResultError(adapter, `${base}/result.json`);

  return { messages, error: resultError || stderr };
}

export { DIALOG_FILE };

async function readLogFile(
  adapter: { exists: (path: string) => Promise<boolean>; read: (path: string) => Promise<string> },
  path: string,
): Promise<string | undefined> {
  try {
    if (!(await adapter.exists(path))) {
      return undefined;
    }

    const content = (await adapter.read(path)).trim();
    return content || undefined;
  } catch {
    return undefined;
  }
}

async function readResultError(
  adapter: { exists: (path: string) => Promise<boolean>; read: (path: string) => Promise<string> },
  path: string,
): Promise<string | undefined> {
  try {
    if (!(await adapter.exists(path))) {
      return undefined;
    }

    const raw = await adapter.read(path);
    const parsed = JSON.parse(raw) as { error?: unknown };
    if (typeof parsed.error === "string" && parsed.error.trim()) {
      return parsed.error.trim();
    }
  } catch {
    // 忽略解析失败
  }

  return undefined;
}
