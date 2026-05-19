import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyStartupAgentPathDetection,
  detectCodexCommandPath,
  shouldAutoFillAgentCommandPath,
} from "./detectAgentCommand";
import { DEFAULT_SETTINGS } from "../settings/settings";

describe("shouldAutoFillAgentCommandPath", () => {
  it("fills bare command names and empty values", () => {
    assert.equal(shouldAutoFillAgentCommandPath("", "codex"), true);
    assert.equal(shouldAutoFillAgentCommandPath("codex", "codex"), true);
    assert.equal(shouldAutoFillAgentCommandPath("/opt/homebrew/bin/codex", "codex"), false);
  });
});

describe("detectCodexCommandPath", () => {
  it("resolves an absolute executable path", () => {
    const result = detectCodexCommandPath(process.execPath);
    assert.equal(result.ok, true);
    assert.equal(result.path, process.execPath);
  });
});

describe("applyStartupAgentPathDetection", () => {
  it("does not overwrite an absolute cursor path", () => {
    const { settings, changed } = applyStartupAgentPathDetection({
      ...DEFAULT_SETTINGS,
      codexPath: "codex",
      cursorPath: "/usr/bin/cursor-agent",
    });

    assert.equal(settings.cursorPath, "/usr/bin/cursor-agent");
    if (process.platform === "darwin") {
      assert.equal(changed, true);
      assert.notEqual(settings.codexPath, "codex");
    }
  });
});
