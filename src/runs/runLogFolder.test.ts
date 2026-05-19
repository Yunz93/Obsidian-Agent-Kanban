import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ensureRunLogFolder, isFolderAlreadyExistsError, RunLogFolderAdapter } from "./runLogFolder";

describe("isFolderAlreadyExistsError", () => {
  it("detects Obsidian folder creation conflicts", () => {
    assert.equal(isFolderAlreadyExistsError("Folder already exists."), true);
    assert.equal(isFolderAlreadyExistsError("other error"), false);
  });
});

describe("ensureRunLogFolder", () => {
  it("skips hidden folders that exist on disk before vault indexing", async () => {
    const adapter = createFakeAdapter([".agent-kanban"]);

    await ensureRunLogFolder(".agent-kanban/runs/task_1", adapter);

    assert.deepEqual(adapter.mkdirCalls, [".agent-kanban/runs", ".agent-kanban/runs/task_1"]);
  });

  it("continues when a concurrent folder creation wins the race", async () => {
    const adapter = createFakeAdapter([], new Set([".agent-kanban"]));

    await ensureRunLogFolder(".agent-kanban/runs", adapter);

    assert.equal(adapter.mkdirCalls.includes(".agent-kanban/runs"), true);
  });
});

function createFakeAdapter(initialFolders: string[], conflictOnce = new Set<string>()) {
  const folders = new Set(initialFolders);
  const mkdirCalls: string[] = [];

  const adapter: RunLogFolderAdapter & { mkdirCalls: string[] } = {
    mkdirCalls,
    async stat(path) {
      return folders.has(path) ? { type: "folder" } : null;
    },
    async mkdir(path) {
      mkdirCalls.push(path);
      if (conflictOnce.delete(path)) {
        folders.add(path);
        throw new Error("Folder already exists.");
      }

      folders.add(path);
    },
  };

  return adapter;
}
