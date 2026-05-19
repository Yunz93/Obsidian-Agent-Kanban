import { execFile, spawn } from "child_process";
import { App } from "obsidian";
import { promisify } from "util";
import { AgentRun } from "../../board/types";
import { nowIso } from "../../board/boardState";
import { expandWorkspacePath } from "../../board/workspacePath";
import { AgentKanbanSettings } from "../../settings/settings";
import { appendDialogLine, SESSION_FILE, writeDialogLines } from "../../session/dialogIO";
import { AgentSessionMeta } from "../../session/dialogTypes";
import { readCursorChatDialogLines } from "../../session/cursorChatDialog";
import { openCursorAgentSession } from "../../workspace/openCursor";
import { RunLogWriter } from "../../runs/runLogWriter";
import { AgentAdapter, AgentRunRequest, AgentRunResult } from "../types";
import {
  buildCursorAgentArgs,
  buildCursorSpawnEnv,
  formatCursorAgentCommand,
  resolveCursorPath,
  validateCursorPath,
} from "./cursorCommand";

const execFileAsync = promisify(execFile);

export class CursorAdapter implements AgentAdapter {
  private settings: AgentKanbanSettings;

  constructor(
    private app: App,
    private cursorPath: string,
    private runLogWriter: RunLogWriter,
    settings: AgentKanbanSettings,
  ) {
    this.settings = settings;
  }

  updateCursorPath(cursorPath: string): void {
    this.cursorPath = cursorPath;
  }

  updateSettings(settings: AgentKanbanSettings): void {
    this.settings = settings;
  }

  async validateConfig(): Promise<void> {
    validateCursorPath(this.cursorPath);
  }

  /** 从 Cursor 本地 chat 存储同步全量对话到 run 目录 */
  async syncSessionDialog(chatId: string, workspace: string, runDir: string): Promise<void> {
    const lines = await readCursorChatDialogLines(workspace, chatId);
    if (lines.length > 0) {
      await writeDialogLines(this.app, runDir, lines);
    }
  }

  async startRun(request: AgentRunRequest): Promise<AgentRunResult> {
    const executionMode = request.executionMode ?? this.settings.executionMode;
    if (executionMode === "native_session") {
      return this.startNativeSessionRun(request);
    }

    return this.startWaitRun(request);
  }

  private async startNativeSessionRun(request: AgentRunRequest): Promise<AgentRunResult> {
    const resolvedCursorPath = resolveCursorPath(this.cursorPath);
    const startedAt = nowIso();
    const events: string[] = [];
    let runDir = "";
    let chatId: string | undefined;
    let error: string | undefined;

    const cwd = request.task.workspace
      ? expandWorkspacePath(request.task.workspace)
      : request.workspaceKey;

    try {
      runDir = await this.runLogWriter.createRunDir(request.task.id, request.runId);
      request.hooks?.onLogPathReady?.(runDir);
      await this.runLogWriter.writeText(`${runDir}/prompt.md`, request.prompt);

      chatId = await this.createChat(resolvedCursorPath);
      events.push(JSON.stringify({ provider: "cursor", mode: "native_session", chatId, cwd }));

      const session: AgentSessionMeta = {
        provider: "cursor",
        externalSessionId: chatId,
        workspace: cwd,
        taskId: request.task.id,
        runId: request.runId,
        startedAt,
      };
      await this.runLogWriter.writeText(`${runDir}/${SESSION_FILE}`, `${JSON.stringify(session, null, 2)}\n`);
      await appendDialogLine(this.app, runDir, { role: "user", content: request.prompt, ts: startedAt });

      if (chatId) {
        try {
          await openCursorAgentSession({ workspacePath: cwd, chatId });
        } catch {
          // 打开 IDE / resume 失败不阻断 session 创建
        }
      }
    } catch (caught) {
      error = caught instanceof Error ? caught.message : String(caught);
      events.push(JSON.stringify({ provider: "cursor", mode: "native_session", error }));
    }

    const endedAt = nowIso();
    const summary =
      error ??
      `已在 Cursor 创建 session（chat: ${chatId ?? "unknown"}）。请在 IDE Agent 中完成细化后，于看板点击「开发完成」。`;

    if (runDir) {
      await this.runLogWriter.writeText(`${runDir}/events.jsonl`, `${events.join("\n")}\n`);
      await this.runLogWriter.writeText(`${runDir}/summary.md`, summary);
    }

    const status = error ? "failed" : "in_session";
    const run: AgentRun = {
      id: request.runId,
      taskId: request.task.id,
      agentId: "cursor",
      workspaceKey: request.workspaceKey,
      startedAt,
      endedAt,
      status,
      summary,
      logPath: runDir || undefined,
      threadId: chatId,
      error,
    };

    if (runDir) {
      await this.runLogWriter.writeRunResult(runDir, run);
    }

    const result: AgentRunResult = { run, summary };
    if (!error && chatId) {
      result.handedOff = {
        provider: "cursor",
        kind: "cursor_chat",
        id: chatId,
        label: request.task.title,
        openCommand: `Cursor IDE · chat ${chatId}`,
      };
    }

    return result;
  }

