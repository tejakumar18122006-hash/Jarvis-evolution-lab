import { createPlan } from "./planner.mjs";
import { evaluateAction } from "./policy.mjs";
import { TaskStore } from "./task-store.mjs";
import { AuditLog } from "./audit-log.mjs";

export class EvolutionOrchestrator {
  constructor() {
    this.tasks = new TaskStore();
    this.audit = new AuditLog();
  }

  plan(goal, options) {
    const plan = createPlan(goal, options);
    for (const task of plan.tasks) this.tasks.create(task);
    this.audit.record({ event: "plan_created", goal: plan.goal, taskCount: plan.tasks.length });
    return plan;
  }

  authorize(action) {
    const decision = evaluateAction(action);
    this.audit.record({ event: "policy_decision", actionType: action?.type, target: action?.target, ...decision });
    return decision;
  }

  transitionTask(id, status, details) {
    const task = this.tasks.transition(id, status, details);
    this.audit.record({ event: "task_transition", taskId: id, status });
    return task;
  }
}