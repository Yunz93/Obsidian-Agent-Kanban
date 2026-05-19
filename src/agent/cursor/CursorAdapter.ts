import { spawn } from "child_process";
import { AgentRun } from "../../board/types";
import { nowIso } from "../../board/boardState";
import { expandWorkspacePath } from "../../board/workspacePath";
import { RunLogWriter } from "../../runs/runLogWriter";
import { AgentAdapter, AgentRunRequest, AgentRunResult } from "../types";
import {
  buildCursorAgentArgs,
  buildCursorSpawnEnv,
  formatCursorAgentCommand,
  resolveCursorPath,
  validateCursorPath,
} from "./cursorCommand";

export class CursorAdapter implements AgentAdapter {
  constructor(
    private cursorPath: string,
    private runLogWriter: RunLogWriter,
  ) {}

  updateCursorPath(cursorPath: string): void {
    this.cursorPath = cursorPath;
  }

  async validateConfig(): Promise<void> {
    validateCursorPath(this.cursorPath);
  }

  async startRun(request: AgentRunRequest): Promise<AgentRunResult> {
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
