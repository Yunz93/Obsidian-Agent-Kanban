import { App } from "obsidian";
import { openRunLogDirectory } from "../runs/openRunLogDirectory";
import { TaskRunIndexEntry } from "../runs/runIndex";
import { getRunStatusLabel, getRunStatusLozengeClass } from "./formatIssueKey";

export function renderRunHistoryList(
  app: App,
  parent: HTMLElement,
  entries: TaskRunIndexEntry[],
  emptyText: string,
): void {
  parent.empty();

  if (entries.length === 0) {
    parent.createDiv({ cls: "agent-kanban-empty", text: emptyText });
    return;
  }

  const list = parent.createDiv({ cls: "agent-kanban-run-history-list" });
  for (const entry of entries) {
    renderRunHistoryEntry(app, list, entry);
  }
}

function renderRunHistoryEntry(app: App, parent: HTMLElement, entry: TaskRunIndexEntry): void {
  const row = parent.createDiv({ cls: "agent-kanban-run-history-item" });
  const header = row.createDiv({ cls: "agent-kanban-run-history-item-header" });

  header.createSpan({
    cls: "agent-kanban-run-history-run-id",
    text: entry.runId,
  });

  header.createSpan({
    cls: `agent-kanban-lozenge ${getRunStatusLozengeClass(entry.status)}`,
    text: getRunStatusLabel(entry.status),
  });

  row.createDiv({
    cls: "agent-kanban-run-history-time",
    text: formatRunTimeRange(entry.startedAt, entry.endedAt),
  });

  const summary = entry.summary?.trim() || entry.error?.trim();
  if (summary) {
    row.createDiv({ cls: "agent-kanban-run-history-summary", text: summary });
  }

  const actions = row.createDiv({ cls: "agent-kanban-run-history-actions" });
  actions.createEl("button", { text: "摘要" }).onClickEvent(() => {
    openRunFile(app, entry.logPath, "summary.md");
  });
  actions.createEl("button", { text: "输入" }).onClickEvent(() => {
    openRunFile(app, entry.logPath, "prompt.md");
  });
  actions.createEl("button", { text: "事件" }).onClickEvent(() => {
    openRunFile(app, entry.logPath, "events.jsonl");
  });
  actions.createEl("button", { text: "目录" }).onClickEvent(() => {
    void openRunLogDirectory(app, entry.logPath);
  });
}

function openRunFile(app: App, logPath: string, fileName: string): void {
  void app.workspace.openLinkText(`${logPath}/${fileName}`, "", false);
}

function formatRunTimeRange(startedAt: string, endedAt?: string): string {
  const start = formatTimestamp(startedAt);
  if (!endedAt) {
    return start;
  }

  return `${start} → ${formatTimestamp(endedAt)}`;
}

function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString();
}
