import { App, Modal, Setting } from "obsidian";
import { createTask } from "../board/boardState";
import { AgentTask } from "../board/types";
import { getConfiguredAgent } from "../settings/settings";
import type { AgentKanbanSettings } from "../settings/settings";
import { DEFAULT_TEMPLATES } from "../templates/defaultTemplates";

export interface TaskEditResult {
  task: AgentTask;
}

export class TaskEditModal extends Modal {
  private titleValue: string;
  private descriptionValue: string;
  private workspaceValue: string;
  private templateValue: string;

  constructor(
    app: App,
    private columnId: string,
    private settings: AgentKanbanSettings,
    private agentProviderLabel: string,
    private onSubmit: (result: TaskEditResult) => void,
    private existingTask?: AgentTask,
  ) {
    super(app);
    this.titleValue = existingTask?.title ?? "";
    this.descriptionValue = existingTask?.description ?? "";
    this.workspaceValue = existingTask?.workspace ?? "";
    this.templateValue = existingTask?.templateId ?? DEFAULT_TEMPLATES[0].id;
  }

  onOpen(): void {
    const { contentEl, modalEl } = this;
    modalEl.addClass("agent-kanban-task-modal");
    contentEl.empty();
    contentEl.createEl("h2", { text: this.existingTask ? "编辑任务" : "新建任务" });

    const form = contentEl.createDiv({ cls: "agent-kanban-form agent-kanban-task-form" });

    new Setting(form)
      .setName("标题")
      .addText((text) =>
        text.setValue(this.titleValue).onChange((value) => {
          this.titleValue = value;
        }),
      );

    new Setting(form)
      .setName("描述")
      .addTextArea((textarea) =>
        textarea.setValue(this.descriptionValue).onChange((value) => {
          this.descriptionValue = value;
        }),
      );

    new Setting(form)
      .setName("Agent")
      .setDesc("来自插件设置，新建任务将使用此执行方式。")
      .addText((text) => text.setValue(this.agentProviderLabel).setDisabled(true));

    new Setting(form)
      .setName("工作目录")
      .setDesc("Agent 执行时使用的仓库或目录。")
      .addText((text) =>
        text.setValue(this.workspaceValue).onChange((value) => {
          this.workspaceValue = value;
        }),
      );

    new Setting(form)
      .setName("模板")
      .addDropdown((dropdown) => {
        for (const template of DEFAULT_TEMPLATES) {
          dropdown.addOption(template.id, template.name);
        }

        dropdown.setValue(this.templateValue).onChange((value) => {
          this.templateValue = value;
        });
      });

    const actions = form.createDiv({ cls: "agent-kanban-form-actions" });
    actions.createEl("button", { text: "取消" }).onClickEvent(() => this.close());
    actions.createEl("button", { text: "保存", cls: "mod-cta" }).onClickEvent(() => this.submit());
  }

  private submit(): void {
    const agent = getConfiguredAgent(this.settings);
    const task = this.existingTask
      ? {
          ...this.existingTask,
          title: this.titleValue.trim() || "未命名任务",
          description: this.descriptionValue.trim(),
          agent,
          workspace: this.workspaceValue.trim() || undefined,
          templateId: this.templateValue,
        }
      : createTask({
          title: this.titleValue,
          description: this.descriptionValue,
          columnId: this.columnId,
          agent,
          workspace: this.workspaceValue,
          templateId: this.templateValue,
        });

    this.onSubmit({ task });
    this.close();
  }
}
