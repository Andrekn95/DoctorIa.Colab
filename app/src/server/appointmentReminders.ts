import { emailSender } from "wasp/server/email";
import type { SendAppointmentReminders } from "wasp/server/jobs";
import { logError, logInfo, logWarn } from "./logger";

type Input = Record<string, never>;
type Output = {
  scanned: number;
  sent: number;
  failed: number;
  skipped: number;
};

const REMINDER_WINDOW_START_HOURS = 24;
const REMINDER_WINDOW_END_HOURS = 48;
// El servidor corre en UTC (Render); la hora del correo debe ser la de la clínica.
const CLINIC_TIME_ZONE = "America/Guayaquil";

export function formatAppointmentDate(date: Date): string {
  return new Intl.DateTimeFormat("es-EC", {
    timeZone: CLINIC_TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

// Recordatorios automáticos: se ejecuta diariamente y solo notifica citas
// CONFIRMADAS (secretaría) dentro de las próximas 24–48 h. El correo no incluye
// motivos, notas ni ningún contenido clínico (RNF-002 / P5).
export const sendAppointmentReminders: SendAppointmentReminders<
  Input,
  Output
> = async (_args, context) => {
  const now = new Date();
  const windowStart = new Date(
    now.getTime() + REMINDER_WINDOW_START_HOURS * 60 * 60 * 1000,
  );
  const windowEnd = new Date(
    now.getTime() + REMINDER_WINDOW_END_HOURS * 60 * 60 * 1000,
  );

  const citas = await context.entities.Cita.findMany({
    where: {
      status: "SCHEDULED",
      secretaryId: { not: null },
      scheduledAt: { gte: windowStart, lt: windowEnd },
      reminderSentAt: null,
    },
    select: {
      id: true,
      scheduledAt: true,
      durationMinutes: true,
      reminderStatus: true,
      medico: { select: { fullName: true, specialty: true } },
      patient: {
        select: {
          user: { select: { email: true } },
        },
      },
      familiarDependiente: { select: { firstName: true } },
    },
    orderBy: { scheduledAt: "asc" },
    take: 200,
  });

  const result: Output = { scanned: citas.length, sent: 0, failed: 0, skipped: 0 };

  for (const cita of citas) {
    const email = cita.patient?.user?.email;
    if (!email) {
      await context.entities.Cita.update({
        where: { id: cita.id },
        data: { reminderSentAt: new Date(), reminderStatus: "SKIPPED" },
      });
      result.skipped += 1;
      continue;
    }

    const when = formatAppointmentDate(new Date(cita.scheduledAt));
    const doctor = cita.medico?.fullName ?? "Profesional de turno";
    const specialty = cita.medico?.specialty ?? "Medicina General";
    const subject = "Recordatorio de cita médica - DoctorIA";
    const text =
      `Hola:\n\nTe recordamos tu cita médica programada para ${when}.\n` +
      `Profesional: ${doctor} (${specialty}).\n` +
      `Duración estimada: ${cita.durationMinutes} minutos.\n` +
      (cita.familiarDependiente
        ? "La cita fue agendada a nombre de un familiar dependiente.\n"
        : "") +
      "\nSi no puedes asistir, contacta a recepción.\n\nDoctorIA";
    const html =
      `<p>Hola:</p><p>Te recordamos tu cita médica programada para <strong>${when}</strong>.</p>` +
      `<p>Profesional: ${doctor} (${specialty}).<br/>Duración estimada: ${cita.durationMinutes} minutos.</p>` +
      (cita.familiarDependiente
        ? "<p>La cita fue agendada a nombre de un familiar dependiente.</p>"
        : "") +
      "<p>Si no puedes asistir, contacta a recepción.</p><p>DoctorIA</p>";

    try {
      await emailSender.send({ to: email, subject, text, html });
      await context.entities.Cita.update({
        where: { id: cita.id },
        data: { reminderSentAt: new Date(), reminderStatus: "SENT" },
      });
      result.sent += 1;
    } catch (error) {
      await context.entities.Cita.update({
        where: { id: cita.id },
        data: { reminderStatus: "FAILED" },
      });
      result.failed += 1;
      logError("appointment_reminder_failed", {
        citaId: cita.id,
        error: error instanceof Error ? error.name : "UNKNOWN",
      });
    }
  }

  if (result.failed > 0) {
    logWarn("appointment_reminders_completed_with_failures", result);
  } else {
    logInfo("appointment_reminders_completed", result);
  }
  return result;
};
