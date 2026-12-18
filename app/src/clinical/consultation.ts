// Consulta guiada por voz (CONS-01) — contexto de la sesión de atención.
//
// Query de solo lectura para la pantalla minimalista `/clinical/consulta/:citaId`.
// Devuelve la cita en curso del médico autenticado y los datos del paciente que
// la pantalla necesita (cabecera, alergias, medicamentos y certificado).
//
// RBAC: solo el médico DUEÑO de la cita (cita.medicoId === user.id). Cualquier
// otro caso responde 404 unificado para no revelar la existencia de la cita.

import { HttpError, prisma } from "wasp/server";
import type {
  AnalyzeConsultationTranscript,
  GetActiveConsultation,
  GetConsultationSession,
  GetPatientPrescriptions,
  SaveConsultationRecord,
} from "wasp/server/operations";
import * as z from "zod";
import { ensureArgsSchemaOrThrowHttpError } from "../server/validation";
import { mapAIServiceError } from "./actions";
import { runWithAiSlot } from "./services/aiQueue";
import { extractConsultationFromTranscript } from "./services/aiService";
import { createAuditEntry } from "./services/audit";
import {
  MAX_TRANSCRIPT_CHARS,
  type ConsultationExtraction,
} from "./services/consultationExtraction";
import { ensureMedico } from "./services/guards";
import { REQUIRED_SECTIONS, SECTION_LABELS } from "./services/noteValidation";
import { assertMedicoPatientAccess } from "./services/patientAccess";
import { toAlertList } from "./services/fidelityAlerts";

const getConsultationSessionInputSchema = z.object({
  citaId: z.string().min(1),
});

type GetConsultationSessionInput = z.infer<typeof getConsultationSessionInputSchema>;

export type ConsultationSession = {
  cita: {
    id: string;
    status: string;
    scheduledAt: Date;
    durationMinutes: number;
    reason: string | null;
  };
  patient: {
    id: string;
    syntheticId: string;
    firstName: string;
    lastName: string;
    birthDate: Date;
    sex: string;
    documento: string | null;
    bloodType: string | null;
    allergies: string | null;
    medicalHistory: string | null;
    insurance: string | null;
  };
  medico: {
    fullName: string | null;
    specialty: string | null;
  };
  latestVitals: {
    createdAt: Date;
    systolicBP: number;
    diastolicBP: number;
    heartRate: number;
    temperature: number;
    respiratoryRate: number;
    oxygenSaturation: number;
    weight: number;
    height: number;
  } | null;
  // Notas ya guardadas en esta cita: la cita no se finaliza sin historia clínica.
  savedNoteCount: number;
};

// ---------------------------------------------------------------------------
// getActiveConsultation: cita EN CURSO del médico autenticado (o null), para el
// botón "Volver a la consulta" cuando el médico sale de la pantalla de consulta.
// ---------------------------------------------------------------------------

export type ActiveConsultation = {
  citaId: string;
  patientName: string;
  startedAt: Date;
} | null;

export const getActiveConsultation: GetActiveConsultation<
  void,
  ActiveConsultation
> = async (_args, context) => {
  const user = ensureMedico(context.user);

  const cita = await context.entities.Cita.findFirst({
    where: { medicoId: user.id, status: "IN_PROGRESS" },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      updatedAt: true,
      patient: { select: { firstName: true, lastName: true } },
    },
  });

  if (!cita) return null;
  return {
    citaId: cita.id,
    patientName: `${cita.patient.firstName} ${cita.patient.lastName}`,
    startedAt: cita.updatedAt,
  };
};

export const getConsultationSession: GetConsultationSession<
  GetConsultationSessionInput,
  ConsultationSession
