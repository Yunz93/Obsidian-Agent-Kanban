import { accessSync, constants, existsSync, readFileSync, realpathSync } from "fs";
import { delimiter, dirname, join } from "path";

const DEFAULT_CODEX_SEARCH_DIRS = ["/opt/homebrew/bin", "/usr/local/bin"];

/** 常见 Codex 安装位置；Obsidian GUI 下 fs 探测可能失败，仍可作为启动候选 */
export const CODEX_KNOWN_INSTALL_PATHS = [
  "/opt/homebrew/bin/codex",
  "/usr/local/bin/codex",
  "/opt/homebrew/lib/node_modules/@openai/codex/bin/codex.js",
  "/usr/local/lib/node_modules/@openai/codex/bin/codex.js",
] as const;

const CODEX_JS_BY_BIN: Record<string, string> = {
  "/opt/homebrew/bin/codex": "/opt/homebrew/lib/node_modules/@openai/codex/bin/codex.js",
  "/usr/local/bin/codex": "/usr/local/lib/node_modules/@openai/codex/bin/codex.js",
};

const NODE_KNOWN_PATHS = ["/opt/homebrew/bin/node", "/usr/local/bin/node"];

export interface CodexLaunchCommand {
  executable: string;
  argsPrefix: string[];
  resolvedCodexPath: string;
}

export type CodexAppServerMode = "standalone" | "proxy";

/** 解析 app-server 子命令参数：gui handoff 走 proxy 连接 Desktop */
export function resolveCodexAppServerArgs(mode: CodexAppServerMode): string[] {
  if (mode === "proxy") {
    return ["app-server", "proxy"];
  }

  return ["app-server"];
}

export function defaultCodexPathForPlatform(): string {
  if (process.platform === "darwin") {
    return "/opt/homebrew/bin/codex";
  }

  return "codex";
}

/** 探测本机 Codex 安装路径；探测失败时回退到平台默认值 */
export function discoverCodexPath(): string {
  for (const candidate of CODEX_KNOWN_INSTALL_PATHS) {
    if (candidate.endsWith(".js")) {
      continue;
    }

    if (pathExists(candidate)) {
      return candidate;
    }
  }

  return defaultCodexPathForPlatform();
}

export function buildCodexArgs(input: {
  workspace: string;
  sandbox: "read-only" | "workspace-write";
  summaryPath?: string;
}): string[] {
  const args = ["exec", "--json", "--cd", input.workspace, "--sandbox", input.sandbox];

  if (input.summaryPath) {
    args.push("--output-last-message", input.summaryPath);
  }

  args.push("-");
  return args;
}

export function validateCodexPath(codexPath: string): void {
  resolveCodexPath(codexPath);
}

export function resolveCodexPath(
  codexPath: string,
  envPath = process.env.PATH ?? "",
  extraSearchDirs = DEFAULT_CODEX_SEARCH_DIRS,
): string {
  const command = codexPath.trim();

  if (!command) {
    throw new Error("Codex 命令不能为空。");
  }

  if (hasPathSeparator(command)) {
    if (isKnownCodexInstallPath(command)) {
      return command;
    }

    if (!pathExists(command)) {
      throw new Error(`Codex 命令不存在：${command}`);
    }

    if (!isExecutable(command) && !command.endsWith(".js")) {
      throw new Error(`Codex 命令不可执行：${command}`);
    }

    return command;
  }

  const resolved =
    findExecutable(command, envPath, extraSearchDirs) ??
    findKnownCodexInstall(command) ??
    (command === "codex" ? defaultCodexPathForPlatform() : undefined);

  if (resolved) {
    return resolved;
  }

  throw new Error(`Codex 命令不存在：${command}。请在设置中填写完整路径，例如 /opt/homebrew/bin/codex。`);
}

