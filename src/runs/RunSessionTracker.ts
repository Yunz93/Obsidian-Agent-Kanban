import { RunStatus } from "../board/types";

export interface RunLiveSession {
  taskId: string;
  runId: string;
  status: RunStatus;
  output: string;
  logPath?: string;
  error?: string;
}

/** 跟踪进行中的 run 输出，供卡片流式刷新 */
export class RunSessionTracker {
  private sessions = new Map<string, RunLiveSession>();
  private listeners = new Map<string, Set<() => void>>();

  begin(taskId: string, runId: string, logPath?: string): void {
    this.sessions.set(taskId, {
      taskId,
      runId,
      status: "running",
      output: "",
      logPath,
    });
    this.notify(taskId);
  }

  setLogPath(taskId: string, logPath: string): void {
    const session = this.sessions.get(taskId);
    if (!session) {
      return;
    }

    session.logPath = logPath;
    this.notify(taskId);
  }

  appendOutput(taskId: string, delta: string): void {
    const session = this.sessions.get(taskId);
    if (!session || !delta) {
      return;
    }

    session.output += delta;
    this.notify(taskId);
  }

  finish(taskId: string, patch: Partial<Pick<RunLiveSession, "status" | "output" | "error">>): void {
    const session = this.sessions.get(taskId);
    if (!session) {
      return;
    }

    if (patch.output !== undefined) {
      session.output = patch.output;
    }
    if (patch.status !== undefined) {
      session.status = patch.status;
    }
    if (patch.error !== undefined) {
      session.error = patch.error;
    }

    this.notify(taskId);
  }

  clear(taskId: string): void {
    this.sessions.delete(taskId);
    this.notify(taskId);
  }

  get(taskId: string): RunLiveSession | undefined {
    return this.sessions.get(taskId);
  }

  getActiveTaskIds(): string[] {
    return [...this.sessions.keys()];
  }

  subscribe(taskId: string, listener: () => void): () => void {
    const bucket = this.listeners.get(taskId) ?? new Set();
    bucket.add(listener);
    this.listeners.set(taskId, bucket);

    return () => {
      bucket.delete(listener);
      if (bucket.size === 0) {
        this.listeners.delete(taskId);
      }
    };
  }

  private notify(taskId: string): void {
    const bucket = this.listeners.get(taskId);
    if (!bucket) {
      return;
    }

    for (const listener of bucket) {
      listener();
    }
  }
}
