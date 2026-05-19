export type SandboxMode = "read-only" | "workspace-write";

export type SameWorkspacePolicy = "queue" | "block";

export interface AgentKanbanSettings {
  codexPath: string;
  codexLaunchMode: "gui";
  defaultSandbox: SandboxMode;
  defaultWorkspacePolicy: "vault" | "task" | "manual";
  runLogDir: string;
  maxConcurrentRuns: number;
  sameWorkspacePolicy: SameWorkspacePolicy;
  autoMoveToReview: boolean;
}

export const DEFAULT_SETTINGS: AgentKanbanSettings = {
  codexPath: "codex",
  codexLaunchMode: "gui",
  defaultSandbox: "workspace-write",
  defaultWorkspacePolicy: "manual",
  runLogDir: ".agent-kanban/runs",
  maxConcurrentRuns: 2,
  sameWorkspacePolicy: "queue",
  autoMoveToReview: true,
};

/** 设置页与任务表单共用的 Agent 提供方展示名 */
export function getAgentProviderLabel(settings: AgentKanbanSettings): string {
  if (settings.codexLaunchMode === "gui") {
    return "Codex GUI app-server";
  }

  return "Codex";
}

/** 当前设置下新建/保存任务应绑定的 agent */
export function getConfiguredAgent(_settings: AgentKanbanSettings): "codex" | undefined {
  return "codex";
}
