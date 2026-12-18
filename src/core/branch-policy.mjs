/**
 * Shared Git branch validation. Accepts a branch name or a refs/heads/<name>
 * ref, normalizes it, and rejects protected or malformed refs.
 */
const PROTECTED_BRANCHES = new Set(["main", "master"]);

export function normalizeBranchName(value) {
  if (typeof value !== "string") return null;
  let branch = value.trim();
  if (branch.startsWith("refs/heads/")) branch = branch.slice("refs/heads/".length);
  else if (branch.startsWith("refs/")) return null;

  if (!branch || branch.length > 255 || branch === "@" ||
      branch.startsWith("/") || branch.endsWith("/") ||
      branch.includes("//") || branch.includes("..") || branch.includes("@{") ||
      /[\x00-\x20\x7f~^:?*\\\[]/.test(branch)) return null;

  const parts = branch.split("/");
  if (parts.some(part => !part || part.startsWith(".") || part.endsWith(".") ||
      part.endsWith(".lock"))) return null;
  return branch;
}

export function isDevelopmentBranch(value) {
  const branch = normalizeBranchName(value);
  return branch !== null && !PROTECTED_BRANCHES.has(branch.toLowerCase());
}
