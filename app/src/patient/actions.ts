import { HttpError } from "wasp/server";
import { z } from "zod";
import { ensurePaciente } from "../clinical/services/guards";
import { createAuditEntry } from "../clinical/services/audit";
import { ensureArgsSchemaOrThrowHttpError } from "../server/validation";
import { validateNoOverlap } from "../clinical/services/appointmentAvailability";
import {
  notifyAgendaChanged,
  notifyPatientAgendaChanged,
} from "../server/webSocket";

const updateMyPatientProfileSchema = z.object({
  firstName: z.string().trim().min(1, "El nombre es obligatorio").max(60),
  lastName: z.string().trim().min(1, "El apellido es obligatorio").max(60),
  birthDate: z.coerce.date().optional(),
  sex: z.enum(["M", "F", "O"]).optional(),
  phone: z.string().trim().nullable().optional(),
  address: z.string().trim().nullable().optional(),
  bloodType: z.string().trim().nullable().optional(),
  allergies: z.string().trim().nullable().optional(),
  medicalHistory: z.string().trim().nullable().optional(),
  emergencyName: z.string().trim().nullable().optional(),
  emergencyPhone: z.string().trim().nullable().optional(),
  insurance: z.string().trim().nullable().optional(),
  nationality: z.string().trim().nullable().optional(),
  ethnicity: z.string().trim().nullable().optional(),
  heightCm: z.number().int().positive().nullable().optional(),
  weightKg: z.number().int().positive().nullable().optional(),
});

type UpdateMyPatientProfileInput = z.infer<typeof updateMyPatientProfileSchema>;

export const updateMyPatientProfile: any = async (
  rawArgs: any,
  context: any,
) => {
  const user = ensurePaciente(context.user);

  const data: UpdateMyPatientProfileInput = ensureArgsSchemaOrThrowHttpError(
    updateMyPatientProfileSchema,
    rawArgs,
  );

  const patient = await context.entities.SyntheticPatient.findFirst({
    where: { userId: user.id },
  });

  if (!patient) {
    throw new HttpError(
      404,
      "No se encontró una ficha de paciente vinculada a tu usuario.",
    );
  }

  // Actualizar datos del paciente
  const updatedPatient = await context.entities.SyntheticPatient.update({
    where: { id: patient.id },
    data: {
      firstName: data.firstName,
      lastName: data.lastName,
      ...(data.birthDate ? { birthDate: data.birthDate } : {}),
      ...(data.sex ? { sex: data.sex } : {}),
      phone: data.phone ?? null,
      address: data.address ?? null,
      bloodType: data.bloodType ?? null,
      allergies: data.allergies ?? null,
      medicalHistory: data.medicalHistory ?? null,
      emergencyName: data.emergencyName ?? null,
      emergencyPhone: data.emergencyPhone ?? null,
      insurance: data.insurance ?? null,
      nationality: data.nationality ?? null,
      ethnicity: data.ethnicity ?? null,
      heightCm: data.heightCm ?? null,
      weightKg: data.weightKg ?? null,
    },
  });

  // Sincronizar el nombre en la cuenta de usuario
  const fullName = `${data.firstName} ${data.lastName}`.trim();
  await context.entities.User.update({
    where: { id: user.id },
    data: { fullName },
  });

  // Auditoría sin contenido médico confidencial
  await createAuditEntry({
    userId: user.id,
    action: "ADMIN_MANAGE_DATA",
    resourceType: "PATIENT",
    resourceId: patient.id,
    patientId: patient.id,
    metadata: {
      action: "PATIENT_SELF_UPDATE_PROFILE",
      patientId: patient.id,
      syntheticId: patient.syntheticId,
    },
  });

  return {
    success: true,
    patient: updatedPatient,
  };
};

const requestPatientAppointmentSchema = z.object({
  medicoId: z.string().min(1, "El ID del médico es obligatorio"),
  scheduledAt: z.coerce.date().refine((d) => !isNaN(d.getTime()), {
    message: "Fecha de cita inválida",
  }),
  durationMinutes: z.number().int().min(15).max(120).default(30).optional(),
  reason: z.string().trim().max(500).optional(),
  familiarDependienteId: z.string().min(1).optional().nullable(),
});

