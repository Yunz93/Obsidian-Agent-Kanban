import { AgentTask, DEFAULT_COLUMNS, RunStatus } from "./types";

export type TaskActionId =
  | "edit"
  | "execute"
  | "delete"
  | "retry"
  | "toggleDetail"
  | "viewDiff"
  | "commit"
  | "review"
  | "toggleHistory"
  | "archive";

export interface TaskActionDef {
  id: TaskActionId;
  label: string;
  primary?: boolean;
  danger?: boolean;
}

const RETRY_STATUSES: RunStatus[] = ["failed", "unknown", "cancelled"];
const ACTIVE_STATUSES: RunStatus[] = ["running", "queued"];

export function getTaskActions(columnTitle: string, task: AgentTask): TaskActionDef[] {
  switch (columnTitle) {
    case "待办":
      return [
        { id: "edit", label: "编辑" },
        { id: "execute", label: "执行", primary: true },
        { id: "delete", label: "删除", danger: true },
      ];
    case "开发中":
      return getDevelopingActions(task);
    case "待 review":
      return [
        { id: "toggleDetail", label: "任务详情" },
        { id: "viewDiff", label: "查看 Diff" },
        { id: "commit", label: "Commit", primary: true },
        { id: "review", label: "Review" },
      ];
    case "已完成":
      return [
        { id: "toggleHistory", label: "运行历史" },
        { id: "archive", label: "归档", primary: true },
      ];
    case "已归档":
      return [
        { id: "toggleDetail", label: "任务详情" },
        { id: "toggleHistory", label: "运行历史", primary: true },
      ];
    default:
      return [{ id: "edit", label: "编辑" }];
  }
}

function getDevelopingActions(task: AgentTask): TaskActionDef[] {
  if (ACTIVE_STATUSES.includes(task.runStatus)) {
    return [{ id: "toggleDetail", label: "任务详情", primary: true }];
  }

  if (RETRY_STATUSES.includes(task.runStatus) || task.reviewStatus === "rejected") {
    return [
      { id: "retry", label: "重新执行", primary: true },
      { id: "toggleDetail", label: "任务详情" },
      { id: "delete", label: "删除", danger: true },
    ];
  }

  return [
    { id: "retry", label: "重新执行", primary: true },
    { id: "edit", label: "编辑" },
    { id: "delete", label: "删除", danger: true },
  ];
}

export function isDefaultColumn(title: string): title is (typeof DEFAULT_COLUMNS)[number] {
  return (DEFAULT_COLUMNS as readonly string[]).includes(title);
}
