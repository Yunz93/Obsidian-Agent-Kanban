import { ItemView, Menu, Modal, Notice, TFile, ViewStateResult, WorkspaceLeaf } from "obsidian";
import AgentKanbanPlugin from "../main";
import {
  AttentionKind,
  getAttentionBadgeLabel,
  getTaskAttentionKinds,
  getTaskCardSummaryLine,
  summarizeAttention,
  taskMatchesAttentionFilter,
} from "../board/attention";
import { recoverStaleRunStatuses } from "../board/recoverStaleRuns";
import { columnTitleForRunStatus } from "../board/runWorkflow";
import { getTaskActions, TaskActionId } from "../board/taskActions";
import { BoardState, AgentTask, RunStatus } from "../board/types";
import {
  createDefaultBoardState,
  createId,
  deleteTask,
  findColumnByTitle,
  moveTaskToColumn,
  upsertTask,
} from "../board/boardState";
import { parseOrCreateBoard } from "../markdown/parseBoard";
import { serializeBoard } from "../markdown/serializeBoard";
import { renderTaskPrompt } from "../templates/renderTemplate";
import { getAgentProviderLabel, rememberWorkspaceHistory } from "../settings/settings";
import { commitAllChanges, getGitDiff, hasUncommittedChanges, isGitRepository } from "../workspace/gitWorkspace";
import { expandWorkspacePath } from "../board/workspacePath";
import { openCodexDesktop } from "../workspace/openAgentTerminal";
import { openCursorAgentSession, openWorkspaceInCursor } from "../workspace/openCursor";
import { openPathsInVsCode } from "../workspace/openVsCode";
import { TaskEditModal } from "./TaskEditModal";
import { RunConfirmModal } from "./RunConfirmModal";
import { CommitModal } from "./CommitModal";
import { ReviewModal } from "./ReviewModal";
import { getRunStatusLabel, getRunStatusLozengeClass } from "./formatIssueKey";
import { TaskDetailDialogModal } from "./TaskDetailDialogModal";
import { TaskRunHistoryDialogModal } from "./TaskRunHistoryDialogModal";

export const VIEW_TYPE_AGENT_KANBAN = "agent-kanban-view";

export class AgentKanbanView extends ItemView {
  private file?: TFile;
  private state?: BoardState;
  private lastFileHash?: string;
  /** 顶栏需关注筛选；再次点击同一 chip 则清除 */
  private activeAttentionFilter: AttentionKind | null = null;
  /** 已归档列默认折叠 */
  private archivedCollapsed = true;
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
    return this.file?.basename ?? "Agent Kanban";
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

    const activeTaskIds = this.collectActiveTaskIds();
    const { state: recovered, changed } = recoverStaleRunStatuses(this.state, {
      skipTaskIds: activeTaskIds,
    });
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

    const attentionChips = summarizeAttention(this.state);
    if (attentionChips.length > 0) {
      this.renderAttentionBar(root, attentionChips);
    } else {
      this.activeAttentionFilter = null;
    }

