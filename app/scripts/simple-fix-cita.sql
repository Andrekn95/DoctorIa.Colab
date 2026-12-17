-- Script simple para arreglar la columna familiarDependienteId en la tabla Cita
-- Ejecutar ESTO en Supabase SQL Editor

SET search_path TO doctoria;

-- ─── 1. Agregar solo la columna que falta ───
ALTER TABLE "Cita" ADD COLUMN IF NOT EXISTS "familiarDependienteId" TEXT;

-- ─── 2. Verificar que se agregó ───
SELECT 'Column added or already exists' as resultado;
SELECT column_name 
FROM information_schema.columns 
WHERE table_name = 'Cita' AND column_name = 'familiarDependienteId';

-- ─── 3. Añadir el enum si no existe ───
DROP TYPE IF EXISTS citastatus CASCADE;
CREATE TYPE "citastatus" AS ENUM (
    'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'NOT_STARTED'
);

-- ─── 4. Si status es TEXT, migrar a ENUM ───
DO $$
DECLARE col_data_type TEXT;
BEGIN
    SELECT data_type INTO col_data_type
    FROM information_schema.columns
    WHERE table_name = 'Cita' AND column_name = 'status';
    
    IF col_data_type = 'text' THEN
        ALTER TABLE "AuditLog" DROP CONSTRAINT IF EXISTS "AuditLog_citaId_fkey";
        ALTER TABLE "PreClinicalRecord" DROP CONSTRAINT IF EXISTS "PreClinicalRecord_citaId_fkey";
        ALTER TABLE "Prescription" DROP CONSTRAINT IF EXISTS "Prescription_citaId_fkey";
        ALTER TABLE "ClinicalNote" DROP CONSTRAINT IF EXISTS "ClinicalNote_citaId_fkey";
        
        ALTER TABLE "Cita" ADD COLUMN "status_new" "citastatus";
        ALTER TABLE "Cita" ALTER COLUMN "status_new" SET DEFAULT 'SCHEDULED';
        UPDATE "Cita" SET "status_new" = "status"::citastatus WHERE "status" IS NOT NULL;
        UPDATE "Cita" SET "status_new" = 'SCHEDULED' WHERE "status_new" IS NULL;
        ALTER TABLE "Cita" DROP COLUMN "status";
        ALTER TABLE "Cita" RENAME COLUMN "status_new" TO "status";
        ALTER TABLE "Cita" ALTER COLUMN "status" SET DEFAULT 'SCHEDULED';
        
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

-- ─── 5. Agregar columnas restantes que pueden faltar ───
ALTER TABLE "Cita" ADD COLUMN IF NOT EXISTS "secretaryId" TEXT;
ALTER TABLE "Cita" ADD COLUMN IF NOT EXISTS "reminderSentAt" TIMESTAMP(3);
ALTER TABLE "Cita" ADD COLUMN IF NOT EXISTS "reminderStatus" TEXT;

-- Mensaje final
SELECT '✅ Todas las columnas están listas' as resultado_final;