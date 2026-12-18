/**
 * Bounded repair-cycle controller.
 *
 * Adapters are injected by the host. This module does not access the filesystem,
 * spawn processes, access the network, or hold credentials. The host's workspace
 * adapter must provide an isolated disposable workspace.
 */
import { validatePatchBatch } from "./patch-guard.mjs";
import { isDevelopmentBranch, normalizeBranchName } from "../core/branch-policy.mjs";

const DEFAULT_MAX_ATTEMPTS = 2;
const MAX_ALLOWED_ATTEMPTS = 5;

function result(status, fields = {}) {
  return { ok: status === "completed", status, attempts: 0, history: [], ...fields };
}

/**
 * Run inspect -> propose -> guard -> apply-to-workspace -> validate -> diagnose.
 * Required adapters: inspect(), propose(findings, attempt, context), apply(patches),
 * validate(), diagnose(failureContext). All may be async.
 */
export async function runRepairCycle(options = {}) {
  options = options ?? {};
  const branch = normalizeBranchName(options.branch) ?? "";
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const adapters = options.adapters ?? {};
  const required = ["inspect", "propose", "apply", "validate", "diagnose"];

  if (!isDevelopmentBranch(branch)) {
    return result("rejected", { errors: ["Repair cycles require a non-protected development branch"] });
  }
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > MAX_ALLOWED_ATTEMPTS) {
    return result("rejected", { errors: ["maxAttempts must be an integer between 1 and 5"] });
  }
  const missing = required.filter(name => typeof adapters[name] !== "function");
  if (missing.length) return result("rejected", { errors: ["Missing adapters: " + missing.join(", ")] });

  const history = [];
  let findings;
  try {
    findings = await adapters.inspect();
  } catch (error) {
    return result("inspection_failed", { errors: [String(error?.message ?? error)], history });
  }
  if (!Array.isArray(findings) || findings.length > 200) {
    return result("inspection_failed", { errors: ["inspect() must return an array of at most 200 findings"], history });
  }
  const inspectedById = new Map();
  for (const finding of findings) {
    if (!finding || typeof finding.id !== "string" || !finding.id ||
        typeof finding.path !== "string" || !finding.path || inspectedById.has(finding.id)) {
      return result("inspection_failed", { errors: ["Every inspected finding must have a unique non-empty id and path"], history });
    }
    inspectedById.set(finding.id, finding);
  }
  history.push({ stage: "inspection", findingCount: findings.length });

  if (findings.length === 0) return result("completed", { attempts: 0, history, message: "No findings; no changes were needed." });

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    let candidates;
    try {
      candidates = await adapters.propose(findings, attempt, { branch, history: [...history] });
    } catch (error) {
      history.push({ attempt, stage: "proposal", status: "failed", error: String(error?.message ?? error) });
      return result("proposal_failed", { attempts: attempt, history });
    }
    if (!Array.isArray(candidates) || candidates.length === 0) {
      history.push({ attempt, stage: "proposal", status: "empty" });
      return result("no_safe_proposal", { attempts: attempt, history });
    }

    const proposedIds = new Set();
    for (const candidate of candidates) {
      const original = inspectedById.get(candidate?.findingId);
      if (!original || proposedIds.has(candidate.findingId) ||
          !candidate.patch || candidate.patch.path !== original.path) {
        history.push({
          attempt,
          stage: "proposal_validation",
          status: "rejected",
          reason: "Every proposal must uniquely reference an inspected finding and preserve its exact path"
        });
        return result("rejected", { attempts: attempt, history });
      }
      proposedIds.add(candidate.findingId);
    }
    const patches = candidates.map(item => item.patch);
    const guard = validatePatchBatch(patches, { branch });
    history.push({ attempt, stage: "guard", status: guard.valid ? "passed" : "rejected", errors: guard.errors });
    if (!guard.valid) return result("rejected", { attempts: attempt, history });

    let applied;
    try {
      applied = await adapters.apply(patches, { branch, attempt });
    } catch (error) {
      history.push({ attempt, stage: "apply", status: "failed", error: String(error?.message ?? error) });
      return result("apply_failed", { attempts: attempt, history });
    }
    if (!applied || applied.ok !== true) {
      history.push({ attempt, stage: "apply", status: "rejected", reason: applied?.reason ?? "Workspace adapter did not confirm application" });
      return result("apply_rejected", { attempts: attempt, history });
    }
    history.push({ attempt, stage: "apply", status: "applied", workspace: applied.workspace ?? null });

    let validation;
    try {
      validation = await adapters.validate({ branch, attempt, workspace: applied.workspace ?? null });
    } catch (error) {
      validation = { ok: false, summary: String(error?.message ?? error) };
    }
    if (validation?.ok === true) {
      history.push({ attempt, stage: "validation", status: "passed", summary: validation.summary ?? null });
      return result("completed", { attempts: attempt, history, validation });
    }
    const failure = typeof validation?.summary === "string" ? validation.summary.slice(0, 8000) : "Validation did not pass";
    history.push({ attempt, stage: "validation", status: "failed", summary: failure });
    if (attempt === maxAttempts) break;

    try {
      const diagnosis = await adapters.diagnose({
        failure,
        attempt,
        history: [...history],
        findings: findings.map(item => ({ ...item }))
      });
      if (!diagnosis || !Array.isArray(diagnosis.findings) || diagnosis.findings.length > 200) {
        throw new Error("Diagnosis adapter must return a findings array of at most 200 items");
      }
      const diagnosedIds = new Set();
      for (const finding of diagnosis.findings) {
        const original = inspectedById.get(finding?.id);
        if (!original || diagnosedIds.has(finding.id) || finding.path !== original.path) {
          throw new Error("Diagnosis may only return unique original finding IDs with unchanged paths");
        }
        diagnosedIds.add(finding.id);
      }
      history.push({
        attempt,
        stage: "diagnosis",
        status: "recorded",
        summary: typeof diagnosis.summary === "string" ? diagnosis.summary.slice(0, 1000) : null,
        findingCount: diagnosis.findings.length
      });
      findings = diagnosis.findings;
      if (findings.length === 0) {
        return result("no_safe_proposal", { attempts: attempt, history, message: "Diagnosis found no safe inspected finding to retry." });
      }
    } catch (error) {
      history.push({ attempt, stage: "diagnosis", status: "failed", error: String(error?.message ?? error) });
      return result("diagnosis_failed", { attempts: attempt, history });
    }
  }

  return result("retry_limit_reached", { attempts: maxAttempts, history, errors: ["Validation did not pass within the configured attempt limit"] });
}
