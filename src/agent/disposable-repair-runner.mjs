/**
 * Lifecycle wrapper joining a host-enforced disposable workspace to the
 * bounded repair controller. The provider is responsible for OS-level
 * isolation; this module verifies its declared capability contract.
 */
import { runRepairCycle } from "./repair-cycle.mjs";
import { createIsolatedValidationAdapter } from "./isolated-validation.mjs";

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
    let workspace;
    let cycleResult;
    let cleanupError = null;
    try {
      workspace = await provider.provision({
        branch: options.branch,
        network: "disabled",
        secrets: "none",
        ephemeral: true
      });
      if (!verifyWorkspace(workspace)) {
        return {
          ok: false,
          status: "workspace_not_isolated",
          attempts: 0,
          history: [],
          errors: ["Provider did not attest to an ephemeral, network-disabled, secret-free isolated workspace"]
        };
      }

      const validate = createIsolatedValidationAdapter({
        timeoutMs: options.timeoutMs,
        execute: input => provider.execute({ ...input, workspace })
      });
      const supplied = options.adapters ?? {};
      const adapters = {
        ...supplied,
        inspect: async () => supplied.inspect({ workspace }),
        apply: async (patches, context) => provider.applyPatches({ workspace, patches, ...context }),
        validate: async context => validate({ ...context, workspace })
      };
      cycleResult = await runRepairCycle({ ...options, adapters });
      return cycleResult;
    } catch (error) {
      return {
        ok: false,
        status: "workspace_error",
        attempts: cycleResult?.attempts ?? 0,
        history: cycleResult?.history ?? [],
        errors: [String(error?.message ?? error)]
      };
    } finally {
      if (workspace && typeof workspace.id === "string") {
        try {
          await provider.destroy({ workspace });
        } catch (error) {
          cleanupError = String(error?.message ?? error);
        }
      }
    }
  };
}
