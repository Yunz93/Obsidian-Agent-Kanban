/** 文件浏览器右键菜单会触发的 file-menu source 值 */
export const BOARD_FILE_MENU_SOURCES = ["explorer", "file-explorer", "sidebar-context-menu"] as const;

export function isBoardFileMenuSource(source: string): boolean {
  return (BOARD_FILE_MENU_SOURCES as readonly string[]).includes(source);
}
