-- ============================================================================
-- Reparación urgente: columna faltante familiar_dependiente_id en Cita
-- Ejecutar en Supabase -> SQL Editor (schema public)
-- Es seguro re-ejecutar (ALTER TABLE ADD COLUMN IF NOT EXISTS)
-- ============================================================================

SET search_path TO public;

-- 1. Agregar columna faltante a Cita
ALTER TABLE IF EXISTS public."Cita"
  ADD COLUMN IF NOT EXISTS familiar_dependiente_id UUID;

-- 2. Agregar clave foránea si no existe
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'Cita_familiar_dependiente_id_fkey'
      AND conrelid = 'public."Cita"'::regclass
  ) THEN
    ALTER TABLE public."Cita"
      ADD CONSTRAINT "Cita_familiar_dependiente_id_fkey"
      FOREIGN KEY (familiar_dependiente_id)
      REFERENCES public."SyntheticPatient"(id);
  END IF;
END $$;

-- 3. Crear tabla FamiliarDependiente si no existe
CREATE TABLE IF NOT EXISTS public."FamiliarDependiente" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  titular_id UUID NOT NULL REFERENCES public."SyntheticPatient"(id),
  first_name VARCHAR(255) NOT NULL,
  last_name VARCHAR(255) NOT NULL,
  parentesco VARCHAR(50) NOT NULL,
  birth_date DATE,
  tipo_documento VARCHAR(20) DEFAULT 'CEDULA',
  documento VARCHAR(50),
  phone VARCHAR(50),
  is_active BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (titular_id, documento)
);

-- 4. Índice para FamiliarDependiente
CREATE INDEX IF NOT EXISTS idx_familiar_dependiente_titular
  ON public."FamiliarDependiente"(titular_id);
CREATE INDEX IF NOT EXISTS idx_familiar_dependiente_is_active
  ON public."FamiliarDependiente"(titular_id, is_active);

-- 5. Arreglar PatientLinkRequest.patient_id si es UUID pero debería ser TEXT
-- (para coincidir con SyntheticPatient.id que puede ser TEXT en BD existente)
DO $$
BEGIN
  -- Verificar si la columna existe y es UUID
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'PatientLinkRequest'
      AND column_name = 'patient_id'
      AND data_type = 'uuid'
  ) THEN
    -- Primero eliminar la FK si existe
    ALTER TABLE public."PatientLinkRequest"
      DROP CONSTRAINT IF EXISTS "PatientLinkRequest_patient_id_fkey";
    -- Cambiar a TEXT
    ALTER TABLE public."PatientLinkRequest"
      ALTER COLUMN patient_id TYPE TEXT;
    -- Recrear FK con tipo TEXT
    ALTER TABLE public."PatientLinkRequest"
      ADD CONSTRAINT "PatientLinkRequest_patient_id_fkey"
      FOREIGN KEY (patient_id)
      REFERENCES public."SyntheticPatient"(id);
  END IF;
END $$;

-- 6. Índices útiles para Cita
CREATE INDEX IF NOT EXISTS idx_cita_medico ON public."Cita"(medico_id);
CREATE INDEX IF NOT EXISTS idx_cita_patient ON public."Cita"(patient_id);
CREATE INDEX IF NOT EXISTS idx_cita_status ON public."Cita"(status);
CREATE INDEX IF NOT EXISTS idx_cita_familiar_dependiente ON public."Cita"(familiar_dependiente_id);

-- ============================================================================
-- Fin del script
-- ============================================================================
