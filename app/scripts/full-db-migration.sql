-- Script de migración completa para base de datos de producción DoctorIA
-- Ejecutar en Supabase SQL Editor si `prisma migrate deploy` falla
-- Esta versión usa nombres de columnas en snake_case (PostgreSQL convention)

SET search_path TO doctoria;

-- ─── 1. Crear enums necesarios ───
DROP TYPE IF EXISTS citastatus CASCADE;
DROP TYPE IF EXISTS ClinicalDocumentType CASCADE;
DROP TYPE IF EXISTS DocumentType CASCADE;
DROP TYPE IF EXISTS LinkRequestStatus CASCADE;

CREATE TYPE citastatus AS ENUM (
    'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'NOT_STARTED'
);

CREATE TYPE ClinicalDocumentType AS ENUM (
    'ORDEN_MEDICA', 'RECETA', 'CERTIFICADO', 'RESULTADO_LABORATORIO',
    'IMAGEN_DIAGNOSTICA', 'OTRO'
);

CREATE TYPE DocumentType AS ENUM (
    'CEDULA', 'PASAPORTE', 'OTRO'
);

CREATE TYPE LinkRequestStatus AS ENUM (
    'PENDING', 'APPROVED', 'REJECTED', 'EXPIRED'
);

-- ─── 2. Crear tabla User (si no existe) ───
DROP TABLE IF EXISTS "User" CASCADE;
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "email" TEXT UNIQUE,
    "username" TEXT UNIQUE,
    "isAdmin" BOOLEAN NOT NULL DEFAULT false,
    "isMedico" BOOLEAN NOT NULL DEFAULT false,
    "isSecretaria" BOOLEAN NOT NULL DEFAULT false,
    "isPaciente" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "fullName" TEXT,
    "specialty" TEXT,
    "password" TEXT NOT NULL,
    
    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- ─── 3. Crear tabla SyntheticPatient ───
DROP TABLE IF EXISTS "SyntheticPatient" CASCADE;
CREATE TABLE "SyntheticPatient" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT UNIQUE,
    "synthetic_id" TEXT NOT NULL UNIQUE,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "birthDate" TIMESTAMP(3) NOT NULL,
    "sex" TEXT NOT NULL,
    "tipoDocumento" "DocumentType" NOT NULL DEFAULT 'CEDULA',
    "documento" VARCHAR(30) UNIQUE,
    "documentHash" TEXT UNIQUE,
    "paisEmisor" TEXT NOT NULL DEFAULT 'EC',
    "medicalHistory" TEXT,
    "allergies" TEXT,
    "nationality" TEXT,
    "heightCm" INTEGER,
    "weightKg" INTEGER,
    "ethnicity" TEXT,
    "bloodType" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "emergencyName" TEXT,
    "emergencyPhone" TEXT,
    "insurance" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    
    CONSTRAINT "SyntheticPatient_pkey" PRIMARY KEY ("id")
);

-- ─── 4. Crear tabla Cita ───
DROP TABLE IF EXISTS "Cita" CASCADE;
CREATE TABLE "Cita" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "medicoId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 30,
    "status" "citastatus" NOT NULL DEFAULT 'SCHEDULED',
    "reason" TEXT,
    "secretaryId" TEXT,
    "familiarDependienteId" TEXT,
    "reminderSentAt" TIMESTAMP(3),
    "reminderStatus" TEXT,
    
    CONSTRAINT "Cita_pkey" PRIMARY KEY ("id")
);

-- ─── 5. Crear tabla Slot (agenda del médico) ───
DROP TABLE IF EXISTS "Slot" CASCADE;
CREATE TABLE "Slot" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "medicoId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 30,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "date" DATE NOT NULL,
    
    CONSTRAINT "Slot_pkey" PRIMARY KEY ("id")
);

-- ─── 6. Crear tabla FamiliarDependiente ───
DROP TABLE IF EXISTS "FamiliarDependiente" CASCADE;
CREATE TABLE "FamiliarDependiente" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "titularId" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "parentesco" TEXT NOT NULL,
    "birthDate" TIMESTAMP(3),
    "tipoDocumento" "DocumentType" NOT NULL DEFAULT 'CEDULA',
    "documento" VARCHAR(30),
    "phone" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    
    CONSTRAINT "FamiliarDependiente_pkey" PRIMARY KEY ("id")
);

