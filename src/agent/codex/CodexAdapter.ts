import { App } from "obsidian";
import { AgentRun } from "../../board/types";
import { nowIso } from "../../board/boardState";
import { expandWorkspacePath } from "../../board/workspacePath";
import { AgentAdapter, AgentRunRequest, AgentRunResult } from "../types";
import { RunLogWriter } from "../../runs/runLogWriter";
import { resolveCodexPath, validateCodexPath } from "./codexCommand";
import { CodexAppServerClient } from "./CodexAppServerClient";
import { formatJsonRpcError } from "./jsonRpcError";

function formatTurnError(error: unknown): string {
  return formatJsonRpcError(error ?? "Codex turn failed");
}

export class CodexAdapter implements AgentAdapter {
  constructor(
    private app: App,
    private codexPath: string,
    private runLogWriter: RunLogWriter,
  ) {}

  updateCodexPath(codexPath: string): void {
    this.codexPath = codexPath;
  }

  async validateConfig(): Promise<void> {
    validateCodexPath(this.codexPath);
  }

  async startRun(request: AgentRunRequest): Promise<AgentRunResult> {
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

      await client.connect();

      // 每次 run 都启动新 thread：app-server 子进程在 close 后即销毁，旧 threadId 在下次会话无效
      // 不调用 thread/name/set：ephemeral 线程不持久化，命名会返回 "thread not found"
      const thread = await client.startThread({
        cwd,
        sandbox: request.sandbox,
      });
      threadId = thread.id;

      const turn = await client.startTurn({
        threadId,
        prompt: request.prompt,
        cwd,
        sandbox: request.sandbox,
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
