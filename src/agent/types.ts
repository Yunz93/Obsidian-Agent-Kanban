import { AgentRun, AgentTask } from "../board/types";
import { AgentProvider, ExecutionMode, SandboxMode } from "../settings/settings";

export type { ExecutionMode };

export interface AgentHandoffRef {
  provider: AgentProvider;
  kind: "codex_thread" | "cursor_chat" | "cursor_terminal";
  id: string;
  label?: string;
  openCommand?: string;
}

export interface AgentRunHooks {
  onAgentMessage?: (delta: string) => void;
  onEvent?: (event: unknown) => void;
  onLogPathReady?: (logPath: string) => void;
}

export interface AgentRunRequest {
  task: AgentTask;
  runId: string;
  prompt: string;
  workspaceKey: string;
  sandbox: SandboxMode;
  executionMode?: ExecutionMode;
  cursorHandoffUsePlan?: boolean;
  hooks?: AgentRunHooks;
}

export interface AgentRunResult {
  run: AgentRun;
  summary: string;
  handedOff?: AgentHandoffRef;
}

export interface AgentAdapter {
  validateConfig(): Promise<void>;
  startRun(request: AgentRunRequest): Promise<AgentRunResult>;
}
