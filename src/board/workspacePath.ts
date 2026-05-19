import { homedir } from "os";
import { resolve } from "path";

/** 将用户输入的工作目录（含 ~）解析为绝对路径 */
export function expandWorkspacePath(workspace: string): string {
  const trimmed = workspace.trim();
  if (trimmed === "~") {
    return homedir();
  }

  if (trimmed.startsWith("~/")) {
    return resolve(homedir(), trimmed.slice(2));
  }

  return resolve(trimmed);
}
