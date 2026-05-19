import { App, normalizePath } from "obsidian";

export type AgentDialogRole = "user" | "assistant" | "system";

export interface AgentDialogMessage {
  role: AgentDialogRole;
  content: string;
}

export interface AgentDialogContent {
  messages: AgentDialogMessage[];
  error?: string;
}

/** 从 run 日志目录加载用户 prompt 与 agent 回复，用于对话视图 */
export async function loadAgentDialogFromLog(
  app: App,
  logPath: string | undefined,
): Promise<AgentDialogContent> {
  if (!logPath?.trim()) {
    return { messages: [] };
  }

  const base = normalizePath(logPath);
  const adapter = app.vault.adapter;
  const messages: AgentDialogMessage[] = [];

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
  const error = resultError || stderr;

  return { messages, error: error || undefined };
}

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
