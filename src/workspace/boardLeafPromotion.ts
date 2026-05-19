export const MARKDOWN_VIEW_TYPE = "markdown";
export const AGENT_KANBAN_VIEW_TYPE = "agent-kanban-view";

export interface LeafSnapshot {
  viewType: string;
  filePath?: string;
}

/** 找到正在展示目标看板文件的 markdown leaf 下标 */
export function findLeafIndexForBoardFile(leaves: LeafSnapshot[], filePath: string): number | null {
  const index = leaves.findIndex(
    (leaf) => leaf.viewType === MARKDOWN_VIEW_TYPE && leaf.filePath === filePath,
  );
  return index >= 0 ? index : null;
}

/** 找到已打开同一看板文件的 Agent Kanban leaf 下标 */
export function findLeafIndexForAgentKanbanBoard(leaves: LeafSnapshot[], filePath: string): number | null {
  const index = leaves.findIndex(
    (leaf) => leaf.viewType === AGENT_KANBAN_VIEW_TYPE && leaf.filePath === filePath,
  );
  return index >= 0 ? index : null;
}

/** 活动 leaf 切换时，是否可将其作为看板提升目标（文件尚未挂上时允许） */
export function shouldUsePreferredLeaf(leaf: LeafSnapshot | undefined, filePath: string): boolean {
  if (!leaf || leaf.viewType !== MARKDOWN_VIEW_TYPE) {
    return false;
  }

  if (!leaf.filePath) {
    return true;
  }

  return leaf.filePath === filePath;
}
