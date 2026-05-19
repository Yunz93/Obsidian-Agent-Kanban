import { AgentRun, RunStatus } from "../board/types";

export const TASK_RUN_INDEX_VERSION = 1 as const;

export interface TaskRunIndexEntry {
  runId: string;
  startedAt: string;
  endedAt?: string;
  status: RunStatus;
  summary?: string;
  logPath: string;
  threadId?: string;
  turnId?: string;
  error?: string;
}

export interface TaskRunIndex {
  version: typeof TASK_RUN_INDEX_VERSION;
  taskId: string;
  runs: TaskRunIndexEntry[];
}

export function createEmptyTaskRunIndex(taskId: string): TaskRunIndex {
  return {
    version: TASK_RUN_INDEX_VERSION,
    taskId,
    runs: [],
  };
}

export function runToIndexEntry(run: AgentRun, logPath: string): TaskRunIndexEntry {
  return {
    runId: run.id,
    startedAt: run.startedAt,
    endedAt: run.endedAt,
    status: run.status,
    summary: run.summary,
    logPath,
    threadId: run.threadId,
    turnId: run.turnId,
    error: run.error,
  };
}

export function appendRunToIndex(index: TaskRunIndex, entry: TaskRunIndexEntry): TaskRunIndex {
  const runs = index.runs.filter((run) => run.runId !== entry.runId);
  runs.push(entry);
  return {
    ...index,
    runs: sortRunsNewestFirst(runs),
  };
}

export function mergeTaskRunIndexes(taskId: string, ...indexes: TaskRunIndex[]): TaskRunIndex {
  const runsById = new Map<string, TaskRunIndexEntry>();

  for (const index of indexes) {
    for (const run of index.runs) {
      runsById.set(run.runId, run);
    }
  }

  return {
    version: TASK_RUN_INDEX_VERSION,
    taskId,
    runs: sortRunsNewestFirst([...runsById.values()]),
  };
}

export function sortRunsNewestFirst(runs: TaskRunIndexEntry[]): TaskRunIndexEntry[] {
  return [...runs].sort((left, right) => {
    const leftTime = Date.parse(left.startedAt);
    const rightTime = Date.parse(right.startedAt);
    if (Number.isNaN(leftTime) || Number.isNaN(rightTime)) {
      return right.runId.localeCompare(left.runId);
    }
    return rightTime - leftTime;
  });
}

export function parseTaskRunIndex(raw: string, taskId: string): TaskRunIndex | null {
  try {
    const parsed = JSON.parse(raw) as Partial<TaskRunIndex>;
    if (!parsed || !Array.isArray(parsed.runs)) {
      return null;
    }

    return mergeTaskRunIndexes(taskId, {
      version: TASK_RUN_INDEX_VERSION,
      taskId,
      runs: parsed.runs.filter(isTaskRunIndexEntry),
    });
  } catch {
    return null;
  }
}

function isTaskRunIndexEntry(value: unknown): value is TaskRunIndexEntry {
  if (!value || typeof value !== "object") {
    return false;
  }

  const entry = value as TaskRunIndexEntry;
  return typeof entry.runId === "string" && typeof entry.startedAt === "string" && typeof entry.logPath === "string";
}
