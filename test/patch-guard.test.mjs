import test from "node:test";
import assert from "node:assert/strict";
import { validatePatchBatch } from "../src/agent/patch-guard.mjs";

test("accepts source changes on a development branch", () => {
  const result = validatePatchBatch([{ operation: "add", path: "src/agent/example.mjs", content: "export const ok = true;" }], { branch: "evolution-foundation" });
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test("rejects protected branches", () => {
  assert.equal(validatePatchBatch([{ operation: "update", path: "src/a.mjs", content: "" }], { branch: "main" }).valid, false);
});

test("rejects path traversal and absolute paths", () => {
  const result = validatePatchBatch([
    { operation: "add", path: "src/../../.env", content: "x" },
    { operation: "add", path: "/src/a.mjs", content: "x" }
  ], { branch: "feature/agent" });
  assert.equal(result.valid, false);
  assert.equal(result.errors.length, 2);
});

test("rejects workflow, dependency, and secret locations", () => {
  const result = validatePatchBatch([
    { operation: "update", path: ".github/workflows/ci.yml", content: "x" },
    { operation: "add", path: "src/node_modules/a.mjs", content: "x" },
    { operation: "add", path: "src/secrets/token.mjs", content: "x" }
  ], { branch: "feature/agent" });
  assert.equal(result.valid, false);
});

test("rejects deletes and unsupported file types", () => {
  const result = validatePatchBatch([
    { operation: "delete", path: "src/a.mjs", content: "" },
    { operation: "add", path: "src/a.yml", content: "x" }
  ], { branch: "feature/agent" });
  assert.equal(result.valid, false);
});

test("rejects duplicate paths, binary data, and oversized batches", () => {
  const duplicate = validatePatchBatch([
    { operation: "add", path: "src/a.mjs", content: "x" },
    { operation: "update", path: "src/a.mjs", content: "y" }
  ], { branch: "feature/agent" });
  assert.equal(duplicate.valid, false);
  const binary = validatePatchBatch([{ operation: "add", path: "src/a.mjs", content: "a\0b" }], { branch: "feature/agent" });
  assert.equal(binary.valid, false);
  const large = validatePatchBatch([{ operation: "add", path: "src/a.mjs", content: "x".repeat(65537) }], { branch: "feature/agent" });
  assert.equal(large.valid, false);
});

test("rejects case-variant blocked directories and suffixed environment files", () => {
  const result = validatePatchBatch([
    { operation: "update", path: "src/Secrets/token.mjs", content: "x" },
    { operation: "add", path: "src/.env.production.mjs", content: "x" },
    { operation: "add", path: "src/credentials.json", content: "x" }
  ], { branch: "feature/hardening" });
  assert.equal(result.valid, false);
});
