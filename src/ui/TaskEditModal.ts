import { App, Modal, Setting } from "obsidian";
import { createTask } from "../board/boardState";
import { AgentTask } from "../board/types";
import { getAgentProviderLabel } from "../settings/settings";
import type { AgentKanbanSettings, AgentProvider } from "../settings/settings";
import { mountWorkspaceHistoryField } from "./workspaceHistoryField";

export interface TaskEditResult {
  task: AgentTask;
}

export class TaskEditModal extends Modal {
  private titleValue: string;
  private descriptionValue: string;
  private acceptanceCriteriaValue: string;
  private workspaceValue: string;
  private agentValue: AgentProvider | "";
  private workspaceFieldDestroy?: () => void;

  constructor(
    app: App,
    private columnId: string,
    private settings: AgentKanbanSettings,
    private onSubmit: (result: TaskEditResult) => void,
    private existingTask?: AgentTask,
    private workspaceHistory: string[] = [],
  ) {
    super(app);
    this.titleValue = existingTask?.title ?? "";
    this.descriptionValue = existingTask?.description ?? "";
    this.acceptanceCriteriaValue = existingTask?.acceptanceCriteria ?? "";
    this.workspaceValue = existingTask?.workspace ?? "";
    this.agentValue = existingTask?.agent ?? "";
  }

  onOpen(): void {
    const { contentEl, modalEl } = this;
    modalEl.addClass("agent-kanban-task-modal");
    contentEl.empty();
    contentEl.createEl("h2", { text: this.existingTask ? "编辑任务" : "新建任务" });

    const form = contentEl.createDiv({ cls: "agent-kanban-form agent-kanban-task-form" });

    new Setting(form)
      .setName("任务标题")
      .addText((text) => {
        text.inputEl.setAttr("placeholder", "简要描述任务目标");
        text.setValue(this.titleValue).onChange((value) => {
          this.titleValue = value;
        });
      });

    new Setting(form)
      .setName("任务内容")
      .addTextArea((textarea) => {
        textarea.inputEl.rows = 4;
        textarea.inputEl.setAttr("placeholder", "背景、范围与实现要求");
        textarea.setValue(this.descriptionValue).onChange((value) => {
          this.descriptionValue = value;
        });
      });

    new Setting(form)
      .setName("验收项")
      .addTextArea((textarea) => {
        textarea.inputEl.rows = 3;
        textarea.inputEl.setAttr("placeholder", "验收标准，可逐条列出");
        textarea.setValue(this.acceptanceCriteriaValue).onChange((value) => {
          this.acceptanceCriteriaValue = value;
        });
      });

    new Setting(form)
      .setName("Agent（可选）")
      .setDesc("留空则使用插件设置中的默认 Agent")
      .addDropdown((dropdown) => {
        dropdown.addOption("", "使用插件默认");
        dropdown.addOption("codex", getAgentProviderLabel(this.settings, "codex"));
        dropdown.addOption("cursor", getAgentProviderLabel(this.settings, "cursor"));
        dropdown.setValue(this.agentValue).onChange((value) => {
          this.agentValue = value as AgentProvider | "";
        });
      });

    this.renderWorkspaceField(form);

    const actions = form.createDiv({ cls: "agent-kanban-form-actions" });
    actions.createEl("button", { text: "取消" }).onClickEvent(() => this.close());
    actions.createEl("button", { text: "保存", cls: "mod-cta" }).onClickEvent(() => this.submit());
  }

  onClose(): void {
    this.workspaceFieldDestroy?.();
    this.workspaceFieldDestroy = undefined;
    super.onClose();
  }

  private renderWorkspaceField(form: HTMLElement): void {
    const setting = new Setting(form).setName("工作目录");

    const control = setting.controlEl.createDiv({ cls: "agent-kanban-workspace-combobox-host" });
    const field = mountWorkspaceHistoryField(control, {
      value: this.workspaceValue,
      history: this.workspaceHistory,
      onChange: (value) => {
        this.workspaceValue = value;
      },
    });
    this.workspaceFieldDestroy = field.destroy;
  }

  private submit(): void {
    const agent = this.agentValue || undefined;
    const acceptanceCriteria = this.acceptanceCriteriaValue.trim() || undefined;
    const workspace = this.workspaceValue.trim() || undefined;

    const task = this.existingTask
      ? {
          ...this.existingTask,
          title: this.titleValue.trim() || "未命名任务",
          description: this.descriptionValue.trim(),
          acceptanceCriteria,
          agent,
          workspace,
          templateId: undefined,
        }
      : createTask({
          title: this.titleValue,
          description: this.descriptionValue,
          acceptanceCriteria,
          columnId: this.columnId,
          agent,
          workspace: this.workspaceValue,
        });

    this.onSubmit({ task });
    this.close();
  }
}
