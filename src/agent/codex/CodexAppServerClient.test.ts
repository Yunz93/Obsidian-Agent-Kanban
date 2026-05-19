import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CodexAppServerClient } from "./CodexAppServerClient";

describe("CodexAppServerClient", () => {
  it("rejects waitForTurnCompletion on timeout", async () => {
    const client = new CodexAppServerClient("codex");
    const clientAny = client as unknown as Record<string, unknown>;

    // Directly invoke the private waitForTurnCompletion with a short timeout
    const turnPromise = (clientAny.waitForTurnCompletion as (turnId: string, timeoutMs: number) => Promise<unknown>)("turn-1", 10);

    await assert.rejects(turnPromise, /等待 Codex turn 完成超时/);
  });

  it("rejects pending turn completions when close() is called", async () => {
    const client = new CodexAppServerClient("codex");
    const clientAny = client as unknown as Record<string, unknown>;

    const turnPromise = (clientAny.waitForTurnCompletion as (turnId: string, timeoutMs: number) => Promise<unknown>)("turn-1", 10000);

    client.close();

    const turn = (await turnPromise) as { status: string };
    assert.equal(turn.status, "failed");
  });

  it("rejects pending turn completions when rejectAll is called", async () => {
    const client = new CodexAppServerClient("codex");
    const clientAny = client as unknown as Record<string, unknown>;

    const turnPromise = (clientAny.waitForTurnCompletion as (turnId: string, timeoutMs: number) => Promise<unknown>)("turn-1", 10000);

    (clientAny.rejectAll as (error: Error) => void)(new Error("Connection lost"));

    const turn = (await turnPromise) as { status: string };
    assert.equal(turn.status, "failed");
  });
});
