import { App, Notice } from "obsidian";
import { parseBoard } from "../markdown/parseBoard";
import { serializeBoard } from "../markdown/serializeBoard";
import { boardMarkdownMayHaveStaleRuns, recoverStaleRunStatuses } from "./recoverStaleRuns";

/** 扫描 vault 内看板 Markdown，将陈旧的 running/queued 标为 unknown */
export async function recoverStaleRunsInVault(app: App): Promise<number> {
  let updatedFileCount = 0;

  for (const file of app.vault.getMarkdownFiles()) {
    const content = await app.vault.read(file);
    if (!boardMarkdownMayHaveStaleRuns(content)) {
      continue;
    }

    const state = parseBoard(content, file.path);
    const { state: recovered, changed } = recoverStaleRunStatuses(state);
    if (!changed) {
      continue;
    }

    await app.vault.modify(file, serializeBoard(recovered));
    updatedFileCount += 1;
  }

  return updatedFileCount;
}

export async function recoverStaleRunsOnStartup(app: App): Promise<void> {
  const count = await recoverStaleRunsInVault(app);
  if (count > 0) {
    new Notice(`已恢复 ${count} 个看板文件中中断的运行状态（标记为「未知」）。`);
  }
}
