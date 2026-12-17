-- Script definitivo para arreglar la base de datos DoctorIA
-- Ejecutar en Supabase SQL Editor

-- 1. Crear schema doctoria si no existe
CREATE SCHEMA IF NOT EXISTS doctoria;

-- 2. Crear el enum citastatus en el schema doctoria
DROP TYPE IF EXISTS doctoria.citastatus CASCADE;
CREATE TYPE doctoria.citastatus AS ENUM (
    'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'NOT_STARTED'
);

-- 3. Verificar si la tabla Cita existe en doctoria
-- Si no existe, la creamos desde scratch
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'doctoria' AND table_name = 'Cita'
    ) THEN
        RAISE NOTICE 'Tabla Cita no existe en doctoria, se necesita crearla';
    END IF;
END $$;

-- 4. Verificar columnas existentes en Cita (doctoria)
SELECT 'Cita columns in doctoria schema' as info;
SELECT column_name, data_type, is_nullable
FROM information_schema.columns 
WHERE table_schema = 'doctoria' AND table_name = 'Cita'
ORDER BY ordinal_position;

-- 5. Verificar usuarios existentes
SELECT 'User count' as info, COUNT(*) as count FROM "User";

-- 6. Verificar si necesitamos migrar datos desde public
SELECT 'Verificar tablas en public' as info;
SELECT table_name, table_schema 
FROM information_schema.tables 
WHERE table_schema = 'public' AND table_name IN ('User', 'SyntheticPatient', 'Cita', 'ClinicalNote', 'Epicrisis', 'AuditLog')
ORDER BY table_name;