import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { revealVaultPathWithDeps } from "./revealVaultPathCore";

describe("revealVaultPathWithDeps", () => {
  it("opens folders with shell.openPath", async () => {
    let openedPath = "";
    await revealVaultPathWithDeps(".agent-kanban/runs/task/run", {
      exists: async () => true,
      stat: async () => ({ type: "folder" }),
      getFullPath: (path) => `/vault/${path}`,
      shell: {
        openPath: async (fullPath) => {
          openedPath = fullPath;
          return "";
        },
        showItemInFolder: () => {
          throw new Error("should not reveal file for folder path");
        },
      },
    });

    assert.equal(openedPath, "/vault/.agent-kanban/runs/task/run");
  });

  it("reveals files with shell.showItemInFolder", async () => {
    let revealedPath = "";
    await revealVaultPathWithDeps(".agent-kanban/runs/task/run/summary.md", {
      exists: async () => true,
      stat: async () => ({ type: "file" }),
      getFullPath: (path) => `/vault/${path}`,
      shell: {
        openPath: async () => {
          throw new Error("should not open file path as folder");
        },
        showItemInFolder: (fullPath) => {
          revealedPath = fullPath;
        },
      },
    });

    assert.equal(revealedPath, "/vault/.agent-kanban/runs/task/run/summary.md");
  });

  it("throws when path does not exist", async () => {
    await assert.rejects(
      () =>
        revealVaultPathWithDeps(".agent-kanban/missing", {
          exists: async () => false,
          stat: async () => null,
          getFullPath: (path) => `/vault/${path}`,
          shell: {
            openPath: async () => "",
            showItemInFolder: () => undefined,
          },
        }),
      /路径不存在/,
    );
  });
});
