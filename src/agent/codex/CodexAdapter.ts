import { App } from "obsidian";
import { AgentRun } from "../../board/types";
import { nowIso } from "../../board/boardState";
import { expandWorkspacePath } from "../../board/workspacePath";
import { AgentKanbanSettings } from "../../settings/settings";
import { appendDialogLine, SESSION_FILE, writeDialogLines } from "../../session/dialogIO";
import { AgentSessionMeta } from "../../session/dialogTypes";
import { codexThreadToDialogLines, isCodexThreadIdle } from "../../session/codexThreadDialog";
import { openCodexDesktop } from "../../workspace/openAgentTerminal";
import { AgentAdapter, AgentRunRequest, AgentRunResult } from "../types";
import { RunLogWriter } from "../../runs/runLogWriter";
import { resolveCodexPath, validateCodexPath } from "./codexCommand";
import { CodexAppServerClient } from "./CodexAppServerClient";
import { formatJsonRpcError } from "./jsonRpcError";

function formatTurnError(error: unknown): string {
  return formatJsonRpcError(error ?? "Codex turn failed");
}

export class CodexAdapter implements AgentAdapter {
  private settings: AgentKanbanSettings;

  constructor(
    private app: App,
    private codexPath: string,
    private runLogWriter: RunLogWriter,
    settings: AgentKanbanSettings,
  ) {
    this.settings = settings;
  }

  updateCodexPath(codexPath: string): void {
    this.codexPath = codexPath;
  }

  updateSettings(settings: AgentKanbanSettings): void {
    this.settings = settings;
  }

  async validateConfig(): Promise<void> {
    validateCodexPath(this.codexPath);
  }

  async startRun(request: AgentRunRequest): Promise<AgentRunResult> {
    const executionMode = request.executionMode ?? this.settings.executionMode;
    if (executionMode === "native_session" && this.settings.codexLaunchMode === "gui") {
      return this.startNativeSessionRun(request);
    }

    return this.startWaitRun(request);
  }

  /** 开发完成前校验 Codex thread 已 idle */
  async assertThreadIdle(threadId: string): Promise<void> {
    const client = await this.connectProxyClient();
    try {
      const { thread } = await client.readThread(threadId, false);
      if (!isCodexThreadIdle(thread)) {
        throw new Error("Codex 仍在运行中（非 idle）。请待 Agent 完成当前 turn 后再点「开发完成」。");
      }
    } finally {
      client.close();
    }
  }

  /** 从 Codex 拉取 session 全量对话写入 run 目录 */
  async syncSessionDialog(threadId: string, runDir: string): Promise<void> {
    const client = await this.connectProxyClient();
    try {
      const { thread } = await client.readThread(threadId, true);
      const lines = codexThreadToDialogLines({ thread });
      await writeDialogLines(this.app, runDir, lines);
      await this.runLogWriter.writeText(`${runDir}/thread-read.json`, `${JSON.stringify({ thread }, null, 2)}\n`);
    } finally {
      client.close();
    }
  }

  private async connectProxyClient(): Promise<CodexAppServerClient> {
    const client = new CodexAppServerClient(resolveCodexPath(this.codexPath));
    await client.connect({ mode: "proxy" });
    return client;
  }

  private async startNativeSessionRun(request: AgentRunRequest): Promise<AgentRunResult> {
    const resolvedCodexPath = resolveCodexPath(this.codexPath);
    const startedAt = nowIso();
    const events: string[] = [];
    let runDir = "";
    let threadId: string | undefined;
    let turnId: string | undefined;
    let error: string | undefined;

    const cwd = request.task.workspace
      ? expandWorkspacePath(request.task.workspace)
      : request.workspaceKey;

    const client = new CodexAppServerClient(resolvedCodexPath, {
      onEvent: (event) => {
        events.push(JSON.stringify(event));
        request.hooks?.onEvent?.(event);
      },
      onAgentMessage: (delta) => {
        request.hooks?.onAgentMessage?.(delta);
      },
    });

    try {
      runDir = await this.runLogWriter.createRunDir(request.task.id, request.runId);
      request.hooks?.onLogPathReady?.(runDir);
      await this.runLogWriter.writeText(`${runDir}/prompt.md`, request.prompt);

      await client.connect({ mode: "proxy" });

      const thread = await client.startThread({
        cwd,
        sandbox: request.sandbox,
        ephemeral: false,
      });
      threadId = thread.id;

      try {
        await client.setThreadName(thread.id, request.task.title);
      } catch {
        // 命名失败不阻断
      }

      const turn = await client.startTurn({
        threadId: thread.id,
        prompt: request.prompt,
        cwd,
        sandbox: request.sandbox,
        waitFor: "started",
      });
      turnId = turn.id;

      const session: AgentSessionMeta = {
        provider: "codex",
        externalSessionId: thread.id,
        workspace: cwd,
        taskId: request.task.id,
        runId: request.runId,
        startedAt,
      };
      await this.runLogWriter.writeText(`${runDir}/${SESSION_FILE}`, `${JSON.stringify(session, null, 2)}\n`);
      await appendDialogLine(this.app, runDir, { role: "user", content: request.prompt, ts: startedAt });

      try {
        await openCodexDesktop();
      } catch {
        // 打开 Desktop 失败不阻断 session 创建
      }
    } catch (caught) {
      error = caught instanceof Error ? caught.message : String(caught);
    } finally {
      client.close();
    }

    const endedAt = nowIso();
    const summary =
      error ??
      `已在 Codex Desktop 创建 session（thread: ${threadId ?? "unknown"}）。请在 Agent GUI 内完成细化，idle 后于看板点击「开发完成」。`;

    if (runDir) {
      await this.runLogWriter.writeText(`${runDir}/events.jsonl`, `${events.join("\n")}\n`);
      await this.runLogWriter.writeText(`${runDir}/summary.md`, summary);
      await this.runLogWriter.writeText(`${runDir}/stderr.log`, client.getStderr());
    }

    const status = error ? "failed" : "in_session";
    const run: AgentRun = {
      id: request.runId,
      taskId: request.task.id,
      agentId: "codex",
      workspaceKey: request.workspaceKey,
      startedAt,
      endedAt,
      status,
      summary,
      logPath: runDir || undefined,
      threadId,
      turnId,
      error,
    };

    if (runDir) {
      await this.runLogWriter.writeRunResult(runDir, run);
    }

    const result: AgentRunResult = { run, summary };
    if (!error && threadId) {
      result.handedOff = {
        provider: "codex",
        kind: "codex_thread",
        id: threadId,
        label: request.task.title,
        openCommand: `Codex Desktop · thread ${threadId}`,
      };
    }

    return result;
  }

