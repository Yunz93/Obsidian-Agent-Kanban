import { createHash } from "crypto";
import { execFile } from "child_process";
import { existsSync, readFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";
import { promisify } from "util";
import { DialogLine } from "./dialogTypes";

const execFileAsync = promisify(execFile);

export function cursorWorkspaceHash(workspaceAbs: string): string {
  return createHash("md5").update(workspaceAbs).digest("hex");
}

export function cursorChatStorePath(workspaceAbs: string, chatId: string): string {
  return join(homedir(), ".cursor", "chats", cursorWorkspaceHash(workspaceAbs), chatId, "store.db");
}

/** 从 Cursor 本地 chat 存储读取对话（与 IDE / CLI 共享） */
export async function readCursorChatDialogLines(
  workspaceAbs: string,
  chatId: string,
): Promise<DialogLine[]> {
  const dbPath = cursorChatStorePath(workspaceAbs, chatId);
  if (!existsSync(dbPath)) {
    return [];
  }

  try {
    const { stdout } = await execFileAsync("sqlite3", [
      dbPath,
      `SELECT cast(data as text) FROM blobs WHERE cast(data as text) LIKE '%"role":%'`,
    ]);
    return parseCursorDialogBlobRows(stdout);
  } catch {
    return parseCursorDialogBlobRows(readFileSync(dbPath, "utf8"));
  }
}

function parseCursorDialogBlobRows(raw: string): DialogLine[] {
  const lines: DialogLine[] = [];

  for (const row of raw.split("\n")) {
    const trimmed = row.trim();
    if (!trimmed.startsWith("{")) {
      continue;
    }

    try {
      const parsed = JSON.parse(trimmed) as { role?: string; content?: string };
      const role = parsed.role;
      const content = typeof parsed.content === "string" ? sanitizeCursorMessageContent(parsed.content) : "";
      if (!content) {
        continue;
      }

      if (role === "user") {
        lines.push({ role: "user", content });
      } else if (role === "assistant") {
        lines.push({ role: "assistant", content });
      } else if (role === "plan") {
        lines.push({ role: "plan", content });
      }
    } catch {
      // 跳过无法解析的 blob
    }
  }

  return lines;
}

/** 去掉 Cursor Agent 注入的上下文块，保留用户可见对话 */
export function sanitizeCursorMessageContent(content: string): string {
  let text = content.trim();
  if (!text) {
    return "";
  }

  text = text.replace(/<user_info>[\s\S]*?<\/user_info>\s*/g, "");
  text = text.replace(/<git_status>[\s\S]*?<\/git_status>\s*/g, "");
  text = text.replace(/<agent_transcripts>[\s\S]*?<\/agent_transcripts>\s*/g, "");
  text = text.replace(/<agent_skills>[\s\S]*?<\/agent_skills>\s*/g, "");
  text = text.replace(/<mcp_file_system>[\s\S]*?<\/mcp_file_system>\s*/g, "");
  text = text.replace(/<user_query>\s*/g, "");
  text = text.replace(/<\/user_query>\s*/g, "");

  return text.trim();
}
