import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cursorWorkspaceHash, sanitizeCursorMessageContent } from "./cursorChatDialog";

describe("cursorWorkspaceHash", () => {
  it("matches Cursor chat directory hash (md5 of absolute path)", () => {
    const hash = cursorWorkspaceHash("/Users/yunz/Code/VibeCoding/Obsidian-Agent-Kanban");
    assert.equal(hash, "041fe4ef3fd8bc7b98daf6007c0c62d5");
  });
});

describe("sanitizeCursorMessageContent", () => {
  it("strips injected context blocks", () => {
    const input = "<user_info>secret</user_info>\n<user_query>hello</user_query>";
    assert.equal(sanitizeCursorMessageContent(input), "hello");
  });
});
