import { createColumnId, createDefaultBoardState, createId, nowIso } from "../board/boardState";
import { AgentKanbanColumn, AgentTask, BoardState, DEFAULT_COLUMNS, RunStatus } from "../board/types";
import { AgentProvider } from "../settings/settings";

export function parseBoard(markdown: string, sourcePath: string): BoardState {
  const lines = markdown.split(/\r?\n/);
  const title = readTitle(lines) || "Agent Kanban";
  const columns: AgentKanbanColumn[] = [];
  const tasks: Record<string, AgentTask> = {};
  let currentColumn: AgentKanbanColumn | undefined;
  let currentTask: AgentTask | undefined;

  for (const line of lines) {
    const heading = line.match(/^##\s+(.+?)\s*$/);
    if (heading) {
      currentColumn = {
        id: createColumnId(heading[1]),
        title: heading[1],
        taskIds: [],
      };
      columns.push(currentColumn);
      currentTask = undefined;
      continue;
    }

    const taskMatch = line.match(/^-\s+\[[ xX-]\]\s+(.+?)\s*$/);
    if (taskMatch && currentColumn) {
      currentTask = createParsedTask(taskMatch[1], currentColumn.id);
      tasks[currentTask.id] = currentTask;
      currentColumn.taskIds.push(currentTask.id);
      continue;
    }

    const metaMatch = line.match(/^\s{2,}-\s+([a-zA-Z0-9_]+):\s*(.*)$/);
    if (metaMatch && currentTask) {
      applyMeta(currentTask, metaMatch[1], unescapeLine(metaMatch[2]));
      tasks[currentTask.id] = currentTask;
    }
  }

  const normalizedColumns = ensureDefaultColumns(columns);
  const normalizedTasks = normalizeTaskIds(normalizedColumns, tasks);

  return {
    board: {
      id: createId("board"),
      title,
      sourcePath,
      columns: normalizedColumns,
    },
    tasks: normalizedTasks,
  };
}

export function parseOrCreateBoard(markdown: string, sourcePath: string): BoardState {
  if (!markdown.trim()) {
    return createDefaultBoardState("Agent Kanban", sourcePath);
  }

  return parseBoard(markdown, sourcePath);
}

function readTitle(lines: string[]): string | undefined {
  const titleLine = lines.find((line) => line.startsWith("# "));
  return titleLine?.replace(/^#\s+/, "").trim();
}

function createParsedTask(title: string, columnId: string): AgentTask {
  const timestamp = nowIso();
  return {
    id: createId("task"),
    title: unescapeLine(title),
    description: "",
    columnId,
    runStatus: "idle",
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function applyMeta(task: AgentTask, rawKey: string, value: string): void {
  const key = camelCase(rawKey);

  if (key === "id" && value) {
    task.id = value;
    return;
  }

  if (key === "description") {
    task.description = value;
    return;
  }

  if (key === "acceptanceCriteria") {
    task.acceptanceCriteria = value;
    return;
  }

  if (key === "agent" && isAgentProvider(value)) {
    task.agent = value;
    return;
  }

  if (key === "runStatus") {
    task.runStatus = normalizeRunStatus(value);
    return;
  }

  if (key === "reviewStatus" && ["pending", "approved", "rejected"].includes(value)) {
    task.reviewStatus = value as AgentTask["reviewStatus"];
    return;
  }

  const stringMetaKeys: Array<keyof AgentTask> = [
    "workspace",
    "templateId",
    "lastRunId",
    "codexThreadId",
    "codexTurnId",
    "cursorChatId",
    "agentHandoffCommand",
    "lastRunSummary",
    "lastRunLogPath",
    "lastError",
    "rejectionReason",
    "createdAt",
    "updatedAt",
  ];

  if (stringMetaKeys.includes(key as keyof AgentTask)) {
    (task as unknown as Record<string, string | undefined>)[key] = value || undefined;
  }
}

function isAgentProvider(value: string): value is AgentProvider {
  return value === "codex" || value === "cursor";
}

function normalizeRunStatus(value: string): RunStatus {
  const allowed: RunStatus[] = [
    "idle",
    "queued",
    "running",
    "in_session",
    "succeeded",
    "failed",
    "cancelled",
    "unknown",
  ];
  if (value === "handed_off") {
    return "in_session";
  }

  return allowed.includes(value as RunStatus) ? (value as RunStatus) : "idle";
}

function ensureDefaultColumns(columns: AgentKanbanColumn[]): AgentKanbanColumn[] {
  const next = [...columns];

  for (const title of DEFAULT_COLUMNS) {
    if (!next.some((column) => column.title === title)) {
      next.push({
        id: createColumnId(title),
        title,
        taskIds: [],
      });
    }
  }

  return next;
}

function normalizeTaskIds(columns: AgentKanbanColumn[], tasks: Record<string, AgentTask>): Record<string, AgentTask> {
  const normalizedTasks: Record<string, AgentTask> = {};

  for (const column of columns) {
    column.taskIds = column.taskIds.map((taskId) => {
      const task = tasks[taskId];
      if (task) {
        task.columnId = column.id;
        normalizedTasks[task.id] = task;
        return task.id;
      }
      return taskId;
    }).filter((taskId) => Boolean(normalizedTasks[taskId]));
  }

  return normalizedTasks;
}

function unescapeLine(value: string): string {
  return value.replace(/\\n/g, "\n").trim();
}

function camelCase(value: string): string {
  return value.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
}
