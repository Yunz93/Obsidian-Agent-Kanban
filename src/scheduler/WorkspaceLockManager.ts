import { execFileSync } from "child_process";
import { existsSync, realpathSync } from "fs";
import { createId, nowIso } from "../board/boardState";
import { expandWorkspacePath } from "../board/workspacePath";

export type LockScope = "task" | "workspace" | "board";

export interface RunLock {
  id: string;
  scope: LockScope;
  key: string;
  runId: string;
  taskId: string;
  acquiredAt: string;
}

export class WorkspaceLockManager {
  private locks = new Map<string, RunLock>();

  acquire(scope: LockScope, key: string, runId: string, taskId: string): RunLock | undefined {
    const lockKey = this.createLockKey(scope, key);
    if (this.locks.has(lockKey)) {
      return undefined;
    }

    const lock: RunLock = {
      id: createId("lock"),
      scope,
      key,
      runId,
      taskId,
      acquiredAt: nowIso(),
    };

    this.locks.set(lockKey, lock);
    return lock;
  }

  release(scope: LockScope, key: string): void {
    this.locks.delete(this.createLockKey(scope, key));
  }

  find(scope: LockScope, key: string): RunLock | undefined {
    return this.locks.get(this.createLockKey(scope, key));
  }

  getActiveTaskIds(): string[] {
    const taskIds = new Set<string>();
    for (const lock of this.locks.values()) {
      if (lock.scope === "task") {
        taskIds.add(lock.taskId);
      }
    }
    return [...taskIds];
  }

  async normalizeWorkspaceKey(workspace: string): Promise<string> {
    const absolutePath = expandWorkspacePath(workspace);
    const realPath = existsSync(absolutePath) ? realpathSync(absolutePath) : absolutePath;

    try {
      const gitRoot = execFileSync("git", ["-C", realPath, "rev-parse", "--show-toplevel"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();

      return existsSync(gitRoot) ? realpathSync(gitRoot) : gitRoot;
    } catch {
      return realPath;
    }
  }

  private createLockKey(scope: LockScope, key: string): string {
    return `${scope}:${key}`;
  }
}
