import { ChildProcessWithoutNullStreams, spawn } from "child_process";
import { createInterface } from "readline";
import { buildCodexSpawnEnv, resolveCodexLaunchCommand } from "./codexCommand";
import { formatJsonRpcError } from "./jsonRpcError";

const DEFAULT_TURN_TIMEOUT_MS = 60 * 60 * 1000;

type JsonRpcId = number;

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
}

export interface AppServerThread {
  id: string;
  path?: string | null;
}

export interface AppServerTurn {
  id: string;
  status: "completed" | "interrupted" | "failed" | "inProgress";
  error?: unknown;
}

export interface CodexAppServerEvents {
  onEvent?: (event: unknown) => void;
  onAgentMessage?: (delta: string) => void;
}

export class CodexAppServerClient {
  private process?: ChildProcessWithoutNullStreams;
  private nextId = 1;
  private pending = new Map<JsonRpcId, PendingRequest>();
  private turnCompletionResolvers = new Map<string, (turn: AppServerTurn) => void>();
  private stderr = "";
  private launchDescription = "";

  constructor(
    private codexPath: string,
    private events: CodexAppServerEvents = {},
  ) {}

  async connect(): Promise<void> {
    const launch = resolveCodexLaunchCommand(this.codexPath);
    this.launchDescription = [launch.executable, ...launch.argsPrefix, "app-server"].join(" ");

    this.process = spawn(launch.executable, [...launch.argsPrefix, "app-server"], {
      stdio: ["pipe", "pipe", "pipe"],
      env: buildCodexSpawnEnv(launch.resolvedCodexPath),
    });

    this.process.stderr.on("data", (chunk: Buffer) => {
      this.stderr += chunk.toString();
    });

    this.process.on("error", (error) => {
      const detail = error instanceof Error ? error.message : String(error);
      this.rejectAll(new Error(`spawn 失败 [${this.launchDescription}]: ${detail}`));
    });

    this.process.on("close", (code) => {
      if (this.pending.size > 0) {
        this.rejectAll(
          new Error(
            `Codex app-server 已关闭 [${this.launchDescription}] 退出码=${code ?? "unknown"} stderr=${this.stderr.trim()}`,
          ),
        );
      }
    });

    const reader = createInterface({
      input: this.process.stdout,
      crlfDelay: Infinity,
    });

    reader.on("line", (line) => this.handleLine(line));

    await this.request("initialize", {
      clientInfo: {
        name: "agent-kanban",
        title: "Agent Kanban",
        version: "0.1.0",
      },
      capabilities: {
        experimentalApi: true,
      },
    });

    this.notify("initialized");
  }

  async startThread(input: { cwd: string; sandbox: "read-only" | "workspace-write" }): Promise<AppServerThread> {
    const response = (await this.request("thread/start", {
      cwd: input.cwd,
      approvalPolicy: "on-request",
      sandbox: input.sandbox,
      ephemeral: true,
      sessionStartSource: "startup",
      threadSource: "user",
    })) as { thread?: AppServerThread };

    if (!response.thread?.id) {
      throw new Error("Codex GUI 未返回 thread id。");
    }

    return response.thread;
  }

  async startTurn(input: {
    threadId: string;
    prompt: string;
    cwd: string;
    sandbox: "read-only" | "workspace-write";
  }): Promise<AppServerTurn> {
    const response = (await this.request("turn/start", {
      threadId: input.threadId,
      cwd: input.cwd,
      sandboxPolicy: input.sandbox === "read-only"
        ? { type: "readOnly", networkAccess: false }
        : {
            type: "workspaceWrite",
            writableRoots: [input.cwd],
            networkAccess: false,
            excludeTmpdirEnvVar: false,
            excludeSlashTmp: false,
          },
      input: [
        {
          type: "text",
          text: input.prompt,
          text_elements: [],
        },
      ],
    })) as { turn?: AppServerTurn };

    if (!response.turn?.id) {
      throw new Error("Codex GUI 未返回 turn id。");
    }

    if (response.turn.status !== "inProgress") {
      return response.turn;
    }

    return this.waitForTurnCompletion(response.turn.id);
  }

  close(): void {
    for (const [turnId, resolver] of this.turnCompletionResolvers) {
      resolver({ id: turnId, status: "failed", error: { message: "Codex app-server 连接已关闭。" } });
    }
    this.turnCompletionResolvers.clear();

    this.process?.stdin.end();
    this.process?.kill();
  }

  getStderr(): string {
    return this.stderr;
  }

  private request(method: string, params: unknown): Promise<unknown> {
    if (!this.process) {
      return Promise.reject(new Error("Codex app-server client 尚未连接。"));
    }

    const id = this.nextId;
    this.nextId += 1;

    const message = {
      jsonrpc: "2.0",
      id,
      method,
      params,
    };

    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.process?.stdin.write(`${JSON.stringify(message)}\n`);
    });
  }

  private notify(method: string): void {
    this.process?.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method })}\n`);
  }

  private handleLine(line: string): void {
    if (!line.trim()) {
      return;
    }

    let message: Record<string, unknown>;
    try {
      message = JSON.parse(line) as Record<string, unknown>;
    } catch {
      this.events.onEvent?.({ raw: line });
      return;
    }

    this.events.onEvent?.(message);

    if (typeof message.id === "number") {
      const pending = this.pending.get(message.id);
      if (!pending) {
        return;
      }

      this.pending.delete(message.id);
      if (message.error) {
        pending.reject(new Error(formatJsonRpcError(message.error)));
      } else {
        pending.resolve(message.result);
      }
      return;
    }

    this.handleNotification(message);
  }

  private handleNotification(message: Record<string, unknown>): void {
    if (message.method === "item/agentMessage/delta") {
      const params = message.params as { delta?: string } | undefined;
      if (params?.delta) {
        this.events.onAgentMessage?.(params.delta);
      }
      return;
    }

    if (message.method === "turn/completed") {
      const params = message.params as { turn?: AppServerTurn } | undefined;
      const turn = params?.turn;
      if (turn?.id) {
        const resolver = this.turnCompletionResolvers.get(turn.id);
        if (resolver) {
          this.turnCompletionResolvers.delete(turn.id);
          resolver(turn);
        }
      }
    }
  }

  private waitForTurnCompletion(turnId: string, timeoutMs = DEFAULT_TURN_TIMEOUT_MS): Promise<AppServerTurn> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.turnCompletionResolvers.delete(turnId);
        reject(new Error(`等待 Codex turn 完成超时（${timeoutMs}ms）。请检查 Codex GUI 是否仍在运行。`));
      }, timeoutMs);

      this.turnCompletionResolvers.set(turnId, (turn) => {
        clearTimeout(timeout);
        resolve(turn);
      });
    });
  }

  private rejectAll(error: Error): void {
    for (const pending of this.pending.values()) {
      pending.reject(error);
    }
    this.pending.clear();

    for (const [turnId, resolver] of this.turnCompletionResolvers) {
      resolver({ id: turnId, status: "failed", error: { message: error.message } });
    }
    this.turnCompletionResolvers.clear();
  }
}