    const boardScroll = root.createDiv({ cls: "agent-kanban-board-scroll" });
    const board = boardScroll.createDiv({ cls: "agent-kanban-board" });
    for (const column of this.state.board.columns) {
      const isArchived = column.title === "已归档";
      const columnClasses = ["agent-kanban-column"];
      if (isArchived) {
        columnClasses.push("agent-kanban-column--archived");
        if (this.archivedCollapsed) {
          columnClasses.push("agent-kanban-column--archived-collapsed");
        }
      }

      const columnEl = board.createDiv({ cls: columnClasses.join(" ") });
      const header = columnEl.createDiv({
        cls: isArchived ? "agent-kanban-column-header agent-kanban-column-header--toggle" : "agent-kanban-column-header",
      });

      if (isArchived) {
        header.createSpan({
          cls: "agent-kanban-column-chevron",
          text: this.archivedCollapsed ? "▸" : "▾",
        });
        header.onClickEvent(() => {
          this.archivedCollapsed = !this.archivedCollapsed;
          this.render();
        });
      }

      header.createDiv({ cls: "agent-kanban-column-title", text: column.title });
      header.createSpan({
        cls: "agent-kanban-column-count",
        text: String(column.taskIds.length),
      });

      if (isArchived && this.archivedCollapsed) {
        continue;
      }

      const body = columnEl.createDiv({ cls: "agent-kanban-column-body" });
      this.bindColumnDropTarget(body, column.title);

      let visibleCount = 0;
      for (const taskId of column.taskIds) {
        const task = this.state.tasks[taskId];
        if (!task) {
          continue;
        }

        if (!taskMatchesAttentionFilter(task, column.title, this.activeAttentionFilter)) {
          continue;
        }

        visibleCount += 1;
        this.renderTaskCard(body, task, column.title);
      }

      if (column.taskIds.length === 0) {
        body.createDiv({ cls: "agent-kanban-empty", text: "暂无任务" });
      } else if (visibleCount === 0) {
        body.createDiv({ cls: "agent-kanban-empty", text: "无匹配任务" });
      }
    }
  }

  private renderAttentionBar(
    parent: HTMLElement,
    chips: ReturnType<typeof summarizeAttention>,
  ): void {
    const bar = parent.createDiv({ cls: "agent-kanban-attention-bar" });
    bar.createSpan({ cls: "agent-kanban-attention-label", text: "需关注" });

    const chipsEl = bar.createDiv({ cls: "agent-kanban-attention-chips" });
    for (const chip of chips) {
      const button = chipsEl.createEl("button", {
        cls: `agent-kanban-attention-chip agent-kanban-attention-chip--${chip.kind}`,
        text: `${chip.label} ${chip.count}`,
      });

      if (this.activeAttentionFilter === chip.kind) {
        button.addClass("agent-kanban-attention-chip--active");
      }

      button.onClickEvent(() => {
        this.activeAttentionFilter = this.activeAttentionFilter === chip.kind ? null : chip.kind;
        this.render();
      });
    }

    if (this.activeAttentionFilter) {
      bar
        .createEl("button", { cls: "agent-kanban-attention-clear", text: "清除筛选" })
        .onClickEvent(() => {
          this.activeAttentionFilter = null;
          this.render();
        });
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

  private renderTaskCard(parent: HTMLElement, task: AgentTask, columnTitle: string): void {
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
    top.createSpan({ cls: "agent-kanban-card-title", text: task.title });

    const attentionKinds = getTaskAttentionKinds(task, columnTitle);
    if (attentionKinds.length > 0) {
      const badges = top.createDiv({ cls: "agent-kanban-card-badges" });
      for (const kind of attentionKinds) {
        badges.createSpan({
          cls: `agent-kanban-attention-badge agent-kanban-attention-badge--${kind}`,
          text: getAttentionBadgeLabel(kind),
        });
      }
    } else {
      const lozengeClass = getRunStatusLozengeClass(task.runStatus);
      const lozengeLabel = getRunStatusLabel(task.runStatus);
      top.createSpan({ cls: `agent-kanban-lozenge ${lozengeClass}`, text: lozengeLabel });
    }

    const summaryLine = getTaskCardSummaryLine(task);
    if (summaryLine) {
      card.createDiv({ cls: "agent-kanban-card-summary", text: summaryLine });
    }

    const metaParts: string[] = [];
    if (task.agent) {
      metaParts.push(task.agent);
    }
    if (metaParts.length > 0) {
      const meta = card.createDiv({ cls: "agent-kanban-card-meta" });
      meta.createSpan({ cls: "agent-kanban-meta-tag", text: metaParts.join(" · ") });
    }

    const actions = card.createDiv({ cls: "agent-kanban-card-actions" });

    for (const action of getTaskActions(columnTitle, task)) {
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
        this.openTaskDetailDialog(task);
        return;
      case "toggleHistory":
        this.openTaskRunHistoryDialog(task);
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
      case "archive":
        await this.archiveTask(task);
        return;
      case "completeDevelopment":
        await this.completeDevelopment(task);
        return;
      case "reopenAgent":
        await this.reopenAgent(task);
        return;
      default:
        return;
    }
  }

  private openTaskDetailDialog(task: AgentTask): void {
    new TaskDetailDialogModal(this.app, task, this.plugin.runSessionTracker).open();
  }

  private openTaskRunHistoryDialog(task: AgentTask): void {
    new TaskRunHistoryDialogModal(this.app, task, this.plugin.runLogWriter).open();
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

        if (nextTask.workspace) {
          this.plugin.settings = rememberWorkspaceHistory(this.plugin.settings, nextTask.workspace);
          await this.plugin.saveSettings();
        }

        this.state = upsertTask(this.state, nextTask);
        await this.saveBoard();
        this.render();
      },
      task,
      this.plugin.settings.workspaceHistory,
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

  private async archiveTask(task: AgentTask): Promise<void> {
    await this.moveTask(task.id, "已归档");
    new Notice("任务已归档。");
  }

  private async confirmAndRun(task: AgentTask): Promise<void> {
    if (!task.workspace) {
      new Notice("请先为任务设置工作目录。");
      return;
    }

    const workspaceKey = await this.plugin.lockManager.normalizeWorkspaceKey(task.workspace);
    const conflict = this.plugin.lockManager.find("workspace", workspaceKey);
    const conflictMessage = conflict ? `同工作区已有任务运行：${conflict.taskId}` : undefined;

    const agentProvider = task.agent ?? this.plugin.settings.agentProvider;
    const agentProviderLabel = getAgentProviderLabel(this.plugin.settings, agentProvider);

    new RunConfirmModal(
      this.app,
      task,
      conflictMessage,
      agentProviderLabel,
      this.plugin.settings.executionMode,
      () => {
        void this.runTask(task, workspaceKey);
      },
    ).open();
  }

  private async runTask(task: AgentTask, workspaceKey: string): Promise<void> {
    if (!this.state || !this.file) {
      return;
    }

    const runId = createId("run");
    const prompt = renderTaskPrompt(task);

    this.plugin.runSessionTracker.begin(task.id, runId);
    this.render();
    new TaskDetailDialogModal(this.app, task, this.plugin.runSessionTracker).open();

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
        const agentProvider = task.agent ?? this.plugin.settings.agentProvider;
        const agentProviderLabel = getAgentProviderLabel(this.plugin.settings, agentProvider);

        try {
          const adapter = this.plugin.getAgentAdapter(agentProvider);
          const result = await adapter.startRun({
            task,
            runId,
            prompt,
            workspaceKey,
            sandbox: this.plugin.settings.defaultSandbox,
            executionMode: this.plugin.settings.executionMode,
            cursorHandoffUsePlan: this.plugin.settings.cursorHandoffUsePlan,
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

          const taskPatch: Partial<AgentTask> = {
            runStatus: result.run.status,
            lastRunId: runId,
            lastRunSummary: result.summary,
            lastRunLogPath: result.run.logPath,
            lastError: result.run.error,
          };

          if (result.run.agentId === "codex") {
            taskPatch.codexThreadId = result.run.threadId;
            taskPatch.codexTurnId = result.run.turnId;
          }

          if (result.run.agentId === "cursor") {
            taskPatch.cursorChatId = result.run.threadId;
          }

          if (result.handedOff?.openCommand) {
            taskPatch.agentHandoffCommand = result.handedOff.openCommand;
          }

          await this.updateTask(task.id, taskPatch);

          if (result.run.status === "failed" && result.run.error) {
            new Notice(result.run.error);
          }

          if (result.run.status === "in_session") {
            const column = this.state?.board.columns.find((item) => item.title === "开发中");
            if (column && task.columnId !== column.id) {
              await this.moveTask(task.id, "开发中");
            }
          }

          if (result.handedOff) {
            new Notice(`已创建 ${agentProviderLabel} session，请在原生 GUI 中继续。`);
          }

          if (
            !result.handedOff &&
            result.run.status === "succeeded" &&
            this.plugin.settings.autoMoveToReview
          ) {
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
          new Notice(`${agentProviderLabel} 启动失败：${message}`);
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
        new Notice("工作区没有未提交修改，已在外部编辑器打开工作目录。");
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

  private async completeDevelopment(task: AgentTask): Promise<void> {
    const agentProvider = task.agent ?? this.plugin.settings.agentProvider;

    try {
      if (agentProvider === "codex" && task.codexThreadId) {
        await this.plugin.codexAdapter.assertThreadIdle(task.codexThreadId);
        if (task.lastRunLogPath) {
          await this.plugin.codexAdapter.syncSessionDialog(task.codexThreadId, task.lastRunLogPath);
        }
      }

      if (agentProvider === "cursor" && task.cursorChatId && task.workspace && task.lastRunLogPath) {
        await this.plugin.cursorAdapter.syncSessionDialog(
          task.cursorChatId,
          expandWorkspacePath(task.workspace),
          task.lastRunLogPath,
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      new Notice(message);
      return;
    }

    await this.moveTask(task.id, "待 review");
    await this.updateTask(task.id, {
      runStatus: "succeeded",
      reviewStatus: "pending",
    });
    new Notice("任务已移至「待 review」，请进行人工 review。");
  }

  private async reopenAgent(task: AgentTask): Promise<void> {
    const agentProvider = task.agent ?? this.plugin.settings.agentProvider;

    try {
      if (agentProvider === "cursor") {
        if (!task.workspace) {
          new Notice("请先为任务设置工作目录。");
          return;
        }

        const workspace = expandWorkspacePath(task.workspace);
        if (task.cursorChatId) {
          await openCursorAgentSession({ workspacePath: workspace, chatId: task.cursorChatId });
          new Notice(`已在 Cursor 中恢复 session：${task.cursorChatId.slice(0, 8)}…`);
        } else {
          await openWorkspaceInCursor(workspace);
          new Notice("已在 Cursor 中打开工作区。");
        }
        return;
      }

      await openCodexDesktop();
      const hint = task.codexThreadId
        ? `请在 Codex 中打开 thread：${task.codexThreadId}`
        : "请在 Codex Desktop 中继续该任务。";
      new Notice(hint);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      new Notice(`打开 Agent 失败：${message}`);
    }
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

  private collectActiveTaskIds(): string[] {
    const taskIds = new Set<string>();
    for (const taskId of this.plugin.runSessionTracker.getActiveTaskIds()) {
      taskIds.add(taskId);
    }
    for (const taskId of this.plugin.lockManager.getActiveTaskIds()) {
      taskIds.add(taskId);
    }
    return [...taskIds];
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
