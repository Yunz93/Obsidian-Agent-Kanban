import {
  MarkdownView,
  Menu,
  Notice,
  Plugin,
  TAbstractFile,
  TFile,
  TFolder,
  WorkspaceLeaf,
} from "obsidian";
import { findAvailableBoardPath } from "./board/boardCreatePath";
import { createDefaultBoardState } from "./board/boardState";
import { serializeBoard } from "./markdown/serializeBoard";
import { AgentKanbanSettings, DEFAULT_SETTINGS } from "./settings/settings";
import { AgentKanbanSettingTab } from "./settings/SettingsTab";
import { CodexAdapter } from "./agent/codex/CodexAdapter";
import { RunLogWriter } from "./runs/runLogWriter";
import { RunScheduler } from "./scheduler/RunScheduler";
import { RunSessionTracker } from "./runs/RunSessionTracker";
import { WorkspaceLockManager } from "./scheduler/WorkspaceLockManager";
import { recoverStaleRunsOnStartup } from "./board/vaultRecovery";
import { isAgentKanbanBoard } from "./markdown/isAgentKanbanBoard";
import { AgentKanbanView, VIEW_TYPE_AGENT_KANBAN } from "./ui/AgentKanbanView";
import { isBoardFileMenuSource } from "./workspace/boardFileMenu";
import {
  findLeafIndexForBoardFile,
  shouldUsePreferredLeaf,
} from "./workspace/boardLeafPromotion";
import { restoreAgentKanbanLeaves } from "./workspace/restoreBoardLeaves";
import { discoverCodexPath } from "./agent/codex/codexCommand";

const BOARD_VIEW_PROMOTION_MAX_ATTEMPTS = 20;
const BOARD_VIEW_PROMOTION_RETRY_MS = 50;

export default class AgentKanbanPlugin extends Plugin {
  settings!: AgentKanbanSettings;
  runLogWriter!: RunLogWriter;
  runSessionTracker!: RunSessionTracker;
  lockManager!: WorkspaceLockManager;
  scheduler!: RunScheduler;
  codexAdapter!: CodexAdapter;

  async onload(): Promise<void> {
    await this.loadSettings();
    await this.ensureCodexPathConfigured();

    this.runLogWriter = new RunLogWriter(this.app, this.settings.runLogDir);
    this.runSessionTracker = new RunSessionTracker();
    this.lockManager = new WorkspaceLockManager();
    this.scheduler = new RunScheduler(this.settings, this.lockManager);
    this.codexAdapter = new CodexAdapter(this.app, this.settings.codexPath, this.runLogWriter);

    this.registerView(VIEW_TYPE_AGENT_KANBAN, (leaf: WorkspaceLeaf) => new AgentKanbanView(leaf, this));

    this.registerEvent(
      this.app.workspace.on("file-open", (file) => {
        this.scheduleBoardViewPromotion(file);
      }),
    );

    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (leaf) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || !leaf) {
          return;
        }

