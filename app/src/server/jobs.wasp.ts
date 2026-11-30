import { job, type Spec } from "@wasp.sh/spec";
import { sendAppointmentReminders } from "./appointmentReminders" with { type: "ref" };

export const serverJobsSpec: Spec = [
  job(sendAppointmentReminders, {
    executor: "PgBoss",
    // 07:00 (hora del servidor; UTC en Render). Ventana cubierta: 24–48 h.
    schedule: { cron: "0 7 * * *" },
    entities: ["Cita", "User", "SyntheticPatient", "FamiliarDependiente"],
  }),
];