  private async startWaitRun(request: AgentRunRequest): Promise<AgentRunResult> {
    const resolvedCodexPath = resolveCodexPath(this.codexPath);
    const startedAt = nowIso();
    const events: string[] = [];
    let assistantMessage = "";
    let runDir = "";
    let threadId: string | undefined;
    let turnId: string | undefined;
    let status: AgentRun["status"] = "failed";
    let error: string | undefined;

    const cwd = request.task.workspace
      ? expandWorkspacePath(request.task.workspace)
      : request.workspaceKey;

    const client = new CodexAppServerClient(resolvedCodexPath, {
      onEvent: (event) => {
        events.push(JSON.stringify(event));
        request.hooks?.onEvent?.(event);
      },
      onAgentMessage: (delta) => {
        assistantMessage += delta;
        request.hooks?.onAgentMessage?.(delta);
        if (runDir) {
          void this.runLogWriter.writeText(`${runDir}/summary.md`, assistantMessage);
        }
      },
    });

    try {
      runDir = await this.runLogWriter.createRunDir(request.task.id, request.runId);
      request.hooks?.onLogPathReady?.(runDir);
      await this.runLogWriter.writeText(`${runDir}/prompt.md`, request.prompt);

      await client.connect({ mode: "standalone" });

      const thread = await client.startThread({
        cwd,
        sandbox: request.sandbox,
        ephemeral: true,
      });
      threadId = thread.id;

      const turn = await client.startTurn({
        threadId,
        prompt: request.prompt,
        cwd,
        sandbox: request.sandbox,
        waitFor: "completed",
      });
      turnId = turn.id;
      if (turn.status === "completed") {
        status = "succeeded";
      } else if (turn.status === "interrupted") {
        status = "cancelled";
      } else {
        status = "failed";
      }
      error = turn.status === "failed" ? formatTurnError(turn.error) : undefined;

      if (status === "succeeded" && assistantMessage.trim()) {
        await appendDialogLine(this.app, runDir, { role: "user", content: request.prompt, ts: startedAt });
        await appendDialogLine(this.app, runDir, {
          role: "assistant",
          content: assistantMessage.trim(),
          ts: nowIso(),
        });
      }
    } catch (caught) {
      error = caught instanceof Error ? caught.message : String(caught);
    } finally {
      client.close();
    }

    const endedAt = nowIso();
    const summary = assistantMessage.trim() || (status === "succeeded" ? "Codex 任务已完成。" : "Codex 任务启动或执行失败。");

    if (runDir) {
      await this.runLogWriter.writeText(`${runDir}/events.jsonl`, `${events.join("\n")}\n`);
      await this.runLogWriter.writeText(`${runDir}/summary.md`, summary);
      await this.runLogWriter.writeText(`${runDir}/stderr.log`, client.getStderr());
    }

    const run: AgentRun = {
      id: request.runId,
      taskId: request.task.id,
      agentId: "codex",
      workspaceKey: request.workspaceKey,
      startedAt,
      endedAt,
      status,
      summary,
      logPath: runDir || undefined,
      threadId,
      turnId,
      error,
    };

    if (runDir) {
      await this.runLogWriter.writeRunResult(runDir, run);
    }

    return {
      run,
      summary,
    };
  }
}
