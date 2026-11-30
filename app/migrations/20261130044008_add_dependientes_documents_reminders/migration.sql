-- CreateEnum
CREATE TYPE "ClinicalDocumentType" AS ENUM ('ORDEN_MEDICA', 'RECETA', 'CERTIFICADO', 'RESULTADO_LABORATORIO', 'IMAGEN_DIAGNOSTICA', 'OTRO');

-- AlterTable
ALTER TABLE "Cita" ADD COLUMN     "familiarDependienteId" TEXT,
ADD COLUMN     "reminderSentAt" TIMESTAMP(3),
ADD COLUMN     "reminderStatus" TEXT;

-- CreateTable
CREATE TABLE "FamiliarDependiente" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "titularId" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "parentesco" TEXT NOT NULL,
    "birthDate" TIMESTAMP(3),
    "tipoDocumento" "DocumentType" NOT NULL DEFAULT 'CEDULA',
    "documento" VARCHAR(30),
    "phone" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "FamiliarDependiente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClinicalDocument" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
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

-- CreateIndex
CREATE INDEX "FamiliarDependiente_titularId_isActive_idx" ON "FamiliarDependiente"("titularId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "FamiliarDependiente_titularId_documento_key" ON "FamiliarDependiente"("titularId", "documento");

-- CreateIndex
CREATE INDEX "ClinicalDocument_patientId_createdAt_idx" ON "ClinicalDocument"("patientId", "createdAt");

-- CreateIndex
CREATE INDEX "ClinicalDocument_tipo_idx" ON "ClinicalDocument"("tipo");

-- CreateIndex
CREATE INDEX "Cita_status_scheduledAt_idx" ON "Cita"("status", "scheduledAt");

-- AddForeignKey
ALTER TABLE "Cita" ADD CONSTRAINT "Cita_familiarDependienteId_fkey" FOREIGN KEY ("familiarDependienteId") REFERENCES "FamiliarDependiente"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FamiliarDependiente" ADD CONSTRAINT "FamiliarDependiente_titularId_fkey" FOREIGN KEY ("titularId") REFERENCES "SyntheticPatient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalDocument" ADD CONSTRAINT "ClinicalDocument_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "SyntheticPatient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalDocument" ADD CONSTRAINT "ClinicalDocument_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
