const TRANSITIONS = {
  pending: new Set(["running", "cancelled"]),
  running: new Set(["succeeded", "failed", "cancelled"]),
  succeeded: new Set(),
  failed: new Set(["pending"]),
  cancelled: new Set()
};

const clone = value => structuredClone(value);

export class TaskStore {
  #tasks = new Map();

  create(task) {
    if (!task || typeof task.id !== "string" || !task.id.trim() || this.#tasks.has(task.id)) {
      throw new Error("Task id is required and must be unique");
    }
    const now = new Date().toISOString();
    const record = { ...clone(task), status: "pending", createdAt: now, updatedAt: now };
    this.#tasks.set(record.id, record);
    return clone(record);
  }

  get(id) {
    const task = this.#tasks.get(id);
    return task ? clone(task) : null;
  }

  list() {
    return [...this.#tasks.values()].map(clone);
  }

  transition(id, nextStatus, details = {}) {
    const current = this.#tasks.get(id);
    if (!current) throw new Error(`Unknown task: ${id}`);
    if (!TRANSITIONS[current.status]?.has(nextStatus)) {
      throw new Error(`Invalid task transition: ${current.status} -> ${nextStatus}`);
    }
    const {
      id: ignoredId,
      status: ignoredStatus,
      createdAt: ignoredCreatedAt,
      updatedAt: ignoredUpdatedAt,
      ...safeDetails
    } = details ?? {};
    const updated = {
      ...current,
      ...clone(safeDetails),
      id: current.id,
      createdAt: current.createdAt,
      status: nextStatus,
      updatedAt: new Date().toISOString()
    };
    this.#tasks.set(id, updated);
    return clone(updated);
  }
}