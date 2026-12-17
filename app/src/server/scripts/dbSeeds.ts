// Seed de datos sintéticos DoctorIA (MVP).
// Constitution P5: CERO PII real. Solo pacientes ficticios (PAC-NNN) y perfiles de demostración.
// Usado por `app.db.seeds` en main.wasp.ts -> `wasp db seed`.

import { faker } from "@faker-js/faker";
import type { PrismaClient } from "@prisma/client";
import { hashPassword } from "@wasp.sh/lib-auth/node";
import { calculateDocumentHash } from "../../shared/utils/documentValidation";

const DEMO_ADMIN_EMAIL = "admin@doctoria.com";
const DEMO_PASSWORD = "Doctoria2026!";

async function ensureAuthLogin(
  prismaClient: PrismaClient,
  userId: string,
  email: string,
  password: string,
) {
  const normalizedEmail = email.trim().toLowerCase();
  const hashedPassword = await hashPassword(password);
  const existingAuth = await prismaClient.auth.findUnique({ where: { userId } });
  const authId = existingAuth?.id ?? crypto.randomUUID();
  if (!existingAuth) {
    await prismaClient.auth.create({ data: { id: authId, userId } });
  }
  await prismaClient.authIdentity.upsert({
    where: { providerName_providerUserId: { providerName: "email", providerUserId: normalizedEmail } },
    update: {
      providerData: JSON.stringify({
        hashedPassword,
        isEmailVerified: true,
        emailVerificationSentAt: null,
        passwordResetSentAt: null,
      }),
    },
    create: {
      providerName: "email",
      providerUserId: normalizedEmail,
      providerData: JSON.stringify({
        hashedPassword,
        isEmailVerified: true,
        emailVerificationSentAt: null,
        passwordResetSentAt: null,
      }),
      authId,
    },
  });
}

const DEMO_MEDICOS = [
  { email: "medico1@doctoria.com", fullName: "Dra. Laura Méndez", specialty: "Medicina Interna" },
  { email: "medico2@doctoria.com", fullName: "Dr. Carlos Vega", specialty: "Cardiología" },
];

// Secretaria demo (Semana 6): gestiona pacientes/citas/signos vitales.
const DEMO_SECRETARIA = {
  email: "secretaria@doctoria.com",
  fullName: "Karla Ramírez",
};

// Datos ficticios / pacientes sintéticos de demostración con cédulas válidas.
const SYNTHETIC_PATIENTS = [
  {
    syntheticId: "PAC-001",
    firstName: "Ana",
    lastName: "Paredes",
    birthDate: new Date("1990-04-12"),
    sex: "F",
    documento: "1710034065",
    medicalHistory: "Hipertensión arterial controlada. Sin alergias medicamentosas conocidas.",
    allergies: null,
  },
  {
    syntheticId: "PAC-002",
    firstName: "Jorge",
    lastName: "Ramírez",
    birthDate: new Date("1985-11-03"),
    sex: "M",
    documento: "1721532826",
    medicalHistory: "Diabetes tipo 2 en tratamiento con metformina.",
    allergies: "Penicilina",
  },
  {
    syntheticId: "PAC-003",
    firstName: "María",
    lastName: "Torres",
    birthDate: new Date("1978-07-25"),
    sex: "F",
    documento: "0926687856",
    medicalHistory: "Asma bronquial. Hipotiroidismo.",
    allergies: null,
  },
  {
    syntheticId: "PAC-004",
    firstName: "Pedro",
    lastName: "Salazar",
    birthDate: new Date("1965-02-18"),
    sex: "M",
    documento: "0102030408",
    medicalHistory: "Dislipidemia. Cardiopatía isquémica en seguimiento.",
    allergies: "Sulfamidas",
  },
  {
    syntheticId: "PAC-005",
    firstName: "Lucía",
    lastName: "Castillo",
    birthDate: new Date("2001-09-30"),
    sex: "F",
    documento: "1103456783",
    medicalHistory: "Sin antecedentes de relevancia.",
    allergies: null,
  },
  {
    syntheticId: "PAC-006",
    firstName: "Andrés",
    lastName: "Núñez",
    birthDate: new Date("1995-12-08"),
    sex: "M",
    documento: "1802345674",
    medicalHistory: "Migraña crónica.",
    allergies: null,
  },
  {
    syntheticId: "PAC-007",
    firstName: "Carmen",
    lastName": "Rojas",
    birthDate: new Date("1982-05-22"),
    sex: "F",
    documento: "0912345678",
    medicalHistory: "Artritis reumatoide en tratamiento.",
    allergies: null,
  },
  {
    syntheticId: "PAC-008",
    firstName: "Carlos Eduardo",
    lastName": "Morales",
    birthDate: new Date("1973-01-15"),
    sex: "M",
    documento: "1709876543",
    medicalHistory: "Asma bronquial leve. Sin alergias conocidas.",
    allergies: null,
  },
  {
    syntheticId: "PAC-009",
    firstName: "María Fernanda",
    lastName": "Jaramillo",
    birthDate: new Date("1988-10-09"),
    sex: "F",
    documento: "0956789012",
    medicalHistory: "Hipotiroidismo controlado con levotiroxina.",
    allergies: null,
  },
  {
    syntheticId: "PAC-010",
    firstName: "Kevin Alexander",
    lastName": "Simbaña",
    birthDate: new Date("1992-06-14"),
    sex: "M",
    documento: "1812345678",
    medicalHistory: "Sinusitis crónica recurrente.",
    allergies: null,
  },
  {
    syntheticId: "PAC-011",
    firstName: "Ana Lucía",
    lastName": "Benalcázar",
    birthDate: new Date("1976-03-31"),
    sex: "F",
    documento: "0112345678",
    medicalHistory: "Síndrome metabólico. Sobrepeso grado 1.",
    allergies: null,
  },
  {
    syntheticId: "PAC-012",
    firstName: "Jorge Leonardo",
    lastName": "Minda",
    birthDate: new Date("1985-11-20"),
    sex: "M",
    documento: "1722334455",
    medicalHistory: "Hipertensión arterial esencial.",
    allergies: null,
  },
  {
    syntheticId: "PAC-013",
    firstName: "Carlos",
    lastName": "Torres",
    birthDate: new Date("1990-07-07"),
    sex: "M",
    documento: "0933445566",
    medicalHistory: "Alergia estacional a polen.",
    allergies: "Polen",
  },
];

