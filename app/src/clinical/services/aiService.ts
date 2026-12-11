// AI service — provider-agnostic typed contract (research R-03, clinical-operations.md §6).
// Implemented via OpenRouter (OpenAI-compatible) using a free model with structured JSON output (PD-01).
// The AI is EXCLUSIVELY assistive: it organizes text, never decides (Constitution P4).
//
// FASE 2 (refactor conservador):
// - Llamada centralizada `callOpenRouter(messages)` con timeout 30s (RNF-011) y
//   reintentos 429/5xx respetando Retry-After (ya existentes, se mantienen).
// - Modelos por tarea (AITask): AI_MODEL_NOTES / AI_MODEL_VOICE, con
//   OPENROUTER_MODEL como respaldo de NOTES (validados en src/env.ts).
// - Validación Zod de la estructura de respuesta: si falla lanza
//   AIInvalidResponseError (code: "AI_INVALID_RESPONSE_ERROR").

import { env } from "wasp/server";
import { isEmptyPlaceholder } from "./aiText";
import { toAlertList } from "./fidelityAlerts";
import { z } from "zod";
import {
  validateAIVoiceCommand,
  type VoiceCommand,
} from "./voiceAssistant";
import {
  buildConsultationPrompt,
  consultationResponseSchema,
  toConsultationExtraction,
  type ConsultationExtraction,
} from "./consultationExtraction";

export type AIMode = "NOTE" | "EPICRISIS";

export interface AIStructuringInput {
  text: string;
  mode: AIMode;
}

export interface AIStructuringOutput {
  sections: {
    motivoConsulta: string | null;
    notaClinica: string | null;
    examenFisico: string | null;
    valoracionClinica: string | null;
    planIndicaciones: string | null;
  };
  unclassifiedContent: string | null;
  alertasFidelidad?: string[]; // Nueva propiedad para alertas de fidelidad (opcional)
  originalTextPreserved: boolean; // DEBE ser siempre true (RNF-004)
  confidence: number; // 0-1
}

export interface AIEpicrisisOutput {
  elements: {
    reasonForAdmission: string | null;
    relevantHistory: string | null;
    evolutionSummary: string | null;
    proceduresResults: string | null;
    validatedDiagnoses: string | null;
    conditionAtDischarge: string | null;
    followUpInstructions: string | null;
  };
  unclassifiedContent: string | null;
  alertasFidelidad?: string[]; // Nueva propiedad para alertas de fidelidad (opcional)
}

export interface AIAddendumOutput {
  sections: AIStructuringOutput["sections"];
  unclassifiedContent: string | null;
  alertasFidelidad?: string[]; // Nueva propiedad para alertas de fidelidad (opcional)
}

// Interfaz unificada del servicio de IA (Fase 2). Los métodos delegan en las
// funciones exportadas existentes para mantener compatibilidad con actions y tests.
export interface AIService {
  structureClinicalText(input: AIStructuringInput): Promise<AIStructuringOutput>;
  generateEpicrisisDraft(patientHistory: string[]): Promise<AIEpicrisisOutput>;
  generateAddendumDraft(
    originalDoc: string,
    instruction: string,
  ): Promise<AIAddendumOutput>;
}


// Maps empty/null/"null" strings to a real TypeScript null (RNF-004: original preserved as-is).
function cleanResponseString(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (isEmptyPlaceholder(s)) return null;
  return s;
}

// ───────────────────────────── VALIDACIÓN ZOD ─────────────────────────────
// Estricta en la FORMA (debe existir `sections`/`elements` como objeto con sus
// claves conocidas), tolerante en valores individuales (clave ausente → null)
// para robustez ante variaciones del modelo en vivo.

const flexibleText = z.unknown().transform((v) => cleanResponseString(v));

const noteSectionsSchema = z.object({
  motivoConsulta: flexibleText,
  notaClinica: flexibleText,
  examenFisico: flexibleText,
  valoracionClinica: flexibleText,
  planIndicaciones: flexibleText,
});

