import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createDefaultBoardState, createTask, findColumnByTitle, upsertTask } from "./boardState";
import { boardMarkdownMayHaveStaleRuns, recoverStaleRunStatuses } from "./recoverStaleRuns";

describe("recoverStaleRunStatuses", () => {
  it("marks running and queued tasks as unknown", () => {
    let state = createDefaultBoardState("恢复测试", "recover.md");
    const column = findColumnByTitle(state, "待办");
    assert.ok(column);
    const columnId = column.id;

    const runningTask = createTask({ title: "运行中", description: "", columnId });
    runningTask.id = "task_running";
    runningTask.runStatus = "running";

    const queuedTask = createTask({ title: "排队中", description: "", columnId });
    queuedTask.id = "task_queued";
    queuedTask.runStatus = "queued";

    const idleTask = createTask({ title: "空闲", description: "", columnId });
    idleTask.id = "task_idle";
    idleTask.runStatus = "idle";

    state = upsertTask(state, runningTask);
    state = upsertTask(state, queuedTask);
    state = upsertTask(state, idleTask);

    const { state: recovered, changed } = recoverStaleRunStatuses(state);

    assert.equal(changed, true);
    assert.equal(recovered.tasks.task_running?.runStatus, "unknown");
    assert.equal(recovered.tasks.task_queued?.runStatus, "unknown");
    assert.equal(recovered.tasks.task_idle?.runStatus, "idle");
  });

  it("skips active tasks when skipTaskIds is provided", () => {
    let state = createDefaultBoardState("恢复测试", "recover.md");
    const column = findColumnByTitle(state, "待办");
    assert.ok(column);
    const columnId = column.id;

    const runningTask = createTask({ title: "运行中", description: "", columnId });
    runningTask.id = "task_running";
    runningTask.runStatus = "running";

    const staleTask = createTask({ title: "陈旧", description: "", columnId });
    staleTask.id = "task_stale";
    staleTask.runStatus = "running";

    state = upsertTask(state, runningTask);
    state = upsertTask(state, staleTask);

    const { state: recovered, changed } = recoverStaleRunStatuses(state, {
      skipTaskIds: ["task_running"],
    });

    assert.equal(changed, true);
    assert.equal(recovered.tasks.task_running?.runStatus, "running");
    assert.equal(recovered.tasks.task_stale?.runStatus, "unknown");
  });

  it("detects stale run markers in markdown", () => {
    assert.equal(boardMarkdownMayHaveStaleRuns("  - run_status: running\n"), true);
    assert.equal(boardMarkdownMayHaveStaleRuns("  - run_status: queued\n"), true);
    assert.equal(boardMarkdownMayHaveStaleRuns("  - run_status: succeeded\n"), false);
  });
});
