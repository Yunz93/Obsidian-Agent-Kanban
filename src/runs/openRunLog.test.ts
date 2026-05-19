import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveRunLogOpenPath } from "./openRunLog";

describe("resolveRunLogOpenPath", () => {
  it("prefers summary.md over other log files", () => {
    const existing = new Set([
      ".agent-kanban/runs/task_a/run_b/events.jsonl",
      ".agent-kanban/runs/task_a/run_b/summary.md",
      ".agent-kanban/runs/task_a/run_b/result.json",
    ]);

    assert.equal(
      resolveRunLogOpenPath(".agent-kanban/runs/task_a/run_b", existing),
      ".agent-kanban/runs/task_a/run_b/summary.md",
    );
  });

  it("falls back to result.json when summary is missing", () => {
    const existing = new Set([".agent-kanban/runs/task_a/run_b/result.json"]);

    assert.equal(
      resolveRunLogOpenPath(".agent-kanban/runs/task_a/run_b", existing),
      ".agent-kanban/runs/task_a/run_b/result.json",
    );
  });

  it("returns null when directory has no known log files", () => {
    assert.equal(resolveRunLogOpenPath(".agent-kanban/runs/task_a/run_b", new Set()), null);
  });
});
