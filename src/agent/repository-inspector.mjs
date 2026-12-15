const MAX_FILES = 200;
const MAX_FILE_BYTES = 128 * 1024;
const ALLOWED_ROOTS = ["src/", "test/"];

function safeInventoryPath(path) {
  if (typeof path !== "string" || path.startsWith("/") || path.includes("\\") || path.includes("\0")) return false;
  const parts = path.split("/");
  return parts.every(part => part && part !== "." && part !== ".." && ![".git", "node_modules", ".github", "secrets", "credentials"].includes(part))
    && ALLOWED_ROOTS.some(root => path.startsWith(root))
    && /\.(mjs|json)$/.test(path);
}

/**
 * Inspect only caller-supplied text. No filesystem or network access occurs.
 * Findings are deterministic suggestions, not proof of a defect.
 */
export function inspectRepository(inventory) {
  const findings = [];
  const errors = [];
  if (!Array.isArray(inventory)) return { ok: false, filesInspected: 0, findings, errors: ["Inventory must be an array"] };
  if (inventory.length > MAX_FILES) return { ok: false, filesInspected: 0, findings, errors: ["Inventory exceeds the 200-file limit"] };

  const seen = new Set();
  let filesInspected = 0;
  for (const file of inventory) {
    if (!file || !safeInventoryPath(file.path)) {
      errors.push(`Rejected unsafe or unsupported path: ${String(file?.path)}`);
      continue;
    }
    if (seen.has(file.path)) {
      errors.push(`Duplicate inventory path: ${file.path}`);
      continue;
    }
    seen.add(file.path);
    if (typeof file.content !== "string") {
      errors.push(`Content must be text: ${file.path}`);
      continue;
    }
    if (Buffer.byteLength(file.content, "utf8") > MAX_FILE_BYTES) {
      errors.push(`File exceeds the 128 KiB inspection limit: ${file.path}`);
      continue;
    }
    if (file.content.includes("\0")) {
      errors.push(`Binary content rejected: ${file.path}`);
      continue;
    }
    filesInspected += 1;
    const lines = file.content.split(/\r?\n/);
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      for (const marker of ["TODO", "FIXME"]) {
        if (line.includes(marker)) findings.push({
          id: `${file.path}:${index + 1}:${marker}`,
          severity: marker === "FIXME" ? "warning" : "info",
          rule: marker.toLowerCase(),
          path: file.path,
          line: index + 1,
          message: `${marker} marker requires human review`,
          evidence: line.trim().slice(0, 240)
        });
      }
    }
  }
  return { ok: errors.length === 0, filesInspected, findings, errors };
}
