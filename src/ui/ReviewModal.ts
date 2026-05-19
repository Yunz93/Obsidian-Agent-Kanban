import { App, Modal, Setting } from "obsidian";

export class ReviewModal extends Modal {
  private reason = "";

  constructor(
    app: App,
    private onApprove: () => void,
    private onReject: (reason: string) => void,
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: "任务 review" });

    new Setting(contentEl)
      .setName("驳回原因")
      .setDesc("驳回时会记录到任务中。")
      .addTextArea((textarea) =>
        textarea.onChange((value) => {
          this.reason = value;
        }),
      );

    const actions = contentEl.createDiv({ cls: "agent-kanban-form-actions" });
    actions.createEl("button", { text: "驳回" }).onClickEvent(() => {
      this.onReject(this.reason.trim() || "未填写驳回原因。");
      this.close();
    });
    actions.createEl("button", { text: "通过", cls: "mod-cta" }).onClickEvent(() => {
      this.onApprove();
      this.close();
    });
  }
}
