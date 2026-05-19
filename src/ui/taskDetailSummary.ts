import { App, Component } from "obsidian";
import { AgentTask } from "../board/types";
import { renderMarkdownFragment } from "./renderMarkdownFragment";

export interface TaskDetailSummaryOptions {
  app: App;
  component: Component;
  sourcePath?: string;
}

/** 渲染任务详情顶部的任务内容与验收项 */
export async function mountTaskDetailSummary(
  parent: HTMLElement,
  task: AgentTask,
  options: TaskDetailSummaryOptions,
): Promise<HTMLElement | undefined> {
  const description = task.description.trim();
  const acceptance = task.acceptanceCriteria?.trim() ?? "";
  const handoffLines = buildHandoffLines(task);
  if (!description && !acceptance && handoffLines.length === 0) {
    return undefined;
  }

  const section = parent.createDiv({ cls: "agent-kanban-task-detail-summary" });

  if (handoffLines.length > 0) {
    const handoff = section.createDiv({ cls: "agent-kanban-task-detail-block" });
    handoff.createDiv({ cls: "agent-kanban-task-detail-label", text: "Agent 会话" });
    const list = handoff.createEl("ul", { cls: "agent-kanban-task-detail-handoff" });
    for (const line of handoffLines) {
      list.createEl("li", { text: line });
    }
  }

  if (description) {
    await renderSummaryBlock(section, "任务内容", description, options);
  }

  if (acceptance) {
    await renderSummaryBlock(section, "验收项", acceptance, options);
  }

  return section;
}

function buildHandoffLines(task: AgentTask): string[] {
  const lines: string[] = [];
  if (task.codexThreadId) {
    lines.push(`Codex thread：${task.codexThreadId}`);
  }
  if (task.cursorChatId) {
    lines.push(`Cursor chat：${task.cursorChatId}`);
  }
  if (task.agentHandoffCommand) {
    lines.push(`继续命令：${task.agentHandoffCommand}`);
  }
  if (task.runStatus === "in_session") {
    lines.push("请在原生 Agent GUI 中完成细化；Codex 需 idle 后点击「开发完成」。");
  }
  return lines;
}

async function renderSummaryBlock(
  parent: HTMLElement,
  label: string,
  markdown: string,
  options: TaskDetailSummaryOptions,
): Promise<void> {
  const block = parent.createDiv({ cls: "agent-kanban-task-detail-block" });
  block.createDiv({ cls: "agent-kanban-task-detail-label", text: label });
  const body = block.createDiv({ cls: "agent-kanban-task-detail-body" });
  await renderMarkdownFragment(options.app, body, markdown, options.component, options.sourcePath);
}
