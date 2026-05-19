import { App, normalizePath } from "obsidian";
import { AgentDialogMessage, DialogLine } from "./dialogTypes";

export const DIALOG_FILE = "dialog.jsonl";
export const SESSION_FILE = "session.json";

export async function appendDialogLine(
  app: App,
  runDir: string,
  line: DialogLine,
): Promise<void> {
  const path = normalizePath(`${runDir}/${DIALOG_FILE}`);
  const record = JSON.stringify(line);
  const adapter = app.vault.adapter;
  const exists = await adapter.exists(path);
  const prefix = exists ? "\n" : "";
  if (exists) {
    const current = await adapter.read(path);
    await adapter.write(path, `${current}${prefix}${record}`);
    return;
  }

  await adapter.write(path, record);
}

export async function writeDialogLines(app: App, runDir: string, lines: DialogLine[]): Promise<void> {
  const path = normalizePath(`${runDir}/${DIALOG_FILE}`);
  const body = lines.map((line) => JSON.stringify(line)).join("\n");
  await app.vault.adapter.write(path, body ? `${body}\n` : "");
}

export async function loadDialogLines(app: App, runDir: string | undefined): Promise<DialogLine[]> {
  if (!runDir?.trim()) {
    return [];
  }

  const path = normalizePath(`${runDir}/${DIALOG_FILE}`);
  try {
    if (!(await app.vault.adapter.exists(path))) {
      return [];
    }

    const raw = await app.vault.adapter.read(path);
    return raw
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => JSON.parse(line) as DialogLine);
  } catch {
    return [];
  }
}

export function dialogLinesToMessages(lines: DialogLine[]): AgentDialogMessage[] {
  return lines
    .filter((line) => line.content.trim())
    .map((line) => ({
      role: line.role === "plan" || line.role === "other" ? "assistant" : line.role,
      content: line.content,
    }));
}
