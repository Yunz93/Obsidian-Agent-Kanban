import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildCursorAgentArgs, formatCursorAgentCommand } from "./cursorCommand";

describe("buildCursorAgentArgs", () => {
  it("includes --trust for non-interactive workspace access", () => {
    assert.deepEqual(buildCursorAgentArgs("hello"), ["--trust", "-p", "hello", "--output-format", "text"]);
  });
});

describe("formatCursorAgentCommand", () => {
  it("documents trust flag in command preview", () => {
    assert.equal(formatCursorAgentCommand("/usr/bin/cursor-agent"), "/usr/bin/cursor-agent --trust -p <prompt> --output-format text");
  });
});
