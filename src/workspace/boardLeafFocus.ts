import { AGENT_KANBAN_VIEW_TYPE, LeafSnapshot, MARKDOWN_VIEW_TYPE } from "./boardLeafPromotion";

/** 同一看板文件已打开的 Agent Kanban leaf 下标（按当前列表顺序） */
export function findAgentKanbanLeafIndices(leaves: LeafSnapshot[], filePath: string): number[] {
  const indices: number[] = [];
  for (let index = 0; index < leaves.length; index++) {
    const leaf = leaves[index];
    if (leaf.viewType === AGENT_KANBAN_VIEW_TYPE && leaf.filePath === filePath) {
      indices.push(index);
    }
  }
  return indices;
}

/** 保留主 leaf 下标，其余为应关闭的重复项 */
export function selectDuplicateAgentKanbanLeafIndices(
  matchingIndices: number[],
  primaryIndex: number,
): number[] {
  return matchingIndices.filter((index) => index !== primaryIndex);
}

/** 是否为同一看板文件新打开的冗余 Markdown leaf */
export function isRedundantMarkdownLeafForBoard(
  leaf: LeafSnapshot | undefined,
  filePath: string,
): boolean {
  return leaf?.viewType === MARKDOWN_VIEW_TYPE && leaf.filePath === filePath;
}
