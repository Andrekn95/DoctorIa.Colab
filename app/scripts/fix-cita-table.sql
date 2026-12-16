-- Script para asegurar que la tabla Cita tiene el esquema correcto
-- Ejecutar en Supabase SQL Editor

SET search_path TO doctoria;

-- ─── 1. Asegurar que la tabla Cita existe con todos los campos ───
CREATE TABLE IF NOT EXISTS "Cita" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "medicoId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 30,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "reason" TEXT,
    "secretaryId" TEXT,
    "familiarDependienteId" TEXT,
    "reminderSentAt" TIMESTAMP(3),
    "reminderStatus" TEXT,

    CONSTRAINT "Cita_pkey" PRIMARY KEY ("id")
);

-- ─── 2. Crear índices si no existen ───
CREATE INDEX IF NOT EXISTS "Cita_medicoId_scheduledAt_idx" ON "Cita"("medicoId", "scheduledAt");
CREATE INDEX IF NOT EXISTS "Cita_patientId_scheduledAt_idx" ON "Cita"("patientId", "scheduledAt");
CREATE INDEX IF NOT EXISTS "Cita_status_scheduledAt_idx" ON "Cita"("status", "scheduledAt");

-- ─── 3. Añadir columnas que faltan (si no existen) ───
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Cita' AND column_name = 'familiarDependienteId') THEN
        ALTER TABLE "Cita" ADD COLUMN "familiarDependienteId" TEXT;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Cita' AND column_name = 'secretaryId') THEN
        ALTER TABLE "Cita" ADD COLUMN "secretaryId" TEXT;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Cita' AND column_name = 'reminderSentAt') THEN
        ALTER TABLE "Cita" ADD COLUMN "reminderSentAt" TIMESTAMP(3);
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Cita' AND column_name = 'reminderStatus') THEN
        ALTER TABLE "Cita" ADD COLUMN "reminderStatus" TEXT;
    END IF;
END $$;

-- ─── 4. Crear referencias foráneas si no existen ───
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'Cita_medicoId_fkey'
    ) THEN
        ALTER TABLE "Cita" ADD CONSTRAINT "Cita_medicoId_fkey" 
        FOREIGN KEY ("medicoId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'Cita_patientId_fkey'
    ) THEN
        ALTER TABLE "Cita" ADD CONSTRAINT "Cita_patientId_fkey" 
        FOREIGN KEY ("patientId") REFERENCES "SyntheticPatient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'Cita_secretaryId_fkey'
    ) THEN
        ALTER TABLE "Cita" ADD CONSTRAINT "Cita_secretaryId_fkey" 
        FOREIGN KEY ("secretaryId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'Cita_familiarDependienteId_fkey'
    ) THEN
        ALTER TABLE "Cita" ADD CONSTRAINT "Cita_familiarDependienteId_fkey" 
        FOREIGN KEY ("familiarDependienteId") REFERENCES "FamiliarDependiente"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

-- ─── 5. Agregar columna citaId a AuditLog si no existe ───
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'AuditLog' AND column_name = 'citaId') THEN
        ALTER TABLE "AuditLog" ADD COLUMN "citaId" TEXT;
        
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint 
            WHERE conname = 'AuditLog_citaId_fkey'
        ) THEN
            ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_citaId_fkey" 
            FOREIGN KEY ("citaId") REFERENCES "Cita"("id") ON DELETE SET NULL ON UPDATE CASCADE;
        END IF;
    END IF;
END $$;

-- ─── 6. Verificar que el enum CitaStatus existe ───
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = 'CitaStatus' AND n.nspname = current_schema()
    ) THEN
        CREATE TYPE "CitaStatus" AS ENUM (
            'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'NOT_STARTED'
        );
    END IF;
END $$;