        this.scheduleBoardViewPromotion(file, leaf);
      }),
    );

    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file, source) => {
        this.registerBoardFileMenu(menu, file, source);
      }),
    );

    this.addCommand({
      id: "create-agent-kanban-board",
      name: "创建 Agent Kanban 看板",
      callback: () => {
        void this.createBoardFile();
      },
    });

    this.addCommand({
      id: "open-current-agent-kanban",
      name: "用 Agent Kanban 打开当前文件",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== "md") {
          return false;
        }

        if (!checking) {
          void this.openBoard(file);
        }

        return true;
      },
    });

    this.addCommand({
      id: "check-codex-config",
      name: "检查 Codex 配置",
      callback: () => {
        void this.checkCodexConfig();
      },
    });

    this.addSettingTab(new AgentKanbanSettingTab(this.app, this));

    this.app.workspace.onLayoutReady(() => {
      void recoverStaleRunsOnStartup(this.app);
      void this.promoteOpenBoardLeaves();
    });
  }

  onunload(): void {
    restoreAgentKanbanLeaves(this.app.workspace.getLeavesOfType(VIEW_TYPE_AGENT_KANBAN));
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    this.runLogWriter?.updateRunLogDir(this.settings.runLogDir);
    this.codexAdapter?.updateCodexPath(this.settings.codexPath);
    this.scheduler?.updateSettings(this.settings);
  }

  private async ensureCodexPathConfigured(): Promise<void> {
    const current = this.settings.codexPath.trim();
    if (current && current !== "codex" && current.includes("/")) {
      return;
    }

    const discovered = discoverCodexPath();
    if (discovered === current) {
      return;
    }

    this.settings.codexPath = discovered;
    await this.saveSettings();
  }

  async createBoardFile(folderPath = ""): Promise<void> {
    const path = this.resolveAvailableBoardPath(folderPath);
    const state = createDefaultBoardState("Agent Kanban", path);
    const file = await this.app.vault.create(path, serializeBoard(state));
    await this.openBoard(file);
  }

  private registerBoardFileMenu(menu: Menu, file: TAbstractFile, source: string): void {
    if (!isBoardFileMenuSource(source)) {
      return;
    }

    const folderPath = this.resolveBoardCreateFolder(file);
    menu.addItem((item) => {
      item
        .setTitle("新建 Agent Kanban 看板")
        .setIcon("layout-grid")
        .onClick(() => {
          void this.createBoardFile(folderPath);
        });
    });
  }

  private resolveBoardCreateFolder(file: TAbstractFile): string {
    if (file instanceof TFolder) {
      return file.path;
    }

    if (file instanceof TFile) {
      return file.parent?.path ?? "";
    }

    return "";
  }

  private resolveAvailableBoardPath(folderPath: string): string {
    return findAvailableBoardPath(
      (path) => Boolean(this.app.vault.getAbstractFileByPath(path)),
      folderPath,
    );
  }

  async openBoard(file: TFile): Promise<void> {
    const leaf = this.app.workspace.getLeaf(false);
    await leaf.setViewState({
      type: VIEW_TYPE_AGENT_KANBAN,
      state: { file: file.path },
      active: true,
    });

    this.app.workspace.revealLeaf(leaf);
  }

  private scheduleBoardViewPromotion(file: TFile | null, preferredLeaf?: WorkspaceLeaf): void {
    if (!file) {
      return;
    }

    void this.promoteFileToBoardViewWithRetry(file, preferredLeaf, 0);
  }

  private async promoteFileToBoardViewWithRetry(
    file: TFile,
    preferredLeaf: WorkspaceLeaf | undefined,
    attempt: number,
  ): Promise<void> {
    const promoted = await this.promoteFileToBoardView(file, preferredLeaf);
    if (promoted || attempt >= BOARD_VIEW_PROMOTION_MAX_ATTEMPTS) {
      return;
    }

    await new Promise((resolve) => {
      window.setTimeout(resolve, BOARD_VIEW_PROMOTION_RETRY_MS);
    });
    await this.promoteFileToBoardViewWithRetry(file, preferredLeaf, attempt + 1);
  }

  private async promoteOpenBoardLeaves(): Promise<void> {
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const view = leaf.view;
      if (!(view instanceof MarkdownView) || !view.file) {
        continue;
      }

      await this.promoteFileToBoardView(view.file, leaf);
    }
  }

  private findLeafForBoardFile(file: TFile, preferredLeaf?: WorkspaceLeaf): WorkspaceLeaf | null {
    const markdownLeaves = this.app.workspace.getLeavesOfType("markdown");
    const snapshots = markdownLeaves.map((leaf) => this.snapshotLeaf(leaf));
    const matchIndex = findLeafIndexForBoardFile(snapshots, file.path);

    if (matchIndex !== null) {
      return markdownLeaves[matchIndex] ?? null;
    }

    if (preferredLeaf && shouldUsePreferredLeaf(this.snapshotLeaf(preferredLeaf), file.path)) {
      return preferredLeaf;
    }

    const activeLeaf = this.app.workspace.activeLeaf;
    if (
      activeLeaf &&
      shouldUsePreferredLeaf(this.snapshotLeaf(activeLeaf), file.path) &&
      activeLeaf !== preferredLeaf
    ) {
      return activeLeaf;
    }

    return null;
  }

  private snapshotLeaf(leaf: WorkspaceLeaf): { viewType: string; filePath?: string } {
    const view = leaf.view;
    if (view instanceof MarkdownView) {
      return {
        viewType: view.getViewType(),
        filePath: view.file?.path,
      };
    }

    return { viewType: view.getViewType() };
  }

  private async promoteFileToBoardView(
    file: TFile,
    preferredLeaf?: WorkspaceLeaf,
  ): Promise<boolean> {
    if (file.extension !== "md") {
      return false;
    }

    const content = await this.app.vault.cachedRead(file);
    if (!isAgentKanbanBoard(content)) {
      return false;
    }

    const leaf = this.findLeafForBoardFile(file, preferredLeaf);
    if (!leaf) {
      return false;
    }

    if (leaf.isDeferred) {
      await leaf.loadIfDeferred();
    }

    const viewType = leaf.view.getViewType();
    if (viewType === VIEW_TYPE_AGENT_KANBAN) {
      const view = leaf.view;
      if (view instanceof AgentKanbanView && view.hasFile(file)) {
        return true;
      }

      if (view instanceof AgentKanbanView) {
        await view.setFile(file);
      }
      return true;
    }

    if (viewType !== "markdown") {
      return false;
    }

    await leaf.setViewState({
      type: VIEW_TYPE_AGENT_KANBAN,
      state: { file: file.path },
      active: true,
    });
    return true;
  }

  private async checkCodexConfig(): Promise<void> {
    try {
      await this.codexAdapter.validateConfig();
      new Notice(`Codex 配置可用：${this.settings.codexPath}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      new Notice(message);
    }
  }
}
