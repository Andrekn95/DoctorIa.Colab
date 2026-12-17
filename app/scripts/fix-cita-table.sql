-- Script para asegurar que la tabla Cita tiene el esquema correcto
-- Ejecutar en Supabase SQL Editor

SET search_path TO doctoria;

-- ─── 1. Asegurar que el enum citastatus existe (lowercase para Evitar problemas de case) ───
DROP TYPE IF EXISTS "citastatus" CASCADE;
CREATE TYPE "citastatus" AS ENUM (
    'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'NOT_STARTED'
);

-- ─── 2. Verificar si la columna status es TEXT (necesitamos migrarla) ───
DO $$
DECLARE
    col_data_type TEXT;
BEGIN
    SELECT data_type INTO col_data_type
    FROM information_schema.columns
    WHERE table_name = 'Cita' AND column_name = 'status';
    
    -- Si es text, necesitamos migrar
    IF col_data_type = 'text' THEN
        -- 2.1. Eliminar todas las FK que apuntan a Cita
        ALTER TABLE "AuditLog" DROP CONSTRAINT IF EXISTS "AuditLog_citaId_fkey";
        ALTER TABLE "PreClinicalRecord" DROP CONSTRAINT IF EXISTS "PreClinicalRecord_citaId_fkey";
        ALTER TABLE "Prescription" DROP CONSTRAINT IF EXISTS "Prescription_citaId_fkey";
        ALTER TABLE "ClinicalNote" DROP CONSTRAINT IF EXISTS "ClinicalNote_citaId_fkey";
        
        -- 2.2. Añadir columna nueva con tipo ENUM
        ALTER TABLE "Cita" ADD COLUMN "status_new" "citastatus";
        
        -- 2.3. Convertir valores existentes
        ALTER TABLE "Cita" ALTER COLUMN "status_new" SET DEFAULT 'SCHEDULED';
        
        -- 2.4. Actualizar valores
        UPDATE "Cita" SET "status_new" = "status"::citastatus WHERE "status" IS NOT NULL;
        UPDATE "Cita" SET "status_new" = 'SCHEDULED' WHERE "status_new" IS NULL;
        
        -- 2.5. Eliminar columna old y renombrar new
        ALTER TABLE "Cita" DROP COLUMN "status";
        ALTER TABLE "Cita" RENAME COLUMN "status_new" TO "status";
        
        -- 2.6. Restablecer DEFAULT
        ALTER TABLE "Cita" ALTER COLUMN "status" SET DEFAULT 'SCHEDULED';
        
        -- 2.7. Recrear las FK
        ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_citaId_fkey" 
            FOREIGN KEY ("citaId") REFERENCES "Cita"("id") ON DELETE SET NULL ON UPDATE CASCADE;
        ALTER TABLE "PreClinicalRecord" ADD CONSTRAINT "PreClinicalRecord_citaId_fkey" 
            FOREIGN KEY ("citaId") REFERENCES "Cita"("id") ON DELETE SET NULL ON UPDATE CASCADE;
        ALTER TABLE "Prescription" ADD CONSTRAINT "Prescription_citaId_fkey" 
            FOREIGN KEY ("citaId") REFERENCES "Cita"("id") ON DELETE SET NULL ON UPDATE CASCADE;
        ALTER TABLE "ClinicalNote" ADD CONSTRAINT "ClinicalNote_citaId_fkey" 
            FOREIGN KEY ("citaId") REFERENCES "Cita"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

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

-- ─── 4. Crear índices si no existen ───
CREATE INDEX IF NOT EXISTS "Cita_medicoId_scheduledAt_idx" ON "Cita"("medicoId", "scheduledAt");
CREATE INDEX IF NOT EXISTS "Cita_patientId_scheduledAt_idx" ON "Cita"("patientId", "scheduledAt");
CREATE INDEX IF NOT EXISTS "Cita_status_scheduledAt_idx" ON "Cita"("status", "scheduledAt");

-- ─── 5. Crear referencias foraneas si no existen ───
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
END $$;