const structuredNoteResponseSchema = z.object({
  sections: noteSectionsSchema,
  unclassifiedContent: flexibleText.optional(),
  alertas_fidelidad: z.unknown().optional().transform(toAlertList),
  confidence: z.number().min(0).max(1).optional(),
});

const epicrisisElementsSchema = z.object({
  reasonForAdmission: flexibleText,
  relevantHistory: flexibleText,
  evolutionSummary: flexibleText,
  proceduresResults: flexibleText,
  validatedDiagnoses: flexibleText,
  conditionAtDischarge: flexibleText,
  followUpInstructions: flexibleText,
});

const epicrisisResponseSchema = z.object({
  elements: epicrisisElementsSchema,
  unclassifiedContent: flexibleText.optional(),
  alertas_fidelidad: z.unknown().optional().transform(toAlertList),
});

// Error controlado cuando la IA no devuelve la estructura esperada.
// La UI distingue este código del 409 de race condition sin parsear mensajes.
export class AIInvalidResponseError extends Error {
  readonly code = "AI_INVALID_RESPONSE_ERROR";
  constructor(detail?: string) {
    super(
      detail ??
        "La respuesta del asistente de IA no tuvo la estructura esperada.",
    );
    this.name = "AIInvalidResponseError";
  }
}

// Valida la respuesta cruda; registra solo rutas técnicas del fallo (sin PII).
function parseAIResponse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (!result.success) {
    const paths = result.error.issues
      .map((i) => i.path.join("."))
      .filter(Boolean)
      .slice(0, 10);
    console.error(
      `[aiService] AI_INVALID_RESPONSE_ERROR — campos fuera de estructura: ${
        paths.length > 0 ? paths.join(", ") : "(estructura raíz inválida)"
      }`,
    );
    throw new AIInvalidResponseError();
  }
  return result.data;
}

// ─────────────────────────── TRANSPORTE OpenRouter ───────────────────────────

// Tareas de IA separadas: cada una con su prompt de sistema, modelo, tiempo
// máximo y reintentos. Comparten el transporte (OpenJarvis → OpenRouter).
//   - NOTES: bitácora/nota, epicrisis y adendas. Prioriza fidelidad.
//   - VOICE: interpreta órdenes de voz. Prioriza latencia; nunca redacta
//     contenido clínico. Opt-in: solo se activa si AI_MODEL_VOICE está definido.
//   - COPILOT: copiloto conversacional para el médico; decide herramientas de
//     lectura en servidor y redacta respuestas o propuestas confirmables.
export type AITask = "NOTES" | "VOICE" | "COPILOT";

const NOTES_SYSTEM_PROMPT =
  "Eres un asistente clínico de alta precisión que estructura registros médicos en JSON. " +
  "Nunca inventes información clínica. Responde SOLO con un objeto JSON válido, sin texto adicional.";

const VOICE_SYSTEM_PROMPT =
  "Interpretas órdenes de voz de un médico dentro de una aplicación clínica. " +
  "Solo clasificas la orden y copias literalmente los fragmentos pedidos: nunca redactas, " +
  "resumes, corriges ni completas contenido clínico. Responde SOLO con un objeto JSON válido.";

