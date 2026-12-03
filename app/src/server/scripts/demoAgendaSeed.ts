// Agenda de demostración de la Dra. Laura Méndez: llena sus turnos de 30 min
// (08:00–19:00, sin el almuerzo de 13:00 a 14:00) desde ahora hasta
// DEMO_AGENDA_UNTIL, con pacientes sintéticos PAC-1NN (P5: cero PII real).
// Idempotente: no duplica pacientes ni ocupa turnos que ya tienen cita.
// Uso: `wasp db seed seedDemoAgendaLauraMendez` (desde app/).

import type { PrismaClient } from "@prisma/client";

const MEDICO_NAME = "Dra. Laura Méndez";
// Ecuador continental: UTC-5 sin horario de verano (minutos UTC − local).
const CLINICAL_TIMEZONE_OFFSET_MIN = 300;
const DEMO_AGENDA_UNTIL = "2026-12-06";
const SLOT_MINUTES = 30;
const FIRST_SLOT = 8 * 60;
const LAST_SLOT = 19 * 60;
const LUNCH = { start: 13 * 60, end: 14 * 60 };

const DEMO_PATIENTS: { firstName: string; lastName: string; sex: "F" | "M"; birthYear: number }[] = [
  { firstName: "Valeria", lastName: "Cedeño", sex: "F", birthYear: 1985 },
  { firstName: "Mateo", lastName: "Andrade", sex: "M", birthYear: 1972 },
  { firstName: "Camila", lastName: "Salazar", sex: "F", birthYear: 1994 },
  { firstName: "Sebastián", lastName: "Mora", sex: "M", birthYear: 1968 },
  { firstName: "Daniela", lastName: "Vásquez", sex: "F", birthYear: 1979 },
  { firstName: "Andrés", lastName: "Castillo", sex: "M", birthYear: 1990 },
  { firstName: "Gabriela", lastName: "Ortiz", sex: "F", birthYear: 1957 },
  { firstName: "Diego", lastName: "Herrera", sex: "M", birthYear: 1983 },
  { firstName: "Sofía", lastName: "Montalvo", sex: "F", birthYear: 2001 },
  { firstName: "Luis", lastName: "Benítez", sex: "M", birthYear: 1961 },
  { firstName: "María José", lastName: "Viteri", sex: "F", birthYear: 1975 },
  { firstName: "Fernando", lastName: "Guerrero", sex: "M", birthYear: 1988 },
  { firstName: "Paula", lastName: "Jaramillo", sex: "F", birthYear: 1966 },
  { firstName: "Ricardo", lastName: "Espinoza", sex: "M", birthYear: 1954 },
  { firstName: "Isabel", lastName: "Carrión", sex: "F", birthYear: 1992 },
  { firstName: "Javier", lastName: "Peñaherrera", sex: "M", birthYear: 1977 },
  { firstName: "Lucía", lastName: "Burbano", sex: "F", birthYear: 1983 },
  { firstName: "Esteban", lastName: "Chiriboga", sex: "M", birthYear: 1999 },
  { firstName: "Verónica", lastName: "Ruales", sex: "F", birthYear: 1970 },
  { firstName: "Pablo", lastName: "Naranjo", sex: "M", birthYear: 1964 },
  { firstName: "Carolina", lastName: "Egas", sex: "F", birthYear: 1987 },
  { firstName: "Martín", lastName: "Proaño", sex: "M", birthYear: 1959 },
  { firstName: "Natalia", lastName: "Freire", sex: "F", birthYear: 1996 },
  { firstName: "Hugo", lastName: "Villacís", sex: "M", birthYear: 1973 },
];

const REASONS = [
  "Control de presión arterial",
  "Dolor abdominal",
  "Control de diabetes",
  "Cefalea recurrente",
  "Chequeo general",
  "Tos persistente",
  "Revisión de exámenes de laboratorio",
  "Dolor lumbar",
  "Fatiga y cansancio",
  "Control de tiroides",
  "Mareos",
  "Seguimiento post tratamiento",
];

