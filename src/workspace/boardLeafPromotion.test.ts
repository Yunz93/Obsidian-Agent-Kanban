import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  findLeafIndexForAgentKanbanBoard,
  findLeafIndexForBoardFile,
  shouldUsePreferredLeaf,
} from "./boardLeafPromotion";

describe("findLeafIndexForBoardFile", () => {
  it("prefers the markdown leaf that already holds the board file", () => {
    const leaves = [
      { viewType: "markdown", filePath: "other.md" },
      { viewType: "markdown", filePath: "Agent Kanban.md" },
    ];

    assert.equal(findLeafIndexForBoardFile(leaves, "Agent Kanban.md"), 1);
  });

  it("returns null when no markdown leaf has the file", () => {
    const leaves = [{ viewType: "markdown", filePath: "other.md" }];
    assert.equal(findLeafIndexForBoardFile(leaves, "Agent Kanban.md"), null);
  });
});

describe("findLeafIndexForAgentKanbanBoard", () => {
  it("finds an existing agent kanban leaf for the same board file", () => {
    const leaves = [
      { viewType: "agent-kanban-view", filePath: "boards/other.md" },
      { viewType: "agent-kanban-view", filePath: "boards/demo.md" },
    ];

    assert.equal(findLeafIndexForAgentKanbanBoard(leaves, "boards/demo.md"), 1);
  });

  it("returns null when no kanban leaf has the file", () => {
    const leaves = [{ viewType: "agent-kanban-view", filePath: "boards/other.md" }];
    assert.equal(findLeafIndexForAgentKanbanBoard(leaves, "boards/demo.md"), null);
  });
});

describe("shouldUsePreferredLeaf", () => {
  it("accepts preferred markdown leaf before file is attached", () => {
    assert.equal(shouldUsePreferredLeaf({ viewType: "markdown" }, "Agent Kanban.md"), true);
  });

  it("rejects preferred leaf that shows a different file", () => {
    assert.equal(
      shouldUsePreferredLeaf({ viewType: "markdown", filePath: "other.md" }, "Agent Kanban.md"),
      false,
    );
  });
});
