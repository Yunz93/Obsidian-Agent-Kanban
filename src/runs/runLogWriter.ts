import { App, normalizePath, TAbstractFile, TFolder } from "obsidian";
import { AgentRun } from "../board/types";
import { ensureRunLogFolder } from "./runLogFolder";
import {
  appendRunToIndex,
  createEmptyTaskRunIndex,
  mergeTaskRunIndexes,
  parseTaskRunIndex,
  runToIndexEntry,
  TaskRunIndex,
} from "./runIndex";

export class RunLogWriter {
  constructor(
    private app: App,
    private runLogDir: string,
  ) {}

  updateRunLogDir(runLogDir: string): void {
    this.runLogDir = runLogDir;
  }

  async createRunDir(taskId: string, runId: string): Promise<string> {
    const dir = normalizePath(`${this.runLogDir}/${taskId}/${runId}`);
    await this.ensureFolder(dir);
    return dir;
  }

  async writeText(path: string, content: string): Promise<void> {
    const normalizedPath = normalizePath(path);
    const folderPath = normalizedPath.split("/").slice(0, -1).join("/");
    await this.ensureFolder(folderPath);
    await this.app.vault.adapter.write(normalizedPath, content);
  }

  async appendText(path: string, content: string): Promise<void> {
    const normalizedPath = normalizePath(path);
    const exists = await this.app.vault.adapter.exists(normalizedPath);

    if (exists) {
      const current = await this.app.vault.adapter.read(normalizedPath);
      await this.app.vault.adapter.write(normalizedPath, `${current}${content}`);
      return;
    }

    await this.writeText(normalizedPath, content);
  }

  async writeRunResult(runDir: string, run: AgentRun): Promise<void> {
    await this.writeText(`${runDir}/result.json`, `${JSON.stringify(run, null, 2)}\n`);
    await this.appendRunIndexEntry(run.taskId, run, runDir);
  }

  async loadTaskRunIndex(taskId: string): Promise<TaskRunIndex["runs"]> {
    const taskDir = normalizePath(`${this.runLogDir}/${taskId}`);
    const indexPath = normalizePath(`${taskDir}/index.json`);
    const fromFile = await this.readTaskRunIndexFile(indexPath, taskId);
    const fromScan = await this.scanTaskRunIndex(taskId);
    const merged = mergeTaskRunIndexes(taskId, fromFile, fromScan);

    if (this.shouldPersistMergedIndex(fromFile, merged)) {
      await this.writeTaskRunIndex(indexPath, merged);
    }

    return merged.runs;
  }

  private async appendRunIndexEntry(taskId: string, run: AgentRun, logPath: string): Promise<void> {
    const taskDir = normalizePath(`${this.runLogDir}/${taskId}`);
    const indexPath = normalizePath(`${taskDir}/index.json`);
    const current = await this.readTaskRunIndexFile(indexPath, taskId);
    const scanned = await this.scanTaskRunIndex(taskId);
    const base = mergeTaskRunIndexes(taskId, current, scanned);
    const next = appendRunToIndex(base, runToIndexEntry(run, logPath));
    await this.writeTaskRunIndex(indexPath, next);
  }

  private async readTaskRunIndexFile(indexPath: string, taskId: string): Promise<TaskRunIndex> {
    const exists = await this.app.vault.adapter.exists(indexPath);
    if (!exists) {
      return createEmptyTaskRunIndex(taskId);
    }

    const raw = await this.app.vault.adapter.read(indexPath);
    return parseTaskRunIndex(raw, taskId) ?? createEmptyTaskRunIndex(taskId);
  }

  private async writeTaskRunIndex(indexPath: string, index: TaskRunIndex): Promise<void> {
    await this.writeText(indexPath, `${JSON.stringify(index, null, 2)}\n`);
  }

  private async scanTaskRunIndex(taskId: string): Promise<TaskRunIndex> {
    const taskDir = normalizePath(`${this.runLogDir}/${taskId}`);
    const folder = this.app.vault.getAbstractFileByPath(taskDir);
    if (!(folder instanceof TFolder)) {
      return createEmptyTaskRunIndex(taskId);
    }

    const runs: TaskRunIndex["runs"] = [];
    for (const child of folder.children) {
      const entry = await this.readRunIndexEntryFromFolder(child, taskId);
      if (entry) {
        runs.push(entry);
      }
    }

    return mergeTaskRunIndexes(taskId, createEmptyTaskRunIndex(taskId), {
      version: 1,
      taskId,
      runs,
    });
  }

  private async readRunIndexEntryFromFolder(
    child: TAbstractFile,
    taskId: string,
  ): Promise<TaskRunIndex["runs"][number] | null> {
    if (!(child instanceof TFolder)) {
      return null;
    }

    const resultPath = normalizePath(`${child.path}/result.json`);
    const exists = await this.app.vault.adapter.exists(resultPath);
    if (!exists) {
      return null;
    }

    try {
      const raw = await this.app.vault.adapter.read(resultPath);
      const run = JSON.parse(raw) as AgentRun;
      if (run.taskId !== taskId || typeof run.id !== "string") {
        return null;
      }

      return runToIndexEntry(run, child.path);
    } catch {
      return null;
    }
  }

  private shouldPersistMergedIndex(current: TaskRunIndex, merged: TaskRunIndex): boolean {
    if (current.runs.length !== merged.runs.length) {
      return true;
    }

    const currentIds = new Set(current.runs.map((run) => run.runId));
    return merged.runs.some((run) => !currentIds.has(run.runId));
  }

  private async ensureFolder(path: string): Promise<void> {
    const normalizedPath = normalizePath(path);
    await ensureRunLogFolder(normalizedPath, this.app.vault.adapter);
  }
}
