import { isDevelopmentBranch, normalizeBranchName } from "../core/branch-policy.mjs";

const MAX_PATCH_BYTES = 64 * 1024;
const ALLOWED_ROOTS = ["src/", "test/"];
const BLOCKED_NAMES = new Set([".env", ".npmrc", ".pypirc"]);
const BLOCKED_SEGMENTS = new Set([".git", "node_modules", ".github", "secrets", "credentials"]);

function isSafePath(path) {
  if (typeof path !== "string" || !path || path.startsWith("/") || path.includes("\\") || path.includes("\0")) return false;
  const segments = path.split("/");
  if (segments.some(part => !part || part === "." || part === ".." || BLOCKED_SEGMENTS.has(part.toLowerCase()))) return false;
  const basename = segments.at(-1).toLowerCase();
  if (BLOCKED_NAMES.has(basename) || /^\.env(?:[._-].*)?$/.test(basename) || /^(?:credentials|secrets)(?:\.(?:mjs|json))?$/.test(basename)) return false;
  return ALLOWED_ROOTS.some(root => path.startsWith(root)) && /\.(mjs|json)$/.test(path);
}

/**
 * Validate an agent-proposed patch batch. This function never writes files.
 * Applying patches remains a separate, explicitly controlled operation.
 */
export function validatePatchBatch(batch, options = {}) {
  options = options ?? {};
  const branch = normalizeBranchName(options.branch) ?? "";
  const errors = [];
  if (!isDevelopmentBranch(branch)) errors.push("Patches must target a valid, non-protected development branch");
  if (!Array.isArray(batch) || batch.length === 0) errors.push("Patch batch must contain at least one change");
  if (Array.isArray(batch)) {
    const seen = new Set();
    let totalBytes = 0;
    for (const patch of batch) {
      if (!patch || !["add", "update"].includes(patch.operation)) {
        errors.push("Only add and update operations are allowed");
        continue;
      }
      if (!isSafePath(patch.path)) errors.push(`Unsafe or unsupported path: ${String(patch.path)}`);
      if (seen.has(patch.path)) errors.push(`Duplicate path in patch batch: ${patch.path}`);
      seen.add(patch.path);
      if (typeof patch.content !== "string") {
        errors.push(`Patch content must be text: ${String(patch.path)}`);
      } else {
        totalBytes += Buffer.byteLength(patch.content, "utf8");
        if (patch.content.includes("\0")) errors.push(`Binary content is not allowed: ${patch.path}`);
      }
    }
    if (totalBytes > MAX_PATCH_BYTES) errors.push("Patch batch exceeds the 64 KiB limit");
  }
  return { valid: errors.length === 0, branch, errors, changeCount: Array.isArray(batch) ? batch.length : 0 };
}