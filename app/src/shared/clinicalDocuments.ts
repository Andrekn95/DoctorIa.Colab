export const MAX_DOCUMENT_SIZE_BYTES = 5 * 1024 * 1024;

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export const CLINICAL_DOCUMENT_TYPES = [
  "ORDEN_MEDICA",
  "RECETA",
  "CERTIFICADO",
  "RESULTADO_LABORATORIO",
  "IMAGEN_DIAGNOSTICA",
  "OTRO",
] as const;