type RequestPatientAppointmentInput = z.infer<
  typeof requestPatientAppointmentSchema
>;

export const requestPatientAppointment: any = async (
  rawArgs: any,
  context: any,
) => {
  const user = ensurePaciente(context.user);

  const data: RequestPatientAppointmentInput = ensureArgsSchemaOrThrowHttpError(
    requestPatientAppointmentSchema,
    rawArgs,
  );

  const patient = await context.entities.SyntheticPatient.findFirst({
    where: { userId: user.id },
  });

  if (!patient) {
    throw new HttpError(
      404,
      "No se encontró una ficha de paciente vinculada a tu usuario.",
    );
  }

  const now = Date.now();
  const scheduledTime = data.scheduledAt.getTime();
  if (scheduledTime <= now) {
    throw new HttpError(
      400,
      "La fecha y hora de la cita debe ser en el futuro.",
    );
  }

  let dependiente: { id: string } | null = null;
  if (data.familiarDependienteId) {
    dependiente = await context.entities.FamiliarDependiente.findFirst({
      where: {
        id: data.familiarDependienteId,
        titularId: patient.id,
        isActive: true,
      },
      select: { id: true },
    });
    if (!dependiente) {
      throw new HttpError(404, "Dependiente no encontrado o inactivo.");
    }
  }

  const medico = await context.entities.User.findFirst({
    where: {
      id: data.medicoId,
      isMedico: true,
      isActive: true,
      isAdmin: false,
    },
    select: { id: true, fullName: true },
  });

  if (!medico) {
    throw new HttpError(404, "Médico no encontrado o no disponible.");
  }

  const durationMinutes = data.durationMinutes ?? 30;

  await validateNoOverlap({
    citaDelegate: context.entities.Cita,
    medicoId: data.medicoId,
    scheduledAt: data.scheduledAt,
    durationMinutes,
  });

  const cita = await context.entities.Cita.create({
    data: {
      medicoId: data.medicoId,
      patientId: patient.id,
      scheduledAt: data.scheduledAt,
      durationMinutes,
      status: "SCHEDULED",
      reason: data.reason || "Solicitud de cita desde Portal de Paciente",
      familiarDependienteId: dependiente?.id ?? null,
    },
    include: {
      medico: {
        select: {
          id: true,
          fullName: true,
          specialty: true,
        },
      },
    },
  });

  // CITA-01: El acceso clínico completo (MedicoPatientAccess) NO se otorga al
  // solicitar cita; se habilita cuando secretaría/admin la confirma.
  await createAuditEntry({
    userId: user.id,
    action: "MANAGE_CITA",
    resourceType: "CITA",
    resourceId: cita.id,
    patientId: patient.id,
    citaId: cita.id,
    metadata: {
      action: "PATIENT_REQUEST_APPOINTMENT",
      status: cita.status,
      medicoId: data.medicoId,
      scheduledAt: data.scheduledAt.toISOString(),
      ...(dependiente
        ? { familiarDependienteId: dependiente.id, forDependiente: "true" }
        : {}),
    },
  });

  // Aviso en tiempo real al médico/staff y al paciente.
  notifyAgendaChanged(data.medicoId);
  notifyPatientAgendaChanged(user.id);

  return {
    success: true,
    cita,
    assignedDoctor: false,
  };
};

const cancelMyAppointmentSchema = z.object({
  citaId: z.string().min(1, "El ID de la cita es obligatorio"),
  reason: z.string().trim().max(300).optional(),
});

