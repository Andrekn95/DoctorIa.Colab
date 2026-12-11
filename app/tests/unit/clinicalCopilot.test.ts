import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("wasp/server", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    prisma: {
      medicoPatientAccess: { findUnique: vi.fn() },
    },
  };
});

vi.mock("../../src/clinical/services/audit", () => ({
  createAuditEntry: vi.fn().mockResolvedValue({ id: "audit-1" }),
}));

vi.mock("../../src/clinical/services/aiService", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    isCopilotAIEnabled: vi.fn().mockReturnValue(false),
    runCopilotTurn: vi.fn(),
  };
});

import { HttpError, prisma } from "wasp/server";
import { askClinicalCopilot } from "../../src/clinical/copilot";
import {
  isCopilotAIEnabled,
  runCopilotTurn,
} from "../../src/clinical/services/aiService";
import { createAuditEntry } from "../../src/clinical/services/audit";

const medico = {
  id: "med-1",
  isMedico: true,
  isAdmin: false,
  isSecretaria: false,
  isPaciente: false,
  isActive: true,
};

const pacienteUser = {
  id: "user-pat-1",
  isMedico: false,
  isAdmin: false,
  isSecretaria: false,
  isPaciente: true,
  isActive: true,
};

const secretariaUser = {
  id: "sec-1",
  isMedico: false,
  isAdmin: false,
  isSecretaria: true,
  isPaciente: false,
  isActive: true,
};

const patientMaria1 = {
  id: "pat-1",
  syntheticId: "PAC-001",
  firstName: "María",
  lastName: "González",
  birthDate: new Date("1985-05-10"),
  sex: "F",
  bloodType: "O+",
  medicalHistory: "Hipertensión controlada",
  allergies: "Penicilina",
};

const patientMaria2 = {
  id: "pat-2",
  syntheticId: "PAC-002",
  firstName: "María",
  lastName: "Torres",
  birthDate: new Date("1975-03-20"),
  sex: "F",
  bloodType: "A+",
  medicalHistory: "Hipotiroidismo",
  allergies: null,
};

function makeEntities() {
  return {
    SyntheticPatient: {
      findMany: vi.fn().mockResolvedValue([patientMaria1]),
      findUnique: vi.fn().mockResolvedValue(patientMaria1),
    },
    ClinicalNote: {
      findMany: vi.fn().mockResolvedValue([
        {
          id: "note-conf-1",
          createdAt: new Date("2026-11-20T10:00:00Z"),
          noteType: "ORIGINAL",
          motivoConsulta: "Control anual",
          notaClinica: "Evolución favorable",
          examenFisico: "Normotensa",
          valoracionClinica: "Hipertensión compensada",
          planIndicaciones: "Continuar losartán",
          cie11Code: "BA00",
          cie11Description: "Hipertensión esencial",
        },
      ]),
      findFirst: vi.fn().mockResolvedValue({ id: "note-conf-1" }),
      create: vi.fn(),
      update: vi.fn(),
    },
    VitalSign: {
      findMany: vi.fn().mockResolvedValue([
        {
          id: "vs-1",
          createdAt: new Date("2026-11-20T10:00:00Z"),
          systolicBP: 120,
          diastolicBP: 80,
          heartRate: 72,
          temperature: 36.6,
          respiratoryRate: 16,
          oxygenSaturation: 98,
          weight: 64,
          height: 162,
        },
      ]),
    },
    PreClinicalRecord: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    Prescription: {
      findMany: vi.fn().mockResolvedValue([
        {
          id: "rx-1",
          medicationName: "Losartán",
          dose: "50 mg",
          frequency: "Cada 24 horas",
          route: "Oral",
          duration: "Continuo",
          instructions: "En la mañana",
        },
      ]),
    },
    Cita: {
      findFirst: vi.fn().mockResolvedValue({ id: "cita-1", patientId: "pat-1" }),
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn(),
      update: vi.fn(),
    },
  };
}

function makeCtx(user: unknown, entities = makeEntities()) {
  return { user, entities } as any;
}

