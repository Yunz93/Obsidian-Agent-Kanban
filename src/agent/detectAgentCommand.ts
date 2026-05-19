import { AgentProvider } from "../settings/settings";
import { AgentKanbanSettings } from "../settings/settings";
import { discoverCodexPath, resolveCodexPath } from "./codex/codexCommand";
import { discoverCursorPath, resolveCursorPath } from "./cursor/cursorCommand";

export interface AgentCommandDetection {
  provider: AgentProvider;
  path: string;
  ok: boolean;
  message: string;
}

/** 是否适合在启动时用 discover 结果覆盖当前配置（裸命令或未填绝对路径） */
export function shouldAutoFillAgentCommandPath(currentPath: string, bareCommand: string): boolean {
  const trimmed = currentPath.trim();
  return !trimmed || trimmed === bareCommand || !trimmed.includes("/");
}

/** 探测 Codex 可执行路径；优先解析 hint，再扫描常见安装位置 */
export function detectCodexCommandPath(hint?: string): AgentCommandDetection {
  const candidates = uniqueNonEmpty([hint?.trim(), discoverCodexPath(), "codex"]);

  for (const candidate of candidates) {
    try {
      const resolved = resolveCodexPath(candidate);
      return {
        provider: "codex",
        path: resolved,
        ok: true,
        message: `已检测到 Codex：${resolved}`,
      };
    } catch {
      continue;
    }
  }

  const fallback = discoverCodexPath();
  return {
    provider: "codex",
    path: fallback,
    ok: false,
    message: `未在 PATH 或常见目录找到 codex。请在设置中填写完整路径（当前候选：${fallback}）。`,
  };
}

/** 探测 Cursor Agent 可执行路径 */
export function detectCursorCommandPath(hint?: string): AgentCommandDetection {
  const candidates = uniqueNonEmpty([hint?.trim(), discoverCursorPath(), "cursor-agent"]);

  for (const candidate of candidates) {
    try {
      const resolved = resolveCursorPath(candidate);
      return {
        provider: "cursor",
        path: resolved,
        ok: true,
        message: `已检测到 Cursor Agent：${resolved}`,
      };
    } catch {
      continue;
    }
  }

  const fallback = discoverCursorPath();
  return {
    provider: "cursor",
    path: fallback,
    ok: false,
    message: `未在 PATH 或常见目录找到 cursor-agent。请在设置中填写完整路径（当前候选：${fallback}）。`,
  };
}

export function detectAgentCommandPath(
  provider: AgentProvider,
  hint?: string,
): AgentCommandDetection {
  if (provider === "cursor") {
    return detectCursorCommandPath(hint);
  }

  return detectCodexCommandPath(hint);
}

/** 启动时自动填充裸命令路径；返回是否有变更 */
export function applyStartupAgentPathDetection(settings: AgentKanbanSettings): {
  settings: AgentKanbanSettings;
  changed: boolean;
} {
  let changed = false;
  const next = { ...settings };

  if (shouldAutoFillAgentCommandPath(next.codexPath, "codex")) {
    const detected = detectCodexCommandPath();
    if (detected.path !== next.codexPath.trim()) {
      next.codexPath = detected.path;
      changed = true;
    }
  }

  if (shouldAutoFillAgentCommandPath(next.cursorPath, "cursor-agent")) {
    const detected = detectCursorCommandPath();
    if (detected.path !== next.cursorPath.trim()) {
      next.cursorPath = detected.path;
      changed = true;
    }
  }

  return { settings: next, changed };
}

function uniqueNonEmpty(values: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    if (!value || seen.has(value)) {
      continue;
    }
    seen.add(value);
    result.push(value);
  }

  return result;
}
