import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createDefaultBoardState, createTask, findColumnByTitle, upsertTask } from "../board/boardState";
import { parseBoard, parseOrCreateBoard } from "./parseBoard";
import { serializeBoard } from "./serializeBoard";

describe("board markdown round-trip", () => {
  it("parses empty markdown into default columns", () => {
    const state = parseOrCreateBoard("", "board.md");
    assert.equal(state.board.columns.length, 5);
    assert.deepEqual(
      state.board.columns.map((column) => column.title),
      ["待办", "开发中", "待 review", "已完成", "已归档"],
    );
  });

  it("round-trips task fields through serialize and parse", () => {
    let state = createDefaultBoardState("测试看板", "test.md");
    const todoColumn = findColumnByTitle(state, "待办");
    assert.ok(todoColumn);
    const columnId = todoColumn.id;

    const task = createTask({
      title: "修复登录",
      description: "第一行\n第二行",
      acceptanceCriteria: "- 登录成功",
      columnId,
      agent: "codex",
      workspace: "/tmp/demo",
      templateId: "bugfix",
    });
    task.id = "task_fixed_id_001";
    task.runStatus = "succeeded";
    task.reviewStatus = "pending";
    task.lastRunSummary = "已完成补丁";
    task.lastRunLogPath = ".agent-kanban/runs/demo";

    state = upsertTask(state, task);

    const markdown = serializeBoard(state);
    const reparsed = parseBoard(markdown, "test.md");
    const restored = reparsed.tasks[task.id];

    assert.ok(restored);
    assert.equal(restored.title, "修复登录");
    assert.equal(restored.description, "第一行\n第二行");
    assert.equal(restored.acceptanceCriteria, "- 登录成功");
    assert.equal(restored.agent, "codex");
    assert.equal(restored.workspace, "/tmp/demo");
    assert.equal(restored.templateId, "bugfix");
    assert.equal(restored.runStatus, "succeeded");
    assert.equal(restored.reviewStatus, "pending");
    assert.equal(restored.lastRunSummary, "已完成补丁");
    assert.equal(restored.lastRunLogPath, ".agent-kanban/runs/demo");
    assert.equal(restored.columnId, columnId);
  });

  it("round-trips session metadata", () => {
    let state = createDefaultBoardState("Session", "session.md");
    const devColumn = findColumnByTitle(state, "开发中");
    assert.ok(devColumn);

    const task = createTask({
      title: "Plan 任务",
      description: "",
      columnId: devColumn.id,
      agent: "cursor",
    });
    task.id = "task_session_001";
    task.runStatus = "in_session";
    task.cursorChatId = "chat-uuid";
    task.agentHandoffCommand = "Cursor IDE · chat chat-uuid";
    task.codexThreadId = "thread-1";

    state = upsertTask(state, task);
    const restored = parseBoard(serializeBoard(state), "session.md").tasks[task.id];

    assert.ok(restored);
    assert.equal(restored.runStatus, "in_session");
    assert.equal(restored.cursorChatId, "chat-uuid");
    assert.equal(restored.agentHandoffCommand, "Cursor IDE · chat chat-uuid");
    assert.equal(restored.codexThreadId, "thread-1");
  });

  it("preserves column membership after round-trip", () => {
    let state = createDefaultBoardState("列归属", "cols.md");
    const devColumn = findColumnByTitle(state, "开发中");
    assert.ok(devColumn);

    const devColumnId = devColumn.id;
    const task = createTask({
      title: "进行中任务",
      description: "",
      columnId: devColumnId,
    });
    task.id = "task_dev_001";
    state = upsertTask(state, task);

    const reparsed = parseBoard(serializeBoard(state), "cols.md");
    const column = findColumnByTitle(reparsed, "开发中");

    assert.ok(column);
    assert.deepEqual(column.taskIds, [task.id]);
  });
});
