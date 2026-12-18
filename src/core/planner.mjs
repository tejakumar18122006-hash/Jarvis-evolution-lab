import { randomUUID } from "node:crypto";

const SAFE_TASK_TYPES = new Set(["inspect", "plan", "edit", "test", "diagnose", "report"]);

/** Convert a goal into a bounded, uniquely identified task plan. */
export function createPlan(goal, options = {}) {
  options = options ?? {};
  if (typeof goal !== "string" || !goal.trim()) throw new TypeError("goal must be a non-empty string");
  const requested = Number(options.maxTasks ?? 8);
  const maxTasks = Number.isFinite(requested) ? Math.min(Math.max(Math.floor(requested), 1), 20) : 8;
  const cleanGoal = goal.trim();
  const planId = randomUUID();
  const tasks = [
    { type: "inspect", title: "Inspect relevant project context" },
    { type: "plan", title: "Create an implementation plan" },
    { type: "edit", title: "Prepare a focused change" },
    { type: "test", title: "Run relevant validation" },
    { type: "report", title: "Summarize results and remaining risks" }
  ].slice(0, maxTasks).map((task, index) => ({
    id: `${planId}-step-${index + 1}`,
    ...task,
    status: "pending",
    goal: cleanGoal
  }));
  for (const task of tasks) {
    if (!SAFE_TASK_TYPES.has(task.type)) throw new Error(`Unsupported task type: ${task.type}`);
  }
  return { id: planId, goal: cleanGoal, createdAt: new Date().toISOString(), tasks };
}