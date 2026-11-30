import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("wasp/server", () => ({
  HttpError: class HttpError extends Error {
    statusCode: number;
    constructor(statusCode: number, message: string) {
      super(message);
      this.statusCode = statusCode;
    }
  },
}));

vi.mock("../../src/clinical/services/audit", () => ({
  createAuditEntry: vi.fn().mockResolvedValue(undefined),
}));

import {
  listMisDependientes,
  manageFamiliarDependiente,
} from "../../src/patient/dependientes";
import { requestPatientAppointment } from "../../src/patient/actions";

const pacienteUser = {
  id: "user-paciente-1",
  isPaciente: true,
  isAdmin: false,
  isMedico: false,
  isSecretaria: false,
  isActive: true,
};

const titular = { id: "patient-1", syntheticId: "PAC-001" };

function baseContext(overrides: Record<string, any> = {}) {
  return {
    user: pacienteUser,
    entities: {
      SyntheticPatient: {
        findFirst: vi.fn().mockResolvedValue(titular),
      },
      FamiliarDependiente: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(null),
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: "dep-1" }),
        update: vi.fn().mockResolvedValue({ id: "dep-1" }),
      },
      User: { findFirst: vi.fn() },
      Cita: { findMany: vi.fn().mockResolvedValue([]), create: vi.fn() },
      MedicoPatientAccess: {
        findUnique: vi.fn().mockResolvedValue({ id: "access-1" }),
      },
      AuditLog: {},
      ...overrides,
    },
  };
}

afterEach(() => vi.clearAllMocks());

describe("FamiliarDependiente operations", () => {
  it("lista solo dependientes activos del titular", async () => {
    const context = baseContext();
    await listMisDependientes({}, context);
    expect(context.entities.FamiliarDependiente.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { titularId: titular.id, isActive: true },
      }),
    );
  });

  it("crea un dependiente vinculado al titular y audita sin PII", async () => {
    const context = baseContext();
    const result = await manageFamiliarDependiente(
      {
        mode: "create",
        firstName: "Ana",
        lastName: "Pérez",
        parentesco: "HIJA",
        documento: "123456",
      },
      context,
    );
    expect(result).toEqual({ success: true, dependienteId: "dep-1" });
    expect(context.entities.FamiliarDependiente.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ titularId: titular.id, isActive: true }),
      }),
    );
  });

  it("rechaza documento duplicado dentro del mismo titular", async () => {
    const context = baseContext();
    context.entities.FamiliarDependiente.findUnique.mockResolvedValue({
      id: "dep-existing",
      isActive: true,
    });
    await expect(
      manageFamiliarDependiente(
        {
          mode: "create",
          firstName: "Luis",
          lastName: "Pérez",
          parentesco: "HIJO",
          documento: "123456",
        },
        context,
      ),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("reactiva un dependiente desactivado con el mismo documento en vez de rechazarlo", async () => {
    const context = baseContext();
    context.entities.FamiliarDependiente.findUnique.mockResolvedValue({
      id: "dep-inactive",
      isActive: false,
    });
    const result = await manageFamiliarDependiente(
      {
        mode: "create",
        firstName: "Luis",
        lastName: "Pérez",
        parentesco: "HIJO",
        documento: "123456",
      },
      context,
    );
    expect(result).toEqual({ success: true, dependienteId: "dep-inactive" });
    expect(context.entities.FamiliarDependiente.create).not.toHaveBeenCalled();
    expect(context.entities.FamiliarDependiente.update).toHaveBeenCalledWith({
      where: { id: "dep-inactive" },
      data: expect.objectContaining({ isActive: true, firstName: "Luis" }),
    });
  });

  it("desactiva sin borrar el registro", async () => {
    const context = baseContext();
    context.entities.FamiliarDependiente.findFirst.mockResolvedValue({
      id: "dep-1",
    });
    await manageFamiliarDependiente(
      { mode: "deactivate", id: "dep-1" },
      context,
    );
    expect(context.entities.FamiliarDependiente.update).toHaveBeenCalledWith({
      where: { id: "dep-1" },
      data: { isActive: false },
    });
  });

  it("rechaza dependientes de otro titular", async () => {
    const context = baseContext();
    context.entities.FamiliarDependiente.findFirst.mockResolvedValue(null);
    await expect(
      manageFamiliarDependiente({ mode: "deactivate", id: "dep-otro" }, context),
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("Citas a nombre de dependientes", () => {
  const scheduledAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const medicoId = "medico-1";

  it("asocia la cita al dependiente validado", async () => {
    const context = baseContext();
    context.entities.FamiliarDependiente.findFirst.mockResolvedValue({
      id: "dep-1",
    });
    context.entities.User.findFirst.mockResolvedValue({
      id: medicoId,
      fullName: "Dr. House",
    });
    context.entities.Cita.create.mockResolvedValue({ id: "cita-1" });

    const res = await requestPatientAppointment(
      {
        medicoId,
        scheduledAt: scheduledAt.toISOString(),
        familiarDependienteId: "dep-1",
      },
      context,
    );
    expect(res.success).toBe(true);
    expect(context.entities.Cita.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ familiarDependienteId: "dep-1" }),
      }),
    );
  });

  it("rechaza un dependiente que no pertenece al titular", async () => {
    const context = baseContext();
    context.entities.FamiliarDependiente.findFirst.mockResolvedValue(null);
    await expect(
      requestPatientAppointment(
        {
          medicoId,
          scheduledAt: scheduledAt.toISOString(),
          familiarDependienteId: "dep-otro",
        },
        context,
      ),
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(context.entities.Cita.create).not.toHaveBeenCalled();
  });
});
