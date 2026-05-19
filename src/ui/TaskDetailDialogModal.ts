import { App, Component, Modal } from "obsidian";
import { AgentTask } from "../board/types";
import { expandWorkspacePath } from "../board/workspacePath";
import { loadAgentDialogFromLog } from "../runs/loadAgentDialog";
import { openRunLogDirectory } from "../runs/openRunLogDirectory";
import { RunSessionTracker } from "../runs/RunSessionTracker";
import { readCursorChatDialogLines } from "../session/cursorChatDialog";
import { dialogLinesToMessages } from "../session/dialogIO";
import { renderTaskPrompt } from "../templates/renderTemplate";
import { getRunStatusLabel, getRunStatusLozengeClass } from "./formatIssueKey";
import { mountAgentDialogView } from "./agentDialogView";
import { mountTaskDetailSummary } from "./taskDetailSummary";

const CURSOR_SESSION_POLL_MS = 2000;

/** 任务详情二级界面：展示当前或最近一次 run 的 agent 对话 */
export class TaskDetailDialogModal extends Modal {
  private dialogView?: ReturnType<typeof mountAgentDialogView>;
  private streamUnsubscribe?: () => void;
  private cursorPollTimer?: number;
  private readonly markdownScope = new Component();

  constructor(
    app: App,
    private task: AgentTask,
    private runSessionTracker: RunSessionTracker,
  ) {
    super(app);
  }

  onOpen(): void {
    this.markdownScope.load();
    const { contentEl, modalEl } = this;
    modalEl.addClass("agent-kanban-dialog-modal");
    contentEl.empty();
    contentEl.addClass("agent-kanban-dialog-modal-content");

    const header = contentEl.createDiv({ cls: "agent-kanban-dialog-modal-header" });
    header.createEl("h2", { text: `任务详情 · ${this.task.title}` });
    const meta = header.createDiv({ cls: "agent-kanban-dialog-modal-meta" });
    meta.createSpan({
      cls: `agent-kanban-lozenge ${getRunStatusLozengeClass(this.task.runStatus)}`,
      text: getRunStatusLabel(this.task.runStatus),
    });

    const body = contentEl.createDiv({ cls: "agent-kanban-dialog-modal-body" });
    void mountTaskDetailSummary(body, this.task, {
      app: this.app,
      component: this.markdownScope,
      sourcePath: "",
    });
    this.dialogView = mountAgentDialogView(body, {
      app: this.app,
      component: this.markdownScope,
      emptyText: "等待 Agent 输出…",
    });

    const footer = contentEl.createDiv({ cls: "agent-kanban-dialog-modal-footer" });
    footer.createEl("button", { text: "关闭" }).onClickEvent(() => this.close());
    if (this.task.lastRunLogPath) {
      footer.createEl("button", { text: "打开日志目录" }).onClickEvent(() => {
        void openRunLogDirectory(this.app, this.task.lastRunLogPath ?? "");
      });
    }

    void this.loadContent();
    this.bindLiveStream();
    this.startCursorSessionPoll();
  }

  onClose(): void {
    this.streamUnsubscribe?.();
    this.streamUnsubscribe = undefined;
    if (this.cursorPollTimer !== undefined) {
      window.clearInterval(this.cursorPollTimer);
      this.cursorPollTimer = undefined;
    }
    this.dialogView = undefined;
    this.markdownScope.unload();
  }

  private async loadContent(): Promise<void> {
    const session = this.runSessionTracker.get(this.task.id);
    const logPath = session?.logPath ?? this.task.lastRunLogPath;

    const cursorLines = await this.loadCursorSessionLines();
    if (cursorLines.length > 0) {
      this.dialogView?.setMessages(dialogLinesToMessages(cursorLines));
      this.dialogView?.setError(session?.error ?? this.task.lastError);
      this.dialogView?.scrollToBottom();
      return;
    }

    if (session?.output) {
      const userContent = await this.resolveUserPrompt(logPath);
      const messages = userContent
        ? [{ role: "user" as const, content: userContent }, { role: "assistant" as const, content: session.output }]
        : [{ role: "assistant" as const, content: session.output }];
      this.dialogView?.setMessages(messages);
      this.dialogView?.setError(session.error ?? this.task.lastError);
      this.dialogView?.scrollToBottom();
      return;
    }

    const loaded = await loadAgentDialogFromLog(this.app, logPath);
    if (loaded.messages.length === 0) {
      const fallback = this.task.lastRunSummary?.trim() || renderTaskPrompt(this.task);
      this.dialogView?.setMessages([{ role: "user", content: fallback }]);
    } else {
      this.dialogView?.setMessages(loaded.messages);
    }

    this.dialogView?.setError(loaded.error ?? this.task.lastError);
    this.dialogView?.scrollToBottom();
  }

  private async loadCursorSessionLines(): Promise<import("../session/dialogTypes").DialogLine[]> {
    if (this.task.runStatus !== "in_session" || !this.task.cursorChatId || !this.task.workspace) {
      return [];
    }

    const agent = this.task.agent ?? "cursor";
    if (agent !== "cursor") {
      return [];
    }

    return readCursorChatDialogLines(expandWorkspacePath(this.task.workspace), this.task.cursorChatId);
  }

  private async resolveUserPrompt(logPath: string | undefined): Promise<string | undefined> {
    if (logPath) {
      const loaded = await loadAgentDialogFromLog(this.app, logPath);
      const user = loaded.messages.find((message) => message.role === "user");
      if (user?.content.trim()) {
        return user.content;
      }
    }

    return renderTaskPrompt(this.task);
  }

  private bindLiveStream(): void {
    const session = this.runSessionTracker.get(this.task.id);
    if (!session) {
      return;
    }

    const sync = () => {
      const current = this.runSessionTracker.get(this.task.id);
      if (!current || !this.dialogView) {
        return;
      }

      const streaming =
        current.status === "running" ||
        current.status === "queued" ||
        current.status === "in_session";
      this.dialogView.setAssistantContent(current.output || "等待 Agent 输出…", {
        plainText: streaming,
      });
      this.dialogView.setError(current.error);
      this.dialogView.scrollToBottom();
    };

    this.streamUnsubscribe = this.runSessionTracker.subscribe(this.task.id, sync);
    sync();
  }

  private startCursorSessionPoll(): void {
    if (this.task.runStatus !== "in_session" || !this.task.cursorChatId || !this.task.workspace) {
      return;
    }

    const agent = this.task.agent ?? "cursor";
    if (agent !== "cursor") {
      return;
    }

    const poll = () => {
      void this.loadContent();
    };

    this.cursorPollTimer = window.setInterval(poll, CURSOR_SESSION_POLL_MS);
  }
}
