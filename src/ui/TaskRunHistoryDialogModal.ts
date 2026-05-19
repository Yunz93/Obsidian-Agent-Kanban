import { App, Component, Modal, Setting } from "obsidian";
import { AgentTask } from "../board/types";
import { loadAgentDialogFromLog } from "../runs/loadAgentDialog";
import { openRunLogDirectory } from "../runs/openRunLogDirectory";
import { RunLogWriter } from "../runs/runLogWriter";
import { TaskRunIndexEntry } from "../runs/runIndex";
import { getRunStatusLabel } from "./formatIssueKey";
import { mountAgentDialogView } from "./agentDialogView";

/** 运行历史二级界面：展示 agent 对话，多条记录时通过下拉切换 */
export class TaskRunHistoryDialogModal extends Modal {
  private dialogView?: ReturnType<typeof mountAgentDialogView>;
  private entries: TaskRunIndexEntry[] = [];
  private selectedRunId?: string;
  private readonly markdownScope = new Component();

  constructor(
    app: App,
    private task: AgentTask,
    private runLogWriter: RunLogWriter,
  ) {
    super(app);
  }

  onOpen(): void {
    this.markdownScope.load();
    const { contentEl, modalEl } = this;
    modalEl.addClass("agent-kanban-dialog-modal");
    contentEl.empty();
    contentEl.addClass("agent-kanban-dialog-modal-content");

    contentEl.createEl("h2", { text: `运行历史 · ${this.task.title}` });
    contentEl.createDiv({ cls: "agent-kanban-run-history-loading", text: "加载中…" });

    void this.loadAndRender();
  }

  onClose(): void {
    this.dialogView = undefined;
    this.markdownScope.unload();
  }

  private async loadAndRender(): Promise<void> {
    this.entries = await this.runLogWriter.loadTaskRunIndex(this.task.id);

    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("agent-kanban-dialog-modal-content");

    contentEl.createEl("h2", { text: `运行历史 · ${this.task.title}` });

    if (this.entries.length === 0) {
      contentEl.createDiv({
        cls: "agent-kanban-empty",
        text: "暂无运行记录。执行任务后会在这里保留每次 run 的对话。",
      });
      return;
    }

    this.selectedRunId = this.entries[0]?.runId;

    if (this.entries.length > 1) {
      new Setting(contentEl).setName("运行记录").addDropdown((dropdown) => {
        for (const entry of this.entries) {
          dropdown.addOption(entry.runId, `${entry.runId} · ${getRunStatusLabel(entry.status)}`);
        }

        dropdown.setValue(this.selectedRunId ?? "").onChange((value) => {
          void this.selectRun(value);
        });
      });
    }

    const body = contentEl.createDiv({ cls: "agent-kanban-dialog-modal-body" });
    this.dialogView = mountAgentDialogView(body, {
      app: this.app,
      component: this.markdownScope,
      emptyText: "暂无对话内容。",
    });

    const footer = contentEl.createDiv({ cls: "agent-kanban-dialog-modal-footer" });
    footer.createEl("button", { text: "关闭" }).onClickEvent(() => this.close());
    footer.createEl("button", { text: "打开日志目录" }).onClickEvent(() => {
      const entry = this.entries.find((item) => item.runId === this.selectedRunId);
      if (entry?.logPath) {
        void openRunLogDirectory(this.app, entry.logPath);
      }
    });

    await this.selectRun(this.selectedRunId);
  }

  private async selectRun(runId: string | undefined): Promise<void> {
    if (!runId || !this.dialogView) {
      return;
    }

    this.selectedRunId = runId;
    const entry = this.entries.find((item) => item.runId === runId);
    if (!entry) {
      return;
    }

    const loaded = await loadAgentDialogFromLog(this.app, entry.logPath);
    if (loaded.messages.length === 0 && entry.summary?.trim()) {
      this.dialogView.setMessages([{ role: "assistant", content: entry.summary.trim() }]);
    } else {
      this.dialogView.setMessages(loaded.messages);
    }

    this.dialogView.setError(loaded.error ?? entry.error);
    this.dialogView.scrollToBottom();
  }
}
