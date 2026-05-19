import { App, Modal } from "obsidian";
import { AgentTask } from "../board/types";

export class RunConfirmModal extends Modal {
  constructor(
    app: App,
    private task: AgentTask,
    private workspaceKey: string,
    private conflictMessage: string | undefined,
    private onConfirm: () => void,
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: "启动 Codex" });

    const form = contentEl.createDiv({ cls: "agent-kanban-form" });
    form.createEl("p", { text: `任务：${this.task.title}` });
    form.createEl("p", { text: `工作目录：${this.task.workspace ?? "未设置"}` });
    form.createEl("p", { text: `workspace key：${this.workspaceKey}` });
    form.createEl("p", { text: this.conflictMessage ?? "当前工作区没有运行冲突。" });
    form.createEl("p", { text: "Codex 将通过 codex app-server 启动后台 thread，并以当前插件设置中的 sandbox 模式运行。" });

    const actions = form.createDiv({ cls: "agent-kanban-form-actions" });
    actions.createEl("button", { text: "取消" }).onClickEvent(() => this.close());
    actions.createEl("button", { text: this.conflictMessage ? "加入队列" : "启动", cls: "mod-cta" }).onClickEvent(() => {
      this.onConfirm();
      this.close();
    });
  }
}
