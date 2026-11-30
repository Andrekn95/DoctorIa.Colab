import { beforeEach, describe, expect, it } from "vitest";
import {
  VERIFICATION_MAX_ATTEMPTS,
  VERIFICATION_WINDOW_MS,
  assertVerificationAttemptAllowed,
  clearVerificationAttempts,
  getVerificationAttempts,
  registerVerificationFailure,
  resetVerificationThrottle,
} from "../../src/clinical/services/verificationThrottle";

describe("verificationThrottle (AUD-02)", () => {
  beforeEach(() => {
    resetVerificationThrottle();
  });

  it("normaliza la clave ignorando mayúsculas y espacios", () => {
    registerVerificationFailure("  Medico1@DoctorIA.com ");
    expect(getVerificationAttempts("medico1@doctoria.com")).toBe(1);
  });

  it("bloquea con 429 al superar el máximo de intentos", () => {
    const now = 1_000_000;
    for (let i = 0; i < VERIFICATION_MAX_ATTEMPTS; i += 1) {
      registerVerificationFailure("paciente@doctoria.com", now + i);
    }

    expect(() =>
      assertVerificationAttemptAllowed("paciente@doctoria.com", now),
    ).toThrowError(/Demasiados intentos/);

    try {
      assertVerificationAttemptAllowed("paciente@doctoria.com", now);
    } catch (err: any) {
      expect(err.statusCode).toBe(429);
    }
  });

  it("permite intentos nuevos cuando la ventana expira", () => {
    const now = 1_000_000;
    for (let i = 0; i < VERIFICATION_MAX_ATTEMPTS; i += 1) {
      registerVerificationFailure("paciente@doctoria.com", now + i);
    }

    const afterWindow =
      now + VERIFICATION_WINDOW_MS + VERIFICATION_MAX_ATTEMPTS + 1;
    expect(getVerificationAttempts("paciente@doctoria.com", afterWindow)).toBe(0);
    expect(() =>
      assertVerificationAttemptAllowed("paciente@doctoria.com", afterWindow),
    ).not.toThrow();
  });

  it("libera la clave cuando la verificación es exitosa", () => {
    registerVerificationFailure("paciente@doctoria.com");
    registerVerificationFailure("paciente@doctoria.com");
    clearVerificationAttempts("paciente@doctoria.com");
    expect(getVerificationAttempts("paciente@doctoria.com")).toBe(0);
  });

  it("mantiene claves independientes por correo", () => {
    registerVerificationFailure("a@doctoria.com");
    expect(getVerificationAttempts("b@doctoria.com")).toBe(0);
  });
});
