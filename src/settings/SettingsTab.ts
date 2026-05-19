import { App, PluginSettingTab, Setting } from "obsidian";
import AgentKanbanPlugin from "../main";
import { getAgentProviderLabel } from "./settings";

export class AgentKanbanSettingTab extends PluginSettingTab {
  plugin: AgentKanbanPlugin;

  constructor(app: App, plugin: AgentKanbanPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Agent Kanban 设置" });

    new Setting(containerEl)
      .setName("Codex 命令路径")
      .setDesc("默认使用 PATH 中的 codex。插件会以 codex app-server 模式启动子进程执行任务。")
      .addText((text) =>
        text
          .setPlaceholder("codex")
          .setValue(this.plugin.settings.codexPath)
          .onChange(async (value) => {
            this.plugin.settings.codexPath = value.trim() || "codex";
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("启动方式")
      .setDesc("当前版本通过 codex app-server 直接编排，无需先打开 Codex Desktop。")
      .addText((text) => text.setValue(getAgentProviderLabel(this.plugin.settings)).setDisabled(true));

    new Setting(containerEl)
      .setName("默认 sandbox")
      .setDesc("第一版只允许 read-only 和 workspace-write。")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("read-only", "read-only")
          .addOption("workspace-write", "workspace-write")
          .setValue(this.plugin.settings.defaultSandbox)
          .onChange(async (value) => {
            this.plugin.settings.defaultSandbox = value as typeof this.plugin.settings.defaultSandbox;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("运行日志目录")
      .setDesc("相对 vault 根目录保存 Codex prompt、事件和摘要。")
      .addText((text) =>
        text
          .setPlaceholder(".agent-kanban/runs")
          .setValue(this.plugin.settings.runLogDir)
          .onChange(async (value) => {
            this.plugin.settings.runLogDir = value.trim() || ".agent-kanban/runs";
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("最大并行任务数")
      .setDesc("不同 workspace 可以并行；同一 workspace 默认互斥。")
      .addText((text) =>
        text
          .setPlaceholder("2")
          .setValue(String(this.plugin.settings.maxConcurrentRuns))
          .onChange(async (value) => {
            const parsed = Number.parseInt(value, 10);
            this.plugin.settings.maxConcurrentRuns = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
            await this.plugin.saveSettings();
            this.plugin.scheduler.updateSettings(this.plugin.settings);
          }),
      );

    new Setting(containerEl)
      .setName("同 workspace 冲突策略")
      .setDesc("queue 会加入队列；block 会直接阻止启动。")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("queue", "加入队列")
          .addOption("block", "阻止启动")
          .setValue(this.plugin.settings.sameWorkspacePolicy)
          .onChange(async (value) => {
            this.plugin.settings.sameWorkspacePolicy = value as typeof this.plugin.settings.sameWorkspacePolicy;
            await this.plugin.saveSettings();
            this.plugin.scheduler.updateSettings(this.plugin.settings);
          }),
      );

    new Setting(containerEl)
      .setName("成功后自动进入待 review")
      .setDesc("Codex 成功后只进入待 review，不会直接进入已完成。")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.autoMoveToReview).onChange(async (value) => {
          this.plugin.settings.autoMoveToReview = value;
          await this.plugin.saveSettings();
        }),
      );
  }
}
