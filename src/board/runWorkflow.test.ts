import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { columnTitleForRunStatus } from "./runWorkflow";

describe("columnTitleForRunStatus", () => {
  it("moves running tasks into 开发中", () => {
    assert.equal(columnTitleForRunStatus("running"), "开发中");
  });

  it("does not move queued tasks", () => {
    assert.equal(columnTitleForRunStatus("queued"), undefined);
  });
});
