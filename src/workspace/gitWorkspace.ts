import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export async function isGitRepository(workspace: string): Promise<boolean> {
  try {
    await execFileAsync("git", ["-C", workspace, "rev-parse", "--is-inside-work-tree"]);
    return true;
  } catch {
    return false;
  }
}

export async function hasUncommittedChanges(workspace: string): Promise<boolean> {
  const { stdout } = await execFileAsync("git", ["-C", workspace, "status", "--porcelain"]);
  return stdout.trim().length > 0;
}

export async function getGitDiff(workspace: string): Promise<string> {
  const { stdout } = await execFileAsync("git", ["-C", workspace, "diff", "HEAD"]);
  return stdout;
}

export async function commitAllChanges(workspace: string, message: string): Promise<string> {
  await execFileAsync("git", ["-C", workspace, "add", "-A"]);
  const { stdout } = await execFileAsync("git", ["-C", workspace, "commit", "-m", message]);
  return stdout.trim();
}
