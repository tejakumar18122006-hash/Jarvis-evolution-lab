import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createDockerWorkspaceProvider } from "../src/agent/docker-workspace-provider.mjs";
import { createDisposableRepairRunner } from "../src/agent/disposable-repair-runner.mjs";

const image = process.env.JARVIS_NODE_IMAGE;
if (!image || !/^node@sha256:[a-f0-9]{64}$/.test(image)) {
  throw new Error("Set JARVIS_NODE_IMAGE to a pinned node@sha256:<digest> image before running the Docker smoke test");
}

const fixture = await mkdtemp(path.join(tmpdir(), "jarvis-repair-fixture-"));
try {
  await mkdir(path.join(fixture, "src"));
  await mkdir(path.join(fixture, "test"));
  await writeFile(path.join(fixture, "package.json"), JSON.stringify({
    type: "module",
    scripts: {
      check: "node --check src/answer.mjs",
      test: "node --test test/*.test.mjs"
    }
  }, null, 2));
  await writeFile(path.join(fixture, "src/answer.mjs"), "export const answer = 41;\n");
  await writeFile(path.join(fixture, "test/answer.test.mjs"),
    'import test from "node:test";\nimport assert from "node:assert/strict";\nimport { answer } from "../src/answer.mjs";\ntest("answer is correct", () => assert.equal(answer, 42));\n');

  const provider = createDockerWorkspaceProvider({ sourceDirectory: fixture, image });
  const run = createDisposableRepairRunner(provider);
  let inspected = false;
  let proposed = false;
  const result = await run({
    branch: "docker-repair-smoke",
    maxAttempts: 1,
    adapters: {
      inspect: async ({ workspace }) => {
        inspected = true;
        const source = await provider.readTextFile({ workspace, filePath: "src/answer.mjs" });
        return source.includes("answer = 41")
          ? [{ id: "intentional-bug", path: "src/answer.mjs", message: "Wrong answer constant" }]
          : [];
      },
      propose: async findings => {
        proposed = true;
        assert.equal(findings[0].id, "intentional-bug");
        return [{
          findingId: "intentional-bug",
          patch: {
            operation: "update",
            path: "src/answer.mjs",
            content: "export const answer = 42;\n"
          }
        }];
      },
      diagnose: async () => ({ findings: [] })
    }
  });

  assert.equal(result.status, "completed", "repair cycle failed: " + JSON.stringify(result));
  assert.equal(inspected, true, "inspection should run in the Docker workspace");
  assert.equal(proposed, true, "repair proposal should be generated");
  assert.equal(result.ok, true);
  assert.equal(result.validation?.ok, true);
  console.log("Docker-backed repair smoke test passed: intentional defect detected, patched, syntax-checked, unit-tested, and workspace cleanup completed.");
} finally {
  await rm(fixture, { recursive: true, force: true });
}