export const cancelMyAppointment: any = async (
  rawArgs: any,
  context: any,
) => {
  const user = ensurePaciente(context.user);
  const data = ensureArgsSchemaOrThrowHttpError(
    cancelMyAppointmentSchema,
    rawArgs,
  );

  const patient = await context.entities.SyntheticPatient.findFirst({
    where: { userId: user.id },
    select: { id: true },
  });
  if (!patient) {
    throw new HttpError(
      404,
      "No se encontró una ficha de paciente vinculada a tu usuario.",
    );
  }

  const cita = await context.entities.Cita.findFirst({
    where: { id: data.citaId, patientId: patient.id },
    select: { id: true, status: true, scheduledAt: true, medicoId: true },
  });
  if (!cita) {
    throw new HttpError(404, "Cita no encontrada.");
  }

  if (cita.status !== "SCHEDULED") {
    throw new HttpError(409, "Solo puedes cancelar citas programadas.");
  }
  if (new Date(cita.scheduledAt).getTime() <= Date.now()) {
    throw new HttpError(400, "No puedes cancelar una cita que ya pasó.");
  }

  const updated = await context.entities.Cita.update({
    where: { id: cita.id },
    data: { status: "CANCELLED" },
  });

  await createAuditEntry({
    userId: user.id,
    action: "MANAGE_CITA",
    resourceType: "CITA",
    resourceId: cita.id,
    patientId: patient.id,
    citaId: cita.id,
    metadata: {
      action: "PATIENT_CANCEL_APPOINTMENT",
      previousStatus: cita.status,
      hasReason: String(Boolean(data.reason)),
    },
  });

  notifyAgendaChanged(cita.medicoId);
  notifyPatientAgendaChanged(user.id);

  return { success: true, cita: updated };
};

const rescheduleMyAppointmentSchema = z.object({
  citaId: z.string().min(1, "El ID de la cita es obligatorio"),
  scheduledAt: z.coerce.date().refine((d) => !isNaN(d.getTime()), {
    message: "Fecha de cita inválida",
  }),
});

export const rescheduleMyAppointment: any = async (
  rawArgs: any,
  context: any,
) => {
  const user = ensurePaciente(context.user);
  const data = ensureArgsSchemaOrThrowHttpError(
    rescheduleMyAppointmentSchema,
    rawArgs,
  );

  const patient = await context.entities.SyntheticPatient.findFirst({
    where: { userId: user.id },
    select: { id: true },
  });
  if (!patient) {
    throw new HttpError(
      404,
      "No se encontró una ficha de paciente vinculada a tu usuario.",
    );
  }

  const cita = await context.entities.Cita.findFirst({
    where: { id: data.citaId, patientId: patient.id },
    select: {
      id: true,
      status: true,
      scheduledAt: true,
      durationMinutes: true,
      medicoId: true,
    },
  });
  if (!cita) {
    throw new HttpError(404, "Cita no encontrada.");
  }

  if (cita.status !== "SCHEDULED") {
    throw new HttpError(409, "Solo puedes reprogramar citas programadas.");
  }
  if (data.scheduledAt.getTime() <= Date.now()) {
    throw new HttpError(
      400,
      "La nueva fecha y hora de la cita debe ser en el futuro.",
    );
  }

  const durationMinutes = cita.durationMinutes || 30;
  await validateNoOverlap({
    citaDelegate: context.entities.Cita,
    medicoId: cita.medicoId,
    scheduledAt: data.scheduledAt,
    durationMinutes,
    excludeCitaId: cita.id,
  });

  // Al cambiar horario, secretaría revalida la cita y se reinicia el estado de recordatorio.
  const updated = await context.entities.Cita.update({
    where: { id: cita.id },
    data: {
      scheduledAt: data.scheduledAt,
      secretaryId: null,
      reminderSentAt: null,
      reminderStatus: null,
    },
    include: {
      medico: {
        select: {
          id: true,
          fullName: true,
          specialty: true,
        },
      },
      familiarDependiente: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          parentesco: true,
        },
      },
    },
  });

  await createAuditEntry({
    userId: user.id,
    action: "MANAGE_CITA",
    resourceType: "CITA",
    resourceId: cita.id,
    patientId: patient.id,
    citaId: cita.id,
    metadata: {
      action: "PATIENT_RESCHEDULE_APPOINTMENT",
      scheduledAt: data.scheduledAt.toISOString(),
    },
  });

  notifyAgendaChanged(cita.medicoId);
  notifyPatientAgendaChanged(user.id);

  return { success: true, cita: updated };
};
