export type SandboxMode = "read-only" | "workspace-write";

export type SameWorkspacePolicy = "queue" | "block";

export type AgentProvider = "codex" | "cursor";

export const WORKSPACE_HISTORY_LIMIT = 10;

export interface AgentKanbanSettings {
  agentProvider: AgentProvider;
  codexPath: string;
  cursorPath: string;
  codexLaunchMode: "gui";
  defaultSandbox: SandboxMode;
  defaultWorkspacePolicy: "vault" | "task" | "manual";
  runLogDir: string;
  maxConcurrentRuns: number;
  sameWorkspacePolicy: SameWorkspacePolicy;
  autoMoveToReview: boolean;
  /** 工作目录输入历史，最近使用的在前 */
  workspaceHistory: string[];
}

export const DEFAULT_SETTINGS: AgentKanbanSettings = {
  agentProvider: "codex",
  codexPath: "codex",
  cursorPath: "cursor-agent",
  codexLaunchMode: "gui",
  defaultSandbox: "workspace-write",
  defaultWorkspacePolicy: "manual",
  runLogDir: ".agent-kanban/runs",
  maxConcurrentRuns: 2,
  sameWorkspacePolicy: "queue",
  autoMoveToReview: true,
  workspaceHistory: [],
};

/** 将工作目录写入历史：去重，保留最近 N 条 */
export function rememberWorkspaceHistory(settings: AgentKanbanSettings, workspace: string): AgentKanbanSettings {
  const trimmed = workspace.trim();
  if (!trimmed) {
    return settings;
  }

  const previous = settings.workspaceHistory ?? [];
  const workspaceHistory = [trimmed, ...previous.filter((item) => item !== trimmed)].slice(
    0,
    WORKSPACE_HISTORY_LIMIT,
  );

  return { ...settings, workspaceHistory };
}

/** 设置页与任务表单共用的 Agent 提供方展示名 */
export function getAgentProviderLabel(
  settings: AgentKanbanSettings,
  provider: AgentProvider = settings.agentProvider,
): string {
  if (provider === "cursor") {
    return "Cursor CLI";
  }

  if (settings.codexLaunchMode === "gui") {
    return "Codex GUI app-server";
  }

  return "Codex";
}

/** 当前设置下新建/保存任务应绑定的 agent */
export function getConfiguredAgent(settings: AgentKanbanSettings): AgentProvider {
  return settings.agentProvider;
}
