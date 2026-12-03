-- AlterTable
ALTER TABLE "ClinicalNote" ADD COLUMN     "citaId" TEXT;

-- CreateIndex
CREATE INDEX "ClinicalNote_citaId_idx" ON "ClinicalNote"("citaId");

-- AddForeignKey
ALTER TABLE "ClinicalNote" ADD CONSTRAINT "ClinicalNote_citaId_fkey" FOREIGN KEY ("citaId") REFERENCES "Cita"("id") ON DELETE SET NULL ON UPDATE CASCADE;
