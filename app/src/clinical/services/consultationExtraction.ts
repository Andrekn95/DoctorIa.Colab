// Extracción de la consulta grabada (CONS-01): de la transcripción a una
// PROPUESTA de nota clínica y medicamentos. La IA solo organiza lo dicho; el
// médico revisa y confirma antes de guardar (human-in-the-loop).
//
// Módulo puro (sin wasp/server) para poder probarlo en aislamiento.

import { z } from "zod";
import type { SectionKey } from "./noteValidation";
import { isEmptyPlaceholder } from "./aiText";
import { toAlertList } from "./fidelityAlerts";

export const MAX_TRANSCRIPT_CHARS = 30_000;

export type NoteSections = Record<SectionKey, string | null>;

export type ProposedMedication = {
  medicationName: string;
  dose: string | null;
  frequency: string | null;
  route: string | null;
  duration: string | null;
  instructions: string | null;
};

export type ConsultationExtraction = {
  sections: NoteSections;
  medications: ProposedMedication[];
  unclassifiedContent: string | null;
  alertasFidelidad?: string[]; // Nueva propiedad para alertas de fidelidad (opcional)
};

function cleanText(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (isEmptyPlaceholder(s) || ["ninguno", "ninguna"].includes(s.toLowerCase())) {
    return null;
  }
  return s;
}

const flexibleText = z.unknown().transform(cleanText);

const medicationSchema = z.object({
  medicationName: flexibleText,
  dose: flexibleText.optional(),
  frequency: flexibleText.optional(),
  route: flexibleText.optional(),
  duration: flexibleText.optional(),
  instructions: flexibleText.optional(),
});

export const consultationResponseSchema = z.object({
  sections: z.object({
    motivoConsulta: flexibleText,
    notaClinica: flexibleText,
    examenFisico: flexibleText,
    valoracionClinica: flexibleText,
    planIndicaciones: flexibleText,
  }),
  medications: z.array(z.unknown()).optional().default([]),
  unclassifiedContent: flexibleText.optional(),
  alertas_fidelidad: z.unknown().optional().transform(toAlertList),
});

export function normalizeForMatch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// La IA no puede introducir medicamentos que no se dijeron: solo se aceptan
// los que aparecen literalmente (sin tildes ni mayúsculas) en la transcripción.
// También se descartan duplicados del mismo medicamento.
export function keepLiteralMedications(
  rawItems: unknown[],
  transcript: string,
): ProposedMedication[] {
  const haystack = ` ${normalizeForMatch(transcript)} `;
  const seen = new Set<string>();
  const result: ProposedMedication[] = [];

  for (const raw of rawItems) {
    const parsed = medicationSchema.safeParse(raw);
    if (!parsed.success || !parsed.data.medicationName) continue;
    const name = parsed.data.medicationName;
    const key = normalizeForMatch(name);
    if (!key || seen.has(key) || !haystack.includes(` ${key} `)) continue;
    seen.add(key);
    result.push({
      medicationName: name,
      dose: parsed.data.dose ?? null,
      frequency: parsed.data.frequency ?? null,
      route: parsed.data.route ?? null,
      duration: parsed.data.duration ?? null,
      instructions: parsed.data.instructions ?? null,
    });
  }
  return result;
}

export function toConsultationExtraction(
  parsed: z.infer<typeof consultationResponseSchema>,
  transcript: string,
): ConsultationExtraction {
  const sections: NoteSections = { ...parsed.sections };
  const unclassifiedContent = parsed.unclassifiedContent ?? null;
  const medications = keepLiteralMedications(parsed.medications, transcript);
  const alertasFidelidad = parsed.alertas_fidelidad ?? [];

  // RNF-004: si la IA no clasificó nada, la transcripción íntegra va a la nota.
  const nothingClassified =
    Object.values(sections).every((v) => v === null) &&
    unclassifiedContent === null &&
    medications.length === 0;
  if (nothingClassified) sections.notaClinica = transcript;

  return { sections, medications, unclassifiedContent, alertasFidelidad };
}

export function buildConsultationPrompt(transcript: string): string {
  return `A continuación está la transcripción automática (por voz) de una consulta médica en español, con frases del médico y del paciente mezcladas y posibles errores de reconocimiento.
Organízala en las 5 secciones de la nota clínica y extrae los medicamentos que el médico indica o que el paciente dice tomar.
Devuelve EXACTAMENTE este objeto JSON (sin texto adicional):
{
  "sections": {
    "motivoConsulta": "",
    "notaClinica": "",
    "examenFisico": "",
    "valoracionClinica": "",
    "planIndicaciones": ""
  },
  "medications": [
    { "medicationName": "", "dose": "", "frequency": "", "route": "", "duration": "", "instructions": "" }
  ],
  "unclassifiedContent": null,
  "alertas_fidelidad": []
}
Reglas estrictas:
1. No inventes información clínica, diagnósticos, medicamentos, dosis ni tratamientos: todo debe provenir de la transcripción.
2. "motivoConsulta": por qué viene el paciente. "notaClinica": enfermedad actual y síntomas relatados. "examenFisico": hallazgos de la exploración. "valoracionClinica": impresión diagnóstica del médico. "planIndicaciones": tratamiento, exámenes, recomendaciones y controles.
3. "medicationName": el nombre del medicamento tal como se dijo en la transcripción. Deja "" en dose, frequency, route, duration o instructions si no se mencionan.
4. Si no se menciona ningún medicamento, "medications" es [].
5. Si una sección no tiene información, pon "".
6. Ignora saludos y conversación sin contenido clínico. Lo clínico que no encaje en ninguna sección va en "unclassifiedContent".
7. "alertas_fidelidad": lista de ambiguedades o datos que pueden requerir revisión (ej: "dolor de cabeza" sin localización, "mejoró" sin contexto temporal). Usa [] si no hay alertas.

Transcripción:
"""
${transcript}
"""`;
}
