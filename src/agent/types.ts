import { AgentRun, AgentTask } from "../board/types";
import { SandboxMode } from "../settings/settings";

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
  hooks?: AgentRunHooks;
}

export interface AgentRunResult {
  run: AgentRun;
  summary: string;
}

export interface AgentAdapter {
  validateConfig(): Promise<void>;
  startRun(request: AgentRunRequest): Promise<AgentRunResult>;
}
