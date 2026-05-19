import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

/** macOS：在 Terminal 中执行 handoff 脚本（避免 osascript 嵌入多行命令） */
export async function openAgentTerminalScript(scriptPath: string): Promise<void> {
  if (process.platform !== "darwin") {
    throw new Error("当前仅支持在 macOS 上通过系统终端打开 Agent 会话。");
  }

  const command = `/bin/bash ${shellQuote(scriptPath)}`;
  const escaped = escapeAppleScriptDoubleQuoted(command);
  const script = [
    'tell application "Terminal"',
    "activate",
    `do script "${escaped}"`,
    "end tell",
  ].join("\n");

  await execFileAsync("osascript", ["-e", script]);
}

/** macOS：打开 Codex Desktop 应用 */
export async function openCodexDesktop(): Promise<void> {
  if (process.platform !== "darwin") {
    throw new Error("当前仅支持在 macOS 上打开 Codex Desktop。");
  }

  await execFileAsync("open", ["-a", "Codex"]);
}

function shellQuote(value: string): string {
  if (/^[A-Za-z0-9_./:@%+=,-]+$/.test(value)) {
    return value;
  }

  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function escapeAppleScriptDoubleQuoted(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}
