import { accessSync, constants, existsSync } from "fs";
import { delimiter, dirname, join, resolve } from "path";
import { homedir } from "os";

const EXTRA_SEARCH_DIRS = [
  "/opt/homebrew/bin",
  "/usr/local/bin",
  join(homedir(), ".cursor"),
  join(homedir(), ".local/bin"),
];

export function discoverCursorPath(): string {
  for (const dir of EXTRA_SEARCH_DIRS) {
    const candidate = join(dir, "cursor-agent");
    if (isExecutable(candidate)) {
      return candidate;
    }
  }

  return "cursor-agent";
}

export function validateCursorPath(cursorPath: string): void {
  resolveCursorPath(cursorPath);
}

export function resolveCursorPath(
  cursorPath: string,
  envPath = process.env.PATH ?? "",
  extraSearchDirs = EXTRA_SEARCH_DIRS,
): string {
  const command = cursorPath.trim();
  if (!command) {
    throw new Error("Cursor 命令不能为空。");
  }

  if (looksLikePath(command)) {
    const resolved = expandHome(command);
    if (!existsSync(resolved)) {
      throw new Error(`Cursor 命令不存在：${resolved}`);
    }
    if (!isExecutable(resolved)) {
      throw new Error(`Cursor 命令不可执行：${resolved}`);
    }
    return resolved;
  }

  const resolvedFromPath = findExecutable(command, envPath, extraSearchDirs);
  if (resolvedFromPath) {
    return resolvedFromPath;
  }

  throw new Error(`Cursor 命令不存在：${command}。请在设置中填写完整路径，例如 /opt/homebrew/bin/cursor-agent。`);
}

/** 插件非交互启动 cursor-agent 时的参数（需 --trust 跳过工作区信任提示） */
export function buildCursorAgentArgs(prompt: string): string[] {
  return ["--trust", "-p", prompt, "--output-format", "text"];
}

/** handoff：在终端中启动交互式 Agent（支持 Plan 模式）；不可使用 --trust（仅 -p 模式支持） */
export function buildCursorHandoffArgs(input: {
  workspace: string;
  chatId: string;
  prompt: string;
  usePlan?: boolean;
}): string[] {
  const args = ["--workspace", input.workspace, "--resume", input.chatId];
  if (input.usePlan) {
    args.push("--plan");
  }
  args.push(input.prompt);
  return args;
}

export function formatCursorAgentCommand(resolvedCursorPath: string): string {
  return `${resolvedCursorPath} --trust -p <prompt> --output-format text`;
}

export function formatCursorHandoffShellCommand(resolvedCursorPath: string, args: string[]): string {
  return [resolvedCursorPath, ...args.map(shellQuote)].join(" ");
}

/** 生成交接脚本：prompt 用 heredoc，避免 AppleScript / shell 引号问题 */
export function buildCursorHandoffShellScript(input: {
  resolvedCursorPath: string;
  cwd: string;
  chatId: string;
  prompt: string;
  usePlan?: boolean;
}): string {
  const delimiter = chooseHeredocDelimiter(input.prompt);
  const execParts = [
    shellQuote(input.resolvedCursorPath),
    "--workspace",
    shellQuote(input.cwd),
    "--resume",
    shellQuote(input.chatId),
  ];
  if (input.usePlan) {
    execParts.push("--plan");
  }

  return [
    "#!/usr/bin/env bash",
    "set -euo pipefail",
    `cd ${shellQuote(input.cwd)}`,
    `PROMPT=$(cat <<'${delimiter}'`,
    input.prompt,
    delimiter,
    ")",
    `exec ${execParts.join(" ")} -- "$PROMPT"`,
    "",
  ].join("\n");
}

function chooseHeredocDelimiter(body: string): string {
  const base = "AGENT_KANBAN_PROMPT";
  if (!body.includes(base)) {
    return base;
  }

  for (let index = 0; index < 100; index += 1) {
    const candidate = `${base}_${index}`;
    if (!body.includes(candidate)) {
      return candidate;
    }
  }

  return `${base}_FALLBACK`;
}

export function shellQuote(value: string): string {
  if (/^[A-Za-z0-9_./:@%+=,-]+$/.test(value)) {
    return value;
  }

  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export function buildCursorSpawnEnv(
  resolvedCursorPath: string,
  env: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  return {
    ...env,
    PATH: prependPathEntries(env.PATH ?? "", [dirname(resolvedCursorPath), ...EXTRA_SEARCH_DIRS]),
  };
}

function findExecutable(command: string, envPath: string, extraSearchDirs: string[]): string | undefined {
  const dirs = [...envPath.split(delimiter), ...extraSearchDirs].map((dir) => dir.trim()).filter(Boolean);
  const visited = new Set<string>();

  for (const dir of dirs) {
    if (visited.has(dir)) {
      continue;
    }
    visited.add(dir);

    const candidate = join(dir, command);
    if (isExecutable(candidate)) {
      return candidate;
    }
  }

  return undefined;
}

function looksLikePath(command: string): boolean {
  return command.includes("/") || command.includes("\\");
}

function expandHome(path: string): string {
  if (path === "~") {
    return homedir();
  }

  if (path.startsWith("~/")) {
    return resolve(homedir(), path.slice(2));
  }

  return resolve(path);
}

function isExecutable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function prependPathEntries(path: string, entries: string[]): string {
  const next: string[] = [];
  const seen = new Set<string>();

  for (const entry of [...entries, ...path.split(delimiter)]) {
    const normalized = entry.trim();
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    next.push(normalized);
  }

  return next.join(delimiter);
}
