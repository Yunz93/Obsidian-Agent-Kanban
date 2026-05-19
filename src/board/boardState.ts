import { DEFAULT_COLUMNS, AgentKanbanColumn, AgentTask, BoardState } from "./types";
import { AgentProvider } from "../settings/settings";

export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function createDefaultBoardState(title: string, sourcePath: string): BoardState {
  const columns: AgentKanbanColumn[] = DEFAULT_COLUMNS.map((columnTitle) => ({
    id: createColumnId(columnTitle),
    title: columnTitle,
    taskIds: [],
  }));

  return {
    board: {
      id: createId("board"),
      title,
      sourcePath,
      columns,
    },
    tasks: {},
  };
}

export function createColumnId(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, "-");
}

export function createTask(input: {
  title: string;
  description: string;
  acceptanceCriteria?: string;
  columnId: string;
  agent?: AgentProvider;
  workspace?: string;
  templateId?: string;
}): AgentTask {
  const timestamp = nowIso();

  return {
    id: createId("task"),
    title: input.title.trim() || "未命名任务",
    description: input.description.trim(),
    acceptanceCriteria: input.acceptanceCriteria?.trim() || undefined,
    columnId: input.columnId,
    agent: input.agent,
    workspace: input.workspace?.trim() || undefined,
    templateId: input.templateId,
    runStatus: "idle",
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function cloneBoardState(state: BoardState): BoardState {
  return {
    board: {
      ...state.board,
      columns: state.board.columns.map((column) => ({
        ...column,
        taskIds: [...column.taskIds],
      })),
    },
    tasks: Object.fromEntries(Object.entries(state.tasks).map(([id, task]) => [id, { ...task }])),
  };
}

export function findColumnByTitle(state: BoardState, title: string): AgentKanbanColumn | undefined {
  return state.board.columns.find((column) => column.title === title);
}

export function moveTaskToColumn(state: BoardState, taskId: string, targetColumnId: string): BoardState {
  const next = cloneBoardState(state);
  const task = next.tasks[taskId];

  if (!task) {
    return next;
  }

  for (const column of next.board.columns) {
    column.taskIds = column.taskIds.filter((id) => id !== taskId);
  }

  const targetColumn = next.board.columns.find((column) => column.id === targetColumnId);
  if (targetColumn) {
    targetColumn.taskIds.push(taskId);
    task.columnId = targetColumn.id;
    task.updatedAt = nowIso();
  }

  return next;
}

export function deleteTask(state: BoardState, taskId: string): BoardState {
  const next = cloneBoardState(state);
  if (!next.tasks[taskId]) {
    return next;
  }

  delete next.tasks[taskId];
  for (const column of next.board.columns) {
    column.taskIds = column.taskIds.filter((id) => id !== taskId);
  }

  return next;
}

export function upsertTask(state: BoardState, task: AgentTask): BoardState {
  const next = cloneBoardState(state);
  const currentTask = next.tasks[task.id];

  if (currentTask) {
    const currentColumn = next.board.columns.find((column) => column.taskIds.includes(task.id));
    if (currentColumn && currentColumn.id !== task.columnId) {
      currentColumn.taskIds = currentColumn.taskIds.filter((id) => id !== task.id);
    }
  }

  const targetColumn = next.board.columns.find((column) => column.id === task.columnId);
  if (targetColumn && !targetColumn.taskIds.includes(task.id)) {
    targetColumn.taskIds.push(task.id);
  }

  next.tasks[task.id] = {
    ...task,
    updatedAt: nowIso(),
  };

  return next;
}
