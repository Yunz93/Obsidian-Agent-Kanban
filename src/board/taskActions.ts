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
  | "toggleHistory";

export interface TaskActionDef {
  id: TaskActionId;
  label: string;
  primary?: boolean;
  danger?: boolean;
}

const RETRY_STATUSES: RunStatus[] = ["failed", "unknown", "cancelled"];
const ACTIVE_STATUSES: RunStatus[] = ["running", "queued"];

export function getTaskActions(
  columnTitle: string,
  task: AgentTask,
  options: { detailExpanded: boolean; historyExpanded: boolean },
): TaskActionDef[] {
  switch (columnTitle) {
    case "待办":
      return [
        { id: "edit", label: "编辑" },
        { id: "execute", label: "执行", primary: true },
        { id: "delete", label: "删除", danger: true },
      ];
    case "开发中":
      return getDevelopingActions(task, options.detailExpanded);
    case "待 review":
      return [
        { id: "viewDiff", label: "查看 Diff" },
        { id: "commit", label: "Commit", primary: true },
        { id: "review", label: "Review" },
      ];
    case "已完成":
      return [
        {
          id: "toggleHistory",
          label: options.historyExpanded ? "收起历史" : "展开历史",
        },
      ];
    default:
      return [{ id: "edit", label: "编辑" }];
  }
}

function getDevelopingActions(task: AgentTask, detailExpanded: boolean): TaskActionDef[] {
  if (ACTIVE_STATUSES.includes(task.runStatus)) {
    return [
      {
        id: "toggleDetail",
        label: detailExpanded ? "收起详情" : "展开详情",
        primary: true,
      },
    ];
  }

  if (RETRY_STATUSES.includes(task.runStatus) || task.reviewStatus === "rejected") {
    return [
      { id: "retry", label: "重新执行", primary: true },
      {
        id: "toggleDetail",
        label: detailExpanded ? "收起详情" : "展开详情",
      },
      { id: "delete", label: "删除", danger: true },
    ];
  }

  return [
    { id: "retry", label: "重新执行", primary: true },
    { id: "edit", label: "编辑" },
    { id: "delete", label: "删除", danger: true },
  ];
}

export function shouldShowExpandPanel(columnTitle: string, task: AgentTask, expanded: boolean): boolean {
  if (!expanded) {
    return false;
  }

  if (columnTitle === "开发中") {
    return ACTIVE_STATUSES.includes(task.runStatus) || RETRY_STATUSES.includes(task.runStatus) || Boolean(task.lastError);
  }

  if (columnTitle === "已完成") {
    return true;
  }

  return false;
}

export function isDefaultColumn(title: string): title is (typeof DEFAULT_COLUMNS)[number] {
  return (DEFAULT_COLUMNS as readonly string[]).includes(title);
}