const COPILOT_SYSTEM_PROMPT =
  "Eres DoctorIA, un copiloto clínico asistivo para médicos (sistema de apoyo informativo, NO decides ni diagnosticas). " +
  "Hablas español con tono de colega cercano, claro y conciso (2 a 4 frases salvo que el médico pida detalle), sin emojis ni markdown pesado. " +
  "REGLAS ESTRICTAS: " +
  "1) NUNCA inventes cifras, fechas, signos vitales, antecedentes, alergias ni medicamentos. Usa SOLO lo que conste en la conversación o en las herramientas del servidor. Si un dato falta, dilo explícitamente. " +
  "2) NUNCA emitas diagnósticos definitivos ni recetes dosis por iniciativa propia; para redactar notas, adendas o citas devuelve una propuesta estructurada para confirmación humana. " +
  "3) Si un paciente es ambiguo, pregunta al médico cuál de las opciones corresponde. " +
  "4) Responde SIEMPRE con un único objeto JSON válido según este formato exacto:\n" +
  '- Para consultar datos reales antes de responder: { "type": "CALL_TOOL", "tool": "search_authorized_patient" | "get_patient_clinical_snapshot" | "list_medico_schedule", "args": { "query"?: string, "patientId"?: string, "range"?: "today" | "upcoming" } }\n' +
  '- Para responder al médico: { "type": "FINAL", "reply": string, "resolvedPatientId"?: string | null, "proposals"?: Array<{ "kind": "NOTE_DRAFT" | "ADDENDUM_DRAFT" | "APPOINTMENT_DRAFT", "patientId": string, "citaId"?: string, "parentNoteId"?: string, "addendumReason"?: string, "originalTextDraft"?: string, "sections"?: { "motivoConsulta"?: string | null, "notaClinica"?: string | null, "examenFisico"?: string | null, "valoracionClinica"?: string | null, "planIndicaciones"?: string | null }, "scheduledAtIso"?: string, "durationMinutes"?: number, "reason"?: string }>, "suggestedFollowUps"?: string[] }';

const DEFAULT_NOTES_MODEL = "meta-llama/llama-3.3-70b-instruct:free";

interface AITaskProfile {
  systemPrompt: string;
  model: string;
  timeoutMs: number;
  maxRetries: number;
  fallbackModels: string[];
}

function getTaskProfile(task: AITask): AITaskProfile {
  if (task === "VOICE") {
    return {
      systemPrompt: VOICE_SYSTEM_PROMPT,
      model: env.AI_MODEL_VOICE ?? "",
      timeoutMs: 6_000,
      maxRetries: 0,
      fallbackModels: [],
    };
  }
  if (task === "COPILOT") {
    return {
      systemPrompt: COPILOT_SYSTEM_PROMPT,
      model:
        (env as any).AI_MODEL_COPILOT ||
        env.AI_MODEL_VOICE ||
        env.AI_MODEL_NOTES ||
        env.OPENROUTER_MODEL ||
        DEFAULT_NOTES_MODEL,
      timeoutMs: 18_000,
      maxRetries: 1,
      fallbackModels: FALLBACK_MODELS,
    };
  }
  return {
    systemPrompt: NOTES_SYSTEM_PROMPT,
    model: env.AI_MODEL_NOTES || env.OPENROUTER_MODEL || DEFAULT_NOTES_MODEL,
    // Presupuesto seguro (< 45s acumulado) para evitar 504 en Render (RNF-011).
    timeoutMs: 25_000,
    // Reintenta ante 429/5xx con backoff respetando Retry-After.
    maxRetries: 1,
    fallbackModels: FALLBACK_MODELS,
  };
}

export function isVoiceAIEnabled(): boolean {
  return Boolean(env.AI_MODEL_VOICE);
}

