import { describe, expect, it } from "vitest";
import { getRoleHomePath } from "../../src/client/roleHome";

describe("getRoleHomePath", () => {
  it("sin sesión → /login", () => {
    expect(getRoleHomePath(null)).toBe("/login");
  });

  it("médico → pacientes", () => {
    expect(getRoleHomePath("medico")).toBe("/clinical/patients");
  });

  it("admin → pacientes (nunca voice: RoleGuard lo rebotaría)", () => {
    expect(getRoleHomePath("admin")).toBe("/clinical/patients");
  });

  it("secretaria → pacientes", () => {
    expect(getRoleHomePath("secretaria")).toBe("/clinical/patients");
  });

  it("paciente → portal del paciente", () => {
    expect(getRoleHomePath("paciente")).toBe("/patient/dashboard");
  });

  it("autenticado sin rol clínico activo (Decisión 4) → /pending-activation", () => {
    expect(getRoleHomePath(null, true)).toBe("/pending-activation");
  });

  it("explícitamente no autenticado → /login", () => {
    expect(getRoleHomePath(null, false)).toBe("/login");
  });
});
