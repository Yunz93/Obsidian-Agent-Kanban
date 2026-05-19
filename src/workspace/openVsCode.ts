import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

const VS_CODE_COMMANDS = ["code", "/usr/local/bin/code", "/opt/homebrew/bin/code"];

export async function openPathsInVsCode(paths: string[]): Promise<void> {
  const command = await resolveVsCodeCommand();
  await execFileAsync(command, ["-n", ...paths]);
}

async function resolveVsCodeCommand(): Promise<string> {
  for (const command of VS_CODE_COMMANDS) {
    try {
      await execFileAsync("which", [command]);
      return command;
    } catch {
      continue;
    }
  }

  throw new Error("未找到 VS Code 命令行工具（code）。请在 VS Code 中安装 shell command。");
}
