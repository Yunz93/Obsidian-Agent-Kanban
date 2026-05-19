import { App, Modal } from "obsidian";
import { AgentTask } from "../board/types";
import { RunLogWriter } from "../runs/runLogWriter";
import { renderRunHistoryList } from "./runHistoryPanel";

export class RunHistoryModal extends Modal {
  constructor(
    app: App,
    private task: AgentTask,
    private runLogWriter: RunLogWriter,
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("agent-kanban-run-history");
    contentEl.createEl("h2", { text: `运行历史 · ${this.task.title}` });
    contentEl.createDiv({ cls: "agent-kanban-run-history-loading", text: "加载中…" });

    void this.loadAndRender();
  }

  private async loadAndRender(): Promise<void> {
    const entries = await this.runLogWriter.loadTaskRunIndex(this.task.id);
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("agent-kanban-run-history");
    contentEl.createEl("h2", { text: `运行历史 · ${this.task.title}` });

    renderRunHistoryList(
      this.app,
      contentEl,
      entries,
      "暂无运行记录。执行任务后会在这里保留每次 run 的日志。",
    );
  }
}
