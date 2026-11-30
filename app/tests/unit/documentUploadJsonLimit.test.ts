import { describe, expect, it, vi } from "vitest";
import express from "express";
import type { AddressInfo } from "net";
import {
  DOCUMENT_UPLOAD_PATH,
  withDocumentUploadJsonLimit,
} from "../../src/server/serverMiddleware";

async function postJson(path: string, sizeBytes: number) {
  const app = express();
  app.use(withDocumentUploadJsonLimit(express.json()));
  app.post(/.*/, (_req, res) => {
    res.sendStatus(200);
  });
  const server = app.listen(0);
  try {
    const { port } = server.address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contentBase64: "A".repeat(sizeBytes) }),
    });
    return res.status;
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

describe("límite de JSON para subida de documentos clínicos", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});

  it("acepta un documento de ~6,7 MB en base64 en la ruta de subida", async () => {
    expect(await postJson(DOCUMENT_UPLOAD_PATH, 6_700_000)).toBe(200);
  });

  it("mantiene el límite por defecto (100 KB) en el resto de rutas", async () => {
    expect(await postJson("/operations/create-clinical-note", 200_000)).toBe(413);
    expect(await postJson("/operations/create-clinical-note", 1_000)).toBe(200);
  });
});
