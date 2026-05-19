import { WorkspaceLeaf } from "obsidian";

/** 从 Agent Kanban 视图 state 中解析看板文件路径 */
export function boardFilePathFromViewState(state: Record<string, unknown>): string | null {
  const file = state.file;
  if (typeof file !== "string" || file.length === 0) {
    return null;
  }

  return file;
}

/** 插件卸载前将看板 leaf 还原为 Markdown，避免 detach 关闭页签 */
export function restoreAgentKanbanLeaves(leaves: readonly WorkspaceLeaf[]): void {
  for (const leaf of leaves) {
    restoreAgentKanbanLeaf(leaf);
  }
}

export function restoreAgentKanbanLeaf(leaf: WorkspaceLeaf): void {
  const filePath = boardFilePathFromViewState((leaf.getViewState().state ?? {}) as Record<string, unknown>);
  if (!filePath) {
    return;
  }

  void leaf.setViewState({
    type: "markdown",
    state: { file: filePath },
  });
}
