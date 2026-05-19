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
  if (!description && !acceptance) {
    return undefined;
  }

  const section = parent.createDiv({ cls: "agent-kanban-task-detail-summary" });

  if (description) {
    await renderSummaryBlock(section, "任务内容", description, options);
  }

  if (acceptance) {
    await renderSummaryBlock(section, "验收项", acceptance, options);
  }

  return section;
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
