const SECRET_KEY = /(token|password|secret|api[_-]?key|authorization|credential|private[_-]?key)/i;
const SECRET_VALUE = [
  /(Bearer\\s+)[A-Za-z0-9._~+\\/-]+=*/gi,
  /\\b(gsk_[A-Za-z0-9]{16,})\\b/g,
  /\\b(gh[pousr]_[A-Za-z0-9]{20,})\\b/g,
  /\\b(github_pat_[A-Za-z0-9_]{20,})\\b/g,
  /\\b(xox[baprs]-[A-Za-z0-9-]{10,})\\b/g,
  /\\b(sk-[A-Za-z0-9_-]{20,})\\b/g
];

function redact(value, key = "") {
  if (SECRET_KEY.test(key)) return "[REDACTED]";
  if (typeof value === "string") {
    return SECRET_VALUE.reduce((text, pattern) => text.replace(pattern, "$1[REDACTED]"), value);
  }
  if (Array.isArray(value)) return value.map(item => redact(item));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redact(v, k)]));
  }
  return value;
}

export class AuditLog {
  #events = [];

  record(event = {}) {
    const safeEvent = redact({
      ...event,
      timestamp: new Date().toISOString()
    });
    this.#events.push(safeEvent);
    return structuredClone(safeEvent);
  }

  list() {
    return this.#events.map(event => structuredClone(event));
  }
}