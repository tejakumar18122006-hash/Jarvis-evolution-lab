const DEFAULT_LIMITS = Object.freeze({ maxTurns: 5, maxActionsPerTurn: 8 });

/**
 * Freefall-inspired observe -> decide -> authorize -> act -> observe loop.
 * Platform and model integrations are injected; this module never executes
 * shell commands or grants permissions itself.
 */
export class FreefallAgentLoop {
  constructor({ observe, decide, execute, authorize, approve, verify, onEvent = () => {}, limits = {} }) {
    for (const [name, fn] of Object.entries({ observe, decide, execute, authorize })) {
      if (typeof fn !== "function") throw new TypeError(`${name} must be a function`);
    }
    this.observe = observe;
    this.decide = decide;
    this.execute = execute;
    this.authorize = authorize;
    this.approve = approve ?? (async () => false);
    this.verify = verify ?? (async () => ({ done: false }));
    this.onEvent = onEvent;
    this.limits = {
      maxTurns: clampInteger(limits.maxTurns, DEFAULT_LIMITS.maxTurns, 1, 20),
      maxActionsPerTurn: clampInteger(limits.maxActionsPerTurn, DEFAULT_LIMITS.maxActionsPerTurn, 1, 20)
    };
    this.stopped = false;
  }

  stop(reason = "stopped by user") {
    this.stopped = true;
    this.stopReason = String(reason);
    this.onEvent({ type: "stopped", reason: this.stopReason });
  }

  async run(goal, { signal } = {}) {
    if (typeof goal !== "string" || !goal.trim()) throw new TypeError("goal must be a non-empty string");
    this.stopped = false;
    this.stopReason = null;
    const history = [];
    const cleanGoal = goal.trim();

    for (let turn = 1; turn <= this.limits.maxTurns; turn += 1) {
      if (this.stopped || signal?.aborted) return result("stopped", turn - 1, history, this.stopReason ?? "aborted");
      const observation = await this.observe({ goal: cleanGoal, turn, history, signal });
      this.onEvent({ type: "observed", turn });

      const proposal = await this.decide({ goal: cleanGoal, observation, turn, history, signal });
      if (!proposal || !Array.isArray(proposal.actions)) {
        throw new TypeError("decide must return an object with an actions array");
      }
      if (proposal.actions.length > this.limits.maxActionsPerTurn) {
        return result("rejected", turn, history, "action limit exceeded");
      }
      if (proposal.done === true && proposal.actions.length === 0) {
        const checked = await this.verify({ goal: cleanGoal, observation, history, signal });
        if (checked?.done === true) return result("completed", turn, history);
        history.push({ turn, type: "verification_failed", detail: checked?.reason ?? "completion not verified" });
        continue;
      }

      for (const action of proposal.actions) {
        if (this.stopped || signal?.aborted) return result("stopped", turn, history, this.stopReason ?? "aborted");
        const decision = await this.authorize(action, { goal: cleanGoal, observation, turn });
        if (decision?.requiresApproval) {
          const approved = await this.approve(action, decision);
          if (approved !== true) {
            history.push({ turn, action, status: "approval_denied" });
            return result("approval_required", turn, history, "human approval was not granted");
          }
        } else if (!decision?.allowed) {
          history.push({ turn, action, status: "denied", reason: decision?.reason ?? "default deny" });
          this.onEvent({ type: "action_denied", turn, actionType: action?.type });
          return result("blocked", turn, history, decision?.reason ?? "action denied");
        }
        const output = await this.execute(action, { goal: cleanGoal, observation, turn, signal });
        history.push({ turn, action, status: "executed", output });
        this.onEvent({ type: "action_executed", turn, actionType: action?.type });
      }

      if (proposal.done === true) {
        const latestObservation = await this.observe({ goal: cleanGoal, turn, history, signal });
        const checked = await this.verify({ goal: cleanGoal, observation: latestObservation, history, signal });
        if (checked?.done === true) return result("completed", turn, history);
      }
    }
    return result("max_turns", this.limits.maxTurns, history, "turn limit reached");
  }
}

function clampInteger(value, fallback, min, max) {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

function result(status, turns, history, reason = null) {
  return { status, turns, history, reason };
}