beforeEach(() => {
  vi.clearAllMocks();
  (prisma.medicoPatientAccess.findUnique as any).mockResolvedValue({ id: "acc-1" });
  (isCopilotAIEnabled as any).mockReturnValue(false);
});

describe("askClinicalCopilot (Etapa 1)", () => {
  it("rechaza usuarios que no son médicos (paciente / secretaría → 403)", async () => {
    const entities = makeEntities();
    await expect(
      askClinicalCopilot({ message: "Hola" }, makeCtx(pacienteUser, entities)),
    ).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      askClinicalCopilot({ message: "Hola" }, makeCtx(secretariaUser, entities)),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("valida esquema Zod (mensaje vacío o historial excedido → 400)", async () => {
    const entities = makeEntities();
    await expect(
      askClinicalCopilot({ message: "   " }, makeCtx(medico, entities)),
    ).rejects.toBeInstanceOf(HttpError);

    const tooManyTurns = Array.from({ length: 11 }, () => ({
      role: "user" as const,
      content: "turno",
    }));
    await expect(
      askClinicalCopilot(
        { message: "Hola", history: tooManyTurns },
        makeCtx(medico, entities),
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("devuelve 404 si activePatientId no está asignado al médico", async () => {
    (prisma.medicoPatientAccess.findUnique as any).mockResolvedValue(null);
    const entities = makeEntities();

    await expect(
      askClinicalCopilot(
        { message: "¿Qué alergias tiene?", activePatientId: "pat-ajeno" },
        makeCtx(medico, entities),
      ),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it("devuelve 404 si activeCitaId no pertenece al médico", async () => {
    const entities = makeEntities();
    entities.Cita.findFirst.mockResolvedValue(null);

    await expect(
      askClinicalCopilot(
        { message: "Resumen", activeCitaId: "cita-otra" },
        makeCtx(medico, entities),
      ),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it("desambigua pacientes homónimos en vez de adivinar", async () => {
    const entities = makeEntities();
    entities.SyntheticPatient.findMany.mockResolvedValue([
      patientMaria1,
      patientMaria2,
    ]);
    entities.SyntheticPatient.findUnique.mockImplementation(
      ({ where }: { where: { id: string } }) =>
        where.id === "pat-1" ? patientMaria1 : patientMaria2,
    );

    const res = await askClinicalCopilot(
      { message: "dame el resumen de María" },
      makeCtx(medico, entities),
    );

    expect(res.resolvedPatient).toBeNull();
    expect(res.ambiguousPatients).toHaveLength(2);
    expect(res.ambiguousPatients.map((p) => p.syntheticId)).toEqual([
      "PAC-001",
      "PAC-002",
    ]);
    expect(res.source).toBe("RULES_REAL_DATA");
    expect(res.requiresValidation).toBe(true);
  });

  it("consulta datos reales (recetas, alergias y signos vitales) sin inventar valores mock", async () => {
    const entities = makeEntities();

    const medsRes = await askClinicalCopilot(
      { message: "¿Qué medicamentos toma?", activePatientId: "pat-1" },
      makeCtx(medico, entities),
    );
    expect(medsRes.reply).toContain("Losartán 50 mg Cada 24 horas");
    expect(medsRes.resolvedPatient?.syntheticId).toBe("PAC-001");
    expect(medsRes.toolsUsed).toContain("get_patient_clinical_snapshot");

    const vitalsRes = await askClinicalCopilot(
      { message: "¿Cuáles son sus signos vitales?", activePatientId: "pat-1" },
      makeCtx(medico, entities),
    );
    expect(vitalsRes.reply).toContain("120/80 mmHg");
    expect(vitalsRes.reply).toContain("98%");

    const allergyRes = await askClinicalCopilot(
      { message: "¿Tiene alergias?", activePatientId: "pat-1" },
      makeCtx(medico, entities),
    );
    expect(allergyRes.reply).toContain("Penicilina");
  });

  it("propone borrador de nota SIN escribir en ClinicalNote ni alterar originalText", async () => {
    const entities = makeEntities();

    const res = await askClinicalCopilot(
      {
        message: "anota que refiere cefalea frontal desde hace 48 horas",
        activePatientId: "pat-1",
        activeCitaId: "cita-1",
      },
      makeCtx(medico, entities),
    );

    expect(entities.ClinicalNote.create).not.toHaveBeenCalled();
    expect(entities.ClinicalNote.update).not.toHaveBeenCalled();
    expect(entities.Cita.create).not.toHaveBeenCalled();
    expect(res.proposals).toHaveLength(1);
    expect(res.proposals[0]).toMatchObject({
      kind: "NOTE_DRAFT",
      patientId: "pat-1",
      syntheticId: "PAC-001",
      citaId: "cita-1",
      originalTextDraft: "anota que refiere cefalea frontal desde hace 48 horas",
    });
  });

  it("en modo LLM ejecuta herramientas en servidor, no envía nombres propios al proveedor y valida propuestas", async () => {
    (isCopilotAIEnabled as any).mockReturnValue(true);
    const entities = makeEntities();

    (runCopilotTurn as any)
      .mockResolvedValueOnce({
        type: "CALL_TOOL",
        tool: "list_medico_schedule",
        args: { range: "today" },
      })
      .mockResolvedValueOnce({
        type: "FINAL",
        reply: "Paciente PAC-001 estable con PA 120/80 mmHg y tratamiento con Losartán 50 mg.",
        resolvedPatientId: "pat-1",
        proposals: [
          {
            kind: "ADDENDUM_DRAFT",
            patientId: "pat-1",
            parentNoteId: "note-conf-1",
            addendumReason: "Ajuste referido por paciente",
            sections: { planIndicaciones: "Control en 15 días" },
          },
          {
            // Nota inválida / no confirmada debe filtrarse
            kind: "ADDENDUM_DRAFT",
            patientId: "pat-1",
            parentNoteId: "note-inexistente",
            addendumReason: "Inválida",
          },
        ],
        suggestedFollowUps: ["Ver últimas recetas"],
      });

    entities.ClinicalNote.findFirst.mockImplementation(
      ({ where }: { where: { id: string } }) =>
        where.id === "note-conf-1" ? { id: "note-conf-1" } : null,
    );

    const res = await askClinicalCopilot(
      {
        message: "Prepara una adenda para el control en 15 días",
        activePatientId: "pat-1",
      },
      makeCtx(medico, entities),
    );

    expect(res.source).toBe("AI_REAL_DATA");
    expect(res.toolsUsed).toContain("list_medico_schedule");
    expect(res.proposals).toHaveLength(1);
    expect(res.proposals[0].kind).toBe("ADDENDUM_DRAFT");

    // Verificar que al LLM no se envió nombre/apellido ni PII directa en el snapshot
    const sentToLlm = JSON.stringify((runCopilotTurn as any).mock.calls);
    expect(sentToLlm).toContain("PAC-001");
    expect(sentToLlm).not.toContain("González");

    // Auditoría sin contenido clínico ni texto del mensaje
    expect(createAuditEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "med-1",
        action: "COPILOT_QUERY",
        patientId: "pat-1",
        metadata: expect.not.objectContaining({
          message: expect.anything(),
        }),
      }),
    );
  });

  it("bloquea cifras clínicas inventadas por el LLM que no constan en las herramientas", async () => {
    (isCopilotAIEnabled as any).mockReturnValue(true);
    const entities = makeEntities();

    (runCopilotTurn as any).mockResolvedValueOnce({
      type: "FINAL",
      reply: "Su presión arterial registrada es 195/115 mmHg y toma Metformina 850 mg.",
      resolvedPatientId: "pat-1",
      proposals: [],
      suggestedFollowUps: [],
    });

    const res = await askClinicalCopilot(
      {
        message: "Dame un resumen rápido",
        activePatientId: "pat-1",
      },
      makeCtx(medico, entities),
    );

    expect(res.reply).not.toContain("195/115");
    expect(res.reply).toContain("no verificados");
  });
});
