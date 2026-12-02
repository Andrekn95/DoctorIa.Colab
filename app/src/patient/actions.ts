import { HttpError } from "wasp/server";
import { z } from "zod";
import { ensurePaciente } from "../clinical/services/guards";
import { createAuditEntry } from "../clinical/services/audit";
import { ensureArgsSchemaOrThrowHttpError } from "../server/validation";
import { validateNoOverlap } from "../clinical/services/appointmentAvailability";
import { notifyAgendaChanged } from "../server/webSocket";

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
          email: true,
        },
      },
    },
  });

  // Asignación de acceso médico (MedicoPatientAccess): garantiza que el médico seleccionado
  // tenga acceso a la ficha clínica del paciente para la consulta programada.
  const existingAccess = await context.entities.MedicoPatientAccess.findUnique({
    where: {
      medicoId_patientId: {
        medicoId: data.medicoId,
        patientId: patient.id,
      },
    },
  });

  if (!existingAccess) {
    await context.entities.MedicoPatientAccess.create({
      data: {
        medicoId: data.medicoId,
        patientId: patient.id,
        grantedById: user.id,
      },
    });

    await createAuditEntry({
      userId: user.id,
      action: "ASSIGN_PATIENT_TO_MEDICO",
      resourceType: "PATIENT",
      resourceId: patient.id,
      patientId: patient.id,
      metadata: {
        action: "PATIENT_AUTO_ASSIGN_MEDICO",
        medicoId: data.medicoId,
        citaId: cita.id,
      },
    });
  }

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
      assignedDoctor: String(!existingAccess),
      ...(dependiente
        ? { familiarDependienteId: dependiente.id, forDependiente: "true" }
        : {}),
    },
  });

  // Aviso en tiempo real: la agenda del médico elegido se actualiza sin recargar.
  notifyAgendaChanged(data.medicoId);

  return {
    success: true,
    cita,
    assignedDoctor: !existingAccess,
  };
};
