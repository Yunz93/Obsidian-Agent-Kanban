import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  findAgentKanbanLeafIndices,
  isRedundantMarkdownLeafForBoard,
  selectDuplicateAgentKanbanLeafIndices,
} from "./boardLeafFocus";

describe("findAgentKanbanLeafIndices", () => {
  it("returns all kanban leaves for the same board file", () => {
    const leaves = [
      { viewType: "agent-kanban-view", filePath: "a.md" },
      { viewType: "agent-kanban-view", filePath: "b.md" },
      { viewType: "agent-kanban-view", filePath: "b.md" },
    ];

    assert.deepEqual(findAgentKanbanLeafIndices(leaves, "b.md"), [1, 2]);
  });
});

describe("selectDuplicateAgentKanbanLeafIndices", () => {
  it("keeps only the primary index", () => {
    assert.deepEqual(selectDuplicateAgentKanbanLeafIndices([0, 2, 4], 2), [0, 4]);
  });
});

describe("isRedundantMarkdownLeafForBoard", () => {
  it("detects markdown leaf for the same file", () => {
    assert.equal(
      isRedundantMarkdownLeafForBoard({ viewType: "markdown", filePath: "board.md" }, "board.md"),
      true,
    );
    assert.equal(
      isRedundantMarkdownLeafForBoard({ viewType: "markdown", filePath: "other.md" }, "board.md"),
      false,
    );
  });
});
