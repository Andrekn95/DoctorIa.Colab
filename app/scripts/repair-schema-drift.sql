-- ============================================================================
-- Reparación idempotente de deriva de esquema (DoctorIA, schema `doctoria`).
-- Ejecutar en Supabase -> SQL Editor. Es seguro re-ejecutar (usos CREATE IF NOT EXISTS).
-- ============================================================================

SET search_path TO doctoria;

-- 1. Asegurar que el schema exista
CREATE SCHEMA IF NOT EXISTS doctoria;

-- 2. Tabla _prisma_migrations (si no existe)
CREATE TABLE IF NOT EXISTS doctoria."_prisma_migrations" (
  id VARCHAR(36) PRIMARY KEY,
  checksum VARCHAR(64) NOT NULL,
  finished_at TIMESTAMP WITH TIME ZONE,
  migration_name VARCHAR(255) NOT NULL,
  logs TEXT,
  rolled_back_at TIMESTAMP WITH TIME ZONE,
  started_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  applied_steps_count INT NOT NULL DEFAULT 0
);

-- 3. Tabla User (identidad Wasp Auth)
CREATE TABLE IF NOT EXISTS doctoria."User" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  email VARCHAR(255) UNIQUE,
  username VARCHAR(255) UNIQUE,
  is_admin BOOLEAN NOT NULL DEFAULT false,
  is_medico BOOLEAN NOT NULL DEFAULT false,
  is_secretaria BOOLEAN NOT NULL DEFAULT false,
  is_paciente BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  full_name VARCHAR(255),
  specialty VARCHAR(255),
  payment_processor_user_id VARCHAR(255) UNIQUE,
  lemon_squeezy_customer_portal_url VARCHAR(255),
  subscription_status VARCHAR(255),
  subscription_plan VARCHAR(255),
  date_paid TIMESTAMP WITH TIME ZONE,
  credits INT NOT NULL DEFAULT 3
);

-- 4. Tabla SyntheticPatient
CREATE TABLE IF NOT EXISTS doctoria."SyntheticPatient" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  user_id UUID UNIQUE,
  synthetic_id VARCHAR(50) UNIQUE NOT NULL,
  first_name VARCHAR(255) NOT NULL,
  last_name VARCHAR(255) NOT NULL,
  birth_date DATE NOT NULL,
  sex VARCHAR(10) NOT NULL,
  documento VARCHAR(50),
  document_hash VARCHAR(64),
  tipo_documento VARCHAR(20) DEFAULT 'CEDULA',
  medical_history TEXT,
  allergies TEXT
);

-- 5. Tabla MedicoPatientAccess
CREATE TABLE IF NOT EXISTS doctoria."MedicoPatientAccess" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  medico_id UUID NOT NULL REFERENCES doctoria."User"(id),
  patient_id UUID NOT NULL REFERENCES doctoria."SyntheticPatient"(id),
  granted_by_id UUID REFERENCES doctoria."User"(id),
  UNIQUE (medico_id, patient_id)
);

-- 6. Tabla Cita
CREATE TABLE IF NOT EXISTS doctoria."Cita" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  patient_id UUID NOT NULL REFERENCES doctoria."SyntheticPatient"(id),
  medico_id UUID NOT NULL REFERENCES doctoria."User"(id),
  secretary_id UUID REFERENCES doctoria."User"(id),
  status VARCHAR(50) NOT NULL DEFAULT 'SCHEDULED',
  scheduled_at TIMESTAMP WITH TIME ZONE NOT NULL,
  reason VARCHAR(500),
  familiar_dependiente_id UUID
);

-- 7. Tabla ClinicalNote
CREATE TABLE IF NOT EXISTS doctoria."ClinicalNote" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  patient_id UUID NOT NULL REFERENCES doctoria."SyntheticPatient"(id),
  author_id UUID NOT NULL REFERENCES doctoria."User"(id),
  confirmer_id UUID REFERENCES doctoria."User"(id),
  confirmed_at TIMESTAMP WITH TIME ZONE,
  original_text TEXT NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'DRAFT_MANUAL',
  note_type VARCHAR(50) NOT NULL DEFAULT 'ORIGINAL',
  parent_note_id UUID REFERENCES doctoria."ClinicalNote"(id),
  addendum_reason TEXT,
  motivo_consulta TEXT,
  nota_clinica TEXT,
  examen_fisico TEXT,
  valoracion_clinica TEXT,
  plan_indicaciones TEXT,
  unclassified_content TEXT,
  confidence NUMERIC,
  original_text_preserved BOOLEAN DEFAULT true,
  cita_id UUID REFERENCES doctoria."Cita"(id),
  cie11_code VARCHAR(50),
  cie11_description TEXT,
  cie11_uri TEXT,
  alertas_fidelidad JSONB
);

