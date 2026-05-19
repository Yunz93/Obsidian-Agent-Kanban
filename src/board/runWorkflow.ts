import { RunStatus } from "./types";

/** 运行状态变化时应进入的看板列；无则保持当前列 */
export function columnTitleForRunStatus(status: RunStatus): string | undefined {
  if (status === "running") {
    return "开发中";
  }

  return undefined;
}
