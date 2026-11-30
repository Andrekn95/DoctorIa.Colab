import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("wasp/server", () => ({
  HttpError: class HttpError extends Error {
    statusCode: number;
    constructor(statusCode: number, message: string) {
      super(message);
      this.statusCode = statusCode;
    }
  },
}));

vi.mock("../../src/clinical/services/audit", () => ({
  createAuditEntry: vi.fn().mockResolvedValue(undefined),
}));

import {
  uploadClinicalDocument,
  listClinicalDocuments,
  getClinicalDocument,
  deleteClinicalDocument,
} from "../../src/clinical/documents";
import { createAuditEntry } from "../../src/clinical/services/audit";

const medico = {
  id: "medico-1",
  isMedico: true,
  isAdmin: false,
  isSecretaria: false,
  isPaciente: false,
  isActive: true,
};

const paciente = {
  id: "user-paciente-1",
  isPaciente: true,
  isMedico: false,
  isAdmin: false,
  isSecretaria: false,
  isActive: true,
};

const contentBase64 = Buffer.from("contenido de prueba").toString("base64");

function contextFor(user: any, access = true) {
  const document = {
    id: "doc-1",
    patientId: "patient-1",
    title: "Receta",
    tipo: "RECETA",
    fileName: "receta.pdf",
    mimeType: "application/pdf",
    sizeBytes: 19,
    content: Buffer.from("contenido de prueba"),
    createdAt: new Date("2026-11-30T10:00:00.000Z"),
  };
  return {
    user,
    entities: {
      MedicoPatientAccess: {
        findUnique: vi
          .fn()
          .mockResolvedValue(access ? { id: "access-1" } : null),
      },
      SyntheticPatient: {
        findFirst: vi.fn().mockResolvedValue({ id: "patient-1" }),
      },
      ClinicalDocument: {
        create: vi.fn().mockResolvedValue({
          id: "doc-1",
          title: "Receta",
          tipo: "RECETA",
          mimeType: "application/pdf",
          sizeBytes: 19,
          createdAt: document.createdAt,
        }),
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(document),
        update: vi.fn().mockResolvedValue({ id: "doc-1" }),
      },
      AuditLog: {},
    },
  };
}

afterEach(() => vi.clearAllMocks());

describe("ClinicalDocument operations", () => {
  it("sube un PDF con acceso médico y audita sin nombre de archivo", async () => {
    const context = contextFor(medico);
    const res = await uploadClinicalDocument(
      {
        patientId: "patient-1",
        title: "Receta",
        tipo: "RECETA",
        fileName: "receta.pdf",
        mimeType: "application/pdf",
        contentBase64,
      },
      context,
    );
    expect(res.success).toBe(true);
    expect(context.entities.ClinicalDocument.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ patientId: "patient-1", uploadedById: medico.id }),
      }),
    );
    expect(createAuditEntry).toHaveBeenCalledWith(
      expect.objectContaining({ action: "UPLOAD_DOCUMENT", resourceType: "DOCUMENT" }),
    );
    expect(JSON.stringify(vi.mocked(createAuditEntry).mock.calls[0][0])).not.toContain(
      "receta.pdf",
    );
  });

  it("rechaza MIME no permitido", async () => {
    const context = contextFor(medico);
    await expect(
      uploadClinicalDocument(
        {
          patientId: "patient-1",
          title: "Archivo",
          fileName: "archivo.exe",
          mimeType: "application/x-msdownload",
          contentBase64,
        },
        context,
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("rechaza a un médico sin MedicoPatientAccess", async () => {
    const context = contextFor(medico, false);
    await expect(
      uploadClinicalDocument(
        {
          patientId: "patient-1",
          title: "Receta",
          fileName: "receta.pdf",
          mimeType: "application/pdf",
          contentBase64,
        },
        context,
      ),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it("rechaza a secretaría para carga de documentos", async () => {
    const context = contextFor({ ...paciente, isSecretaria: true, isPaciente: false });
    await expect(
      uploadClinicalDocument(
        {
          patientId: "patient-1",
          title: "Receta",
          fileName: "receta.pdf",
          mimeType: "application/pdf",
          contentBase64,
        },
        context,
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("permite al paciente dueño listar y ver sus documentos", async () => {
    const context = contextFor(paciente);
    const list = await listClinicalDocuments({ patientId: "patient-1" }, context);
    expect(Array.isArray(list)).toBe(true);
    expect(context.entities.ClinicalDocument.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { patientId: "patient-1", isActive: true } }),
    );

    const doc: any = await getClinicalDocument({ documentId: "doc-1" }, context);
    expect(doc.contentBase64).toBe(contentBase64);
    expect(doc.content).toBeUndefined();
    expect(doc.patientId).toBeUndefined();
    expect(createAuditEntry).toHaveBeenCalledWith(
      expect.objectContaining({ action: "VIEW_DOCUMENT" }),
    );
  });

  it("desactiva el documento en lugar de borrarlo", async () => {
    const context = contextFor(medico);
    await deleteClinicalDocument({ documentId: "doc-1" }, context);
    expect(context.entities.ClinicalDocument.update).toHaveBeenCalledWith({
      where: { id: "doc-1" },
      data: { isActive: false },
    });
    expect(createAuditEntry).toHaveBeenCalledWith(
      expect.objectContaining({ action: "DELETE_DOCUMENT" }),
    );
  });
});
