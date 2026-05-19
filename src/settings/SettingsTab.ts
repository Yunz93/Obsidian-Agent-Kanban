import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import AgentKanbanPlugin from "../main";
import { detectCodexCommandPath, detectCursorCommandPath } from "../agent/detectAgentCommand";
import { AgentProvider } from "./settings";

const AGENT_PROVIDER_OPTIONS: Array<{ value: AgentProvider; label: string }> = [
  { value: "codex", label: "Codex" },
  { value: "cursor", label: "Cursor" },
];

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
      .setName("默认 Agent 提供方")
      .setDesc("新建或保存任务时使用的本地 agent 工具。已有任务可单独指定，未指定时沿用此项。")
      .addDropdown((dropdown) => {
        for (const option of AGENT_PROVIDER_OPTIONS) {
          dropdown.addOption(option.value, option.label);
        }

        dropdown.setValue(this.plugin.settings.agentProvider).onChange(async (value) => {
          this.plugin.settings.agentProvider = value as AgentProvider;
          await this.plugin.saveSettings();
          this.display();
        });
      });

    containerEl.createEl("h3", { text: "Codex" });
    this.addAgentPathSetting(containerEl, {
      name: "命令路径",
      desc: "原生 Session 需 Codex Desktop 已启动，通过 codex app-server proxy 创建持久 thread。",
      placeholder: "codex",
      getPath: () => this.plugin.settings.codexPath,
      setPath: async (path) => {
        this.plugin.settings.codexPath = path;
        await this.plugin.saveSettings();
      },
      detect: () => detectCodexCommandPath(this.plugin.settings.codexPath),
    });

    containerEl.createEl("h3", { text: "Cursor" });
    this.addAgentPathSetting(containerEl, {
      name: "命令路径",
      desc: "原生 Session 使用 create-chat 创建会话并在 Cursor IDE 中继续；等待模式使用 -p 非交互执行。",
      placeholder: "cursor-agent",
      getPath: () => this.plugin.settings.cursorPath,
      setPath: async (path) => {
        this.plugin.settings.cursorPath = path;
        await this.plugin.saveSettings();
      },
      detect: () => detectCursorCommandPath(this.plugin.settings.cursorPath),
    });

    new Setting(containerEl)
      .setName("使用 Plan 模式")
      .setDesc("保留项：后续若 Cursor IDE 支持按 chat 打开 Plan 会话时可启用。")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.cursorHandoffUsePlan).onChange(async (value) => {
          this.plugin.settings.cursorHandoffUsePlan = value;
          await this.plugin.saveSettings();
        }),
      );

    containerEl.createEl("h3", { text: "运行" });

    new Setting(containerEl)
      .setName("执行模式")
      .setDesc("原生 Session：提交至 Codex Desktop / Cursor IDE 后继续；等待：插件阻塞直到 Agent 跑完。")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("native_session", "原生 Session（推荐）")
          .addOption("wait", "等待完成")
          .setValue(this.plugin.settings.executionMode)
          .onChange(async (value) => {
            this.plugin.settings.executionMode = value as typeof this.plugin.settings.executionMode;
            await this.plugin.saveSettings();
          }),
      );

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
      .setDesc("相对 vault 根目录保存 Agent prompt、事件和摘要。")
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
      .setDesc("Agent 成功后只进入待 review，不会直接进入已完成。")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.autoMoveToReview).onChange(async (value) => {
          this.plugin.settings.autoMoveToReview = value;
          await this.plugin.saveSettings();
        }),
      );
  }

  private addAgentPathSetting(
    containerEl: HTMLElement,
    options: {
      name: string;
      desc: string;
      placeholder: string;
      getPath: () => string;
      setPath: (path: string) => Promise<void>;
      detect: () => ReturnType<typeof detectCodexCommandPath>;
    },
  ): void {
    const status = options.detect();
    const setting = new Setting(containerEl)
      .setName(options.name)
      .setDesc(`${options.desc} ${status.ok ? `当前可用：${status.path}` : status.message}`)
      .addText((text) =>
        text
          .setPlaceholder(options.placeholder)
          .setValue(options.getPath())
          .onChange(async (value) => {
            await options.setPath(value.trim() || options.placeholder);
          }),
      )
      .addButton((button) =>
        button.setButtonText("自动检测").onClick(() => {
          void this.applyPathDetection(options);
        }),
      );

    setting.controlEl.addClass("agent-kanban-path-setting");
  }

  private async applyPathDetection(options: {
    setPath: (path: string) => Promise<void>;
    detect: () => ReturnType<typeof detectCodexCommandPath>;
  }): Promise<void> {
    const result = options.detect();
    await options.setPath(result.path);
    new Notice(result.message);
    this.display();
  }
}