export function isCopilotAIEnabled(): boolean {
  return Boolean(getOpenJarvisEndpoint() || env.OPENROUTER_API_KEY);
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

function buildMessages(userPrompt: string, task: AITask = "NOTES"): ChatMessage[] {
  return [
    { role: "system", content: getTaskProfile(task).systemPrompt },
    { role: "user", content: userPrompt },
  ];
}

const FALLBACK_MODELS = [
  "meta-llama/llama-3.3-70b-instruct:free",
  "openrouter/free",
  "google/gemini-2.0-flash-exp:free",
  "qwen/qwen-2.5-72b-instruct:free",
];

async function callOpenRouterOnce(
  messages: ChatMessage[],
  modelName: string,
  timeoutMs: number,
): Promise<any> {
  const apiKey = env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY no está configurada.");
  }

  const url = "https://openrouter.ai/api/v1/chat/completions";

  const body = {
    model: modelName,
    messages,
    response_format: { type: "json_object" },
    temperature: 0,
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "https://doctoria.onrender.com",
        "X-Title": "DoctorIA",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      const retryable =
        response.status === 401 || // API key sin acceso al modelo → probar siguiente
        response.status === 429 ||
        response.status >= 500 ||
        response.status === 404; // 404 permite probar el siguiente modelo fallback
      const retryAfterHeader = response.headers.get("Retry-After");
      const retryAfterMs = retryAfterHeader
        ? Number(retryAfterHeader) * 1000
        : undefined;
      const err: any = new Error(
        `La API de OpenRouter retornó código ${response.status} para ${modelName}: ${errText}`,
      );
      err.status = response.status;
      err.retryable = retryable;
      err.retryAfterMs = Number.isFinite(retryAfterMs) ? retryAfterMs : undefined;
      throw err;
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("OpenRouter devolvió una respuesta vacía o inválida.");
    }

    try {
      return JSON.parse(content);
    } catch {
      throw new Error("OpenRouter no devolvió un JSON válido.");
    }
  } catch (error: any) {
    clearTimeout(timeoutId);
    if (error.name === "AbortError") {
      throw new Error(
        `Timeout al llamar al asistente de IA (${timeoutMs / 1000}s superados).`,
      );
    }
    throw error;
  }
}

async function callOpenRouter(
  messages: ChatMessage[],
  profile: AITaskProfile,
): Promise<any> {
  const modelQueue = Array.from(
    new Set([profile.model, ...profile.fallbackModels]),
  );

  let lastError: any;

  for (const model of modelQueue) {
    for (let attempt = 0; attempt <= profile.maxRetries; attempt++) {
      try {
        return await callOpenRouterOnce(messages, model, profile.timeoutMs);
      } catch (error: any) {
        lastError = error;
        // Si el modelo da 404 (modelo descontinuado/no disponible), pasar al siguiente modelo inmediatamente
        if (error?.status === 404) {
          console.warn(
            `[aiService] Modelo ${model} no disponible (404), probando fallback...`,
          );
          break;
        }
        if (error?.retryable && attempt < profile.maxRetries) {
          const base = error.retryAfterMs ?? 1000 * (attempt + 1);
          const wait = Math.min(base, 5000);
          await new Promise((resolve) => setTimeout(resolve, wait));
          continue;
        }
        break;
      }
    }
  }
  throw lastError;
}

// ─────────────────────────── TRANSPORTE OpenJarvis (Local / Edge AI) ───────────────────────────

function getOpenJarvisEndpoint(): string | null {
  const raw = (
    process.env.OPENJARVIS_BASE_URL || (env as any).OPENJARVIS_BASE_URL
  )?.trim();
  if (!raw) return null;
  const base = raw.replace(/\/+$/, "");
  return base.endsWith("/chat/completions")
    ? base
    : base.endsWith("/v1")
      ? `${base}/chat/completions`
      : `${base}/v1/chat/completions`;
}

async function callOpenJarvisOnce(
  messages: ChatMessage[],
  endpoint: string,
  timeoutMs: number,
): Promise<any> {
  const modelName =
    process.env.OPENJARVIS_MODEL ||
    (env as any).OPENJARVIS_MODEL ||
    env.OPENROUTER_MODEL ||
    "open-jarvis-clinical";
  const apiKey =
    process.env.OPENJARVIS_API_KEY ||
    (env as any).OPENJARVIS_API_KEY ||
    "open-jarvis-local";

  const body = {
    model: modelName,
    messages,
    response_format: { type: "json_object" },
    temperature: 0,
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "X-Title": "DoctorIA-Local",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(
        `OpenJarvis local retornó código ${response.status} para ${modelName}: ${errText}`,
      );
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("OpenJarvis devolvió una respuesta vacía o inválida.");
    }

    try {
      return JSON.parse(content);
    } catch {
      throw new Error("OpenJarvis no devolvió un JSON válido.");
    }
  } catch (error: any) {
    clearTimeout(timeoutId);
    if (error.name === "AbortError") {
      throw new Error(
        `Timeout al llamar a OpenJarvis local (${timeoutMs / 1000}s superados).`,
      );
    }
    throw error;
  }
}