/** 解析 Codex 启动命令；node 脚本在 GUI 环境下需显式用 node 执行，避免 /usr/bin/env 找不到 node */
export function resolveCodexLaunchCommand(
  codexPath: string,
  envPath = process.env.PATH ?? "",
  extraSearchDirs = DEFAULT_CODEX_SEARCH_DIRS,
): CodexLaunchCommand {
  const resolvedCodexPath = resolveCodexPath(codexPath, envPath, extraSearchDirs);
  const scriptPath = toNodeScriptPath(resolvedCodexPath);

  if (!scriptPath) {
    return {
      executable: resolvedCodexPath,
      argsPrefix: [],
      resolvedCodexPath,
    };
  }

  return {
    executable: resolveNodePath(envPath, extraSearchDirs),
    argsPrefix: [scriptPath],
    resolvedCodexPath,
  };
}

export function resolveNodePath(
  envPath = process.env.PATH ?? "",
  extraSearchDirs = DEFAULT_CODEX_SEARCH_DIRS,
  fallback = process.execPath,
): string {
  try {
    return resolveCodexPath("node", envPath, extraSearchDirs);
  } catch {
    for (const nodePath of NODE_KNOWN_PATHS) {
      if (isKnownCodexInstallPath(nodePath) || pathExists(nodePath)) {
        return nodePath;
      }
    }

    if (pathExists(fallback) && isExecutable(fallback)) {
      return fallback;
    }

    return NODE_KNOWN_PATHS[0] ?? fallback;
  }
}

export function buildCodexSpawnEnv(
  resolvedCodexPath: string,
  env: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  return {
    ...env,
    PATH: mergePath(env.PATH ?? "", [
      dirname(resolvedCodexPath),
      dirname(CODEX_JS_BY_BIN[resolvedCodexPath] ?? resolvedCodexPath),
      ...DEFAULT_CODEX_SEARCH_DIRS,
      ...NODE_KNOWN_PATHS.map(dirname),
    ]),
  };
}

function findKnownCodexInstall(command: string): string | undefined {
  if (command !== "codex") {
    return undefined;
  }

  for (const candidate of CODEX_KNOWN_INSTALL_PATHS) {
    if (candidate.endsWith(".js")) {
      continue;
    }

    if (pathExists(candidate)) {
      return candidate;
    }
  }

  return undefined;
}

function findExecutable(command: string, envPath: string, extraSearchDirs: string[]): string | undefined {
  const dirs = [...envPath.split(delimiter), ...extraSearchDirs]
    .map((dir) => dir.trim())
    .filter(Boolean);
  const visited = new Set<string>();

  for (const dir of dirs) {
    if (visited.has(dir)) {
      continue;
    }
    visited.add(dir);

    const candidate = join(dir, command);
    if (pathExists(candidate) && (isExecutable(candidate) || candidate.endsWith(".js"))) {
      return candidate;
    }
  }

  return undefined;
}

function isKnownCodexInstallPath(path: string): boolean {
  return (CODEX_KNOWN_INSTALL_PATHS as readonly string[]).includes(path) || path in CODEX_JS_BY_BIN;
}

function pathExists(path: string): boolean {
  try {
    return existsSync(path);
  } catch {
    return false;
  }
}

function mergePath(envPath: string, extraDirs: string[]): string {
  const merged: string[] = [];
  const visited = new Set<string>();

  for (const dir of [...envPath.split(delimiter), ...extraDirs]) {
    const trimmed = dir.trim();
    if (!trimmed || visited.has(trimmed)) {
      continue;
    }

    visited.add(trimmed);
    merged.push(trimmed);
  }

  return merged.join(delimiter);
}

function hasPathSeparator(command: string): boolean {
  return command.includes("/") || command.includes("\\");
}

function isExecutable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function toNodeScriptPath(commandPath: string): string | null {
  const mapped = CODEX_JS_BY_BIN[commandPath];
  if (mapped) {
    return mapped;
  }

  if (commandPath.endsWith(".js")) {
    return commandPath;
  }

  try {
    const realPath = realpathSync(commandPath);
    if (realPath.endsWith(".js")) {
      return realPath;
    }

    const header = readFileSync(realPath, { encoding: "utf8" }).slice(0, 256);
    if (/^#![^\n]*\bnode\b/m.test(header)) {
      return realPath;
    }
  } catch {
    const fallback = CODEX_JS_BY_BIN[commandPath];
    if (fallback) {
      return fallback;
    }
  }

  return null;
}
