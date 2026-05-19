import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createTask } from "../board/boardState";
import { renderTaskPrompt } from "./renderTemplate";

describe("renderTaskPrompt", () => {
  it("includes title, description, and acceptance criteria", () => {
    const task = createTask({
      title: "修复登录",
      description: "OAuth 回调失败",
      columnId: "todo",
      acceptanceCriteria: "- 登录成功\n- 错误提示清晰",
    });

    const prompt = renderTaskPrompt(task);

    assert.match(prompt, /任务：修复登录/);
    assert.match(prompt, /OAuth 回调失败/);
    assert.match(prompt, /- 登录成功/);
  });

  it("uses placeholder when acceptance criteria is empty", () => {
    const task = createTask({
      title: "示例",
      description: "",
      columnId: "todo",
    });

    const prompt = renderTaskPrompt(task);
    assert.match(prompt, /验收项：\n无/);
  });
});
