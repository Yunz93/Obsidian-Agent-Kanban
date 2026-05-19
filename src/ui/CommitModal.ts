import { App, Modal, Setting } from "obsidian";
import { AgentTask } from "../board/types";

export class CommitModal extends Modal {
  private message: string;

  constructor(
    app: App,
    private task: AgentTask,
    private onCommit: (message: string) => void,
  ) {
    super(app);
    this.message = `Agent Kanban: ${task.title}`;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: `Commit · ${this.task.title}` });

    new Setting(contentEl)
      .setName("提交说明")
      .addText((text) =>
        text.setValue(this.message).onChange((value) => {
          this.message = value;
        }),
      );

    const actions = contentEl.createDiv({ cls: "agent-kanban-form-actions" });
    actions.createEl("button", { text: "取消" }).onClickEvent(() => this.close());
    actions.createEl("button", { text: "Commit", cls: "mod-cta" }).onClickEvent(() => {
      const trimmed = this.message.trim();
      if (!trimmed) {
        return;
      }

      this.onCommit(trimmed);
      this.close();
    });
  }
}