> = async (rawArgs, context) => {
  const user = ensureMedico(context.user);
  const { citaId } = ensureArgsSchemaOrThrowHttpError(
    getConsultationSessionInputSchema,
    rawArgs,
  );

  const cita = await context.entities.Cita.findUnique({
    where: { id: citaId },
    select: {
      id: true,
      status: true,
      scheduledAt: true,
      durationMinutes: true,
      reason: true,
      medicoId: true,
      medico: { select: { fullName: true, specialty: true } },
      patient: {
        select: {
          id: true,
          syntheticId: true,
          firstName: true,
          lastName: true,
          birthDate: true,
          sex: true,
          documento: true,
          bloodType: true,
          allergies: true,
          medicalHistory: true,
          insurance: true,
        },
      },
    },
  });

  if (!cita || cita.medicoId !== user.id) {
    throw new HttpError(404, "Recurso no encontrado");
  }

  // Nota: savedNoteCount requiere columna citaId. Si no existe, usar 0.
  // Esto puede ocurrir si la DB no tiene la migración aplicada.
  let savedNoteCount = 0;
  try {
    savedNoteCount = await context.entities.ClinicalNote.count({
      where: { citaId: cita.id },
    });
  } catch (e: any) {
    // Si falla por columna que no existe, usar valor por defecto
    if (e.code === 'P2029' || (e.message && e.message.includes('does not exist'))) {
      savedNoteCount = 0;
    } else {
      throw e;
    }
  }

  const latestVitals = await context.entities.VitalSign.findFirst({
    where: { patientId: cita.patient.id },
    orderBy: { createdAt: "desc" },
    select: {
      createdAt: true,
      systolicBP: true,
      diastolicBP: true,
      heartRate: true,
      temperature: true,
      respiratoryRate: true,
      oxygenSaturation: true,
      weight: true,
      height: true,
    },
  });

  return {
    cita: {
      id: cita.id,
      status: cita.status,
      scheduledAt: cita.scheduledAt,
      durationMinutes: cita.durationMinutes,
      reason: cita.reason,
    },
    patient: cita.patient,
    medico: cita.medico,
    latestVitals,
    savedNoteCount,
  };
};

// ---------------------------------------------------------------------------
// Armado de la historia clínica a partir de la conversación (CONS-01).
//
// 1. analyzeConsultationTranscript: la IA PROPONE secciones y medicamentos.
//    No guarda nada.
// 2. saveConsultationRecord: el médico revisa, edita y confirma; recién
//    entonces se crean la nota (REVIEWED, la confirmación final con CIE-11
//    sigue en la pantalla de la nota) y los medicamentos.
// Solo el médico dueño de la cita EN CURSO; 404 unificado en cualquier otro caso.
// ---------------------------------------------------------------------------

async function loadOwnInProgressCita(citaId: string, medicoId: string) {
  const cita = await prisma.cita.findUnique({
    where: { id: citaId },
    select: { id: true, medicoId: true, patientId: true, status: true },
  });
  if (!cita || cita.medicoId !== medicoId) {
    throw new HttpError(404, "Recurso no encontrado");
  }
  await assertMedicoPatientAccess(medicoId, cita.patientId);
  if (cita.status !== "IN_PROGRESS") {
    throw new HttpError(409, "La cita no está en curso");
  }
  return cita;
}

const transcriptSchema = z
  .string()
  .trim()
  .min(1, "La conversación está vacía")
  .max(MAX_TRANSCRIPT_CHARS, "La conversación es demasiado larga para procesarla de una vez");

const analyzeConsultationInputSchema = z.object({
  citaId: z.string().min(1),
  transcript: transcriptSchema,
});

type AnalyzeConsultationInput = z.infer<typeof analyzeConsultationInputSchema>;

export const analyzeConsultationTranscript: AnalyzeConsultationTranscript<
  AnalyzeConsultationInput,
  ConsultationExtraction
> = async (rawArgs, context) => {
  const user = ensureMedico(context.user);
  const { citaId, transcript } = ensureArgsSchemaOrThrowHttpError(
    analyzeConsultationInputSchema,
    rawArgs,
  );
  const cita = await loadOwnInProgressCita(citaId, user.id);

  const extraction = await runWithAiSlot(`consulta:${cita.id}`, async () => {
    try {
      return await extractConsultationFromTranscript(transcript);
    } catch (err) {
      mapAIServiceError(err);
    }
  });

  await createAuditEntry({
    userId: user.id,
    action: "ANALYZE_CONSULTATION",
    resourceType: "CITA",
    resourceId: cita.id,
    patientId: cita.patientId,
    citaId: cita.id,
    metadata: {
      source: "AI",
      medicationsProposed: String(extraction.medications.length),
    },
  });

  return extraction;
};

const optionalText = z
  .string()
  .trim()
  .max(10_000)
  .nullish()
  .transform((v) => (v ? v : null));

const shortText = z
  .string()
  .trim()
  .max(500)
  .nullish()
  .transform((v) => (v ? v : null));

