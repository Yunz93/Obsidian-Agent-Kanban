import { DialogLine } from "./dialogTypes";

interface ThreadReadShape {
  thread?: {
    status?: { type?: string };
    turns?: Array<{
      items?: Array<Record<string, unknown>>;
    }>;
  };
}

export function isCodexThreadIdle(thread: { status?: { type?: string } } | undefined): boolean {
  return thread?.status?.type === "idle";
}

/** 将 Codex thread/read 结果转为 dialog 行（用于溯源展示） */
export function codexThreadToDialogLines(threadRead: unknown): DialogLine[] {
  const parsed = threadRead as ThreadReadShape;
  const lines: DialogLine[] = [];

  for (const turn of parsed.thread?.turns ?? []) {
    for (const item of turn.items ?? []) {
      const line = threadItemToDialogLine(item);
      if (line) {
        lines.push(line);
      }
    }
  }

  return lines;
}

function threadItemToDialogLine(item: Record<string, unknown>): DialogLine | undefined {
  const type = item.type;
  if (type === "userMessage") {
    const content = formatUserInput(item.content);
    return content ? { role: "user", content } : undefined;
  }

  if (type === "agentMessage" || type === "plan") {
    const text = typeof item.text === "string" ? item.text.trim() : "";
    return text ? { role: type === "plan" ? "plan" : "assistant", content: text } : undefined;
  }

  if (type === "reasoning") {
    const parts = Array.isArray(item.summary)
      ? item.summary.filter((part): part is string => typeof part === "string")
      : [];
    const text = parts.join("\n").trim();
    return text ? { role: "other", content: text } : undefined;
  }

  return undefined;
}

function formatUserInput(content: unknown): string {
  if (!Array.isArray(content)) {
    return "";
  }

  const parts: string[] = [];
  for (const block of content) {
    if (!block || typeof block !== "object") {
      continue;
    }

    const record = block as Record<string, unknown>;
    if (record.type === "text" && typeof record.text === "string") {
      parts.push(record.text);
    }
  }

  return parts.join("\n").trim();
}