-- ─── 7. Crear tabla ClinicalDocument ───
DROP TABLE IF EXISTS "ClinicalDocument" CASCADE;
CREATE TABLE "ClinicalDocument" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "patientId" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "tipo" "ClinicalDocumentType" NOT NULL DEFAULT 'OTRO',
    "title" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "content" BYTEA NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    
    CONSTRAINT "ClinicalDocument_pkey" PRIMARY KEY ("id")
);

-- ─── 8. Crear tabla Prescription ───
DROP TABLE IF EXISTS "Prescription" CASCADE;
CREATE TABLE "Prescription" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "patientId" TEXT NOT NULL,
    "prescribedById" TEXT NOT NULL,
    "citaId" TEXT,
    "clinicalNoteId" TEXT,
    "medicationName" TEXT NOT NULL,
    "dose" TEXT,
    "frequency" TEXT,
    "route" TEXT,
    "duration" TEXT,
    "instructions" TEXT,
    "aiAssisted" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    
    CONSTRAINT "Prescription_pkey" PRIMARY KEY ("id")
);

-- ─── 9. Crear tabla ClinicalNote ───
DROP TABLE IF EXISTS "ClinicalNote" CASCADE;
CREATE TABLE "ClinicalNote" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "patientId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "citaId" TEXT,
    "confirmedById" TEXT,
    "confirmedBy" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "originalText" TEXT NOT NULL,
    "motivoConsulta" TEXT,
    "notaClinica" TEXT,
    "examenFisico" TEXT,
    "valoracionClinica" TEXT,
    "planIndicaciones" TEXT,
    "sectionsNotApplicable" JSONB,
    "alertasFidelidad" JSONB,
    "aiAssisted" BOOLEAN NOT NULL DEFAULT false,
    "aiRawResponse" TEXT,
    "unclassifiedContent" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT_MANUAL',
    "noteType" TEXT NOT NULL DEFAULT 'ORIGINAL',
    "parentNoteId" TEXT,
    "parentNote" TEXT,
    "childNotes" TEXT,
    "addendumReason" TEXT,
    "cie11Code" TEXT,
    "cie11Description" TEXT,
    "cie11Uri" TEXT,
    
    CONSTRAINT "ClinicalNote_pkey" PRIMARY KEY ("id")
);

-- ─── 10. Crear tabla Epicrisis ───
DROP TABLE IF EXISTS "Epicrisis" CASCADE;
CREATE TABLE "Epicrisis" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "patientId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "confirmedById" TEXT,
    "confirmedBy" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "patientIdentification" TEXT NOT NULL,
    "reasonForAdmission" TEXT,
    "relevantHistory" TEXT,
    "evolutionSummary" TEXT,
    "proceduresResults" TEXT,
    "validatedDiagnoses" TEXT,
    "conditionAtDischarge" TEXT,
    "followUpInstructions" TEXT,
    "responsibleProfessional" TEXT NOT NULL,
    "dateTime" TIMESTAMP(3) NOT NULL,
    "alertasFidelidad" JSONB,
    "aiAssisted" BOOLEAN NOT NULL DEFAULT true,
    "status" TEXT NOT NULL DEFAULT 'DRAFT_AI_ASSISTED',
    "noteType" TEXT NOT NULL DEFAULT 'ORIGINAL',
    "parentEpicrisisId" TEXT,
    "parentEpicrisis" TEXT,
    "childEpicrises" TEXT,
    "addendumReason" TEXT,
    "cie11Code" TEXT,
    "cie11Description" TEXT,
    "cie11Uri" TEXT,
    
    CONSTRAINT "Epicrisis_pkey" PRIMARY KEY ("id")
);

-- ─── 11. Crear tabla AuditLog ───
DROP TABLE IF EXISTS "AuditLog" CASCADE;
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceId" TEXT,
    "metadata" JSONB,
    "patientId" TEXT,
    "clinicalNoteId" TEXT,
    "epicrisisId" TEXT,
    "citaId" TEXT,
    
    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- ─── 12. Crear tabla VitalSign ───
