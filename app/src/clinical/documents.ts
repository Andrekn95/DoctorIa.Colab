import { HttpError } from "wasp/server";
import { z } from "zod";
import { ensureMedico, ensureRole, getActiveClinicalRole } from "./services/guards";
import { createAuditEntry } from "./services/audit";
import { ensureArgsSchemaOrThrowHttpError } from "../server/validation";
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  CLINICAL_DOCUMENT_TYPES,
  MAX_DOCUMENT_SIZE_BYTES,
} from "../shared/clinicalDocuments";

const uploadDocumentSchema = z.object({
  patientId: z.string().min(1),
  title: z.string().trim().min(1).max(120),
  tipo: z.enum(CLINICAL_DOCUMENT_TYPES).default("OTRO"),
  fileName: z.string().trim().min(1).max(180),
  mimeType: z.enum(ALLOWED_DOCUMENT_MIME_TYPES),
  contentBase64: z.string().min(1),
});

const documentIdSchema = z.object({ documentId: z.string().min(1) });
const patientIdSchema = z.object({ patientId: z.string().min(1) });

function decodeContent(contentBase64: string): Buffer {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(contentBase64.replace(/\s/g, ""))) {
    throw new HttpError(400, "El contenido del documento no es válido.");
  }
  const buffer = Buffer.from(contentBase64, "base64");
  if (buffer.length === 0 || buffer.length > MAX_DOCUMENT_SIZE_BYTES) {
    throw new HttpError(
      400,
      "El documento debe tener entre 1 byte y 5 MB de tamaño.",
    );
  }
  return buffer;
}

async function assertMedicoAccess(context: any, medicoId: string, patientId: string) {
  const access = await context.entities.MedicoPatientAccess.findUnique({
    where: { medicoId_patientId: { medicoId, patientId } },
    select: { id: true },
  });
  if (!access) {
    throw new HttpError(404, "Recurso no encontrado");
  }
}

async function assertDocumentReader(
  context: any,
  user: any,
  patientId: string,
): Promise<"medico" | "paciente"> {
  ensureRole(user, "medico", "paciente");
  const role = getActiveClinicalRole(user);
  if (role === "medico") {
    await assertMedicoAccess(context, user.id, patientId);
    return "medico";
  }
  const ownPatient = await context.entities.SyntheticPatient.findFirst({
    where: { id: patientId, userId: user.id },
    select: { id: true },
  });
  if (!ownPatient) {
    throw new HttpError(404, "Recurso no encontrado");
  }
  return "paciente";
}

export const uploadClinicalDocument: any = async (
  rawArgs: any,
  context: any,
) => {
  const user = ensureMedico(context.user);
  const data = ensureArgsSchemaOrThrowHttpError(uploadDocumentSchema, rawArgs);
  await assertMedicoAccess(context, user.id, data.patientId);

  const content = decodeContent(data.contentBase64);

  const document = await context.entities.ClinicalDocument.create({
    data: {
      patientId: data.patientId,
      uploadedById: user.id,
      tipo: data.tipo,
      title: data.title,
      fileName: data.fileName,
      mimeType: data.mimeType,
      sizeBytes: content.length,
      content,
      isActive: true,
    },
    select: {
      id: true,
      title: true,
      tipo: true,
      mimeType: true,
      sizeBytes: true,
      createdAt: true,
    },
  });

  await createAuditEntry({
    userId: user.id,
    action: "UPLOAD_DOCUMENT",
    resourceType: "DOCUMENT",
    resourceId: document.id,
    patientId: data.patientId,
    metadata: {
      action: "CLINICAL_DOCUMENT_UPLOAD",
      documentId: document.id,
      patientId: data.patientId,
      mimeType: document.mimeType,
      sizeBytes: String(document.sizeBytes),
    },
  });

  return { success: true, document };
};

export const listClinicalDocuments: any = async (
  rawArgs: any,
  context: any,
) => {
  const { patientId } = ensureArgsSchemaOrThrowHttpError(
    patientIdSchema,
    rawArgs,
  );
  await assertDocumentReader(context, context.user, patientId);

  return await context.entities.ClinicalDocument.findMany({
    where: { patientId, isActive: true },
    select: {
      id: true,
      title: true,
      tipo: true,
      fileName: true,
      mimeType: true,
      sizeBytes: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
};

export const getClinicalDocument: any = async (
  rawArgs: any,
  context: any,
) => {
  const { documentId } = ensureArgsSchemaOrThrowHttpError(
    documentIdSchema,
    rawArgs,
  );
  const document = await context.entities.ClinicalDocument.findFirst({
    where: { id: documentId, isActive: true },
    select: {
      id: true,
      patientId: true,
      title: true,
      tipo: true,
      fileName: true,
      mimeType: true,
      sizeBytes: true,
      content: true,
      createdAt: true,
    },
  });
  if (!document) {
    throw new HttpError(404, "Documento no encontrado");
  }

  await assertDocumentReader(context, context.user, document.patientId);

  await createAuditEntry({
    userId: context.user.id,
    action: "VIEW_DOCUMENT",
    resourceType: "DOCUMENT",
    resourceId: document.id,
    patientId: document.patientId,
    metadata: {
      action: "CLINICAL_DOCUMENT_VIEW",
      documentId: document.id,
      patientId: document.patientId,
      mimeType: document.mimeType,
      sizeBytes: String(document.sizeBytes),
    },
  });

  const { content, patientId: _patientId, ...metadata } = document;
  return {
    ...metadata,
    contentBase64: Buffer.from(content as Buffer | Uint8Array).toString("base64"),
  };
};

export const deleteClinicalDocument: any = async (
  rawArgs: any,
  context: any,
) => {
  const user = ensureMedico(context.user);
  const { documentId } = ensureArgsSchemaOrThrowHttpError(
    documentIdSchema,
    rawArgs,
  );
  const document = await context.entities.ClinicalDocument.findFirst({
    where: { id: documentId, isActive: true },
    select: { id: true, patientId: true, mimeType: true, sizeBytes: true },
  });
  if (!document) {
    throw new HttpError(404, "Documento no encontrado");
  }
  await assertMedicoAccess(context, user.id, document.patientId);

  await context.entities.ClinicalDocument.update({
    where: { id: document.id },
    data: { isActive: false },
  });

  await createAuditEntry({
    userId: user.id,
    action: "DELETE_DOCUMENT",
    resourceType: "DOCUMENT",
    resourceId: document.id,
    patientId: document.patientId,
    metadata: {
      action: "CLINICAL_DOCUMENT_DELETE",
      documentId: document.id,
      patientId: document.patientId,
      mimeType: document.mimeType,
      sizeBytes: String(document.sizeBytes),
    },
  });

  return { success: true };
};