-- ─── 7. Actualizar columna status a tipo ENUM si es string ───
DO $$
BEGIN
    -- Verificar si el tipo es TEXT y actualizar a ENUM
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Cita' AND column_name = 'status' AND data_type = 'text') THEN
        -- Primero convertir valores válidos
        ALTER TABLE "Cita" ALTER COLUMN "status" TYPE "CitaStatus" 
        USING CASE "status"
            WHEN 'SCHEDULED' THEN 'SCHEDULED'::CitaStatus
            WHEN 'IN_PROGRESS' THEN 'IN_PROGRESS'::CitaStatus
            WHEN 'COMPLETED' THEN 'COMPLETED'::CitaStatus
            WHEN 'CANCELLED' THEN 'CANCELLED'::CitaStatus
            WHEN 'NO_SHOW' THEN 'NO_SHOW'::CitaStatus
            WHEN 'NOT_STARTED' THEN 'NOT_STARTED'::CitaStatus
            ELSE 'SCHEDULED'::CitaStatus
        END;
    END IF;
END $$;

-- ─── 8. Verificar tabla FamiliarDependiente (si no existe, crear) ───
CREATE TABLE IF NOT EXISTS "FamiliarDependiente" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "titularId" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "parentesco" TEXT NOT NULL,
    "birthDate" TIMESTAMP(3),
    "documento" VARCHAR(30),
    "phone" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    
    CONSTRAINT "FamiliarDependiente_pkey" PRIMARY KEY ("id")
);

-- ─── 9. Crear índices para FamiliarDependiente ───
CREATE INDEX IF NOT EXISTS "FamiliarDependiente_titularId_isActive_idx" 
    ON "FamiliarDependiente"("titularId", "isActive");
CREATE UNIQUE INDEX IF NOT EXISTS "FamiliarDependiente_titularId_documento_key" 
    ON "FamiliarDependiente"("titularId", "documento");

-- ─── 10. Verificar tabla ClinicalDocument (si no existe, crear) ───
CREATE TYPE "ClinicalDocumentType" AS ENUM (
    'ORDEN_MEDICA', 'RECETA', 'CERTIFICADO', 'RESULTADO_LABORATORIO',
    'IMAGEN_DIAGNOSTICA', 'OTRO'
);

CREATE TABLE IF NOT EXISTS "ClinicalDocument" (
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

-- ─── 11. Crear índices para ClinicalDocument ───
CREATE INDEX IF NOT EXISTS "ClinicalDocument_patientId_createdAt_idx" 
    ON "ClinicalDocument"("patientId", "createdAt");
CREATE INDEX IF NOT EXISTS "ClinicalDocument_tipo_idx" 
    ON "ClinicalDocument"("tipo");

-- ─── 12. Verificar tabla Prescription (si no existe, crear) ───
CREATE TABLE IF NOT EXISTS "Prescription" (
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

-- ─── 13. Crear índices y claves foráneas para Prescription ───
CREATE INDEX IF NOT EXISTS "Prescription_patientId_createdAt_idx" 
    ON "Prescription"("patientId", "createdAt");
CREATE INDEX IF NOT EXISTS "Prescription_citaId_idx" ON "Prescription"("citaId");
CREATE INDEX IF NOT EXISTS "Prescription_clinicalNoteId_idx" ON "Prescription"("clinicalNoteId");

-- ─── 14. Verificar columna alertas_fidelidad en ClinicalNote y Epicrisis ───
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ClinicalNote' AND column_name = 'alertas_fidelidad') THEN
        ALTER TABLE "ClinicalNote" ADD COLUMN "alertas_fidelidad" JSONB;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Epicrisis' AND column_name = 'alertas_fidelidad') THEN
        ALTER TABLE "Epicrisis" ADD COLUMN "alertas_fidelidad" JSONB;
    END IF;
END $$;

-- ─── 15. Agregar columna citaId a ClinicalNote ───
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ClinicalNote' AND column_name = 'citaId') THEN
        ALTER TABLE "ClinicalNote" ADD COLUMN "citaId" TEXT;
        
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint 
            WHERE conname = 'ClinicalNote_citaId_fkey'
        ) THEN
            ALTER TABLE "ClinicalNote" ADD CONSTRAINT "ClinicalNote_citaId_fkey" 
            FOREIGN KEY ("citaId") REFERENCES "Cita"("id") ON DELETE SET NULL ON UPDATE CASCADE;
        END IF;
    END IF;
END $$;

-- Mensaje de confirmación
SELECT '✅ Tabla Cita y relaciones verificadas/creadas correctamente' as resultado;