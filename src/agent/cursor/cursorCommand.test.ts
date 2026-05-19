import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCursorAgentArgs,
  buildCursorHandoffArgs,
  buildCursorHandoffShellScript,
  formatCursorAgentCommand,
  formatCursorHandoffShellCommand,
} from "./cursorCommand";

describe("buildCursorAgentArgs", () => {
  it("includes --trust for non-interactive workspace access", () => {
    assert.deepEqual(buildCursorAgentArgs("hello"), ["--trust", "-p", "hello", "--output-format", "text"]);
  });
});

describe("buildCursorHandoffShellScript", () => {
  it("embeds multiline prompts with quotes via heredoc", () => {
    const script = buildCursorHandoffShellScript({
      resolvedCursorPath: "/usr/bin/cursor-agent",
      cwd: "/tmp/ws",
      chatId: "chat-1",
      prompt: '请完成「测试」\n第二行 with "quotes"',
      usePlan: true,
    });

    assert.match(script, /<<'AGENT_KANBAN_PROMPT'/);
    assert.match(script, /请完成「测试」/);
    assert.match(script, /--plan/);
    assert.doesNotMatch(script, /--trust/);
    assert.doesNotMatch(script, /do script/);
  });
});

describe("buildCursorHandoffArgs", () => {
  it("starts interactive resume session with optional plan", () => {
    assert.deepEqual(
      buildCursorHandoffArgs({
        workspace: "/tmp/ws",
        chatId: "chat-1",
        prompt: "do work",
        usePlan: true,
      }),
      ["--workspace", "/tmp/ws", "--resume", "chat-1", "--plan", "do work"],
    );
  });
});

describe("formatCursorHandoffShellCommand", () => {
  it("quotes unsafe prompt fragments", () => {
    assert.equal(
      formatCursorHandoffShellCommand("/usr/bin/cursor-agent", ["--resume", "id", "say 'hi'"]),
      "/usr/bin/cursor-agent --resume id 'say '\\''hi'\\'''",
    );
  });
});

describe("formatCursorAgentCommand", () => {
  it("documents trust flag in command preview", () => {
    assert.equal(formatCursorAgentCommand("/usr/bin/cursor-agent"), "/usr/bin/cursor-agent --trust -p <prompt> --output-format text");
  });
});