// Enrutador unificado: prefiere OpenJarvis si está configurado en el entorno local;
// si no está configurado o falla, recurre a OpenRouter sin interrumpir el servicio.
async function callAIProvider(
  messages: ChatMessage[],
  task: AITask = "NOTES",
): Promise<any> {
  const profile = getTaskProfile(task);
  const openJarvisEndpoint = getOpenJarvisEndpoint();
  if (openJarvisEndpoint) {
    try {
      return await callOpenJarvisOnce(
        messages,
        openJarvisEndpoint,
        profile.timeoutMs,
      );
    } catch (localErr: any) {
      console.warn(
        `[aiService] OpenJarvis local no respondió (${localErr?.message}). Probando fallback a OpenRouter...`,
      );
      if (env.OPENROUTER_API_KEY) {
        return await callOpenRouter(messages, profile);
      }
      throw localErr;
    }
  }

  return await callOpenRouter(messages, profile);
}

// ───────────────────────────── OPERACIONES DE IA ─────────────────────────────

// Structures free clinical text into the 5 clinical sections.
export async function structureClinicalText(
  input: AIStructuringInput,
): Promise<AIStructuringOutput> {
  const prompt = `Estructura el siguiente texto libre (en español) dictado o escrito por un médico en las 5 secciones clínicas.
Devuelve EXACTAMENTE este objeto JSON (sin texto adicional):
{
  "sections": {
    "motivoConsulta": "",
    "notaClinica": "",
    "examenFisico": "",
    "valoracionClinica": "",
    "planIndicaciones": ""
  },
  "unclassifiedContent": null,
  "alertas_fidelidad": [],
  "originalTextPreserved": true,
  "confidence": 0.9
}
Reglas estrictas:
1. No inventes información clínica, diagnósticos ni prescripciones. Todo debe provenir del texto original.
2. Si para una sección no existe información en el texto original, pon obligatoriamente "" (cadena vacía).
3. Conserva intacta toda la información clínica del texto original (RNF-004).
4. "originalTextPreserved" debe ser true.
5. "confidence" es un número de 0.0 a 1.0.
6. "alertas_fidelidad": lista de ambiguedades o datos que pueden requerir revisión (ej: "dolor de cabeza" sin localización, "mejoró" sin contexto temporal). Usa [] si no hay alertas.

Texto libre clínico a estructurar:
"${input.text}"`;

  const raw = await callAIProvider(buildMessages(prompt));
  const parsed = parseAIResponse(structuredNoteResponseSchema, raw);

  const sections = parsed.sections;

  // RNF-004: la IA puede descartar texto sin señal clínica; si no clasificó NADA,
  // preservamos el texto original íntegro en notaClinica (nunca se pierde contenido).
  const nothingClassified =
    Object.values(sections).every((v) => v === null) &&
    parsed.unclassifiedContent === null;
  if (nothingClassified) {
    sections.notaClinica = input.text;
  }

  return {
    sections,
    unclassifiedContent: parsed.unclassifiedContent ?? null,
    alertasFidelidad: parsed.alertas_fidelidad ?? [],
    originalTextPreserved: true,
    confidence: typeof parsed.confidence === "number" ? parsed.confidence : 0.8,
  };
}

