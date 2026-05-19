import { ItemView, Menu, Modal, Notice, TFile, ViewStateResult, WorkspaceLeaf } from "obsidian";
import AgentKanbanPlugin from "../main";
import { recoverStaleRunStatuses } from "../board/recoverStaleRuns";
import { columnTitleForRunStatus } from "../board/runWorkflow";
import { getTaskActions, shouldShowExpandPanel, TaskActionId } from "../board/taskActions";
import { BoardState, AgentTask, RunStatus } from "../board/types";
import {
  createDefaultBoardState,
  createId,
  deleteTask,
  findColumnByTitle,
  moveTaskToColumn,
  upsertTask,
} from "../board/boardState";
import { expandWorkspacePath } from "../board/workspacePath";
import { parseOrCreateBoard } from "../markdown/parseBoard";
import { serializeBoard } from "../markdown/serializeBoard";
import { renderTaskPrompt } from "../templates/renderTemplate";
import { getAgentProviderLabel } from "../settings/settings";
import { commitAllChanges, getGitDiff, hasUncommittedChanges, isGitRepository } from "../workspace/gitWorkspace";
import { openPathsInVsCode } from "../workspace/openVsCode";
import { TaskEditModal } from "./TaskEditModal";
import { RunConfirmModal } from "./RunConfirmModal";
import { CommitModal } from "./CommitModal";
import { ReviewModal } from "./ReviewModal";
import { renderRunHistoryList } from "./runHistoryPanel";
import { openRunLogDirectory } from "../runs/openRunLogDirectory";
import { formatIssueKey, getRunStatusLabel, getRunStatusLozengeClass } from "./formatIssueKey";

export const VIEW_TYPE_AGENT_KANBAN = "agent-kanban-view";

export class AgentKanbanView extends ItemView {
  private file?: TFile;
  private state?: BoardState;
  private lastFileHash?: string;
  private detailExpandedTaskIds = new Set<string>();
  private historyExpandedTaskIds = new Set<string>();
  private outputElements = new Map<string, HTMLElement>();
  private streamUnsubscribers: Array<() => void> = [];

