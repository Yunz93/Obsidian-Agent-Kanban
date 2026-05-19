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
import { AgentKanbanSettings, AgentProvider, DEFAULT_SETTINGS } from "./settings/settings";
import { AgentKanbanSettingTab } from "./settings/SettingsTab";
import { CodexAdapter } from "./agent/codex/CodexAdapter";
import { CursorAdapter } from "./agent/cursor/CursorAdapter";
import { AgentAdapter } from "./agent/types";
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
import {
  findAgentKanbanLeafIndices,
  isRedundantMarkdownLeafForBoard,
  selectDuplicateAgentKanbanLeafIndices,
} from "./workspace/boardLeafFocus";
import { boardFilePathFromViewState, restoreAgentKanbanLeaves } from "./workspace/restoreBoardLeaves";
import { applyStartupAgentPathDetection } from "./agent/detectAgentCommand";

const BOARD_VIEW_PROMOTION_MAX_ATTEMPTS = 20;
const BOARD_VIEW_PROMOTION_RETRY_MS = 50;

export default class AgentKanbanPlugin extends Plugin {
  private boardPromotionChains = new Map<string, Promise<boolean>>();

  settings!: AgentKanbanSettings;
  runLogWriter!: RunLogWriter;
  runSessionTracker!: RunSessionTracker;
  lockManager!: WorkspaceLockManager;
  scheduler!: RunScheduler;
  codexAdapter!: CodexAdapter;
  cursorAdapter!: CursorAdapter;

  async onload(): Promise<void> {
    await this.loadSettings();
    await this.ensureAgentPathsConfigured();

    this.runLogWriter = new RunLogWriter(this.app, this.settings.runLogDir);
    this.runSessionTracker = new RunSessionTracker();
    this.lockManager = new WorkspaceLockManager();
    this.scheduler = new RunScheduler(this.settings, this.lockManager);
    this.codexAdapter = new CodexAdapter(this.app, this.settings.codexPath, this.runLogWriter, this.settings);
    this.cursorAdapter = new CursorAdapter(this.app, this.settings.cursorPath, this.runLogWriter, this.settings);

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
      name: "检查 Agent Provider 配置",
      callback: () => {
        void this.checkAgentProviderConfig();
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
    const loaded = await this.loadData();
    this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded);
    if (!Array.isArray(this.settings.workspaceHistory)) {
      this.settings.workspaceHistory = [];
    }
    const mode = this.settings.executionMode as string;
    if (mode === "handoff") {
      this.settings.executionMode = "native_session";
    } else if (mode !== "native_session" && mode !== "wait") {
      this.settings.executionMode = DEFAULT_SETTINGS.executionMode;
    }
    if (typeof this.settings.cursorHandoffUsePlan !== "boolean") {
      this.settings.cursorHandoffUsePlan = DEFAULT_SETTINGS.cursorHandoffUsePlan;
    }
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    this.runLogWriter?.updateRunLogDir(this.settings.runLogDir);
    this.codexAdapter?.updateCodexPath(this.settings.codexPath);
    this.codexAdapter?.updateSettings(this.settings);
    this.cursorAdapter?.updateCursorPath(this.settings.cursorPath);
    this.cursorAdapter?.updateSettings(this.settings);
    this.scheduler?.updateSettings(this.settings);
  }

  getAgentAdapter(agentProvider: AgentProvider = this.settings.agentProvider): AgentAdapter {
    if (agentProvider === "cursor") {
      return this.cursorAdapter;
    }

    return this.codexAdapter;
  }

  private async ensureAgentPathsConfigured(): Promise<void> {
    const { settings, changed } = applyStartupAgentPathDetection(this.settings);
    if (!changed) {
      return;
    }

    this.settings = settings;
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
    const focused = await this.focusBoardFile(file, this.app.workspace.getLeaf(false));
    if (focused) {
      return;
    }

    const leaf = this.app.workspace.getLeaf(false);
    await leaf.setViewState({
      type: VIEW_TYPE_AGENT_KANBAN,
      state: { file: file.path },
      active: true,
    });

    this.consolidateBoardLeaves(file.path, leaf);
    this.app.workspace.revealLeaf(leaf);
  }

  private scheduleBoardViewPromotion(file: TFile | null, preferredLeaf?: WorkspaceLeaf): void {
    if (!file) {
      return;
    }

    const previous = this.boardPromotionChains.get(file.path) ?? Promise.resolve(false);
    const next = previous
      .catch(() => false)
      .then(() => this.promoteFileToBoardViewWithRetry(file, preferredLeaf, 0));
    this.boardPromotionChains.set(file.path, next);
    void next.finally(() => {
      if (this.boardPromotionChains.get(file.path) === next) {
        this.boardPromotionChains.delete(file.path);
      }
    });
  }

