import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isBoardFileMenuSource } from "./boardFileMenu";

describe("isBoardFileMenuSource", () => {
  it("accepts file explorer menu sources", () => {
    assert.equal(isBoardFileMenuSource("sidebar-context-menu"), true);
    assert.equal(isBoardFileMenuSource("file-explorer"), true);
    assert.equal(isBoardFileMenuSource("explorer"), true);
  });

  it("rejects tab header and link menus", () => {
    assert.equal(isBoardFileMenuSource("tab-header"), false);
    assert.equal(isBoardFileMenuSource("link-context-menu"), false);
  });
});
