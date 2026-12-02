// Consulta guiada por voz (CONS-01) — contexto de la sesión de atención.
//
// Query de solo lectura para la pantalla minimalista `/clinical/consulta/:citaId`.
// Devuelve la cita en curso del médico autenticado y los datos del paciente que
// la pantalla necesita (cabecera, alergias, medicamentos y certificado).
//
// RBAC: solo el médico DUEÑO de la cita (cita.medicoId === user.id). Cualquier
// otro caso responde 404 unificado para no revelar la existencia de la cita.

import { HttpError } from "wasp/server";
import type {
  GetActiveConsultation,
  GetConsultationSession,
} from "wasp/server/operations";
import * as z from "zod";
import { ensureArgsSchemaOrThrowHttpError } from "../server/validation";
import { ensureMedico } from "./services/guards";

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
  };
};
