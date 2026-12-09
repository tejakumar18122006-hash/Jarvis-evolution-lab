/**
 * Restricted validation adapter for a host-provided isolated workspace.
 * This module never spawns processes or accesses the filesystem itself.
 */
const ALLOWED_COMMANDS = Object.freeze([
  Object.freeze(["npm", "run", "check"]),
  Object.freeze(["npm", "test"])
]);
const DEFAULT_TIMEOUT_MS = 120000;
const MAX_TIMEOUT_MS = 300000;

function sameCommand(actual, allowed) {
  return Array.isArray(actual) && actual.length === allowed.length &&
    actual.every((part, index) => part === allowed[index]);
}

export function createIsolatedValidationAdapter(options = {}) {
  const execute = options.execute;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (typeof execute !== "function") throw new TypeError("execute adapter is required");
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > MAX_TIMEOUT_MS) {
    throw new RangeError("timeoutMs must be between 1000 and 300000");
  }

  return async function validateWorkspace(context = {}) {
    const workspace = context.workspace;
    if (!workspace || workspace.isolated !== true || typeof workspace.id !== "string" || !workspace.id) {
      return { ok: false, status: "workspace_not_verified", summary: "A verified isolated workspace is required" };
    }

    const results = [];
    for (const command of ALLOWED_COMMANDS) {
      const controller = new AbortController();
      let timer;
      try {
        const execution = Promise.resolve(execute({
          workspace,
          command: [...command],
          timeoutMs,
          signal: controller.signal,
          network: "disabled",
          secrets: "none"
        }));
        const timeout = new Promise(resolve => {
          timer = setTimeout(() => {
            controller.abort();
            resolve({ ok: false, timedOut: true, summary: "Command timed out" });
          }, timeoutMs);
        });
        const result = await Promise.race([execution, timeout]);
        clearTimeout(timer);
        results.push({ command: [...command], ...result });
        if (!result || result.ok !== true || result.timedOut === true) {
          return {
            ok: false,
            status: result?.timedOut ? "validation_timed_out" : "validation_failed",
            summary: result?.summary ?? "Validation command failed",
            results
          };
        }
      } catch (error) {
        clearTimeout(timer);
        controller.abort();
        results.push({ command: [...command], ok: false, summary: String(error?.message ?? error) });
        return { ok: false, status: "validation_error", summary: "Validation adapter failed", results };
      }
    }
    return { ok: true, status: "validated", summary: "Syntax checks and unit tests passed", results };
  };
}

export const VALIDATION_COMMANDS = ALLOWED_COMMANDS.map(command => [...command]);