function syntheticId(i: number): string {
  return `PAC-${String(101 + i).padStart(3, "0")}`;
}

// Turnos (instantes UTC) desde ahora hasta DEMO_AGENDA_UNTIL, hora de Ecuador.
function demoSlots(now: Date): Date[] {
  const slots: Date[] = [];
  const [y, m, d] = DEMO_AGENDA_UNTIL.split("-").map(Number);
  const localNow = new Date(now.getTime() - CLINICAL_TIMEZONE_OFFSET_MIN * 60_000);
  for (
    let day = Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate());
    day <= Date.UTC(y, m - 1, d);
    day += 24 * 60 * 60_000
  ) {
    for (let min = FIRST_SLOT; min <= LAST_SLOT; min += SLOT_MINUTES) {
      if (min >= LUNCH.start && min < LUNCH.end) continue;
      const at = new Date(day + (min + CLINICAL_TIMEZONE_OFFSET_MIN) * 60_000);
      if (at.getTime() > now.getTime()) slots.push(at);
    }
  }
  return slots;
}

export async function seedDemoAgendaLauraMendez(prismaClient: PrismaClient) {
  const medico = await prismaClient.user.findFirst({
    where: { fullName: MEDICO_NAME, isMedico: true },
    select: { id: true },
  });
  if (!medico) {
    throw new Error(`No existe la médica "${MEDICO_NAME}". Ejecuta antes seedSyntheticClinicalData.`);
  }
  const secretaria = await prismaClient.user.findFirst({
    where: { isSecretaria: true },
    select: { id: true },
  });
  const admin = await prismaClient.user.findFirst({
    where: { isAdmin: true },
    select: { id: true },
  });
  if (!admin) throw new Error("No existe un usuario admin. Ejecuta antes seedSyntheticClinicalData.");

  const patientIds: string[] = [];
  for (const [i, p] of DEMO_PATIENTS.entries()) {
    const patient = await prismaClient.syntheticPatient.upsert({
      where: { syntheticId: syntheticId(i) },
      update: {},
      create: {
        syntheticId: syntheticId(i),
        firstName: p.firstName,
        lastName: p.lastName,
        sex: p.sex,
        birthDate: new Date(Date.UTC(p.birthYear, (i * 5) % 12, 1 + ((i * 7) % 27))),
        paisEmisor: "EC",
      },
      select: { id: true },
    });
    await prismaClient.medicoPatientAccess.upsert({
      where: { medicoId_patientId: { medicoId: medico.id, patientId: patient.id } },
      update: {},
      create: { medicoId: medico.id, patientId: patient.id, grantedById: admin.id },
    });
    patientIds.push(patient.id);
  }

  const slots = demoSlots(new Date());
  const taken = await prismaClient.cita.findMany({
    where: {
      medicoId: medico.id,
      status: { in: ["SCHEDULED", "IN_PROGRESS"] },
      scheduledAt: { gte: slots[0] ?? new Date(), lte: slots[slots.length - 1] ?? new Date() },
    },
    select: { scheduledAt: true },
  });
  const takenMs = new Set(taken.map((c) => c.scheduledAt.getTime()));
  const free = slots.filter((s) => !takenMs.has(s.getTime()));

  await prismaClient.cita.createMany({
    data: free.map((scheduledAt, i) => ({
      medicoId: medico.id,
      patientId: patientIds[i % patientIds.length],
      scheduledAt,
      durationMinutes: SLOT_MINUTES,
      status: "SCHEDULED" as const,
      reason: REASONS[i % REASONS.length],
      secretaryId: secretaria?.id ?? null,
    })),
  });

  console.log(
    `[seed] ${MEDICO_NAME}: ${patientIds.length} pacientes demo, ${free.length} citas nuevas hasta ${DEMO_AGENDA_UNTIL} (${slots.length - free.length} turnos ya ocupados)`,
  );
}
