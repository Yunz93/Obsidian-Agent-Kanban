import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getTaskAttentionKinds,
  getTaskCardSummaryLine,
  summarizeAttention,
  taskMatchesAttentionFilter,
} from "./attention";
import { createDefaultBoardState, upsertTask } from "./boardState";
import { AgentTask } from "./types";

function task(overrides: Partial<AgentTask>): AgentTask {
  const base: AgentTask = {
    id: "task_1",
    title: "示例",
    description: "多行\n描述",
    columnId: "todo",
    runStatus: "idle",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };

  return { ...base, ...overrides };
}

describe("getTaskAttentionKinds", () => {
  it("待 review 列标记需验收", () => {
    assert.ok(getTaskAttentionKinds(task({ reviewStatus: "pending" }), "待 review").includes("review"));
  });

  it("失败与驳回标记失败", () => {
    assert.ok(getTaskAttentionKinds(task({ runStatus: "failed" }), "开发中").includes("failed"));
    assert.ok(getTaskAttentionKinds(task({ reviewStatus: "rejected" }), "开发中").includes("failed"));
  });

  it("排队与会话中", () => {
    assert.deepEqual(getTaskAttentionKinds(task({ runStatus: "queued" }), "开发中"), ["queued"]);
    assert.deepEqual(getTaskAttentionKinds(task({ runStatus: "in_session" }), "开发中"), ["session"]);
  });

  it("unknown 标记需确认", () => {
    assert.ok(getTaskAttentionKinds(task({ runStatus: "unknown" }), "开发中").includes("unknown"));
  });
});

describe("taskMatchesAttentionFilter", () => {
  it("无筛选时全部匹配", () => {
    const item = task({ runStatus: "failed" });
    assert.equal(taskMatchesAttentionFilter(item, "开发中", null), true);
  });

  it("按类型筛选", () => {
    const item = task({ runStatus: "queued" });
    assert.equal(taskMatchesAttentionFilter(item, "开发中", "queued"), true);
    assert.equal(taskMatchesAttentionFilter(item, "开发中", "failed"), false);
  });
});

describe("summarizeAttention", () => {
  it("汇总各类型数量", () => {
    let state = createDefaultBoardState("测试", "/board.md");
    const reviewCol = state.board.columns.find((c) => c.title === "待 review");
    const devCol = state.board.columns.find((c) => c.title === "开发中");
    assert.ok(reviewCol);
    assert.ok(devCol);

    state = upsertTask(state, task({ id: "t1", columnId: reviewCol.id, reviewStatus: "pending" }));
    state = upsertTask(state, task({ id: "t2", columnId: devCol.id, runStatus: "failed" }));
    state = upsertTask(state, task({ id: "t3", columnId: devCol.id, runStatus: "queued" }));

    const chips = summarizeAttention(state);
    assert.equal(chips.find((c) => c.kind === "review")?.count, 1);
    assert.equal(chips.find((c) => c.kind === "failed")?.count, 1);
    assert.equal(chips.find((c) => c.kind === "queued")?.count, 1);
  });
});

describe("getTaskCardSummaryLine", () => {
  it("优先 lastRunSummary", () => {
    assert.equal(
      getTaskCardSummaryLine(
        task({
          description: "忽略",
          lastRunSummary: "运行完成",
        }),
      ),
      "运行完成",
    );
  });

  it("回退描述首行", () => {
    assert.equal(getTaskCardSummaryLine(task({ description: "第一行\n第二行" })), "第一行");
  });
});
