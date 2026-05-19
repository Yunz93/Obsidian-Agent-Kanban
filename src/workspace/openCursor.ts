import { accessSync, constants, existsSync } from "fs";
import { execFile, spawn } from "child_process";
import { homedir } from "os";
import { join } from "path";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

const CURSOR_CLI_CANDIDATES = [
  "/Applications/Cursor.app/Contents/Resources/app/bin/cursor",
  join(homedir(), ".local/bin/cursor"),
  "/opt/homebrew/bin/cursor",
  "/usr/local/bin/cursor",
] as const;

/** 解析 Cursor IDE 的 cursor CLI（不用 VS Code 的 code） */
export async function resolveCursorIdeCli(): Promise<string> {
  for (const candidate of CURSOR_CLI_CANDIDATES) {
    if (isExecutable(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    "未找到 Cursor 命令行工具。请安装 Cursor，或在设置中确认已安装 Shell Command。",
  );
}

/** 在 Cursor IDE 中打开工作区 */
export async function openWorkspaceInCursor(workspacePath: string, options?: { newWindow?: boolean }): Promise<void> {
  const cursorCli = await resolveCursorIdeCli();
  const args = options?.newWindow ? ["-n", workspacePath] : ["-r", workspacePath];
  await execFileAsync(cursorCli, args);
}

/**
 * 在 Cursor 中恢复指定 Agent chat。
 * 先打开工作区，再通过 Cursor 内置 `agent --resume` 附着到与 IDE 共享的 session 存储。
 */
export async function openCursorAgentSession(input: {
  workspacePath: string;
  chatId: string;
}): Promise<void> {
  const cursorCli = await resolveCursorIdeCli();
  await openWorkspaceInCursor(input.workspacePath, { newWindow: false });

  const child = spawn(
    cursorCli,
    ["agent", "--resume", input.chatId, "--workspace", input.workspacePath],
    {
      detached: true,
      stdio: "ignore",
      env: process.env,
    },
  );
  child.unref();
}

function isExecutable(path: string): boolean {
  if (!existsSync(path)) {
    return false;
  }

  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}