  private async promoteFileToBoardViewWithRetry(
    file: TFile,
    preferredLeaf: WorkspaceLeaf | undefined,
    attempt: number,
  ): Promise<boolean> {
    const focused = await this.focusBoardFile(file, preferredLeaf);
    if (focused || attempt >= BOARD_VIEW_PROMOTION_MAX_ATTEMPTS) {
      return focused;
    }

    await new Promise((resolve) => {
      window.setTimeout(resolve, BOARD_VIEW_PROMOTION_RETRY_MS);
    });
    return this.promoteFileToBoardViewWithRetry(file, preferredLeaf, attempt + 1);
  }

  private async promoteOpenBoardLeaves(): Promise<void> {
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const view = leaf.view;
      if (!(view instanceof MarkdownView) || !view.file) {
        continue;
      }

      await this.focusBoardFile(view.file, leaf);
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

    const filePath = boardFilePathFromViewState((leaf.getViewState().state ?? {}) as Record<string, unknown>);
    return {
      viewType: view.getViewType(),
      filePath: filePath ?? undefined,
    };
  }

  private async focusBoardFile(file: TFile, preferredLeaf?: WorkspaceLeaf): Promise<boolean> {
    if (file.extension !== "md") {
      return false;
    }

    const content = await this.app.vault.cachedRead(file);
    if (!isAgentKanbanBoard(content)) {
      return false;
    }

    const primaryLeaf = this.consolidateBoardLeaves(file.path);
    if (primaryLeaf) {
      this.detachRedundantBoardOpenLeaf(preferredLeaf, file.path, primaryLeaf);
      this.app.workspace.revealLeaf(primaryLeaf);
      return true;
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
      if (view instanceof AgentKanbanView && !view.hasFile(file)) {
        await view.setFile(file);
      }

      this.consolidateBoardLeaves(file.path, leaf);
      this.detachRedundantBoardOpenLeaf(preferredLeaf, file.path, leaf);
      this.app.workspace.revealLeaf(leaf);
      return true;
    }

    if (viewType !== "markdown") {
      return false;
    }

    const existingAfterWait = this.consolidateBoardLeaves(file.path);
    if (existingAfterWait) {
      this.detachRedundantBoardOpenLeaf(leaf, file.path, existingAfterWait);
      this.detachRedundantBoardOpenLeaf(preferredLeaf, file.path, existingAfterWait);
      this.app.workspace.revealLeaf(existingAfterWait);
      return true;
    }

    await leaf.setViewState({
      type: VIEW_TYPE_AGENT_KANBAN,
      state: { file: file.path },
      active: true,
    });

    const primary = this.consolidateBoardLeaves(file.path, leaf) ?? leaf;
    this.detachRedundantBoardOpenLeaf(preferredLeaf, file.path, primary);
    this.app.workspace.revealLeaf(primary);
    return true;
  }

  /** 合并同文件的多个看板 leaf，返回保留的主 leaf */
  private consolidateBoardLeaves(filePath: string, preferredPrimary?: WorkspaceLeaf): WorkspaceLeaf | null {
    const kanbanLeaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_AGENT_KANBAN);
    const snapshots = kanbanLeaves.map((leaf) => this.snapshotLeaf(leaf));
    const matchingIndices = findAgentKanbanLeafIndices(snapshots, filePath);

    if (matchingIndices.length === 0) {
      return null;
    }

    const preferredIndex =
      preferredPrimary !== undefined
        ? kanbanLeaves.indexOf(preferredPrimary)
        : -1;
    const primaryIndex = matchingIndices.includes(preferredIndex)
      ? preferredIndex
      : matchingIndices[0];

    for (const duplicateIndex of selectDuplicateAgentKanbanLeafIndices(
      matchingIndices,
      primaryIndex,
    )) {
      kanbanLeaves[duplicateIndex]?.detach();
    }

    return kanbanLeaves[primaryIndex] ?? null;
  }

  private detachRedundantBoardOpenLeaf(
    leaf: WorkspaceLeaf | undefined,
    filePath: string,
    keepLeaf: WorkspaceLeaf,
  ): void {
    if (!leaf || leaf === keepLeaf) {
      return;
    }

    const snapshot = this.snapshotLeaf(leaf);
    if (!isRedundantMarkdownLeafForBoard(snapshot, filePath)) {
      return;
    }

    leaf.detach();
  }

  private async checkAgentProviderConfig(): Promise<void> {
    try {
      const adapter = this.getAgentAdapter();
      await adapter.validateConfig();
      const path = this.settings.agentProvider === "cursor" ? this.settings.cursorPath : this.settings.codexPath;
      new Notice(`Agent Provider 配置可用：${path}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      new Notice(message);
    }
  }
}