export async function seedSyntheticClinicalData(prismaClient: PrismaClient) {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_PRODUCTION_SEED !== "true" &&
    process.env.RUN_SYNTHETIC_SEED !== "true"
  ) {
    console.warn(
      "[seed] Ejecución de seed sintético omitida en producción para proteger datos clínicos (Constitution P5). " +
      "Para forzar la ejecución en staging/demo, define ALLOW_PRODUCTION_SEED=true o RUN_SYNTHETIC_SEED=true.",
    );
    return;
  }

  // 1. Admin
  const admin = await prismaClient.user.upsert({
    where: { email: DEMO_ADMIN_EMAIL },
    update: { isAdmin: true, isMedico: false },
    create: {
      email: DEMO_ADMIN_EMAIL,
      username: "admin",
      isAdmin: true,
      isMedico: false,
      fullName: "Administrador DoctorIA",
      specialty: null,
    },
  });
  await ensureAuthLogin(prismaClient, admin.id, DEMO_ADMIN_EMAIL, DEMO_PASSWORD);

  // 2. Médicos habilitados
  const medicos: { id: string }[] = [];
  for (const m of DEMO_MEDICOS) {
    const medico = await prismaClient.user.upsert({
      where: { email: m.email },
      update: { isMedico: true, isAdmin: false, fullName: m.fullName, specialty: m.specialty },
      create: {
        email: m.email,
        username: faker.internet.userName({ firstName: m.fullName.split(" ").pop() ?? "medico" }),
        isMedico: true,
        isAdmin: false,
        fullName: m.fullName,
        specialty: m.specialty,
      },
    });
    medicos.push({ id: medico.id });
    await ensureAuthLogin(prismaClient, medico.id, m.email, DEMO_PASSWORD);
  }

  // 2b. Secretaria demo (rol exclusivo, cuenta activa)
  const secretaria = await prismaClient.user.upsert({
    where: { email: DEMO_SECRETARIA.email },
    update: {
      isSecretaria: true,
      isAdmin: false,
      isMedico: false,
      isActive: true,
      fullName: DEMO_SECRETARIA.fullName,
    },
    create: {
      email: DEMO_SECRETARIA.email,
      username: "secretaria",
      isSecretaria: true,
      isAdmin: false,
      isMedico: false,
      isActive: true,
      fullName: DEMO_SECRETARIA.fullName,
    },
  });
  await ensureAuthLogin(
    prismaClient,
    secretaria.id,
    DEMO_SECRETARIA.email,
    DEMO_PASSWORD,
  );

  // 3. Pacientes sintéticos + accesos (ambos médicos acceden a todos)
  const patients: { id: string }[] = [];
  for (const p of SYNTHETIC_PATIENTS) {
    const docHash = calculateDocumentHash("CEDULA", p.documento, "EC");
    const patient = await prismaClient.syntheticPatient.upsert({
      where: { syntheticId: p.syntheticId },
      update: {
        firstName: p.firstName,
        lastName: p.lastName,
        birthDate: p.birthDate,
        sex: p.sex,
        documento: p.documento,
        documentHash: docHash,
        tipoDocumento: "CEDULA",
        medicalHistory: p.medicalHistory,
        allergies: p.allergies,
      },
      create: {
        syntheticId: p.syntheticId,
        firstName: p.firstName,
        lastName: p.lastName,
        birthDate: p.birthDate,
        sex: p.sex,
        documento: p.documento,
        documentHash: docHash,
        tipoDocumento: "CEDULA",
        medicalHistory: p.medicalHistory,
        allergies: p.allergies,
      },
    });
    patients.push({ id: patient.id });
  }

  // 4. MedicoPatientAccess: ambos médicos -> todos los pacientes
  for (const medico of medicos) {
    for (const patient of patients) {
      await prismaClient.medicoPatientAccess.upsert({
        where: { medicoId_patientId: { medicoId: medico.id, patientId: patient.id } },
        update: {},
        create: { medicoId: medico.id, patientId: patient.id, grantedById: admin.id },
      });
    }
  }

  // 5. Usuarios Pacientes Demo (Fase B.8): Vinculación dinámica para pacientes existentes
  const allCurrentPatients = await prismaClient.syntheticPatient.findMany({
    orderBy: { syntheticId: "asc" },
  });

  const patientAccounts = [
    { email: "paciente1@doctoria.com", patientIndex: 0 },
    { email: "paciente2@doctoria.com", patientIndex: 1 },
    { email: "paciente5@doctoria.com", syntheticIdMatch: "PAC-005", name: "Lucía Castillo" },
    { email: "ana.benalcazar@doctoria.com", syntheticIdMatch: "PAC-011", name: "Ana Lucía Benalcázar" },
    { email: "carlos.torres@doctoria.com", syntheticIdMatch: "PAC-013", name: "Carlos Torres" },
    { email: "carlos.morales@doctoria.com", syntheticIdMatch: "PAC-008", name: "Carlos Eduardo Morales" },
    { email: "jorge.minda@doctoria.com", syntheticIdMatch: "PAC-012", name: "Jorge Leonardo Minda" },
    { email: "kevin.simbana@doctoria.com", syntheticIdMatch: "PAC-010", name: "Kevin Alexander Simbaña" },
    { email: "maria.jaramillo@doctoria.com", syntheticIdMatch: "PAC-009", name: "María Fernanda Jaramillo" },
  ];

  for (const acct of patientAccounts) {
    try {
      let targetPatient: any = null;
      if (acct.syntheticIdMatch) {
        targetPatient = allCurrentPatients.find((p) => p.syntheticId === acct.syntheticIdMatch);
      } else if (typeof acct.patientIndex === "number" && allCurrentPatients[acct.patientIndex]) {
        targetPatient = allCurrentPatients[acct.patientIndex];
      }

      const fullName = targetPatient
        ? `${targetPatient.firstName} ${targetPatient.lastName}`
        : (acct.name || "Paciente Demo");

      const userPaciente = await prismaClient.user.upsert({
        where: { email: acct.email },
        update: {
          isPaciente: true,
          isAdmin: false,
          isMedico: false,
          isSecretaria: false,
          isActive: true,
          fullName,
        },
        create: {
          email: acct.email,
          username: acct.email.split("@")[0],
          isPaciente: true,
          isAdmin: false,
          isMedico: false,
          isSecretaria: false,
          isActive: true,
          fullName,
        },
      });

      await ensureAuthLogin(prismaClient, userPaciente.id, acct.email, DEMO_PASSWORD);

      if (targetPatient) {
        await prismaClient.syntheticPatient.updateMany({
          where: { id: targetPatient.id },
          data: { userId: userPaciente.id },
        });
      }
    } catch (err) {
      console.warn(`[seed] Aviso al inicializar paciente demo ${acct.email}:`, err);
    }
  }

  console.log(
    `[seed] ${medicos.length} médicos, ${allCurrentPatients.length} pacientes sintéticos, ${patientAccounts.length} cuentas de paciente configuradas`,
  );
}
