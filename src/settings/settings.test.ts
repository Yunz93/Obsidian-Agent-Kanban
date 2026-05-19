import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AgentKanbanSettings,
  DEFAULT_SETTINGS,
  rememberWorkspaceHistory,
  WORKSPACE_HISTORY_LIMIT,
} from "./settings";

describe("rememberWorkspaceHistory", () => {
  it("deduplicates and keeps most recent first", () => {
    let settings: AgentKanbanSettings = { ...DEFAULT_SETTINGS, workspaceHistory: ["/a", "/b", "/c"] };
    settings = rememberWorkspaceHistory(settings, "/b");
    assert.deepEqual(settings.workspaceHistory, ["/b", "/a", "/c"]);
  });

  it("trims to limit", () => {
    let settings: AgentKanbanSettings = { ...DEFAULT_SETTINGS, workspaceHistory: [] };
    for (let index = 0; index < WORKSPACE_HISTORY_LIMIT + 3; index += 1) {
      settings = rememberWorkspaceHistory(settings, `/path/${index}`);
    }

    assert.equal(settings.workspaceHistory.length, WORKSPACE_HISTORY_LIMIT);
    assert.equal(settings.workspaceHistory[0], `/path/${WORKSPACE_HISTORY_LIMIT + 2}`);
  });

  it("ignores empty workspace", () => {
    const settings = rememberWorkspaceHistory(DEFAULT_SETTINGS, "   ");
    assert.deepEqual(settings.workspaceHistory, []);
  });
});
