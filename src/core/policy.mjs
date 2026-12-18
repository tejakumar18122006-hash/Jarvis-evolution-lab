import { isDevelopmentBranch } from "./branch-policy.mjs";

const ALWAYS_REQUIRES_APPROVAL = new Set([
  "merge", "release", "publish", "delete", "change_permissions",
  "change_visibility", "access_secrets", "spend_money", "external_message"
]);

/** Default-deny policy. Approval-sensitive actions are never auto-authorized. */
export function evaluateAction(action = {}) {
  action = action ?? {};
  const type = String(action.type ?? "");
  const target = String(action.target ?? "");
  const branch = String(action.branch ?? "");
  if (!type || !target) return { allowed: false, reason: "Action type and target are required", requiresApproval: false };
  if (ALWAYS_REQUIRES_APPROVAL.has(type)) {
    return { allowed: false, reason: "This action requires explicit human approval", requiresApproval: true };
  }
  if (["write_file", "create_branch", "run_tests"].includes(type)) {
    if (!isDevelopmentBranch(branch)) {
      return { allowed: false, reason: "Development actions must target a non-protected feature branch", requiresApproval: false };
    }
    return { allowed: true, reason: "Allowed within the development branch", requiresApproval: false };
  }
  if (["read_file", "inspect", "plan", "report"].includes(type)) {
    return { allowed: true, reason: "Non-destructive action", requiresApproval: false };
  }
  return { allowed: false, reason: "Action is not on the allowlist", requiresApproval: false };
}