-- 8. Tabla Epicrisis
CREATE TABLE IF NOT EXISTS doctoria."Epicrisis" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMP WITH Time ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  patient_id UUID NOT NULL REFERENCES doctoria."SyntheticPatient"(id),
  author_id UUID NOT NULL REFERENCES doctoria."User"(id),
  confirmed_by_id UUID REFERENCES doctoria."User"(id),
  confirmed_at TIMESTAMP WITH TIME ZONE,
  patient_identification TEXT NOT NULL,
  reason_for_admission TEXT,
  relevant_history TEXT,
  evolution_summary TEXT,
  procedures_results TEXT,
  validated_diagnoses TEXT,
  condition_at_discharge TEXT,
  follow_up_instructions TEXT,
  responsible_professional VARCHAR(255) NOT NULL,
  date_time TIMESTAMP WITH TIME ZONE NOT NULL,
  ai_assisted BOOLEAN NOT NULL DEFAULT true,
  status VARCHAR(50) NOT NULL DEFAULT 'DRAFT_AI_ASSISTED',
  note_type VARCHAR(50) NOT NULL DEFAULT 'ORIGINAL',
  parent_epicrisis_id UUID REFERENCES doctoria."Epicrisis"(id),
  addendum_reason TEXT,
  cie11_code VARCHAR(50),
  cie11_description TEXT,
  cie11_uri TEXT,
  alertas_fidelidad JSONB
);

-- 9. Tabla AuditLog
CREATE TABLE IF NOT EXISTS doctoria."AuditLog" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  user_id UUID NOT NULL REFERENCES doctoria."User"(id),
  action VARCHAR(100) NOT NULL,
  resource_type VARCHAR(50) NOT NULL,
  resource_id VARCHAR(255),
  metadata JSONB,
  patient_id UUID REFERENCES doctoria."SyntheticPatient"(id),
  clinical_note_id UUID REFERENCES doctoria."ClinicalNote"(id),
  epicrisis_id UUID REFERENCES doctoria."Epicrisis"(id),
  cita_id UUID REFERENCES doctoria."Cita"(id)
);

-- 10. Tabla Prescription
CREATE TABLE IF NOT EXISTS doctoria."Prescription" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  patient_id UUID NOT NULL REFERENCES doctoria."SyntheticPatient"(id),
  prescribed_by_id UUID NOT NULL REFERENCES doctoria."User"(id),
  cita_id UUID REFERENCES doctoria."Cita"(id),
  clinical_note_id UUID REFERENCES doctoria."ClinicalNote"(id),
  medication_name VARCHAR(255) NOT NULL,
  dose VARCHAR(100),
  frequency VARCHAR(100),
  route VARCHAR(100),
  duration VARCHAR(100),
  instructions TEXT,
  ai_assisted BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true
);

-- 11. Tabla VitalSign
CREATE TABLE IF NOT EXISTS doctoria."VitalSign" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  patient_id UUID NOT NULL REFERENCES doctoria."SyntheticPatient"(id),
  recorded_by_id UUID NOT NULL REFERENCES doctoria."User"(id),
  cita_id UUID REFERENCES doctoria."Cita"(id),
  temperature NUMERIC,
  blood_pressure_systolic INT,
  blood_pressure_diastolic INT,
  heart_rate INT,
  respiratory_rate INT,
  oxygen_saturation NUMERIC,
  weight_kg NUMERIC,
  height_cm NUMERIC
);

