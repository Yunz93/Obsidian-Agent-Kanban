import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { filterWorkspaceHistory } from "./workspaceHistoryField";

describe("filterWorkspaceHistory", () => {
  const history = ["/Users/a/project", "~/Code/demo", "/tmp/work"];

  it("returns all history when query is empty", () => {
    assert.deepEqual(filterWorkspaceHistory("", history), history);
    assert.deepEqual(filterWorkspaceHistory("   ", history), history);
  });

  it("filters paths by case-insensitive substring", () => {
    assert.deepEqual(filterWorkspaceHistory("code", history), ["~/Code/demo"]);
    assert.deepEqual(filterWorkspaceHistory("/tmp", history), ["/tmp/work"]);
  });
});
