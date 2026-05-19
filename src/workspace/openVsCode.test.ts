import assert from "node:assert/strict";
import { existsSync } from "fs";
import { describe, it } from "node:test";
import { EDITOR_CLI_CANDIDATES, resolveEditorCliCommand } from "./openVsCode";

describe("resolveEditorCliCommand", () => {
  it("includes macOS app bundle paths in candidates", () => {
    assert.ok(
      EDITOR_CLI_CANDIDATES.some((path) => path.includes("Visual Studio Code.app")),
    );
    assert.ok(EDITOR_CLI_CANDIDATES.some((path) => path.includes("Cursor.app")));
  });

  it("resolves an installed editor CLI on this machine", async () => {
    const hasCandidate = EDITOR_CLI_CANDIDATES.some((path) => existsSync(path));
    if (!hasCandidate) {
      return;
    }

    const command = await resolveEditorCliCommand();
    assert.ok(command.length > 0);
    assert.ok(existsSync(command));
  });
});