-- ─── 6. Verificar columna familiarDependienteId en Cita ───
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'Cita' AND column_name = 'familiarDependienteId'
    ) AND NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'Cita_familiarDependienteId_fkey'
    ) THEN
        ALTER TABLE "Cita" ADD CONSTRAINT "Cita_familiarDependienteId_fkey" 
        FOREIGN KEY ("familiarDependienteId") REFERENCES "FamiliarDependiente"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

-- ─── 7. Agregar columna citaId a AuditLog si no existe ───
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

-- ─── 9. Crear indices para FamiliarDependiente ───
CREATE INDEX IF NOT EXISTS "FamiliarDependiente_titularId_isActive_idx" 
    ON "FamiliarDependiente"("titularId", "isActive");
CREATE UNIQUE INDEX IF NOT EXISTS "FamiliarDependiente_titularId_documento_key" 
    ON "FamiliarDependiente"("titularId", "documento");

-- ─── 10. Verificar tabla ClinicalDocument (solo aseguramos el tipo, sin crea nueva tabla) ───
DROP TYPE IF EXISTS "ClinicalDocumentType" CASCADE;
CREATE TYPE "ClinicalDocumentType" AS ENUM (
    'ORDEN_MEDICA', 'RECETA', 'CERTIFICADO', 'RESULTADO_LABORATORIO',
    'IMAGEN_DIAGNOSTICA', 'OTRO'
);

-- ─── 11. Agregar columna tipo a ClinicalDocument si no existe ───
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ClinicalDocument' AND column_name = 'tipo') THEN
        ALTER TABLE "ClinicalDocument" ADD COLUMN "tipo" "ClinicalDocumentType" NOT NULL DEFAULT 'OTRO';
    END IF;
END $$;

-- ─── 12. Crear índices para ClinicalDocument ───
CREATE INDEX IF NOT EXISTS "ClinicalDocument_patientId_createdAt_idx" 
    ON "ClinicalDocument"("patientId", "createdAt");
CREATE INDEX IF NOT EXISTS "ClinicalDocument_tipo_idx" 
    ON "ClinicalDocument"("tipo");

-- ─── 13. Verificar tabla Prescription (si no existe, crear) ───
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

-- ─── 14. Crear índices y claves foraneas para Prescription ───
CREATE INDEX IF NOT EXISTS "Prescription_patientId_createdAt_idx" 
    ON "Prescription"("patientId", "createdAt");
CREATE INDEX IF NOT EXISTS "Prescription_citaId_idx" ON "Prescription"("citaId");
CREATE INDEX IF NOT EXISTS "Prescription_clinicalNoteId_idx" ON "Prescription"("clinicalNoteId");

-- ─── 15. Verificar columna alertas_fidelidad en ClinicalNote y Epicrisis ───
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ClinicalNote' AND column_name = 'alertas_fidelidad') THEN
        ALTER TABLE "ClinicalNote" ADD COLUMN "alertas_fidelidad" JSONB;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Epicrisis' AND column_name = 'alertas_fidelidad') THEN
        ALTER TABLE "Epicrisis" ADD COLUMN "alertas_fidelidad" JSONB;
    END IF;
END $$;

-- ─── 16. Agregar columna citaId a ClinicalNote ───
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

-- Mensaje de confirmacion
SELECT 'OK: Tabla Cita y relaciones verificadas/creadas correctamente' as resultado;

-- ─── 7. CREAR TABLA Slot (Si no existe) ───
-- Esta tabla es CRÍTICA para la agenda del médico
CREATE TABLE IF NOT EXISTS "Slot" (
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

-- ─── 8. Crear indices para Slot ───
CREATE INDEX IF NOT EXISTS "Slot_medicoId_date_idx" ON "Slot"("medicoId", "date");
CREATE INDEX IF NOT EXISTS "Slot_date_isAvailable_idx" ON "Slot"("date", "isAvailable");

-- Mensaje final
SELECT '✅ Todas las tablas necesarias han sido creadas/verificadas' as resultado_final;