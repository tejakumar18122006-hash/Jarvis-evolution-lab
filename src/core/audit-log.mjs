const SECRET_KEY = /(token|password|secret|api[_-]?key|authorization|credential|private[_-]?key)/i;
const SECRET_VALUE = /(Bearer\s+)[A-Za-z0-9._~+\/-]+=*/gi;

function redact(value, key = "") {
  if (SECRET_KEY.test(key)) return "[REDACTED]";
  if (typeof value === "string") return value.replace(SECRET_VALUE, "$1[REDACTED]");
  if (Array.isArray(value)) return value.map(item => redact(item));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redact(v, k)]));
  }
  return value;
}

export class AuditLog {
  #events = [];

  record(event) {
    const safeEvent = redact({
      timestamp: new Date().toISOString(),
      ...event
    });
    this.#events.push(safeEvent);
    return structuredClone(safeEvent);
  }

  list() {
    return this.#events.map(event => structuredClone(event));
  }
}