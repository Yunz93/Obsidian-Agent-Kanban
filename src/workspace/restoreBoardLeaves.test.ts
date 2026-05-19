import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { boardFilePathFromViewState } from "./restoreBoardLeaves";

describe("boardFilePathFromViewState", () => {
  it("returns file path when present", () => {
    assert.equal(boardFilePathFromViewState({ file: "boards/demo.md" }), "boards/demo.md");
  });

  it("returns null for missing or invalid file", () => {
    assert.equal(boardFilePathFromViewState({}), null);
    assert.equal(boardFilePathFromViewState({ file: "" }), null);
    assert.equal(boardFilePathFromViewState({ file: 123 }), null);
  });
});
