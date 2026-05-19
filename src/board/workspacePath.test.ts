import assert from "node:assert/strict";
import { homedir } from "os";
import { describe, it } from "node:test";
import { expandWorkspacePath } from "./workspacePath";

describe("expandWorkspacePath", () => {
  it("expands tilde-prefixed paths under the home directory", () => {
    const expanded = expandWorkspacePath("~/Code/demo");
    assert.equal(expanded, `${homedir()}/Code/demo`);
  });
});
