export type DialogRole = "user" | "assistant" | "system" | "plan" | "other";

export type AgentDialogMessage = {
  role: "user" | "assistant" | "system";
  content: string;
};

export interface DialogLine {
  ts?: string;
  role: DialogRole;
  content: string;
}

export interface AgentSessionMeta {
  provider: "codex" | "cursor";
  externalSessionId: string;
  workspace: string;
  taskId: string;
  runId: string;
  startedAt: string;
  finalizedAt?: string;
}