-- 12. Tabla PreClinicalRecord
CREATE TABLE IF NOT EXISTS doctoria."PreClinicalRecord" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  patient_id UUID NOT NULL REFERENCES doctoria."SyntheticPatient"(id),
  recorded_by_id UUID NOT NULL REFERENCES doctoria."User"(id),
  cita_id UUID REFERENCES doctoria."Cita"(id),
  chief_complaint TEXT,
  history_present_illness TEXT,
  past_medical_history TEXT,
  medications TEXT,
  allergies TEXT,
  family_history TEXT,
  social_history TEXT
);

-- 13. Tabla FamiliarDependiente
CREATE TABLE IF NOT EXISTS doctoria."FamiliarDependiente" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  titular_id UUID NOT NULL REFERENCES doctoria."SyntheticPatient"(id),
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

-- 14. Tabla ClinicalDocument
CREATE TABLE IF NOT EXISTS doctoria."ClinicalDocument" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  patient_id UUID NOT NULL REFERENCES doctoria."SyntheticPatient"(id),
  uploaded_by_id UUID NOT NULL REFERENCES doctoria."User"(id),
  tipo VARCHAR(50) NOT NULL DEFAULT 'OTRO',
  title VARCHAR(255) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes INT NOT NULL,
  content BYTEA,
  is_active BOOLEAN NOT NULL DEFAULT true
);

-- 15. Tabla PatientLinkRequest
CREATE TABLE IF NOT EXISTS doctoria."PatientLinkRequest" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  patient_id UUID REFERENCES doctoria."SyntheticPatient"(id),
  user_id UUID NOT NULL REFERENCES doctoria."User"(id),
  reviewer_id UUID REFERENCES doctoria."User"(id),
  status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
  reviewed_at TIMESTAMP WITH TIME ZONE,
  review_notes TEXT,
  expires_at TIMESTAMP WITH TIME ZONE
);

-- 16. Tabla Auth (Wasp Auth)
CREATE TABLE IF NOT EXISTS doctoria."Auth" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES doctoria."User"(id)
);

-- 17. Tabla AuthIdentity
CREATE TABLE IF NOT EXISTS doctoria."AuthIdentity" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_id UUID NOT NULL REFERENCES doctoria."Auth"(id),
  provider_name VARCHAR(100) NOT NULL,
  provider_user_id VARCHAR(255) NOT NULL,
  provider_data JSONB,
  UNIQUE (provider_name, provider_user_id)
);

-- 18. Índices clave para performance
CREATE INDEX IF NOT EXISTS idx_user_email ON doctoria."User"(email);
CREATE INDEX IF NOT EXISTS idx_user_is_active ON doctoria."User"(is_active);
CREATE INDEX IF NOT EXISTS idx_synthetic_patient_synthetic_id ON doctoria."SyntheticPatient"(synthetic_id);
CREATE INDEX IF NOT EXISTS idx_medico_patient_access_medico ON doctoria."MedicoPatientAccess"(medico_id);
CREATE INDEX IF NOT EXISTS idx_medico_patient_access_patient ON doctoria."MedicoPatientAccess"(patient_id);
CREATE INDEX IF NOT EXISTS idx_cita_medico ON doctoria."Cita"(medico_id);
CREATE INDEX IF NOT EXISTS idx_cita_patient ON doctoria."Cita"(patient_id);
CREATE INDEX IF NOT EXISTS idx_cita_status ON doctoria."Cita"(status);
CREATE INDEX IF NOT EXISTS idx_clinical_note_patient ON doctoria."ClinicalNote"(patient_id);
CREATE INDEX IF NOT EXISTS idx_clinical_note_status ON doctoria."ClinicalNote"(status);
CREATE INDEX IF NOT EXISTS idx_clinical_note_cita ON doctoria."ClinicalNote"(cita_id);
CREATE INDEX IF NOT EXISTS idx_epicrisis_patient ON doctoria."Epicrisis"(patient_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_user ON doctoria."AuditLog"(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_resource ON doctoria."AuditLog"(resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_prescription_patient ON doctoria."Prescription"(patient_id);
CREATE INDEX IF NOT EXISTS idx_prescription_cita ON doctoria."Prescription"(cita_id);
CREATE INDEX IF NOT EXISTS idx_familiar_dependiente_titular ON doctoria."FamiliarDependiente"(titular_id);

-- ============================================================================
-- Fin del script
-- ============================================================================
