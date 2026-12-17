-- Quick verification and seed script for DoctorIA
-- Run this in Supabase SQL Editor FIRST, then restart Render

SET search_path TO doctoria;

-- ─── 1. Verificar estado de las tablas principales ───
SELECT '=== VERIFICACION DE BASE DE DATOS ===' as message;

SELECT 'Users' as table_name, COUNT(*) as count FROM "User"
UNION ALL
SELECT 'SyntheticPatient', COUNT(*) FROM "SyntheticPatient"
UNION ALL
SELECT 'Cita', COUNT(*) FROM "Cita"
UNION ALL
SELECT 'Slot', COUNT(*) FROM "Slot"
UNION ALL
SELECT 'ClinicalNote', COUNT(*) FROM "ClinicalNote"
UNION ALL
SELECT 'Epicrisis', COUNT(*) FROM "Epicrisis";

-- ─── 2. Verificar enum citastatus ───
SELECT 'citastatus enum' as info;
SELECT enum_label FROM pg_catalog.pg_enum e
JOIN pg_type t ON e.typname = 'citastatus'
ORDER BY 1;

-- ─── 3. Verificar estructura de Cita ───
SELECT 'Cita columns' as info;
SELECT column_name, data_type, is_nullable
FROM information_schema.columns 
WHERE table_name = 'Cita' 
ORDER BY ordinal_position;

-- ─── 4. Si no hay datos, insertar demo básico ───
DO $$
DECLARE
    admin_user_id TEXT;
    demo_patient_id TEXT;
BEGIN
    -- Verificar si hay usuarios
    IF (SELECT COUNT(*) FROM "User") = 0 THEN
        RAISE NOTICE 'No hay usuarios. Ejecutar seedSyntheticClinicalData desde Render.';
    ELSE
        RAISE NOTICE 'Hay % usuarios en la base', (SELECT COUNT(*) FROM "User");
    END IF;
    
    -- Verificar si hay citas
    IF (SELECT COUNT(*) FROM "Cita") = 0 THEN
        RAISE NOTICE 'No hay citas. Verificar que el seed se ejecute al reiniciar Render.';
    ELSE
        RAISE NOTICE 'Hay % citas en la base', (SELECT COUNT(*) FROM "Cita");
    END IF;
END $$;

-- ─── 5. Mensaje final ───
SELECT '✅ Verificacion completada. Si faltan datos, reiniciar Render con RUN_SYNTHETIC_SEED=true' as resultado;