/**
 * Lifecycle wrapper joining a host-enforced disposable workspace to the
 * bounded repair controller. The provider is responsible for OS-level
 * isolation; this module verifies its declared capability contract.
 */
import { runRepairCycle } from "./repair-cycle.mjs";
import { createIsolatedValidationAdapter } from "./isolated-validation.mjs";
import { isDevelopmentBranch, normalizeBranchName } from "../core/branch-policy.mjs";

function verifyWorkspace(workspace) {
  return Boolean(
    workspace &&
    typeof workspace.id === "string" && workspace.id.length > 0 &&
    workspace.isolated === true &&
    workspace.ephemeral === true &&
    workspace.networkDisabled === true &&
    workspace.secretsAvailable === false
  );
}

export function createDisposableRepairRunner(provider) {
  const required = ["provision", "applyPatches", "execute", "destroy"];
  const missing = required.filter(name => typeof provider?.[name] !== "function");
  if (missing.length) throw new TypeError("Workspace provider missing: " + missing.join(", "));

  return async function runInDisposableWorkspace(options = {}) {
    options = options ?? {};
    const branch = normalizeBranchName(options.branch) ?? "";
    if (!isDevelopmentBranch(branch)) {
      return { ok: false, status: "rejected", attempts: 0, history: [], errors: ["A non-protected development branch is required"] };
    }
    const supplied = options.adapters ?? {};
    const missingAdapters = ["inspect", "propose", "diagnose"].filter(name => typeof supplied[name] !== "function");
    if (missingAdapters.length) {
      return { ok: false, status: "rejected", attempts: 0, history: [], errors: ["Missing repair adapters: " + missingAdapters.join(", ")] };
    }

    let workspace;
    let cycleResult;
    let cleanupError = null;
    try {
      workspace = await provider.provision({
        branch,
        network: "disabled",
        secrets: "none",
        ephemeral: true
      });
      if (!verifyWorkspace(workspace)) {
        cycleResult = {
          ok: false,
          status: "workspace_not_isolated",
          attempts: 0,
          history: [],
          errors: ["Provider did not attest to an ephemeral, network-disabled, secret-free isolated workspace"]
        };
      } else {
        const validate = createIsolatedValidationAdapter({
          timeoutMs: options.timeoutMs,
          execute: input => provider.execute({ ...input, workspace })
        });
        const adapters = {
          inspect: () => supplied.inspect({ workspace }),
          propose: (findings, attempt) => supplied.propose(findings, attempt, { workspace }),
          apply: (patches, context) => provider.applyPatches({ workspace, patches, ...context }),
          validate: context => validate({ ...context, workspace }),
          diagnose: context => supplied.diagnose({ ...context, workspace })
        };
        cycleResult = await runRepairCycle({ ...options, branch, adapters });
      }
    } catch (error) {
      cycleResult = {
        ok: false,
        status: "workspace_error",
        attempts: 0,
        history: [],
        errors: [String(error?.message ?? error)]
      };
    } finally {
      // The provision result is an opaque cleanup handle. Do not require its
      // metadata to be valid before asking the provider to release resources:
      // a malformed attestation must fail closed, but must not skip cleanup.
      if (workspace !== undefined && workspace !== null) {
        try {
          await provider.destroy({ workspace });
        } catch (error) {
          cleanupError = String(error?.message ?? error);
        }
      }
    }

    if (cleanupError) {
      return {
        ok: false,
        status: "cleanup_failed",
        attempts: cycleResult?.attempts ?? 0,
        history: cycleResult?.history ?? [],
        errors: ["Disposable workspace cleanup failed: " + cleanupError],
        priorResult: cycleResult ?? null
      };
    }
    return cycleResult ?? {
      ok: false,
      status: "workspace_error",
      attempts: 0,
      history: [],
      errors: ["Workspace lifecycle ended without a repair result"]
    };
  };
}
