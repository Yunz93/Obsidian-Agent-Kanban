import { App, Component, MarkdownRenderer } from "obsidian";

/** 在容器内渲染 Markdown（Obsidian 内置渲染器） */
export async function renderMarkdownFragment(
  app: App,
  container: HTMLElement,
  markdown: string,
  component: Component,
  sourcePath = "",
): Promise<void> {
  container.empty();
  container.addClass("agent-kanban-markdown");

  const trimmed = markdown.trim();
  if (!trimmed) {
    container.setText("—");
    return;
  }

  await MarkdownRenderer.renderMarkdown(trimmed, container, sourcePath, component);
}
