import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildBoardFilePath, findAvailableBoardPath } from "./boardCreatePath";

describe("boardCreatePath", () => {
  it("builds paths at vault root and inside folders", () => {
    assert.equal(buildBoardFilePath("", "Agent Kanban", 0), "Agent Kanban.md");
    assert.equal(buildBoardFilePath("projects", "Agent Kanban", 1), "projects/Agent Kanban 2.md");
  });

  it("skips occupied board names", () => {
    const existing = new Set(["Agent Kanban.md", "projects/Agent Kanban.md"]);
    const path = findAvailableBoardPath((candidate) => existing.has(candidate), "projects");
    assert.equal(path, "projects/Agent Kanban 2.md");
  });
});
