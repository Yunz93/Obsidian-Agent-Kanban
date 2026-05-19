import assert from "node:assert/strict";
import { delimiter } from "node:path";
import { dirname } from "node:path";
import { describe, it } from "node:test";
import {
  buildCodexSpawnEnv,
  discoverCodexPath,
  resolveCodexAppServerArgs,
  resolveCodexLaunchCommand,
  resolveCodexPath,
} from "./codexCommand";

describe("resolveCodexPath", () => {
  it("keeps an executable absolute path", () => {
    assert.equal(resolveCodexPath(process.execPath, ""), process.execPath);
  });

  it("resolves a bare command from PATH", () => {
    assert.equal(resolveCodexPath("node", dirname(process.execPath)), process.execPath);
  });

  it("resolves a bare command from extra search dirs when GUI PATH is limited", () => {
    assert.equal(resolveCodexPath("node", "", [dirname(process.execPath)]), process.execPath);
  });

  it("reports a helpful error when a bare command cannot be resolved", () => {
    assert.throws(
      () => resolveCodexPath("codex-missing-for-test", "", []),
      /Codex 命令不存在：codex-missing-for-test/,
    );
  });

  it("falls back to darwin default for bare codex when PATH is empty", () => {
    if (process.platform !== "darwin") {
      return;
    }

    assert.equal(resolveCodexPath("codex", "", []), "/opt/homebrew/bin/codex");
  });
});

describe("buildCodexSpawnEnv", () => {
  it("adds the resolved command directory so shebang scripts can find node", () => {
    const commandDir = dirname(process.execPath);
    const env = buildCodexSpawnEnv(process.execPath, { PATH: "/usr/bin:/bin" });
    const paths = env.PATH?.split(delimiter) ?? [];

    assert.equal(paths.includes(commandDir), true);
  });
});

describe("resolveCodexLaunchCommand", () => {
  it("launches node scripts with node instead of relying on shebang env", () => {
    const launch = resolveCodexLaunchCommand(process.execPath, "", [dirname(process.execPath)]);

    assert.equal(launch.resolvedCodexPath, process.execPath);
    assert.equal(typeof launch.executable, "string");
    assert.ok(launch.executable.length > 0);
  });

  it("maps homebrew codex shim to node + codex.js", () => {
    if (process.platform !== "darwin") {
      return;
    }

    const launch = resolveCodexLaunchCommand("/opt/homebrew/bin/codex");

    assert.equal(launch.resolvedCodexPath, "/opt/homebrew/bin/codex");
    assert.equal(launch.executable, "/opt/homebrew/bin/node");
    assert.equal(launch.argsPrefix[0], "/opt/homebrew/lib/node_modules/@openai/codex/bin/codex.js");
  });
});

describe("resolveCodexAppServerArgs", () => {
  it("uses proxy for gui handoff", () => {
    assert.deepEqual(resolveCodexAppServerArgs("proxy"), ["app-server", "proxy"]);
  });

  it("uses standalone app-server for wait mode", () => {
    assert.deepEqual(resolveCodexAppServerArgs("standalone"), ["app-server"]);
  });
});

describe("discoverCodexPath", () => {
  it("falls back to platform default when no install is detectable", () => {
    const discovered = discoverCodexPath();
    if (process.platform === "darwin") {
      assert.equal(discovered, "/opt/homebrew/bin/codex");
      return;
    }

    assert.equal(discovered, "codex");
  });
});