// Generates an epicrisis from the original texts of the clinical history.
export async function generateEpicrisisFromHistory(
  originalTexts: string[],
): Promise<AIEpicrisisOutput> {
  const notesSummary = originalTexts
    .map((t, idx) => `[Nota Clínica ${idx + 1}]:\n${t}`)
    .join("\n\n");

  const prompt = `Redacta el borrador de una Epicrisis médica sintetizando las notas provistas.
Devuelve EXACTAMENTE este objeto JSON (sin texto adicional):
{
  "elements": {
    "reasonForAdmission": "",
    "relevantHistory": "",
    "evolutionSummary": "",
    "proceduresResults": "",
    "validatedDiagnoses": "",
    "conditionAtDischarge": "",
    "followUpInstructions": ""
  },
  "unclassifiedContent": null,
  "alertas_fidelidad": []
}
Reglas estrictas:
1. No inventes datos. Si no hay información suficiente para una sección, pon "" (cadena vacía).
2. Toda la información debe ser fiel al historial provisto.
3. "alertas_fidelidad": lista de ambiguedades o datos que pueden requerir revisión. Usa [] si no hay alertas.

Historial de notas del paciente:
${notesSummary}`;

  const raw = await callAIProvider(buildMessages(prompt));
  const parsed = parseAIResponse(epicrisisResponseSchema, raw);

  return {
    elements: parsed.elements,
    unclassifiedContent: parsed.unclassifiedContent ?? null,
    alertasFidelidad: parsed.alertas_fidelidad ?? [],
  };
}

// Alias unificado (Fase 2): mismo comportamiento, nombre alineado a AIService.
export const generateEpicrisisDraft = generateEpicrisisFromHistory;

// Genera un borrador de ADENDA de nota a partir del documento confirmado y la
// instrucción del profesional. Exclusivamente asistivo: no inventa contenido.
export async function generateAddendumDraft(
  originalDoc: string,
  instruction: string,
): Promise<AIAddendumOutput> {
  const prompt = `Redacta un BORRADOR de adenda (corrección/ampliación) de una nota clínica ya confirmada.
Debes basarte ÚNICAMENTE en el documento original y en la instrucción del profesional.
Devuelve EXACTAMENTE este objeto JSON (sin texto adicional):
{
  "sections": {
    "motivoConsulta": "",
    "notaClinica": "",
    "examenFisico": "",
    "valoracionClinica": "",
    "planIndicaciones": ""
  },
  "unclassifiedContent": null,
  "alertas_fidelidad": []
}
Reglas estrictas:
1. Refleja SOLO los puntos que la instrucción pide corregir o ampliar; deja como "" las secciones que no aplican.
2. No inventes información clínica, diagnósticos ni prescripciones.
3. El texto de la adenda debe ser coherente con el documento original.
4. "alertas_fidelidad": lista de ambiguedades o datos que pueden requerir revisión. Usa [] si no hay alertas.

Documento original (confirmado):
"""
${originalDoc}
"""

Instrucción del profesional:
"${instruction}"`;

  const raw = await callAIProvider(buildMessages(prompt));
  const parsed = parseAIResponse(structuredNoteResponseSchema, raw);

  return {
    sections: parsed.sections,
    unclassifiedContent: parsed.unclassifiedContent ?? null,
    alertasFidelidad: parsed.alertas_fidelidad ?? [],
  };
}

// Propuesta de nota y medicamentos a partir de la transcripción de una
// consulta (CONS-01). Nada se guarda aquí: el médico revisa y confirma.
export async function extractConsultationFromTranscript(
  transcript: string,
): Promise<ConsultationExtraction> {
  const raw = await callAIProvider(buildMessages(buildConsultationPrompt(transcript)));
  const parsed = parseAIResponse(consultationResponseSchema, raw);
  return toConsultationExtraction(parsed, transcript);
}

