import test from "node:test";
import assert from "node:assert/strict";
import { inspectRepository } from "../src/agent/repository-inspector.mjs";

test("reports TODO and FIXME markers with locations", () => {
  const result = inspectRepository([{ path: "src/core/example.mjs", content: "const a = 1;\n// TODO finish\n// FIXME repair" }]);
  assert.equal(result.ok, true);
  assert.equal(result.filesInspected, 1);
  assert.deepEqual(result.findings.map(item => [item.rule, item.line]), [["todo", 2], ["fixme", 3]]);
});

test("rejects unsafe paths and duplicate inventory entries", () => {
  const result = inspectRepository([
    { path: "../secrets/key.mjs", content: "x" },
    { path: "src/core/a.mjs", content: "x" },
    { path: "src/core/a.mjs", content: "y" }
  ]);
  assert.equal(result.ok, false);
  assert.equal(result.errors.length, 2);
});

test("rejects non-text, binary, and oversized input", () => {
  const result = inspectRepository([
    { path: "src/a.mjs", content: null },
    { path: "src/b.mjs", content: "x\0y" },
    { path: "src/c.mjs", content: "x".repeat(128 * 1024 + 1) }
  ]);
  assert.equal(result.ok, false);
  assert.equal(result.filesInspected, 0);
  assert.equal(result.errors.length, 3);
});

test("rejects invalid inventory shape and excessive file count", () => {
  assert.equal(inspectRepository(null).ok, false);
  assert.match(inspectRepository(Array(201).fill({ path: "src/a.mjs", content: "" })).errors[0], /200-file limit/);
});
