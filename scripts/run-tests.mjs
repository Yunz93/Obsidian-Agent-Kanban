import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const testRoot = "dist-test";

function findTestFiles(dir) {
  const entries = readdirSync(dir);
  const files = [];

  for (const entry of entries) {
    const path = join(dir, entry);
    const stats = statSync(path);

    if (stats.isDirectory()) {
      files.push(...findTestFiles(path));
      continue;
    }

    if (entry.endsWith(".test.js")) {
      files.push(path);
    }
  }

  return files;
}

const testFiles = findTestFiles(testRoot).sort();

if (testFiles.length === 0) {
  console.error(`No test files found under ${testRoot}`);
  process.exit(1);
}

const result = spawnSync(process.execPath, ["--test", ...testFiles], {
  stdio: "inherit",
});

process.exit(result.status ?? 1);
