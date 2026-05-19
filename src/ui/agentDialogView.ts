import { App, Component } from "obsidian";
import { AgentDialogMessage } from "../runs/loadAgentDialog";
import { renderMarkdownFragment } from "./renderMarkdownFragment";

export interface AgentDialogViewOptions {
  app: App;
  component: Component;
  sourcePath?: string;
  emptyText?: string;
}

export interface AgentDialogViewHandle {
  setMessages: (messages: AgentDialogMessage[]) => void;
  setAssistantContent: (content: string, options?: { plainText?: boolean }) => void;
  setError: (error: string | undefined) => void;
  scrollToBottom: () => void;
}

/** 在容器内渲染 agent 对话气泡 */
export function mountAgentDialogView(
  parent: HTMLElement,
  options: AgentDialogViewOptions,
): AgentDialogViewHandle {
  const root = parent.createDiv({ cls: "agent-kanban-dialog" });
  const thread = root.createDiv({ cls: "agent-kanban-dialog-thread" });
  let errorEl: HTMLElement | undefined;
  let messages: AgentDialogMessage[] = [];
  let assistantPlainText = false;
  let renderToken = 0;

  const render = async (): Promise<void> => {
    const token = ++renderToken;
    thread.empty();
    errorEl?.remove();
    errorEl = undefined;

    if (messages.length === 0) {
      thread.createDiv({
        cls: "agent-kanban-dialog-empty",
        text: options.emptyText ?? "暂无对话内容。",
      });
      return;
    }

    for (let index = 0; index < messages.length; index++) {
      if (token !== renderToken) {
        return;
      }

      const message = messages[index];
      const isLastAssistant =
        index === messages.length - 1 && message.role === "assistant" && assistantPlainText;
      await renderMessageBubble(thread, message, options, isLastAssistant);
    }
  };

  return {
    setMessages(next) {
      messages = next;
      assistantPlainText = false;
      void render();
    },
    setAssistantContent(content, streamOptions) {
      assistantPlainText = streamOptions?.plainText ?? false;
      const last = messages[messages.length - 1];
      if (last?.role === "assistant") {
        messages = [...messages.slice(0, -1), { role: "assistant", content }];
      } else if (content.trim()) {
        messages = [...messages, { role: "assistant", content }];
      }
      void render();
    },
    setError(error) {
      errorEl?.remove();
      errorEl = undefined;
      if (!error?.trim()) {
        return;
      }

      errorEl = root.createDiv({ cls: "agent-kanban-dialog-error", text: error });
    },
    scrollToBottom() {
      thread.scrollTop = thread.scrollHeight;
    },
  };
}

async function renderMessageBubble(
  parent: HTMLElement,
  message: AgentDialogMessage,
  options: AgentDialogViewOptions,
  plainText: boolean,
): Promise<void> {
  const row = parent.createDiv({
    cls: `agent-kanban-dialog-row agent-kanban-dialog-row--${message.role}`,
  });
  const bubble = row.createDiv({ cls: "agent-kanban-dialog-bubble" });
  bubble.createDiv({ cls: "agent-kanban-dialog-role", text: roleLabel(message.role) });
  const textEl = bubble.createDiv({ cls: "agent-kanban-dialog-text" });

  if (plainText) {
    textEl.addClass("agent-kanban-dialog-text--plain");
    textEl.setText(message.content);
    return;
  }

  await renderMarkdownFragment(
    options.app,
    textEl,
    message.content,
    options.component,
    options.sourcePath,
  );
}

function roleLabel(role: AgentDialogMessage["role"]): string {
  switch (role) {
    case "user":
      return "你";
    case "assistant":
      return "Agent";
    case "system":
      return "系统";
  }
}