  constructor(
    leaf: WorkspaceLeaf,
    private plugin: AgentKanbanPlugin,
  ) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE_AGENT_KANBAN;
  }

  getDisplayText(): string {
    return "Agent Kanban";
  }

  async setFile(file: TFile): Promise<void> {
    this.file = file;
    await this.loadBoard();
  }

  hasFile(file: TFile): boolean {
    return this.file?.path === file.path;
  }

  getState(): Record<string, unknown> {
    return { file: this.file?.path };
  }

  async setState(state: unknown, result: ViewStateResult): Promise<void> {
    const filePath = typeof state === "object" && state !== null && "file" in state ? state.file : undefined;
    if (typeof filePath === "string" && filePath.length > 0) {
      const abstractFile = this.app.vault.getAbstractFileByPath(filePath);
      if (abstractFile instanceof TFile) {
        await this.setFile(abstractFile);
      }
    }

    result.history = true;
  }

  async onOpen(): Promise<void> {
    this.containerEl.addClass("agent-kanban-view");
    this.registerBoardFileWatcher();
    this.render();
  }

  async onClose(): Promise<void> {
    this.clearStreamSubscriptions();
  }

  private registerBoardFileWatcher(): void {
    this.registerEvent(
      this.app.vault.on("modify", (file) => {
        if (!this.file || file.path !== this.file.path) {
          return;
        }

        void this.onBoardFileModified();
      }),
    );
  }

  private async onBoardFileModified(): Promise<void> {
    if (!this.file) {
      return;
    }

    const content = await this.app.vault.read(this.file);
    const hash = hashContent(content);
    if (hash === this.lastFileHash) {
      return;
    }

    this.lastFileHash = hash;
    this.state = parseOrCreateBoard(content, this.file.path);
    this.render();
    new Notice("看板文件已更新，已自动刷新。");
  }

  async loadBoard(): Promise<void> {
    if (!this.file) {
      this.state = createDefaultBoardState("Agent Kanban", "");
      this.render();
      return;
    }

    const content = await this.app.vault.read(this.file);
    this.state = parseOrCreateBoard(content, this.file.path);

    const { state: recovered, changed } = recoverStaleRunStatuses(this.state);
    if (changed) {
      this.state = recovered;
      const saved = await this.saveBoard();
      if (saved) {
        new Notice("已将会话中断的运行中任务标记为「未知」，请确认后重试。");
      }
    } else {
      this.lastFileHash = hashContent(content);
    }

    this.render();
  }

  private async saveBoard(): Promise<boolean> {
    if (!this.file || !this.state) {
      return false;
    }

    const currentContent = await this.app.vault.read(this.file);
    const currentHash = hashContent(currentContent);
    if (this.lastFileHash && currentHash !== this.lastFileHash) {
      new Notice("看板文件已被外部修改，已阻止覆盖。请刷新后重试。");
      return false;
    }

    const nextContent = serializeBoard(this.state);
    await this.app.vault.modify(this.file, nextContent);
    this.lastFileHash = hashContent(nextContent);
    return true;
  }

  private render(): void {
    this.clearStreamSubscriptions();
    this.outputElements.clear();

    const root = this.containerEl.children[1] as HTMLElement;
    root.empty();
    root.addClass("agent-kanban-view");

    const toolbar = root.createDiv({ cls: "agent-kanban-toolbar" });
    toolbar.createEl("h2", {
      cls: "agent-kanban-board-title",
      text: this.state?.board.title ?? "Agent Kanban",
    });
    const toolbarActions = toolbar.createDiv({ cls: "agent-kanban-toolbar-actions" });

    toolbarActions.createEl("button", { text: "刷新" }).onClickEvent(() => {
      void this.loadBoard();
    });

    toolbarActions.createEl("button", { text: "新增任务", cls: "mod-cta" }).onClickEvent(() => {
      const column = this.state ? findColumnByTitle(this.state, "待办") : undefined;
      if (column) {
        this.openTaskModal(column.id);
      }
    });

    if (!this.state) {
      root.createDiv({ text: "尚未打开 Agent Kanban 文件。", cls: "agent-kanban-empty" });
      return;
    }

    const boardScroll = root.createDiv({ cls: "agent-kanban-board-scroll" });
    const board = boardScroll.createDiv({ cls: "agent-kanban-board" });
    const boardTitle = this.state.board.title;

    for (const column of this.state.board.columns) {
      const columnEl = board.createDiv({ cls: "agent-kanban-column" });
      const header = columnEl.createDiv({ cls: "agent-kanban-column-header" });
      header.createDiv({ cls: "agent-kanban-column-title", text: column.title });
      header.createSpan({
        cls: "agent-kanban-column-count",
        text: String(column.taskIds.length),
      });

      const body = columnEl.createDiv({ cls: "agent-kanban-column-body" });
      this.bindColumnDropTarget(body, column.title);

      if (column.taskIds.length === 0) {
        body.createDiv({ cls: "agent-kanban-empty", text: "暂无任务" });
      }

      for (const taskId of column.taskIds) {
        const task = this.state.tasks[taskId];
        if (task) {
          this.renderTaskCard(body, task, boardTitle, column.title);
        }
      }
    }
  }

  private bindColumnDropTarget(body: HTMLElement, columnTitle: string): void {
    body.addEventListener("dragover", (event) => {
      if (!event.dataTransfer?.types.includes("text/agent-kanban-task-id")) {
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      body.addClass("agent-kanban-column-body--drop");
    });

    body.addEventListener("dragleave", (event) => {
      if (event.target === body) {
        body.removeClass("agent-kanban-column-body--drop");
      }
    });

    body.addEventListener("drop", (event) => {
      event.preventDefault();
      body.removeClass("agent-kanban-column-body--drop");
      const taskId = event.dataTransfer?.getData("text/agent-kanban-task-id");
      if (!taskId) {
        return;
      }

      void this.moveTask(taskId, columnTitle);
    });
  }

  private renderTaskCard(
    parent: HTMLElement,
    task: AgentTask,
    boardTitle: string,
    columnTitle: string,
  ): void {
    const card = parent.createDiv({ cls: "agent-kanban-card" });
    card.dataset.taskId = task.id;

    const isActive = task.runStatus === "running" || task.runStatus === "queued";
    if (!isActive) {
      card.setAttribute("draggable", "true");
      card.addEventListener("dragstart", (event) => {
        if (!event.dataTransfer) {
          return;
        }
        event.dataTransfer.setData("text/agent-kanban-task-id", task.id);
        event.dataTransfer.effectAllowed = "move";
        card.addClass("agent-kanban-card--dragging");
      });
      card.addEventListener("dragend", () => {
        card.removeClass("agent-kanban-card--dragging");
      });
    }

    const top = card.createDiv({ cls: "agent-kanban-card-top" });
    top.createSpan({ cls: "agent-kanban-issue-key", text: formatIssueKey(boardTitle, task.id) });

    const lozengeClass =
      columnTitle === "待 review" && task.reviewStatus === "pending"
        ? "agent-kanban-lozenge--review"
        : getRunStatusLozengeClass(task.runStatus);
    const lozengeLabel =
      columnTitle === "待 review" && task.reviewStatus === "pending"
        ? "待 review"
        : getRunStatusLabel(task.runStatus);
    top.createSpan({ cls: `agent-kanban-lozenge ${lozengeClass}`, text: lozengeLabel });

    card.createDiv({ cls: "agent-kanban-card-title", text: task.title });

    if (task.description) {
      card.createDiv({ cls: "agent-kanban-card-description", text: task.description });
    }

    const metaParts: string[] = [];
    if (task.agent) {
      metaParts.push(task.agent);
    }
    if (task.templateId) {
      metaParts.push(task.templateId);
    }
    if (metaParts.length > 0) {
      const meta = card.createDiv({ cls: "agent-kanban-card-meta" });
      meta.createSpan({ cls: "agent-kanban-meta-tag", text: metaParts.join(" · ") });
    }

    if (columnTitle === "待 review" && task.lastRunSummary) {
      card.createDiv({ cls: "agent-kanban-card-description", text: task.lastRunSummary });
    }

    const detailExpanded = this.detailExpandedTaskIds.has(task.id);
    const historyExpanded = this.historyExpandedTaskIds.has(task.id);
    const actions = card.createDiv({ cls: "agent-kanban-card-actions" });

    for (const action of getTaskActions(columnTitle, task, { detailExpanded, historyExpanded })) {
      const button = actions.createEl("button", {
        text: action.label,
        cls: action.primary ? "mod-cta" : undefined,
      });

      if (action.danger) {
        button.addClass("agent-kanban-button-danger");
      }

      button.onClickEvent(() => {
        void this.handleTaskAction(action.id, task, columnTitle);
      });
    }

    if (shouldShowExpandPanel(columnTitle, task, detailExpanded)) {
      this.renderDetailPanel(card, task);
    }

    if (columnTitle === "已完成" && historyExpanded) {
      this.renderHistoryPanel(card, task);
    }
  }

  private renderDetailPanel(card: HTMLElement, task: AgentTask): void {
    const panel = card.createDiv({ cls: "agent-kanban-card-expand" });
    const session = this.plugin.runSessionTracker.get(task.id);
    const outputEl = panel.createDiv({ cls: "agent-kanban-run-output" });

    const initialOutput = session?.output ?? "";
    if (initialOutput) {
      outputEl.textContent = initialOutput;
    } else if (task.lastRunLogPath) {
      void this.loadSummaryInto(outputEl, `${task.lastRunLogPath}/summary.md`);
    } else if (task.lastRunSummary) {
      outputEl.textContent = task.lastRunSummary;
    } else {
      outputEl.textContent = "等待 Codex 输出…";
    }

    if (task.lastError) {
      panel.createDiv({ cls: "agent-kanban-run-error", text: task.lastError });
    }

    if (session || task.runStatus === "running" || task.runStatus === "queued") {
      this.outputElements.set(task.id, outputEl);
      this.bindRunStream(task.id, outputEl);
    }

    if (task.lastRunLogPath) {
      panel
        .createEl("button", { text: "打开日志目录", cls: "agent-kanban-expand-link" })
        .onClickEvent(() => {
          void openRunLogDirectory(this.app, task.lastRunLogPath ?? "");
        });
    }
  }

  private renderHistoryPanel(card: HTMLElement, task: AgentTask): void {
    const panel = card.createDiv({ cls: "agent-kanban-card-expand agent-kanban-card-expand--history" });
    panel.createDiv({ cls: "agent-kanban-run-history-loading", text: "加载中…" });

    void this.plugin.runLogWriter.loadTaskRunIndex(task.id).then((entries) => {
      renderRunHistoryList(
        this.app,
        panel,
        entries,
        "暂无运行记录。执行任务后会在这里保留每次 run 的日志。",
      );
    });
  }

  private async handleTaskAction(actionId: TaskActionId, task: AgentTask, columnTitle: string): Promise<void> {
    switch (actionId) {
      case "edit":
        this.openTaskModal(task.columnId, task);
        return;
      case "execute":
      case "retry":
        await this.confirmAndRun(task);
        return;
      case "delete":
        this.confirmDeleteTask(task);
        return;
      case "toggleDetail":
        this.toggleDetailExpanded(task.id);
        return;
      case "toggleHistory":
        this.toggleHistoryExpanded(task.id);
        return;
      case "viewDiff":
        await this.viewTaskDiff(task);
        return;
      case "commit":
        this.openCommitModal(task);
        return;
      case "review":
        this.openReviewModal(task);
        return;
      default:
        return;
    }
  }

  private toggleDetailExpanded(taskId: string): void {
    if (this.detailExpandedTaskIds.has(taskId)) {
      this.detailExpandedTaskIds.delete(taskId);
    } else {
      this.detailExpandedTaskIds.add(taskId);
    }
    this.render();
  }

  private toggleHistoryExpanded(taskId: string): void {
    if (this.historyExpandedTaskIds.has(taskId)) {
      this.historyExpandedTaskIds.delete(taskId);
    } else {
      this.historyExpandedTaskIds.add(taskId);
    }
    this.render();
  }

  private confirmDeleteTask(task: AgentTask): void {
    const modal = new Modal(this.app);
    modal.titleEl.setText("删除任务");
    modal.contentEl.createEl("p", {
      text: `确认删除「${task.title}」？此操作不可撤销。`,
    });

    const actions = modal.contentEl.createDiv({ cls: "agent-kanban-form-actions" });
    actions.createEl("button", { text: "取消" }).onClickEvent(() => modal.close());
    actions.createEl("button", { text: "删除", cls: "mod-warning" }).onClickEvent(() => {
      void this.deleteTask(task.id);
      modal.close();
    });
    modal.open();
  }

  private async deleteTask(taskId: string): Promise<void> {
    if (!this.state) {
      return;
    }

    this.detailExpandedTaskIds.delete(taskId);
    this.historyExpandedTaskIds.delete(taskId);
    this.plugin.runSessionTracker.clear(taskId);
    this.state = deleteTask(this.state, taskId);
    await this.saveBoard();
    this.render();
    new Notice("任务已删除。");
  }

  private openTaskModal(columnId: string, task?: AgentTask): void {
    new TaskEditModal(
      this.app,
      columnId,
      this.plugin.settings,
      getAgentProviderLabel(this.plugin.settings),
      async ({ task: nextTask }) => {
        if (!this.state) {
          return;
        }

        this.state = upsertTask(this.state, nextTask);
        await this.saveBoard();
        this.render();
      },
      task,
    ).open();
  }

  private async moveTask(taskId: string, columnTitle: string): Promise<void> {
    if (!this.state) {
      return;
    }

    const column = findColumnByTitle(this.state, columnTitle);
    if (!column) {
      return;
    }

    this.state = moveTaskToColumn(this.state, taskId, column.id);
    await this.saveBoard();
    this.render();
  }

  private async confirmAndRun(task: AgentTask): Promise<void> {
    if (!task.workspace) {
      new Notice("请先为任务设置工作目录。");
      return;
    }

    const workspaceKey = await this.plugin.lockManager.normalizeWorkspaceKey(task.workspace);
    const conflict = this.plugin.lockManager.find("workspace", workspaceKey);
    const conflictMessage = conflict ? `同工作区已有任务运行：${conflict.taskId}` : undefined;

    new RunConfirmModal(this.app, task, workspaceKey, conflictMessage, () => {
      void this.runTask(task, workspaceKey);
    }).open();
  }

  private async runTask(task: AgentTask, workspaceKey: string): Promise<void> {
    if (!this.state || !this.file) {
      return;
    }

    const runId = createId("run");
    const prompt = renderTaskPrompt(task);

    this.plugin.runSessionTracker.begin(task.id, runId);
    this.detailExpandedTaskIds.add(task.id);
    this.render();

    const scheduleResult = this.plugin.scheduler.schedule({
      task,
      runId,
      workspaceKey,
      onStatus: (status) => {
        void this.handleRunStatusChange(task.id, status, runId);
      },
      execute: async () => {
        let finalOutput = "";
        let finalStatus: RunStatus = "failed";
        let finalError: string | undefined;

        try {
          const result = await this.plugin.codexAdapter.startRun({
            task,
            runId,
            prompt,
            workspaceKey,
            sandbox: this.plugin.settings.defaultSandbox,
            hooks: {
              onLogPathReady: (logPath) => {
                this.plugin.runSessionTracker.setLogPath(task.id, logPath);
              },
              onAgentMessage: (delta) => {
                this.plugin.runSessionTracker.appendOutput(task.id, delta);
              },
            },
          });

          finalOutput = result.summary;
          finalStatus = result.run.status;
          finalError = result.run.error;

          await this.updateTask(task.id, {
            runStatus: result.run.status,
            lastRunSummary: result.summary,
            lastRunLogPath: result.run.logPath,
            codexThreadId: result.run.threadId,
            codexTurnId: result.run.turnId,
            lastError: result.run.error,
          });

          if (result.run.status === "failed" && result.run.error) {
            new Notice(result.run.error);
            this.detailExpandedTaskIds.add(task.id);
          }

          if (result.run.status === "succeeded" && this.plugin.settings.autoMoveToReview) {
            await this.moveTask(task.id, "待 review");
            await this.updateTask(task.id, {
              reviewStatus: "pending",
            });
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          finalStatus = "failed";
          finalError = message;
          await this.updateTask(task.id, {
            runStatus: "failed",
            lastRunId: runId,
            lastError: message,
          });
          this.detailExpandedTaskIds.add(task.id);
          new Notice(`Codex 启动失败：${message}`);
        } finally {
          this.plugin.runSessionTracker.finish(task.id, {
            status: finalStatus,
            output: finalOutput || this.plugin.runSessionTracker.get(task.id)?.output || "",
            error: finalError,
          });
          this.render();
        }
      },
    });

    if (scheduleResult.status === "blocked") {
      this.plugin.runSessionTracker.clear(task.id);
      this.render();
      new Notice(scheduleResult.reason ?? "任务无法启动。");
    } else if (scheduleResult.status === "queued") {
      new Notice(scheduleResult.reason ?? "任务已加入队列。");
    }
  }

  private openReviewModal(task: AgentTask): void {
    new ReviewModal(
      this.app,
      () => {
        void this.approveTask(task);
      },
      (reason) => {
        void this.rejectTask(task, reason);
      },
    ).open();
  }

  private openCommitModal(task: AgentTask): void {
    new CommitModal(this.app, task, (message) => {
      void this.commitTask(task, message);
    }).open();
  }

  private async viewTaskDiff(task: AgentTask): Promise<void> {
    if (!task.workspace) {
      new Notice("请先为任务设置工作目录。");
      return;
    }

    const workspace = expandWorkspacePath(task.workspace);

    try {
      if (!(await isGitRepository(workspace))) {
        new Notice("工作目录不是 Git 仓库，无法查看 Diff。");
        return;
      }

      const diff = await getGitDiff(workspace);
      const diffPath = `.agent-kanban/diffs/${task.id}.diff`;
      await this.plugin.runLogWriter.writeText(diffPath, diff.trim() || "（无未提交修改）");

      const absDiff = this.getVaultAbsolutePath(diffPath);
      await openPathsInVsCode([workspace, absDiff]);

      if (!diff.trim()) {
        new Notice("工作区没有未提交修改，已在 VS Code 打开工作目录。");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      new Notice(`打开 Diff 失败：${message}`);
    }
  }

  private async commitTask(task: AgentTask, message: string): Promise<void> {
    if (!task.workspace) {
      new Notice("请先为任务设置工作目录。");
      return;
    }

    const workspace = expandWorkspacePath(task.workspace);

    try {
      if (!(await isGitRepository(workspace))) {
        new Notice("工作目录不是 Git 仓库，无法 Commit。");
        return;
      }

      if (!(await hasUncommittedChanges(workspace))) {
        new Notice("工作区没有可提交的修改。");
        return;
      }

      const output = await commitAllChanges(workspace, message);
      new Notice(output.split("\n")[0] || "已提交。");
    } catch (error) {
      const messageText = error instanceof Error ? error.message : String(error);
      new Notice(`Commit 失败：${messageText}`);
    }
  }

  private async approveTask(task: AgentTask): Promise<void> {
    await this.updateTask(task.id, {
      reviewStatus: "approved",
      runStatus: "succeeded",
    });
    await this.moveTask(task.id, "已完成");
  }

  private async rejectTask(task: AgentTask, reason: string): Promise<void> {
    await this.updateTask(task.id, {
      reviewStatus: "rejected",
      rejectionReason: reason,
      runStatus: "idle",
    });
    await this.moveTask(task.id, "开发中");
    new Notice("任务已驳回并移回「开发中」，可点击「重新执行」再次启动。");
  }

  private async handleRunStatusChange(taskId: string, status: RunStatus, runId: string): Promise<void> {
    if (status === "running" || status === "queued") {
      this.detailExpandedTaskIds.add(taskId);
    }

    await this.updateTask(taskId, {
      runStatus: status,
      lastRunId: runId,
    });

    const columnTitle = columnTitleForRunStatus(status);
    if (columnTitle) {
      await this.moveTask(taskId, columnTitle);
    }
  }

  private async updateTask(taskId: string, patch: Partial<AgentTask>): Promise<void> {
    if (!this.state) {
      return;
    }

    const task = this.state.tasks[taskId];
    if (!task) {
      return;
    }

    this.state = upsertTask(this.state, {
      ...task,
      ...patch,
    });

    await this.saveBoard();
    this.render();
  }

  private bindRunStream(taskId: string, outputEl: HTMLElement): void {
    const unsubscribe = this.plugin.runSessionTracker.subscribe(taskId, () => {
      const session = this.plugin.runSessionTracker.get(taskId);
      if (!session || !outputEl.isConnected) {
        return;
      }

      outputEl.textContent = session.output || "等待 Codex 输出…";
      outputEl.scrollTop = outputEl.scrollHeight;
    });

    this.streamUnsubscribers.push(unsubscribe);
  }

  private clearStreamSubscriptions(): void {
    for (const unsubscribe of this.streamUnsubscribers) {
      unsubscribe();
    }
    this.streamUnsubscribers = [];
  }

  private async loadSummaryInto(target: HTMLElement, summaryPath: string): Promise<void> {
    try {
      const exists = await this.app.vault.adapter.exists(summaryPath);
      if (!exists) {
        return;
      }

      target.textContent = await this.app.vault.adapter.read(summaryPath);
      target.scrollTop = target.scrollHeight;
    } catch {
      // 忽略读取失败，保留占位文案
    }
  }

  private getVaultAbsolutePath(vaultPath: string): string {
    const adapter = this.app.vault.adapter;
    if ("getBasePath" in adapter && typeof adapter.getBasePath === "function") {
      return `${adapter.getBasePath()}/${vaultPath}`;
    }

    return vaultPath;
  }
}

function hashContent(content: string): string {
  let hash = 0;
  for (let index = 0; index < content.length; index += 1) {
    hash = (hash * 31 + content.charCodeAt(index)) | 0;
  }
  return String(hash);
}
