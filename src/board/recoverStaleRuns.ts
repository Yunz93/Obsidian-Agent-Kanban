import { cloneBoardState, nowIso } from "./boardState";
import { BoardState, RunStatus } from "./types";

const STALE_RUN_STATUSES: RunStatus[] = ["running", "queued"];

/** 将会话中断后仍标记为 running/queued 的任务标为 unknown */
export function recoverStaleRunStatuses(state: BoardState): { state: BoardState; changed: boolean } {
  const next = cloneBoardState(state);
  let changed = false;

  for (const task of Object.values(next.tasks)) {
    if (!STALE_RUN_STATUSES.includes(task.runStatus)) {
      continue;
    }

    task.runStatus = "unknown";
    task.updatedAt = nowIso();
    changed = true;
  }

  return { state: next, changed };
}

/** 判断 Markdown 是否可能包含需恢复的运行中状态 */
export function boardMarkdownMayHaveStaleRuns(content: string): boolean {
  return /\brun_status:\s*(running|queued)\b/.test(content);
}
