-- Script CRÍTICO para arreglar la tabla Cita
-- Ejecutar ESTO en Supabase SQL Editor
-- Luego hacer Manual Deploy en Render

SET search_path TO doctoria;

-- ─── 1. Asegurar que el enum citastatus existe ───
DROP TYPE IF EXISTS citastatus CASCADE;
CREATE TYPE "citastatus" AS ENUM (
    'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'NOT_STARTED'
);
SELECT '✅ Enum citastatus creado' as status;

-- ─── 2. Verificar si la columna familiarDependienteId existe ───
DO $$
DECLARE
    col_exists BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'Cita' AND column_name = 'familiarDependienteId'
    ) INTO col_exists;
    
    IF col_exists THEN
        RAISE NOTICE '✅ Columna familiarDependienteId YA EXISTE';
    ELSE
        RAISE NOTICE '❌ Agregando columna familiarDependienteId...';
        ALTER TABLE "Cita" ADD COLUMN "familiarDependienteId" TEXT;
        RAISE NOTICE '✅ Columna familiarDependienteId AGREGADA';
    END IF;
END $$;

-- ─── 3. Verificar otras columnas que pueden faltar ───
ALTER TABLE "Cita" ADD COLUMN IF NOT EXISTS "secretaryId" TEXT;
ALTER TABLE "Cita" ADD COLUMN IF NOT EXISTS "reminderSentAt" TIMESTAMP(3);
ALTER TABLE "Cita" ADD COLUMN IF NOT EXISTS "reminderStatus" TEXT;
ALTER TABLE "Cita" ADD COLUMN IF NOT EXISTS "reason" TEXT;

-- ─── 4. Si status es TEXT, migrar a ENUM ───
DO $$
DECLARE
    col_data_type TEXT;
BEGIN
    SELECT data_type INTO col_data_type
    FROM information_schema.columns
    WHERE table_name = 'Cita' AND column_name = 'status';
    
    IF col_data_type = 'text' THEN
        RAISE NOTICE 'Migrando status de TEXT a ENUM...';
        
        -- Drop constraints
        ALTER TABLE "AuditLog" DROP CONSTRAINT IF EXISTS "AuditLog_citaId_fkey";
        ALTER TABLE "PreClinicalRecord" DROP CONSTRAINT IF EXISTS "PreClinicalRecord_citaId_fkey";
        ALTER TABLE "Prescription" DROP CONSTRAINT IF EXISTS "Prescription_citaId_fkey";
        ALTER TABLE "ClinicalNote" DROP CONSTRAINT IF EXISTS "ClinicalNote_citaId_fkey";
        
        -- Migrar datos
        ALTER TABLE "Cita" ADD COLUMN "status_new" "citastatus";
        ALTER TABLE "Cita" ALTER COLUMN "status_new" SET DEFAULT 'SCHEDULED';
        UPDATE "Cita" SET "status_new" = "status"::citastatus WHERE "status" IS NOT NULL;
        UPDATE "Cita" SET "status_new" = 'SCHEDULED' WHERE "status_new" IS NULL;
        ALTER TABLE "Cita" DROP COLUMN "status";
        ALTER TABLE "Cita" RENAME COLUMN "status_new" TO "status";
        ALTER TABLE "Cita" ALTER COLUMN "status" SET DEFAULT 'SCHEDULED';
        
        -- Restore constraints
        ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_citaId_fkey" 
            FOREIGN KEY ("citaId") REFERENCES "Cita"("id") ON DELETE SET NULL ON UPDATE CASCADE;
        ALTER TABLE "PreClinicalRecord" ADD CONSTRAINT "PreClinicalRecord_citaId_fkey" 
            FOREIGN KEY ("citaId") REFERENCES "Cita"("id") ON DELETE SET NULL ON UPDATE CASCADE;
        ALTER TABLE "Prescription" ADD CONSTRAINT "Prescription_citaId_fkey" 
            FOREIGN KEY ("citaId") REFERENCES "Cita"("id") ON DELETE SET NULL ON UPDATE CASCADE;
        ALTER TABLE "ClinicalNote" ADD CONSTRAINT "ClinicalNote_citaId_fkey" 
            FOREIGN KEY ("citaId") REFERENCES "Cita"("id") ON DELETE SET NULL ON UPDATE CASCADE;
            
        RAISE NOTICE '✅ Status migrado a ENUM';
    END IF;
END $$;

-- ─── 5. Verificar columnas finales ───
SELECT 'Columnas finales de Cita' as info;
SELECT column_name, data_type, is_nullable
FROM information_schema.columns 
WHERE table_name = 'Cita' 
ORDER BY ordinal_position;

-- ─── Mensaje final ───
SELECT '✅ Base de datos corregida. Ahora haz Manual Deploy en Render' as resultado_final;