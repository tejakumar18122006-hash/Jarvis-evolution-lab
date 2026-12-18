import { createPatchProposals } from "./patch-proposal-engine.mjs";
import { isDevelopmentBranch } from "../core/branch-policy.mjs";

const MAX_FINDINGS = 50;
const MAX_INPUT_CHARS = 64000;
const MAX_OUTPUT_CHARS = 64000;

const SYSTEM_PROMPT = [
  "You are a cautious software repair proposal generator.",
  "Return only JSON with shape {\"candidates\":[{\"findingId\":string,\"patch\":{\"operation\":\"update\"|\"add\",\"path\":string,\"content\":string}}]}.",
  "Use only finding IDs and paths supplied by the host. Do not invent paths or findings.",
  "Do not request, reveal, or use secrets, credentials, network access, or external actions.",
  "Propose the smallest safe source change. Do not modify tests, workflows, configuration, dependencies, or documentation.",
  "If no safe fix is clear, return {\"candidates\":[]}."
].join("\n");

/**
 * Creates a host-injected AI proposal adapter.
 *
 * The host owns model connectivity and credentials. This module never performs
 * network access. Model output is treated as untrusted and must pass Patch Guard.
 */
export function createAiProposalAdapter({ modelClient, maxOutputChars = MAX_OUTPUT_CHARS } = {}) {
  if (!modelClient || typeof modelClient.complete !== "function") {
    throw new TypeError("modelClient.complete must be provided by the host");
  }
  if (!Number.isInteger(maxOutputChars) || maxOutputChars < 1000 || maxOutputChars > MAX_OUTPUT_CHARS) {
    throw new RangeError("maxOutputChars must be between 1000 and 64000");
  }

  return async function propose(findings, attempt, context = {}) {
    const branch = context.branch;
    if (!isDevelopmentBranch(branch)) throw new Error("AI proposals require a valid, non-protected branch");
    if (!Array.isArray(findings) || findings.length === 0 || findings.length > MAX_FINDINGS) {
      throw new Error("Findings must contain between 1 and 50 items");
    }
    const safeFindings = findings.map(item => ({
      id: item?.id,
      path: item?.path,
      line: Number.isInteger(item?.line) ? item.line : null,
      rule: typeof item?.rule === "string" ? item.rule.slice(0, 120) : "unknown",
      message: typeof item?.message === "string" ? item.message.slice(0, 1000) : "Review finding"
    }));
    const prompt = JSON.stringify({ branch, attempt, findings: safeFindings });
    if (prompt.length > MAX_INPUT_CHARS) throw new Error("AI proposal input exceeds the 64 KiB limit");

    const response = await modelClient.complete({
      system: SYSTEM_PROMPT,
      prompt,
      responseFormat: "json"
    });
    const raw = typeof response === "string" ? response : response?.content;
    if (typeof raw !== "string" || raw.length === 0 || raw.length > maxOutputChars) {
      throw new Error("Model response is missing or exceeds the output limit");
    }

    let decoded;
    try {
      decoded = JSON.parse(raw);
    } catch {
      throw new Error("Model response was not valid JSON");
    }
    if (!decoded || typeof decoded !== "object" || Array.isArray(decoded) ||
        !Array.isArray(decoded.candidates) || decoded.candidates.length > MAX_FINDINGS) {
      throw new Error("Model response must contain a candidates array of at most 50 items");
    }

    if (decoded.candidates.some(candidate => typeof candidate?.patch?.path !== "string" || !candidate.patch.path.startsWith("src/"))) {
      throw new Error("AI proposals may only modify files under src/");
    }

    const reviewed = createPatchProposals(findings, decoded.candidates, { branch });
    if (!reviewed.ok || reviewed.proposals.some(item => item.status !== "ready_for_review")) {
      throw new Error("AI proposal rejected by Patch Guard: " + reviewed.errors.join("; "));
    }
    return reviewed.proposals.map(item => ({
      findingId: item.findingId,
      patch: item.patch
    }));
  };
}
