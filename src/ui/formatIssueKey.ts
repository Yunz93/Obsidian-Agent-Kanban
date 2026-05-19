import { RunStatus } from "../board/types";

/** 从看板标题生成 Jira 式项目前缀（最多 4 位） */
export function formatIssueKey(boardTitle: string, taskId: string): string {
  const prefix =
    boardTitle
      .split(/\s+/)
      .map((word) => word.replace(/[^a-zA-Z0-9\u4e00-\u9fff]/g, ""))
      .filter(Boolean)
      .map((word) => word[0])
      .join("")
      .slice(0, 4)
      .toUpperCase() || "AK";

  const suffix = (taskId.split("_").pop() ?? taskId).slice(0, 6).toUpperCase();
  return `${prefix}-${suffix}`;
}

const RUN_STATUS_LABELS: Record<RunStatus, string> = {
  idle: "空闲",
  queued: "排队中",
  running: "运行中",
  in_session: "Session 进行中",
  succeeded: "成功",
  failed: "失败",
  cancelled: "已取消",
  unknown: "未知",
};

/** runStatus 对应的 lozenge 语义色类名 */
export function getRunStatusLozengeClass(status: RunStatus): string {
  switch (status) {
    case "running":
    case "queued":
    case "in_session":
      return "agent-kanban-lozenge--in-progress";
    case "succeeded":
      return "agent-kanban-lozenge--success";
    case "failed":
      return "agent-kanban-lozenge--danger";
    case "cancelled":
      return "agent-kanban-lozenge--neutral";
    default:
      return "agent-kanban-lozenge--neutral";
  }
}

export function getRunStatusLabel(status: RunStatus): string {
  return RUN_STATUS_LABELS[status];
}
