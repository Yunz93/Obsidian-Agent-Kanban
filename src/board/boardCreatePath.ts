const DEFAULT_BOARD_BASE_NAME = "Agent Kanban";

export function buildBoardFilePath(folderPath: string, baseName: string, index: number): string {
  const fileName = index === 0 ? `${baseName}.md` : `${baseName} ${index + 1}.md`;
  return folderPath ? `${folderPath}/${fileName}` : fileName;
}

/** 在指定文件夹内查找尚未占用的看板文件路径 */
export function findAvailableBoardPath(
  exists: (path: string) => boolean,
  folderPath = "",
  baseName = DEFAULT_BOARD_BASE_NAME,
): string {
  let index = 0;

  while (true) {
    const path = buildBoardFilePath(folderPath, baseName, index);
    if (!exists(path)) {
      return path;
    }
    index += 1;
  }
}
