// Logging estructurado (JSON en stdout) para observabilidad en producción.
// NUNCA registra contenido clínico, credenciales ni PII (RNF-002 / P5).

const REDACTED = "[REDACTED]";

const SENSITIVE_KEY =
  /(password|passwd|secret|token|authorization|cookie|session|email|phone|telephone|document|documento|cedula|cedula|name|title|note|text|content|originaltext|clinical|diagnos|motivo|reason|address|birthdate)/i;

const EMAIL_OR_ID =
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|\b\d{6,}\b/g;

function sanitizeString(value: string): string {
  return value.replace(EMAIL_OR_ID, REDACTED).slice(0, 240);
}

export function sanitizeForLog(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (depth > 3) return REDACTED;
  if (typeof value === "string") return sanitizeString(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Error) {
    return { name: sanitizeString(value.name), message: sanitizeString(value.message) };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeForLog(item, depth + 1));
  }
  if (typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY.test(key)) continue;
      result[key] = sanitizeForLog(item, depth + 1);
    }
    return result;
  }
  return REDACTED;
}

type LogFields = Record<string, unknown>;

function emit(level: string, message: string, fields: LogFields = {}): void {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message: sanitizeString(message),
    ...(sanitizeForLog(fields) as LogFields),
  };
  const line = JSON.stringify(entry);
  if (level === "ERROR") console.error(line);
  else if (level === "WARN") console.warn(line);
  else console.log(line);
}

export function logInfo(message: string, fields?: LogFields): void {
  emit("INFO", message, fields);
}

export function logWarn(message: string, fields?: LogFields): void {
  emit("WARN", message, fields);
}

export function logError(message: string, fields?: LogFields): void {
  emit("ERROR", message, fields);
}
