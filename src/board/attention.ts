import { BoardState, AgentTask } from "./types";

/** 需关注类型，与顶栏筛选、卡片徽章共用 */
export type AttentionKind = "review" | "failed" | "queued" | "session" | "unknown";

export interface AttentionChip {
  kind: AttentionKind;
  label: string;
  count: number;
}

const CHIP_LABELS: Record<AttentionKind, string> = {
  review: "待验收",
  failed: "失败",
  queued: "排队",
  session: "会话中",
  unknown: "需确认",
};

const BADGE_LABELS: Record<AttentionKind, string> = {
  review: "需验收",
  failed: "失败",
  queued: "排队",
  session: "会话中",
  unknown: "需确认",
};

const CHIP_ORDER: AttentionKind[] = ["review", "failed", "queued", "session", "unknown"];

export function getAttentionChipLabel(kind: AttentionKind): string {
  return CHIP_LABELS[kind];
}

export function getAttentionBadgeLabel(kind: AttentionKind): string {
  return BADGE_LABELS[kind];
}

/** 判断单张任务是否属于某类需关注 */
export function getTaskAttentionKinds(task: AgentTask, columnTitle: string): AttentionKind[] {
  const kinds: AttentionKind[] = [];

  if (columnTitle === "待 review" && task.reviewStatus !== "approved") {
    kinds.push("review");
  }

  if (task.runStatus === "failed" || task.reviewStatus === "rejected") {
    kinds.push("failed");
  }

  if (task.runStatus === "queued") {
    kinds.push("queued");
  }

  if (task.runStatus === "in_session") {
    kinds.push("session");
  }

  if (task.runStatus === "unknown") {
    kinds.push("unknown");
  }

  return kinds;
}

export function taskMatchesAttentionFilter(
  task: AgentTask,
  columnTitle: string,
  filter: AttentionKind | null,
): boolean {
  if (!filter) {
    return true;
  }

  return getTaskAttentionKinds(task, columnTitle).includes(filter);
}

/** 汇总看板内各需关注类型数量（仅 count > 0） */
export function summarizeAttention(state: BoardState): AttentionChip[] {
  const counts = new Map<AttentionKind, number>();

  for (const column of state.board.columns) {
    for (const taskId of column.taskIds) {
      const task = state.tasks[taskId];
      if (!task) {
        continue;
      }

      for (const kind of getTaskAttentionKinds(task, column.title)) {
        counts.set(kind, (counts.get(kind) ?? 0) + 1);
      }
    }
  }

  return CHIP_ORDER.filter((kind) => (counts.get(kind) ?? 0) > 0).map((kind) => ({
    kind,
    label: CHIP_LABELS[kind],
    count: counts.get(kind) ?? 0,
  }));
}

/** 卡片一行摘要：优先最近运行摘要 */
export function getTaskCardSummaryLine(task: AgentTask, maxLength = 96): string {
  const summary = task.lastRunSummary?.trim();
  if (summary) {
    return truncateLine(summary, maxLength);
  }

  const description = task.description.trim();
  if (!description) {
    return "";
  }

  const firstLine = description.split(/\r?\n/)[0]?.trim() ?? "";
  return truncateLine(firstLine, maxLength);
}

function truncateLine(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }

  return `${text.slice(0, maxLength - 1)}…`;
}