DROP TABLE IF EXISTS "VitalSign" CASCADE;
CREATE TABLE "VitalSign" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "patientId" TEXT NOT NULL,
    "citaId" TEXT,
    "recordedById" TEXT NOT NULL,
    "systolicBP" INTEGER NOT NULL,
    "diastolicBP" INTEGER NOT NULL,
    "heartRate" INTEGER NOT NULL,
    "temperature" DOUBLE PRECISION NOT NULL,
    "respiratoryRate" INTEGER NOT NULL,
    "oxygenSaturation" INTEGER NOT NULL,
    "weight" DOUBLE PRECISION NOT NULL,
    "height" DOUBLE PRECISION NOT NULL,
    
    CONSTRAINT "VitalSign_pkey" PRIMARY KEY ("id")
);

-- ─── 13. Crear tabla PreClinicalRecord ───
DROP TABLE IF EXISTS "PreClinicalRecord" CASCADE;
CREATE TABLE "PreClinicalRecord" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "citaId" TEXT NOT NULL UNIQUE,
    "patientId" TEXT NOT NULL,
    "recordedById" TEXT NOT NULL,
    "motivoConsulta" TEXT NOT NULL,
    "systolicBP" INTEGER NOT NULL,
    "diastolicBP" INTEGER NOT NULL,
    "heartRate" INTEGER NOT NULL,
    "temperature" DOUBLE PRECISION NOT NULL,
    "respiratoryRate" INTEGER NOT NULL,
    "oxygenSaturation" INTEGER NOT NULL,
    "weight" DOUBLE PRECISION NOT NULL,
    "height" DOUBLE PRECISION NOT NULL,
    
    CONSTRAINT "PreClinicalRecord_pkey" PRIMARY KEY ("id")
);

-- ─── 14. Crear tabla PatientLinkRequest ───
DROP TABLE IF EXISTS "PatientLinkRequest" CASCADE;
CREATE TABLE "PatientLinkRequest" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,
    "patientId" TEXT,
    "status" "LinkRequestStatus" NOT NULL DEFAULT 'PENDING',
    "documentType" "DocumentType" NOT NULL DEFAULT 'CEDULA',
    "requestedDocument" TEXT,
    "paisEmisor" TEXT NOT NULL DEFAULT 'EC',
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "reviewedBy" TEXT,
    "rejectionReason" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    
    CONSTRAINT "PatientLinkRequest_pkey" PRIMARY KEY ("id")
);

-- ─── 15. Crear tabla MedicoPatientAccess ───
DROP TABLE IF EXISTS "MedicoPatientAccess" CASCADE;
CREATE TABLE "MedicoPatientAccess" (
    "id" TEXT NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "medicoId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "grantedById" TEXT NOT NULL,
    
    CONSTRAINT "MedicoPatientAccess_pkey" PRIMARY KEY ("id")
);

-- ─── 16. Tabla de unión para ClinicalNote ───
-- (Patient, Author, ConfirmedBy son FK directos)

-- ─── 17. Índices y claves foráneas ───
-- Índices para User
CREATE INDEX IF NOT EXISTS "User_email_idx" ON "User"("email");
CREATE INDEX IF NOT EXISTS "User_username_idx" ON "User"("username");

-- Índices para SyntheticPatient
CREATE INDEX IF NOT EXISTS "SyntheticPatient_synthetic_id_key" ON "SyntheticPatient"("synthetic_id");
CREATE INDEX IF NOT EXISTS "SyntheticPatient_lastName_firstName_idx" ON "SyntheticPatient"("lastName", "firstName");

-- Índices para Cita
CREATE INDEX IF NOT EXISTS "Cita_medicoId_scheduledAt_idx" ON "Cita"("medicoId", "scheduledAt");
CREATE INDEX IF NOT EXISTS "Cita_patientId_scheduledAt_idx" ON "Cita"("patientId", "scheduledAt");
CREATE INDEX IF NOT EXISTS "Cita_status_scheduledAt_idx" ON "Cita"("status", "scheduledAt");

-- Mensaje de confirmación
SELECT '✅ Migración de base de datos completada' as resultado;