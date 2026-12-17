-- Diagnóstico de base de datos DoctorIA
-- Ejecutar en Supabase SQL Editor

SET search_path TO doctoria;

-- ─── 1. Verificar estado de la tabla Cita ───
SELECT 'Cita - Estado de tabla' as info;
SELECT 
    COUNT(*) as total_citas,
    COUNT(CASE WHEN status = 'SCHEDULED' THEN 1 END) as scheduled,
    COUNT(CASE WHEN status = 'IN_PROGRESS' THEN 1 END) as in_progress,
    COUNT(CASE WHEN status = 'COMPLETED' THEN 1 END) as completed,
    COUNT(CASE WHEN status = 'CANCELLED' THEN 1 END) as cancelled
FROM "Cita";

-- ─── 2. Verificar si hay usuarios ───
SELECT 'User - Estado de tabla' as info;
SELECT 
    COUNT(*) as total_users,
    COUNT(CASE WHEN "isAdmin" = true THEN 1 END) as admin,
    COUNT(CASE WHEN "isMedico" = true THEN 1 END) as medico,
    COUNT(CASE WHEN email = 'admin@doctoria.com' THEN 1 END) as admin_doctoria
FROM "User";

-- ─── 3. Verificar pacientes sintéticos ───
SELECT 'SyntheticPatient - Estado de tabla' as info;
SELECT 
    COUNT(*) as total_patients,
    COUNT(CASE WHEN synthetic_id LIKE 'PAC-%' THEN 1 END) as pac_synthetic
FROM "SyntheticPatient";

-- ─── 4. Verificar slots de agenda ───
SELECT 'Slot - Estado de tabla' as info;
SELECT 
    COUNT(*) as total_slots,
    COUNT(CASE WHEN "isAvailable" = true THEN 1 END) as available_slots
FROM "Slot";

-- ─── 5. Probar una consulta simple como getAgenda ───
SELECT 'Agenda - Consulta de prueba' as info;
SELECT 
    c.id,
    c."scheduledAt",
    c.status,
    p.synthetic_id as patient_synthetic_id,
    m.fullName as medico_full_name
FROM "Cita" c
LEFT JOIN "SyntheticPatient" p ON c."patientId" = p.id
LEFT JOIN "User" m ON c."medicoId" = m.id
ORDER BY c."scheduledAt" DESC
LIMIT 5;

-- ─── 6. Verificar columna status tipo ───
SELECT 'Status column type' as info;
SELECT 
    column_name,
    data_type,
    udt_name as type_name
FROM information_schema.columns 
WHERE table_name = 'Cita' AND column_name = 'status';

-- ─── 7. Verificar enum citastatus ───
SELECT 'Enum citastatus values' as info;
SELECT enum_label FROM pg_catalog.pg_enum e
JOIN pg_catalog.pg_type t ON e.enumnamespace = (SELECT nspname FROM pg_namespace WHERE nspname = current_schema())
WHERE e.typname = 'citastatus'
ORDER BY 1;