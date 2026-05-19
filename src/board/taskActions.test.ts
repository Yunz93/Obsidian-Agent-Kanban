import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createTask } from "./boardState";
import { getTaskActions } from "./taskActions";

describe("getTaskActions", () => {
  it("offers archive on completed column", () => {
    const task = createTask({ title: "完成项", description: "", columnId: "done" });
    const actions = getTaskActions("已完成", task);

    assert.ok(actions.some((action) => action.id === "archive" && action.label === "归档"));
    assert.ok(actions.some((action) => action.id === "toggleHistory"));
  });

  it("shows read-only actions on archived column", () => {
    const task = createTask({ title: "归档项", description: "", columnId: "archived" });
    const actions = getTaskActions("已归档", task);

    assert.ok(actions.some((action) => action.id === "toggleHistory"));
    assert.ok(actions.some((action) => action.id === "toggleDetail"));
    assert.equal(actions.some((action) => action.id === "execute"), false);
  });
});
