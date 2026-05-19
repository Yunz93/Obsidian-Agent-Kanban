import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { serializeBoard } from "./serializeBoard";
import { isAgentKanbanBoard } from "./isAgentKanbanBoard";
import { createDefaultBoardState } from "../board/boardState";

describe("isAgentKanbanBoard", () => {
  it("detects boards created by the plugin", () => {
    const markdown = serializeBoard(createDefaultBoardState("Agent Kanban", "board.md"));
    assert.equal(isAgentKanbanBoard(markdown), true);
  });

  it("detects frontmatter marker", () => {
    assert.equal(isAgentKanbanBoard("---\nagent-kanban: true\n---\n"), true);
  });

  it("rejects ordinary notes", () => {
    assert.equal(isAgentKanbanBoard("# Daily note\n\n- [ ] buy milk\n"), false);
  });
});
