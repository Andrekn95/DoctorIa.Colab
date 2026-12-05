// Alertas de fidelidad: avisos de la IA sobre ambigüedades o datos incompletos
// del texto original. Se guardan como Json (string[]) y solo orientan la
// revisión del médico; no son contenido clínico.

const MAX_ALERTS = 20;
const MAX_ALERT_CHARS = 300;

export function toAlertList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim().slice(0, MAX_ALERT_CHARS))
    .filter(Boolean)
    .slice(0, MAX_ALERTS);
}