  private async startWaitRun(request: AgentRunRequest): Promise<AgentRunResult> {
    const resolvedCursorPath = resolveCursorPath(this.cursorPath);
    const startedAt = nowIso();
    const events: string[] = [];
    let assistantMessage = "";
    let stderr = "";
    let runDir = "";
    let status: AgentRun["status"] = "failed";
    let error: string | undefined;

    const cwd = request.task.workspace
      ? expandWorkspacePath(request.task.workspace)
      : request.workspaceKey;

    try {
      runDir = await this.runLogWriter.createRunDir(request.task.id, request.runId);
      request.hooks?.onLogPathReady?.(runDir);
      await this.runLogWriter.writeText(`${runDir}/prompt.md`, request.prompt);

      if (request.sandbox === "read-only") {
        throw new Error("Cursor CLI 当前不支持插件侧强制 read-only sandbox，请切换为 workspace-write 后再运行。");
      }

      const result = await this.runCursorAgent({
        resolvedCursorPath,
        cwd,
        prompt: request.prompt,
        onStdout: (chunk) => {
          assistantMessage += chunk;
          request.hooks?.onAgentMessage?.(chunk);
          if (runDir) {
            void this.runLogWriter.writeText(`${runDir}/summary.md`, assistantMessage);
          }
        },
        onStderr: (chunk) => {
          stderr += chunk;
        },
      });

      events.push(JSON.stringify({ provider: "cursor", command: result.command, exitCode: result.exitCode }));
      status = result.exitCode === 0 ? "succeeded" : "failed";
      error = result.exitCode === 0 ? undefined : `Cursor CLI 退出码=${result.exitCode}${stderr.trim() ? ` stderr=${stderr.trim()}` : ""}`;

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
      events.push(JSON.stringify({ provider: "cursor", error }));
    }

    const endedAt = nowIso();
    const summary = assistantMessage.trim() || (status === "succeeded" ? "Cursor 任务已完成。" : "Cursor 任务启动或执行失败。");

    if (runDir) {
      await this.runLogWriter.writeText(`${runDir}/events.jsonl`, `${events.join("\n")}\n`);
      await this.runLogWriter.writeText(`${runDir}/summary.md`, summary);
      await this.runLogWriter.writeText(`${runDir}/stderr.log`, stderr);
    }

    const run: AgentRun = {
      id: request.runId,
      taskId: request.task.id,
      agentId: "cursor",
      workspaceKey: request.workspaceKey,
      startedAt,
      endedAt,
      status,
      summary,
      logPath: runDir || undefined,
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

  private async createChat(resolvedCursorPath: string): Promise<string> {
    const { stdout } = await execFileAsync(resolvedCursorPath, ["create-chat"], {
      env: buildCursorSpawnEnv(resolvedCursorPath),
    });
    const chatId = stdout.trim().split("\n").pop()?.trim();
    if (!chatId) {
      throw new Error("Cursor create-chat 未返回 chat id。");
    }

    return chatId;
  }

  private runCursorAgent(input: {
    resolvedCursorPath: string;
    cwd: string;
    prompt: string;
    onStdout: (chunk: string) => void;
    onStderr: (chunk: string) => void;
  }): Promise<{ command: string; exitCode: number }> {
    const args = buildCursorAgentArgs(input.prompt);
    const command = formatCursorAgentCommand(input.resolvedCursorPath);

    return new Promise((resolve, reject) => {
      let settled = false;
      const child = spawn(input.resolvedCursorPath, args, {
        cwd: input.cwd,
        env: buildCursorSpawnEnv(input.resolvedCursorPath),
        stdio: ["ignore", "pipe", "pipe"],
      });

      child.stdout.on("data", (chunk) => {
        input.onStdout(chunk.toString());
      });

      child.stderr.on("data", (chunk) => {
        input.onStderr(chunk.toString());
      });

      child.on("error", (caught) => {
        if (settled) {
          return;
        }
        settled = true;
        reject(new Error(`spawn 失败 [${command}]: ${caught.message}`));
      });

      child.on("close", (exitCode) => {
        if (settled) {
          return;
        }
        settled = true;
        resolve({
          command,
          exitCode: exitCode ?? 1,
        });
      });
    });
  }
}
