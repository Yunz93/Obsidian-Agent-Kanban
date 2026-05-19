import { AgentProvider } from "../settings/settings";

export const DEFAULT_COLUMNS = ["待办", "开发中", "待 review", "已完成", "已归档"] as const;

export type DefaultColumnTitle = (typeof DEFAULT_COLUMNS)[number];

export type RunStatus =
  | "idle"
  | "queued"
  | "running"
  | "in_session"
  | "succeeded"
  | "failed"
  | "cancelled"
  | "unknown";

export type ReviewStatus = "pending" | "approved" | "rejected";

export interface AgentKanbanBoard {
  id: string;
  title: string;
  sourcePath: string;
  columns: AgentKanbanColumn[];
}

export interface AgentKanbanColumn {
  id: string;
  title: string;
  taskIds: string[];
}

export interface AgentTask {
  id: string;
  title: string;
  description: string;
  /** 验收项，写入 prompt */
  acceptanceCriteria?: string;
  columnId: string;
  agent?: AgentProvider;
  workspace?: string;
  templateId?: string;
  runStatus: RunStatus;
  reviewStatus?: ReviewStatus;
  lastRunId?: string;
  codexThreadId?: string;
  codexTurnId?: string;
  cursorChatId?: string;
  /** 用于重新打开 Agent 会话的命令或说明 */
  agentHandoffCommand?: string;
  lastRunSummary?: string;
  lastRunLogPath?: string;
  lastError?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BoardState {
  board: AgentKanbanBoard;
  tasks: Record<string, AgentTask>;
}

export interface AgentRun {
  id: string;
  taskId: string;
  agentId: AgentProvider;
  workspaceKey: string;
  startedAt: string;
  endedAt?: string;
  status: RunStatus;
  summary?: string;
  logPath?: string;
  threadId?: string;
  turnId?: string;
  error?: string;
}
