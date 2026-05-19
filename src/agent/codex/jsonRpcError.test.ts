import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatJsonRpcError } from "./jsonRpcError";

describe("formatJsonRpcError", () => {
  it("prefers message field from rpc error objects", () => {
    assert.equal(formatJsonRpcError({ message: "Folder already exists." }), "Folder already exists.");
  });
});
