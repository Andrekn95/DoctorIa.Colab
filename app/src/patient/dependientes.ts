import { HttpError } from "wasp/server";
import { z } from "zod";
import { ensurePaciente } from "../clinical/services/guards";
import { createAuditEntry } from "../clinical/services/audit";
import { ensureArgsSchemaOrThrowHttpError } from "../server/validation";

const parentescoValues = [
  "HIJO",
  "HIJA",
  "CONYUGE",
  "PADRE",
  "MADRE",
  "TUTELADO",
  "OTRO",
] as const;

const dependienteFields = z.object({
  firstName: z.string().trim().min(1, "El nombre es obligatorio").max(60),
  lastName: z.string().trim().min(1, "El apellido es obligatorio").max(60),
  parentesco: z.enum(parentescoValues),
  birthDate: z.coerce.date().optional().nullable(),
  tipoDocumento: z.enum(["CEDULA", "PASAPORTE", "OTRO"]).default("CEDULA"),
  documento: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .optional()
    .nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
});

const manageFamiliarDependienteSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("create"), ...dependienteFields.shape }),
  z.object({
    mode: z.literal("update"),
    id: z.string().min(1),
    ...dependienteFields.shape,
  }),
  z.object({ mode: z.literal("deactivate"), id: z.string().min(1) }),
]);

type ManageFamiliarDependienteInput = z.infer<
  typeof manageFamiliarDependienteSchema
>;

async function findTitularForUser(context: any, userId: string) {
  const patient = await context.entities.SyntheticPatient.findFirst({
    where: { userId },
    select: { id: true, syntheticId: true },
  });
  if (!patient) {
    throw new HttpError(
      404,
      "No se encontró una ficha de paciente vinculada a tu usuario.",
    );
  }
  return patient;
}

export const listMisDependientes: any = async (_rawArgs: any, context: any) => {
  const user = ensurePaciente(context.user);
  const titular = await context.entities.SyntheticPatient.findFirst({
    where: { userId: user.id },
    select: { id: true },
  });
  if (!titular) return [];

  return await context.entities.FamiliarDependiente.findMany({
    where: { titularId: titular.id, isActive: true },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      parentesco: true,
      birthDate: true,
      tipoDocumento: true,
      documento: true,
      phone: true,
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });
};

export const manageFamiliarDependiente: any = async (
  rawArgs: any,
  context: any,
) => {
  const user = ensurePaciente(context.user);
  const data: ManageFamiliarDependienteInput = ensureArgsSchemaOrThrowHttpError(
    manageFamiliarDependienteSchema,
    rawArgs,
  );
  const titular = await findTitularForUser(context, user.id);

  if (data.mode === "deactivate") {
    const dependiente = await context.entities.FamiliarDependiente.findFirst({
      where: { id: data.id, titularId: titular.id },
      select: { id: true },
    });
    if (!dependiente) {
      throw new HttpError(404, "Dependiente no encontrado.");
    }
    await context.entities.FamiliarDependiente.update({
      where: { id: dependiente.id },
      data: { isActive: false },
    });
    await createAuditEntry({
      userId: user.id,
      action: "ADMIN_MANAGE_DATA",
      resourceType: "PATIENT",
      resourceId: titular.id,
      patientId: titular.id,
      metadata: {
        action: "DEPENDIENTE_DEACTIVATE",
        dependienteId: dependiente.id,
      },
    });
    return { success: true, dependienteId: dependiente.id };
  }

  const documento = data.documento?.trim() || null;

  // Un dependiente desactivado conserva su documento por la restricción única
  // (titularId, documento); al volver a agregarlo se reactiva esa misma fila.
  let reactivateId: string | null = null;
  if (documento) {
    const duplicate = await context.entities.FamiliarDependiente.findUnique({
      where: {
        titularId_documento: { titularId: titular.id, documento },
      },
      select: { id: true, isActive: true },
    });
    const isOtherRecord =
      duplicate && (data.mode === "create" || duplicate.id !== data.id);
    if (isOtherRecord && !duplicate.isActive && data.mode === "create") {
      reactivateId = duplicate.id;
    } else if (isOtherRecord && duplicate) {
      throw new HttpError(
        409,
        duplicate.isActive
          ? "Ya existe un dependiente con ese documento en tu grupo familiar."
          : "Ese documento pertenece a un dependiente desactivado. Agrégalo de nuevo para reactivarlo.",
      );
    }
  }

  const payload = {
    firstName: data.firstName,
    lastName: data.lastName,
    parentesco: data.parentesco,
    birthDate: data.birthDate ?? null,
    tipoDocumento: data.tipoDocumento,
    documento,
    phone: data.phone?.trim() || null,
    isActive: true,
  };

  let dependienteId: string;
  if (reactivateId) {
    await context.entities.FamiliarDependiente.update({
      where: { id: reactivateId },
      data: payload,
    });
    dependienteId = reactivateId;
  } else if (data.mode === "create") {
    const created = await context.entities.FamiliarDependiente.create({
      data: { ...payload, titularId: titular.id },
      select: { id: true },
    });
    dependienteId = created.id;
  } else {
    const existing = await context.entities.FamiliarDependiente.findFirst({
      where: { id: data.id, titularId: titular.id },
      select: { id: true },
    });
    if (!existing) {
      throw new HttpError(404, "Dependiente no encontrado.");
    }
    await context.entities.FamiliarDependiente.update({
      where: { id: existing.id },
      data: payload,
    });
    dependienteId = existing.id;
  }

  await createAuditEntry({
    userId: user.id,
    action: "ADMIN_MANAGE_DATA",
    resourceType: "PATIENT",
    resourceId: titular.id,
    patientId: titular.id,
    metadata: {
      action: reactivateId
        ? "DEPENDIENTE_REACTIVATE"
        : data.mode === "create"
          ? "DEPENDIENTE_CREATE"
          : "DEPENDIENTE_UPDATE",
      dependienteId,
    },
  });

  return { success: true, dependienteId };
};
