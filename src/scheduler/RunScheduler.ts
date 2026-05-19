import { AgentTask, RunStatus } from "../board/types";
import { AgentKanbanSettings } from "../settings/settings";
import { WorkspaceLockManager } from "./WorkspaceLockManager";

export interface ScheduledRun {
  task: AgentTask;
  runId: string;
  workspaceKey: string;
  execute: () => Promise<void>;
  onStatus: (status: RunStatus) => void;
}

export interface ScheduleResult {
  status: "started" | "queued" | "blocked";
  reason?: string;
}

export class RunScheduler {
  private runningCount = 0;
  private queue: ScheduledRun[] = [];
  private queuedTaskIds = new Set<string>();

  constructor(
    private settings: AgentKanbanSettings,
    private lockManager: WorkspaceLockManager,
  ) {}

  updateSettings(settings: AgentKanbanSettings): void {
    this.settings = settings;
    this.flushQueue();
  }

  schedule(run: ScheduledRun): ScheduleResult {
    const taskLock = this.lockManager.find("task", run.task.id);
    if (taskLock || this.queuedTaskIds.has(run.task.id)) {
      return {
        status: "blocked",
        reason: "该任务已经在运行中或队列中。",
      };
    }

    const workspaceLock = this.lockManager.find("workspace", run.workspaceKey);
    if (workspaceLock) {
      if (this.settings.sameWorkspacePolicy === "block") {
        return {
          status: "blocked",
          reason: "同一个工作区已有 Codex 任务运行。",
        };
      }

      this.enqueue(run);
      run.onStatus("queued");
      return {
        status: "queued",
        reason: "同一个工作区已有任务运行，已加入队列。",
      };
    }

    if (this.runningCount >= this.settings.maxConcurrentRuns) {
      this.enqueue(run);
      run.onStatus("queued");
      return {
        status: "queued",
        reason: "已达到最大并行任务数，已加入队列。",
      };
    }

    this.start(run);
    return { status: "started" };
  }

  private start(run: ScheduledRun): void {
    const taskLock = this.lockManager.acquire("task", run.task.id, run.runId, run.task.id);
    const workspaceLock = this.lockManager.acquire("workspace", run.workspaceKey, run.runId, run.task.id);

    if (!taskLock || !workspaceLock) {
      this.lockManager.release("task", run.task.id);
      this.lockManager.release("workspace", run.workspaceKey);
      this.enqueue(run);
      run.onStatus("queued");
      return;
    }

    this.runningCount += 1;
    run.onStatus("running");

    void run
      .execute()
      .catch(() => {
        run.onStatus("failed");
      })
      .finally(() => {
        this.runningCount = Math.max(0, this.runningCount - 1);
        this.lockManager.release("task", run.task.id);
        this.lockManager.release("workspace", run.workspaceKey);
        this.flushQueue();
      });
  }

  private flushQueue(): void {
    for (let index = 0; index < this.queue.length; index += 1) {
      if (this.runningCount >= this.settings.maxConcurrentRuns) {
        return;
      }

      const run = this.queue[index];
      if (this.lockManager.find("workspace", run.workspaceKey)) {
        continue;
      }

      this.queue.splice(index, 1);
      this.queuedTaskIds.delete(run.task.id);
      this.start(run);
      index -= 1;
    }
  }

  private enqueue(run: ScheduledRun): void {
    this.queue.push(run);
    this.queuedTaskIds.add(run.task.id);
  }
}
