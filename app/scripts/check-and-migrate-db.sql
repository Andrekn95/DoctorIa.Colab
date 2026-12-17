-- Script de verificación y migración para base de datos de producción DoctorIA
-- Ejecutar en Supabase SQL Editor

SET search_path TO doctoria;

-- ─── 1. Verificar estado de la tabla Cita ───
SELECT 'Cita table check' as check_name;
SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns 
WHERE table_name = 'Cita' 
ORDER BY ordinal_position;

-- ─── 2. Verificar si el enum citastatus existe ───
SELECT 'citastatus enum check' as check_name;
SELECT typname as enum_name 
FROM pg_type 
WHERE typname = 'citastatus';

-- ─── 3. Verificar tabla SyntheticPatient ───
SELECT 'SyntheticPatient table check' as check_name;
SELECT 
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_name = 'SyntheticPatient' 
ORDER BY ordinal_position;

-- ─── 4. Verificar si hay usuarios de demo ───
SELECT 'Demo users check' as check_name;
SELECT COUNT(*) as user_count FROM "User" WHERE email LIKE '%@doctoria.com';

-- ─── 5. Verificar si hay pacientes sintéticos ───
SELECT 'Synthetic patients check' as check_name;
SELECT COUNT(*) as patient_count FROM "SyntheticPatient" WHERE synthetic_id LIKE 'PAC-%';

-- ─── 6. Verificar si hay slots de agenda ───
SELECT 'Slots check' as check_name;
SELECT COUNT(*) as slot_count FROM "Slot";

-- ─── 7. Verificar columna synthetic_id vs syntheticId ───
SELECT 'Column name check' as check_name;
SELECT column_name 
FROM information_schema.columns 
WHERE table_name = 'SyntheticPatient' AND column_name LIKE '%synthetic%';

-- ─── 8. Verificar si la columna status es TEXT o ENUM ───
SELECT 'Status column type' as check_name;
SELECT 
    column_name,
    data_type,
    udt_name as type_name
FROM information_schema.columns 
WHERE table_name = 'Cita' AND column_name = 'status';

-- ─── 9. Verificar migraciones pendientes ───
SELECT 'Pending migrations check' as check_name;
SELECT version, description, checksum, rolled_back_at 
FROM `_prisma_migrations` 
ORDER BY id DESC
LIMIT 10;