// Interpreta una orden de voz (tarea VOICE). Devuelve null si la tarea está
// desactivada, falla o tarda: quien llama recurre a las reglas (parseVoiceCommand).
// No redacta contenido clínico: validateAIVoiceCommand exige que el dictado
// sea un fragmento literal de la orden.
export async function interpretVoiceCommand(
  query: string,
): Promise<VoiceCommand | null> {
  if (!isVoiceAIEnabled()) return null;

  const prompt = `Clasifica la siguiente orden de voz de un médico.
Devuelve EXACTAMENTE este objeto JSON (sin texto adicional):
{ "intent": "", "patientQuery": "", "clinicalText": "" }
Reglas estrictas:
1. "intent": "CREATE_NOTE" si pide anotar, registrar o crear una nota; "RETRIEVE" si pide un resumen, ficha o datos de un paciente; "UNKNOWN" si no es ninguna o dudas.
2. "patientQuery": el nombre o el ID (PAC-NNN) del paciente, copiado tal cual aparece en la orden.
3. "clinicalText": solo para CREATE_NOTE, el fragmento clínico a anotar copiado LITERALMENTE de la orden, sin cambiar ni añadir palabras. Si no hay, "".
4. No interpretes, resumas ni corrijas el contenido clínico.

Orden de voz:
"${query}"`;

  try {
    const raw = await callAIProvider(buildMessages(prompt, "VOICE"), "VOICE");
    return validateAIVoiceCommand(raw, query);
  } catch (error: any) {
    console.warn(
      `[aiService] Tarea VOICE no disponible (${error?.status ?? error?.name ?? "error"}), se usan reglas.`,
    );
    return null;
  }
}

const copilotProposalRawSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("NOTE_DRAFT"),
    patientId: z.string().min(1),
    citaId: z.string().optional(),
    originalTextDraft: z.string().optional(),
    sections: noteSectionsSchema.partial().optional(),
  }),
  z.object({
    kind: z.literal("ADDENDUM_DRAFT"),
    patientId: z.string().min(1),
    parentNoteId: z.string().min(1),
    addendumReason: z.string().min(1),
    sections: noteSectionsSchema.partial().optional(),
  }),
  z.object({
    kind: z.literal("APPOINTMENT_DRAFT"),
    patientId: z.string().min(1),
    scheduledAtIso: z.string().min(1),
    durationMinutes: z.number().int().min(15).max(180).optional(),
    reason: z.string().min(1),
  }),
]);

export const copilotModelStepSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("CALL_TOOL"),
    tool: z.enum([
      "search_authorized_patient",
      "get_patient_clinical_snapshot",
      "list_medico_schedule",
    ]),
    args: z
      .object({
        query: z.string().optional(),
        patientId: z.string().optional(),
        range: z.enum(["today", "upcoming"]).optional(),
      })
      .optional()
      .default({}),
  }),
  z.object({
    type: z.literal("FINAL"),
    reply: z.string().min(1),
    resolvedPatientId: z.string().nullish(),
    proposals: z.array(copilotProposalRawSchema).max(3).optional().default([]),
    suggestedFollowUps: z.array(z.string().min(1)).max(3).optional().default([]),
  }),
]);

export type CopilotModelStep = z.infer<typeof copilotModelStepSchema>;

// Ejecuta un paso del copiloto conversacional usando el transporte OpenJarvis/OpenRouter.
export async function runCopilotTurn(
  messages: Array<{ role: "user" | "assistant" | "system"; content: string }>,
): Promise<CopilotModelStep> {
  const fullMessages: ChatMessage[] = [
    { role: "system", content: COPILOT_SYSTEM_PROMPT },
    ...messages.filter((m) => m.role !== "system"),
  ];
  const raw = await callAIProvider(fullMessages, "COPILOT");
  return parseAIResponse(copilotModelStepSchema, raw);
}

// Instancia unificada (inyección simple en actions/tests).
export const aiService: AIService = {
  structureClinicalText,
  generateEpicrisisDraft,
  generateAddendumDraft,
};
