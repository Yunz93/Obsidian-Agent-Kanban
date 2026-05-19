/** 打开 run 日志时优先展示的文件（按优先级） */
export const RUN_LOG_OPEN_CANDIDATES = [
  "summary.md",
  "result.json",
  "prompt.md",
  "events.jsonl",
  "stderr.log",
] as const;

/** 从候选列表中选出第一个存在的日志文件路径 */
export function resolveRunLogOpenPath(logPath: string, existingPaths: Set<string>): string | null {
  const normalizedDir = logPath.replace(/\\/g, "/").replace(/\/+$/, "");
  if (!normalizedDir) {
    return null;
  }

  for (const fileName of RUN_LOG_OPEN_CANDIDATES) {
    const candidate = `${normalizedDir}/${fileName}`;
    if (existingPaths.has(candidate)) {
      return candidate;
    }
  }

  return null;
}
