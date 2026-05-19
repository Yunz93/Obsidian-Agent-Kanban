import { accessSync, constants, existsSync } from "fs";
import { execFile } from "child_process";
import { homedir } from "os";
import { join } from "path";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

/** 常见编辑器 CLI 路径；Obsidian GUI 下 PATH 常不含 code */
export const EDITOR_CLI_CANDIDATES = [
  "/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code",
  "/opt/homebrew/bin/code",
  "/usr/local/bin/code",
  "/Applications/Cursor.app/Contents/Resources/app/bin/cursor",
] as const;

const PATH_SEARCH_COMMANDS = ["code", "cursor"];

/** 在 VS Code / Cursor 中打开路径（工作区与 diff 文件） */
export async function openPathsInVsCode(paths: string[]): Promise<void> {
  const command = await resolveEditorCliCommand();
  await execFileAsync(command, ["-n", ...paths]);
}

export async function resolveEditorCliCommand(): Promise<string> {
  for (const candidate of EDITOR_CLI_CANDIDATES) {
    if (isExecutable(candidate)) {
      return candidate;
    }
  }

  const fromPath = await findExecutableInPath(PATH_SEARCH_COMMANDS);
  if (fromPath) {
    return fromPath;
  }

  throw new Error(
    "未找到 VS Code / Cursor 命令行工具。请在 VS Code 中执行「Shell Command: Install 'code' command in PATH」，或确认已安装 Cursor / Visual Studio Code。",
  );
}

async function findExecutableInPath(commands: string[]): Promise<string | undefined> {
  const extraDirs = [
    join(homedir(), ".local/bin"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    "/Applications/Visual Studio Code.app/Contents/Resources/app/bin",
    "/Applications/Cursor.app/Contents/Resources/app/bin",
  ];

  for (const command of commands) {
    try {
      const { stdout } = await execFileAsync("which", [command], {
        env: {
          ...process.env,
          PATH: [...extraDirs, process.env.PATH ?? ""].filter(Boolean).join(":"),
        },
      });
      const resolved = stdout.trim().split("\n")[0];
      if (resolved && isExecutable(resolved)) {
        return resolved;
      }
    } catch {
      continue;
    }
  }

  return undefined;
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
