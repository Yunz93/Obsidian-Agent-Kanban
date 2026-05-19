import { DEFAULT_COLUMNS } from "../board/types";

/** 判断 Markdown 是否应由 Agent Kanban 视图打开 */
export function isAgentKanbanBoard(content: string): boolean {
  if (/^---[\s\S]*?\bagent-kanban:\s*true\b[\s\S]*?---/m.test(content)) {
    return true;
  }

  if (/^\s{2,}-\s+id:\s+task_/m.test(content) || /^\s{2,}-\s+run_status:/m.test(content)) {
    return true;
  }

  const matchedColumns = DEFAULT_COLUMNS.filter((title) =>
    new RegExp(`^##\\s+${escapeRegExp(title)}\\s*$`, "m").test(content),
  );
  return matchedColumns.length >= 2;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
