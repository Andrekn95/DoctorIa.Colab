// Control de intentos para la verificación manual de correo (hallazgo AUD-02).
// El flujo sin sesión exige la contraseña de la cuenta, por lo que este límite
// evita fuerza bruta sobre esa credencial.
// Estado en memoria por proceso (mismo criterio que publicDirectoryRateLimiter).

import { HttpError } from "wasp/server";

export const VERIFICATION_WINDOW_MS = 15 * 60_000; // 15 minutos
export const VERIFICATION_MAX_ATTEMPTS = 5;
export const VERIFICATION_MAX_ENTRIES = 5_000;

const attempts = new Map<string, number[]>();

function normalizeKey(key: string): string {
  return key.trim().toLowerCase();
}

function validTimestamps(timestamps: number[], now: number): number[] {
  return timestamps.filter((ts) => now - ts < VERIFICATION_WINDOW_MS);
}

export function getVerificationAttempts(
  key: string,
  now: number = Date.now(),
): number {
  const normalized = normalizeKey(key);
  const entry = attempts.get(normalized);
  if (!entry) return 0;

  const valid = validTimestamps(entry, now);
  if (valid.length === 0) {
    attempts.delete(normalized);
    return 0;
  }
  attempts.set(normalized, valid);
  return valid.length;
}

// Lanza 429 cuando la clave agotó sus intentos dentro de la ventana.
export function assertVerificationAttemptAllowed(
  key: string,
  now: number = Date.now(),
): void {
  if (getVerificationAttempts(key, now) >= VERIFICATION_MAX_ATTEMPTS) {
    throw new HttpError(
      429,
      "Demasiados intentos de verificación. Intenta nuevamente en unos minutos.",
    );
  }
}

export function registerVerificationFailure(
  key: string,
  now: number = Date.now(),
): void {
  const normalized = normalizeKey(key);
  const entry = validTimestamps(attempts.get(normalized) ?? [], now);
  entry.push(now);

  if (attempts.size >= VERIFICATION_MAX_ENTRIES && !attempts.has(normalized)) {
    const oldest = attempts.keys().next().value;
    if (oldest !== undefined) attempts.delete(oldest);
  }

  // Reinsertar para mantener el orden de expulsión tipo LRU.
  attempts.delete(normalized);
  attempts.set(normalized, entry);
}

export function clearVerificationAttempts(key: string): void {
  attempts.delete(normalizeKey(key));
}

export function resetVerificationThrottle(): void {
  attempts.clear();
}
