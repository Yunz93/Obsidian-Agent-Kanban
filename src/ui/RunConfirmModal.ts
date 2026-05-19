import { App, Modal } from "obsidian";
import { AgentTask } from "../board/types";
import { ExecutionMode } from "../settings/settings";

export class RunConfirmModal extends Modal {
  constructor(
    app: App,
    private task: AgentTask,
    private conflictMessage: string | undefined,
    private agentProviderLabel: string,
    private executionMode: ExecutionMode,
    private onConfirm: () => void,
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: `启动 ${this.agentProviderLabel}` });

    const form = contentEl.createDiv({ cls: "agent-kanban-form" });
    form.createEl("p", { text: `任务：${this.task.title}` });
    form.createEl("p", { text: `工作目录：${this.task.workspace ?? "未设置"}` });
    form.createEl("p", { text: this.conflictMessage ?? "当前工作区没有运行冲突。" });
    form.createEl("p", { text: `${this.agentProviderLabel} 将以当前插件设置中的 sandbox 模式运行。` });

    if (this.executionMode === "native_session") {
      form.createEl("p", {
        text: "原生 Session：每次执行创建新的 Agent 会话；Plan/审批与多轮交互在 Codex Desktop 或 Cursor IDE 中完成。Codex 需 idle 后才能在 Kanban 点击「开发完成」。",
      });
    } else {
      form.createEl("p", {
        text: "等待模式：插件将阻塞等待 Agent 跑完后再更新状态。",
      });
    }

    const actions = form.createDiv({ cls: "agent-kanban-form-actions" });
    actions.createEl("button", { text: "取消" }).onClickEvent(() => this.close());
    actions.createEl("button", { text: this.conflictMessage ? "加入队列" : "启动", cls: "mod-cta" }).onClickEvent(() => {
      this.onConfirm();
      this.close();
    });
  }
}