const saveConsultationInputSchema = z.object({
  citaId: z.string().min(1),
  // Vacía si el médico completó la nota a mano sin grabar la conversación.
  transcript: z.string().trim().max(MAX_TRANSCRIPT_CHARS),
  aiAssisted: z.boolean(),
  alertasFidelidad: z.array(z.string()).optional().transform(toAlertList),
  sections: z.object({
    motivoConsulta: optionalText,
    notaClinica: optionalText,
    examenFisico: optionalText,
    valoracionClinica: optionalText,
    planIndicaciones: optionalText,
  }),
  medications: z
    .array(
      z.object({
        medicationName: z.string().trim().min(1, "Falta el nombre de un medicamento").max(200),
        dose: shortText,
        frequency: shortText,
        route: shortText,
        duration: shortText,
        instructions: shortText,
      }),
    )
    .max(50),
});

type SaveConsultationInput = z.input<typeof saveConsultationInputSchema>;

export type SaveConsultationResult = {
  noteId: string;
  prescriptionCount: number;
};

export const saveConsultationRecord: SaveConsultationRecord<
  SaveConsultationInput,
  SaveConsultationResult
> = async (rawArgs, context) => {
  const user = ensureMedico(context.user);
  const args = ensureArgsSchemaOrThrowHttpError(saveConsultationInputSchema, rawArgs);
  const cita = await loadOwnInProgressCita(args.citaId, user.id);

  const hasSection = Object.values(args.sections).some(Boolean);
  if (!hasSection && args.medications.length === 0) {
    throw new HttpError(400, "No hay nada que guardar: completa al menos una sección o un medicamento");
  }

  // RNF-004: el texto original es la conversación; sin ella, lo que el médico
  // escribió en cada sección.
  const originalText =
    args.transcript ||
    REQUIRED_SECTIONS.filter((k) => args.sections[k])
      .map((k) => `${SECTION_LABELS[k]}: ${args.sections[k]}`)
      .join("\n") ||
    args.medications.map((m) => m.medicationName).join(", ");

  const note = await prisma.$transaction(async (tx) => {
    const created = await tx.clinicalNote.create({
      data: {
        patientId: cita.patientId,
        authorId: user.id,
        citaId: cita.id,
        originalText,
        ...args.sections,
        aiAssisted: args.aiAssisted,
        alertasFidelidad: args.alertasFidelidad,
        status: "REVIEWED",
        noteType: "ORIGINAL",
      },
      select: { id: true },
    });
    if (args.medications.length > 0) {
      await tx.prescription.createMany({
        data: args.medications.map((m) => ({
          ...m,
          patientId: cita.patientId,
          prescribedById: user.id,
          citaId: cita.id,
          clinicalNoteId: created.id,
          aiAssisted: args.aiAssisted,
        })),
      });
    }
    return created;
  });

  await createAuditEntry({
    userId: user.id,
    action: "SAVE_CONSULTATION",
    resourceType: "NOTE",
    resourceId: note.id,
    patientId: cita.patientId,
    clinicalNoteId: note.id,
    citaId: cita.id,
    metadata: {
      source: args.aiAssisted ? "AI" : "MANUAL",
      status: "REVIEWED",
      prescriptions: String(args.medications.length),
    },
  });

  return { noteId: note.id, prescriptionCount: args.medications.length };
};

// ---------------------------------------------------------------------------
// getPatientPrescriptions: medicamentos registrados del paciente (más reciente
// primero). Médico con acceso al paciente.
// ---------------------------------------------------------------------------

const getPatientPrescriptionsInputSchema = z.object({
  patientId: z.string().min(1),
});

type GetPatientPrescriptionsInput = z.infer<typeof getPatientPrescriptionsInputSchema>;

export type PatientPrescription = {
  id: string;
  createdAt: Date;
  medicationName: string;
  dose: string | null;
  frequency: string | null;
  route: string | null;
  duration: string | null;
  instructions: string | null;
  aiAssisted: boolean;
  clinicalNoteId: string | null;
  prescribedBy: { fullName: string | null };
};

export const getPatientPrescriptions: GetPatientPrescriptions<
  GetPatientPrescriptionsInput,
  PatientPrescription[]
> = async (rawArgs, context) => {
  const user = ensureMedico(context.user);
  const { patientId } = ensureArgsSchemaOrThrowHttpError(
    getPatientPrescriptionsInputSchema,
    rawArgs,
  );
  await assertMedicoPatientAccess(user.id, patientId);

  return context.entities.Prescription.findMany({
    where: { patientId, isActive: true },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      createdAt: true,
      medicationName: true,
      dose: true,
      frequency: true,
      route: true,
      duration: true,
      instructions: true,
      aiAssisted: true,
      clinicalNoteId: true,
      prescribedBy: { select: { fullName: true } },
    },
  });
};
