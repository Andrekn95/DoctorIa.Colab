// Copiloto clínico conversacional (Etapa 1 — Cerebro en servidor).
// Asiste al médico con datos reales autorizados (notas confirmadas, signos
// vitales, recetas activas y citas) y devuelve respuestas conversacionales +
// tarjetas de propuesta confirmables (NUNCA escribe directamente en historia
// clínica ni modifica `ClinicalNote.originalText`, RNF-004).

import { HttpError } from "wasp/server";
import type { AskClinicalCopilot } from "wasp/server/operations";
import * as z from "zod";
import { ensureArgsSchemaOrThrowHttpError } from "../server/validation";
import {
  isCopilotAIEnabled,
  runCopilotTurn,
  type CopilotModelStep,
} from "./services/aiService";
import { createAuditEntry } from "./services/audit";
import { ensureMedico } from "./services/guards";
import { assertMedicoPatientAccess } from "./services/patientAccess";
import {
  parseVoiceCommand,
  resolvePatientMatches,
  type VoicePatientMatch,
} from "./services/voiceAssistant";

const MAX_TOOL_STEPS = 3;

const historyTurnSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(1500),
});

const askClinicalCopilotInputSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  history: z.array(historyTurnSchema).max(10).optional().default([]),
  activePatientId: z.string().trim().min(1).max(128).nullish(),
  activeCitaId: z.string().trim().min(1).max(128).nullish(),
});

export type AskClinicalCopilotInput = z.infer<
  typeof askClinicalCopilotInputSchema
>;

export type CopilotProposal =
  | {
      kind: "NOTE_DRAFT";
      patientId: string;
      syntheticId: string;
      citaId?: string;
      originalTextDraft: string;
      sections: {
        motivoConsulta: string | null;
        notaClinica: string | null;
        examenFisico: string | null;
        valoracionClinica: string | null;
        planIndicaciones: string | null;
      };
    }
  | {
      kind: "ADDENDUM_DRAFT";
      patientId: string;
      syntheticId: string;
      parentNoteId: string;
      addendumReason: string;
      sections: {
        motivoConsulta: string | null;
        notaClinica: string | null;
        examenFisico: string | null;
        valoracionClinica: string | null;
        planIndicaciones: string | null;
      };
    }
  | {
      kind: "APPOINTMENT_DRAFT";
      patientId: string;
      syntheticId: string;
      scheduledAtIso: string;
      durationMinutes: number;
      reason: string;
    };

export type AmbiguousPatientOption = {
  id: string;
  syntheticId: string;
  displayName: string;
  age: number;
};

export type AskClinicalCopilotOutput = {
  reply: string;
  resolvedPatient: {
    id: string;
    syntheticId: string;
    displayName: string;
  } | null;
  ambiguousPatients: AmbiguousPatientOption[];
  proposals: CopilotProposal[];
  suggestedFollowUps: string[];
  toolsUsed: string[];
  source: "AI_REAL_DATA" | "RULES_REAL_DATA";
  requiresValidation: true;
};

type AuthorizedPatientSummary = VoicePatientMatch & {
  bloodType?: string | null;
  heightCm?: number | null;
  weightKg?: number | null;
};

type ClinicalSnapshot = {
  patient: {
    id: string;
    syntheticId: string;
    displayName: string;
    age: number;
    sex: string;
    bloodType: string | null;
    medicalHistory: string | null;
    allergies: string | null;
  };
  confirmedNotes: Array<{
    id: string;
    createdAt: string;
    noteType: string;
    motivoConsulta: string | null;
    notaClinica: string | null;
    examenFisico: string | null;
    valoracionClinica: string | null;
    planIndicaciones: string | null;
    cie11Code: string | null;
    cie11Description: string | null;
  }>;
  latestVitals: {
    source: "VitalSign" | "PreClinicalRecord";
    createdAt: string;
    systolicBP: number;
    diastolicBP: number;
    heartRate: number;
    temperature: number;
    respiratoryRate: number;
    oxygenSaturation: number;
    weight: number;
    height: number;
    motivoConsulta?: string | null;
  } | null;
  activePrescriptions: Array<{
    id: string;
    medicationName: string;
    dose: string | null;
    frequency: string | null;
    route: string | null;
    duration: string | null;
    instructions: string | null;
  }>;
  recentCitas: Array<{
    id: string;
    scheduledAt: string;
    durationMinutes: number;
    status: string;
    reason: string | null;
  }>;
};

function calcAge(birthDate: Date): number {
  const now = new Date();
  let age = now.getFullYear() - birthDate.getFullYear();
  const m = now.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birthDate.getDate())) age--;
  return Math.max(0, age);
}

function emptySections() {
  return {
    motivoConsulta: null,
    notaClinica: null,
    examenFisico: null,
    valoracionClinica: null,
    planIndicaciones: null,
  };
}

function formatDateShort(iso: string): string {
  try {
    return new Intl.DateTimeFormat("es-EC", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

// Serializa el snapshot para el LLM SIN PII identificatoria directa (solo syntheticId, edad, sexo y contenido clínico).
function snapshotForPrompt(s: ClinicalSnapshot) {
  return {
    patientId: s.patient.id,
    syntheticId: s.patient.syntheticId,
    age: s.patient.age,
    sex: s.patient.sex,
    bloodType: s.patient.bloodType,
    medicalHistory: s.patient.medicalHistory,
    allergies: s.patient.allergies,
    latestVitals: s.latestVitals,
    activePrescriptions: s.activePrescriptions,
    confirmedNotes: s.confirmedNotes,
    recentCitas: s.recentCitas,
  };
}

// Verifica que cifras clínicas mencionadas en el reply existan en el contexto real recuperado o en la entrada del médico.
function hasUngroundedClinicalNumbers(
  reply: string,
  groundedCorpus: string,
): boolean {
  const lowerReply = reply.toLowerCase();
  const lowerCorpus = groundedCorpus.toLowerCase();

  // Presión arterial tipo 120/80
  const bpMatches = lowerReply.match(/\b\d{2,3}\/\d{2,3}\b/g) ?? [];
  for (const bp of bpMatches) {
    if (!lowerCorpus.includes(bp)) return true;
  }

  // Medidas clínicas con unidad explícita
  const unitRegex =
    /\b(\d+(?:[.,]\d+)?)\s*(?:mmhg|mg|mcg|ml|µui\/ml|uui\/ml|°c|lpm|rpm)\b/g;
  let match: RegExpExecArray | null;
  while ((match = unitRegex.exec(lowerReply)) !== null) {
    const val = match[1];
    const dotVal = val.replace(",", ".");
    if (!lowerCorpus.includes(val) && !lowerCorpus.includes(dotVal)) {
      return true;
    }
  }

  return false;
}

export const askClinicalCopilot: AskClinicalCopilot<
  AskClinicalCopilotInput,
  AskClinicalCopilotOutput
> = async (rawArgs, context) => {
  const user = ensureMedico(context.user);

  const args = ensureArgsSchemaOrThrowHttpError(
    askClinicalCopilotInputSchema,
    rawArgs,
  );

  let activePatientId = args.activePatientId ?? null;
  const activeCitaId = args.activeCitaId ?? null;

  if (activeCitaId) {
    const cita = await context.entities.Cita.findFirst({
      where: { id: activeCitaId, medicoId: user.id },
      select: { id: true, patientId: true },
    });
    if (!cita) {
      throw new HttpError(404, "Recurso no encontrado");
    }
    if (!activePatientId) {
      activePatientId = cita.patientId;
    }
  }

  if (activePatientId) {
    await assertMedicoPatientAccess(user.id, activePatientId);
  }

  // Caché de sesión por petición para no repetir lecturas ni perder entidades autorizadas.
  const toolsUsed: string[] = [];
  const snapshotCache = new Map<string, ClinicalSnapshot>();
  let resolvedPatient: AskClinicalCopilotOutput["resolvedPatient"] = null;
  let ambiguousPatients: AmbiguousPatientOption[] = [];

  const loadAuthorizedPatients = async (): Promise<AuthorizedPatientSummary[]> => {
    const rows = await context.entities.SyntheticPatient.findMany({
      where: { authorizedMedicos: { some: { medicoId: user.id } } },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        syntheticId: true,
        birthDate: true,
        sex: true,
        medicalHistory: true,
        allergies: true,
        bloodType: true,
      },
    });
    return rows as AuthorizedPatientSummary[];
  };

  const loadPatientSnapshot = async (
    patientId: string,
  ): Promise<ClinicalSnapshot | null> => {
    const cached = snapshotCache.get(patientId);
    if (cached) return cached;

    await assertMedicoPatientAccess(user.id, patientId);

    const patient = await context.entities.SyntheticPatient.findUnique({
      where: { id: patientId },
      select: {
        id: true,
        syntheticId: true,
        firstName: true,
        lastName: true,
        birthDate: true,
        sex: true,
        bloodType: true,
        medicalHistory: true,
        allergies: true,
      },
    });
    if (!patient) return null;

    const [notes, vitals, preClinicals, prescriptions, citas] = await Promise.all([
      context.entities.ClinicalNote.findMany({
        where: { patientId, status: "CONFIRMED" },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          createdAt: true,
          noteType: true,
          motivoConsulta: true,
          notaClinica: true,
          examenFisico: true,
          valoracionClinica: true,
          planIndicaciones: true,
          cie11Code: true,
          cie11Description: true,
        },
      }),
      context.entities.VitalSign.findMany({
        where: { patientId },
        orderBy: { createdAt: "desc" },
        take: 1,
      }),
      context.entities.PreClinicalRecord.findMany({
        where: { patientId },
        orderBy: { createdAt: "desc" },
        take: 1,
      }),
      context.entities.Prescription.findMany({
        where: { patientId, isActive: true },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          medicationName: true,
          dose: true,
          frequency: true,
          route: true,
          duration: true,
          instructions: true,
        },
      }),
      context.entities.Cita.findMany({
        where: { patientId, medicoId: user.id },
        orderBy: { scheduledAt: "desc" },
        take: 5,
        select: {
          id: true,
          scheduledAt: true,
          durationMinutes: true,
          status: true,
          reason: true,
        },
      }),
    ]);

    const latestVital = vitals[0] ?? null;
    const latestPre = preClinicals[0] ?? null;
    const chosenVitals =
      latestVital && (!latestPre || latestVital.createdAt >= latestPre.createdAt)
        ? {
            source: "VitalSign" as const,
            createdAt: new Date(latestVital.createdAt).toISOString(),
            systolicBP: latestVital.systolicBP,
            diastolicBP: latestVital.diastolicBP,
            heartRate: latestVital.heartRate,
            temperature: latestVital.temperature,
            respiratoryRate: latestVital.respiratoryRate,
            oxygenSaturation: latestVital.oxygenSaturation,
            weight: latestVital.weight,
            height: latestVital.height,
          }
        : latestPre
          ? {
              source: "PreClinicalRecord" as const,
              createdAt: new Date(latestPre.createdAt).toISOString(),
              systolicBP: latestPre.systolicBP,
              diastolicBP: latestPre.diastolicBP,
              heartRate: latestPre.heartRate,
              temperature: latestPre.temperature,
              respiratoryRate: latestPre.respiratoryRate,
              oxygenSaturation: latestPre.oxygenSaturation,
              weight: latestPre.weight,
              height: latestPre.height,
              motivoConsulta: latestPre.motivoConsulta,
            }
          : null;

    const snapshot: ClinicalSnapshot = {
      patient: {
        id: patient.id,
        syntheticId: patient.syntheticId,
        displayName: `${patient.firstName} ${patient.lastName}`.trim(),
        age: calcAge(new Date(patient.birthDate)),
        sex: patient.sex,
        bloodType: patient.bloodType ?? null,
        medicalHistory: patient.medicalHistory ?? null,
        allergies: patient.allergies ?? null,
      },
      confirmedNotes: notes.map((n: any) => ({
        id: n.id,
        createdAt: new Date(n.createdAt).toISOString(),
        noteType: n.noteType,
        motivoConsulta: n.motivoConsulta ?? null,
        notaClinica: n.notaClinica ?? null,
        examenFisico: n.examenFisico ?? null,
        valoracionClinica: n.valoracionClinica ?? null,
        planIndicaciones: n.planIndicaciones ?? null,
        cie11Code: n.cie11Code ?? null,
        cie11Description: n.cie11Description ?? null,
      })),
      latestVitals: chosenVitals,
      activePrescriptions: prescriptions,
      recentCitas: citas.map((c: any) => ({
        id: c.id,
        scheduledAt: new Date(c.scheduledAt).toISOString(),
        durationMinutes: c.durationMinutes,
        status: c.status,
        reason: c.reason ?? null,
      })),
    };

    snapshotCache.set(patientId, snapshot);
    return snapshot;
  };

  const loadMedicoSchedule = async (range: "today" | "upcoming" = "upcoming") => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + (range === "today" ? 1 : 7));

    const rows = await context.entities.Cita.findMany({
      where: {
        medicoId: user.id,
        scheduledAt: { gte: start, lte: end },
        status: { in: ["SCHEDULED", "IN_PROGRESS"] },
      },
      orderBy: { scheduledAt: "asc" },
      take: 12,
      select: {
        id: true,
        scheduledAt: true,
        durationMinutes: true,
        status: true,
        reason: true,
        patient: {
          select: { id: true, syntheticId: true, firstName: true, lastName: true },
        },
      },
    });

    return rows.map((r: any) => ({
      id: r.id,
      scheduledAt: new Date(r.scheduledAt).toISOString(),
      durationMinutes: r.durationMinutes,
      status: r.status,
      reason: r.reason ?? null,
      syntheticId: r.patient.syntheticId,
      patientDisplayName: `${r.patient.firstName} ${r.patient.lastName}`.trim(),
    }));
  };

  const searchPatientTool = async (query: string) => {
    const all = await loadAuthorizedPatients();
    const matches = resolvePatientMatches(all, query);
    if (matches.length === 0) {
      return { status: "NOT_FOUND" as const, candidates: [] };
    }
    if (matches.length > 1) {
      ambiguousPatients = matches.slice(0, 5).map((m) => ({
        id: m.id,
        syntheticId: m.syntheticId,
        displayName: `${m.firstName} ${m.lastName}`.trim(),
        age: calcAge(new Date(m.birthDate)),
      }));
      return {
        status: "AMBIGUOUS" as const,
        candidates: ambiguousPatients.map((c) => ({
          id: c.id,
          syntheticId: c.syntheticId,
          age: c.age,
        })),
      };
    }
    const found = matches[0];
    resolvedPatient = {
      id: found.id,
      syntheticId: found.syntheticId,
      displayName: `${found.firstName} ${found.lastName}`.trim(),
    };
    return {
      status: "FOUND" as const,
      patient: {
        id: found.id,
        syntheticId: found.syntheticId,
        age: calcAge(new Date(found.birthDate)),
        sex: found.sex,
      },
    };
  };

  // Cargar contexto inicial si hay paciente activo en pantalla.
  let activeSnapshot: ClinicalSnapshot | null = null;
  if (activePatientId) {
    activeSnapshot = await loadPatientSnapshot(activePatientId);
    if (activeSnapshot) {
      toolsUsed.push("get_patient_clinical_snapshot");
      resolvedPatient = {
        id: activeSnapshot.patient.id,
        syntheticId: activeSnapshot.patient.syntheticId,
        displayName: activeSnapshot.patient.displayName,
      };
    }
  }

  let output: AskClinicalCopilotOutput | null = null;

  // ── Camino 1: Copiloto LLM con bucle corto de herramientas reales ─────────
  if (isCopilotAIEnabled()) {
    try {
      const promptMessages: Array<{
        role: "user" | "assistant" | "system";
        content: string;
      }> = [];

      if (activeSnapshot) {
        promptMessages.push({
          role: "user",
          content:
            `[CONTEXTO_ACTIVO_DEL_PACIENTE]\n` +
            JSON.stringify(snapshotForPrompt(activeSnapshot)),
        });
      }

      for (const turn of args.history) {
        promptMessages.push({ role: turn.role, content: turn.content });
      }
      promptMessages.push({ role: "user", content: args.message });

      const groundedChunks: string[] = [
        args.message,
        ...args.history.map((h) => h.content),
      ];
      if (activeSnapshot) {
        groundedChunks.push(JSON.stringify(snapshotForPrompt(activeSnapshot)));
      }

      let finalStep: Extract<CopilotModelStep, { type: "FINAL" }> | null = null;

      for (let stepIdx = 0; stepIdx <= MAX_TOOL_STEPS; stepIdx++) {
        const step = await runCopilotTurn(promptMessages);
        if (step.type === "FINAL") {
          finalStep = step;
          break;
        }

        if (stepIdx === MAX_TOOL_STEPS) {
          break;
        }

        let toolResult: unknown;
        if (step.tool === "search_authorized_patient") {
          toolsUsed.push("search_authorized_patient");
          toolResult = await searchPatientTool(
            step.args.query?.trim() || args.message,
          );
        } else if (step.tool === "get_patient_clinical_snapshot") {
          const targetId = step.args.patientId || resolvedPatient?.id || activePatientId;
          if (!targetId) {
            toolResult = { error: "PATIENT_ID_REQUIRED" };
          } else {
            toolsUsed.push("get_patient_clinical_snapshot");
            const snap = await loadPatientSnapshot(targetId);
            if (snap) {
              resolvedPatient = {
                id: snap.patient.id,
                syntheticId: snap.patient.syntheticId,
                displayName: snap.patient.displayName,
              };
              toolResult = snapshotForPrompt(snap);
            } else {
              toolResult = { error: "NOT_FOUND" };
            }
          }
        } else if (step.tool === "list_medico_schedule") {
          toolsUsed.push("list_medico_schedule");
          const citas = await loadMedicoSchedule(step.args.range ?? "upcoming");
          // Al LLM le enviamos solo syntheticId sin nombres propios (P5).
          toolResult = citas.map((c) => ({
            id: c.id,
            scheduledAt: c.scheduledAt,
            durationMinutes: c.durationMinutes,
            status: c.status,
            reason: c.reason,
            syntheticId: c.syntheticId,
          }));
        }

        const serialized = JSON.stringify(toolResult);
        groundedChunks.push(serialized);
        promptMessages.push({
          role: "assistant",
          content: JSON.stringify(step),
        });
        promptMessages.push({
          role: "user",
          content: `[RESULTADO_HERRAMIENTA:${step.tool}]\n${serialized}`,
        });
      }

      if (finalStep) {
        if (
          finalStep.resolvedPatientId &&
          (!resolvedPatient || resolvedPatient.id !== finalStep.resolvedPatientId)
        ) {
          const verifiedSnap = await loadPatientSnapshot(
            finalStep.resolvedPatientId,
          ).catch(() => null);
          if (verifiedSnap) {
            resolvedPatient = {
              id: verifiedSnap.patient.id,
              syntheticId: verifiedSnap.patient.syntheticId,
              displayName: verifiedSnap.patient.displayName,
            };
            groundedChunks.push(JSON.stringify(snapshotForPrompt(verifiedSnap)));
          }
        }

        // Validar propuestas contra BD autorizada (sin escribir nada).
        const verifiedProposals: CopilotProposal[] = [];
        for (const p of finalStep.proposals) {
          const targetId = p.patientId || resolvedPatient?.id || activePatientId;
          if (!targetId) continue;
          const snap = await loadPatientSnapshot(targetId).catch(() => null);
          if (!snap) continue;

          if (p.kind === "NOTE_DRAFT") {
            const sec = { ...emptySections(), ...(p.sections ?? {}) };
            verifiedProposals.push({
              kind: "NOTE_DRAFT",
              patientId: snap.patient.id,
              syntheticId: snap.patient.syntheticId,
              citaId: p.citaId ?? activeCitaId ?? undefined,
              originalTextDraft: p.originalTextDraft?.trim() || args.message,
              sections: sec,
            });
          } else if (p.kind === "ADDENDUM_DRAFT") {
            const noteExists = await context.entities.ClinicalNote.findFirst({
              where: {
                id: p.parentNoteId,
                patientId: snap.patient.id,
                status: "CONFIRMED",
              },
              select: { id: true },
            });
            if (!noteExists) continue;
            const sec = { ...emptySections(), ...(p.sections ?? {}) };
            verifiedProposals.push({
              kind: "ADDENDUM_DRAFT",
              patientId: snap.patient.id,
              syntheticId: snap.patient.syntheticId,
              parentNoteId: noteExists.id,
              addendumReason: p.addendumReason,
              sections: sec,
            });
          } else if (p.kind === "APPOINTMENT_DRAFT") {
            const dt = new Date(p.scheduledAtIso);
            if (Number.isNaN(dt.getTime())) continue;
            verifiedProposals.push({
              kind: "APPOINTMENT_DRAFT",
              patientId: snap.patient.id,
              syntheticId: snap.patient.syntheticId,
              scheduledAtIso: dt.toISOString(),
              durationMinutes: p.durationMinutes ?? 30,
              reason: p.reason,
            });
          }
        }

        const groundedCorpus = groundedChunks.join("\n");
        let reply = finalStep.reply.trim();
        if (hasUngroundedClinicalNumbers(reply, groundedCorpus)) {
          reply = resolvedPatient
            ? `Detecté valores numéricos no verificados en los registros de ${resolvedPatient.displayName} (${resolvedPatient.syntheticId}). Revisa directamente la ficha o pregúntame un dato específico.`
            : "No encontré respaldo exacto en los registros clínicos para esos valores numéricos. Indícame qué dato deseas verificar.";
        }

        output = {
          reply,
          resolvedPatient,
          ambiguousPatients,
          proposals: verifiedProposals,
          suggestedFollowUps: finalStep.suggestedFollowUps ?? [],
          toolsUsed: Array.from(new Set(toolsUsed)),
          source: "AI_REAL_DATA",
          requiresValidation: true,
        };
      }
    } catch (err: any) {
      console.warn(
        `[copilot] IA no disponible (${err?.message ?? "error"}), usando respaldo sobre BD real.`,
      );
    }
  }

  // ── Camino 2: Respaldo determinista sobre BD real (cero datos mock) ──────
  if (!output) {
    output = await buildRulesRealDataResponse({
      message: args.message,
      activePatientId,
      activeCitaId,
      activeSnapshot,
      toolsUsed,
      searchPatientTool,
      loadPatientSnapshot,
      loadMedicoSchedule,
    });
  }

  await createAuditEntry({
    userId: user.id,
    action: "COPILOT_QUERY",
    resourceType: output.resolvedPatient ? "PATIENT" : "SYSTEM",
    resourceId: output.resolvedPatient?.id ?? null,
    patientId: output.resolvedPatient?.id ?? null,
    citaId: activeCitaId,
    metadata: {
      hasHistory: String(args.history.length > 0),
      toolsUsed: output.toolsUsed.join(",") || "none",
      proposalCount: String(output.proposals.length),
      source: output.source,
    },
  });

  return output;
};

async function buildRulesRealDataResponse(params: {
  message: string;
  activePatientId: string | null;
  activeCitaId: string | null;
  activeSnapshot: ClinicalSnapshot | null;
  toolsUsed: string[];
  searchPatientTool: (query: string) => Promise<
    | { status: "NOT_FOUND"; candidates: never[] }
    | {
        status: "AMBIGUOUS";
        candidates: Array<{ id: string; syntheticId: string; age: number }>;
      }
    | {
        status: "FOUND";
        patient: { id: string; syntheticId: string; age: number; sex: string };
      }
  >;
  loadPatientSnapshot: (patientId: string) => Promise<ClinicalSnapshot | null>;
  loadMedicoSchedule: (
    range?: "today" | "upcoming",
  ) => Promise<
    Array<{
      id: string;
      scheduledAt: string;
      durationMinutes: number;
      status: string;
      reason: string | null;
      syntheticId: string;
      patientDisplayName: string;
    }>
  >;
}): Promise<AskClinicalCopilotOutput> {
  const {
    message,
    activeCitaId,
    toolsUsed,
    searchPatientTool,
    loadPatientSnapshot,
    loadMedicoSchedule,
  } = params;
  const lower = message.toLowerCase();

  let resolvedPatient: AskClinicalCopilotOutput["resolvedPatient"] =
    params.activeSnapshot
      ? {
          id: params.activeSnapshot.patient.id,
          syntheticId: params.activeSnapshot.patient.syntheticId,
          displayName: params.activeSnapshot.patient.displayName,
        }
      : null;
  const ambiguousPatients: AmbiguousPatientOption[] = [];
  const proposals: CopilotProposal[] = [];
  let snapshot = params.activeSnapshot;

  // 1) Pregunta de agenda del médico
  if (
    /\b(agenda|citas|turnos|hoy|mañana|manana|próximas|proximas)\b/.test(lower) &&
    !/\b(crea|agenda|programa|reprograma|anota|nota)\b/.test(lower)
  ) {
    toolsUsed.push("list_medico_schedule");
    const range = /\bhoy\b/.test(lower) ? "today" : "upcoming";
    const citas = await loadMedicoSchedule(range);
    if (citas.length === 0) {
      return {
        reply:
          range === "today"
            ? "No tienes citas pendientes registradas para hoy."
            : "No tienes citas programadas para los próximos 7 días.",
        resolvedPatient,
        ambiguousPatients,
        proposals,
        suggestedFollowUps: ["Ver pacientes asignados"],
        toolsUsed: Array.from(new Set(toolsUsed)),
        source: "RULES_REAL_DATA",
        requiresValidation: true,
      };
    }

    const list = citas
      .slice(0, 4)
      .map(
        (c) =>
          `${formatDateShort(c.scheduledAt)} — ${c.patientDisplayName} (${c.syntheticId})${c.reason ? `: ${c.reason}` : ""}`,
      )
      .join(" | ");

    return {
      reply: `Tienes ${citas.length} cita(s) ${range === "today" ? "para hoy" : "próximas"}: ${list}.`,
      resolvedPatient,
      ambiguousPatients,
      proposals,
      suggestedFollowUps: [
        `Resumen de ${citas[0].syntheticId}`,
        "¿Qué alergias tiene el siguiente paciente?",
      ],
      toolsUsed: Array.from(new Set(toolsUsed)),
      source: "RULES_REAL_DATA",
      requiresValidation: true,
    };
  }

  // 2) Intentar resolver paciente si el mensaje menciona alguno explícitamente
  const parsed = parseVoiceCommand(message);
  let matchedExplicitPatient = false;
  if (parsed.patientQuery) {
    toolsUsed.push("search_authorized_patient");
    const searchRes = await searchPatientTool(parsed.patientQuery);
    if (searchRes.status === "AMBIGUOUS") {
      // Construir nombres para la UI consultando snapshot mínimo o devolver opciones ya recolectadas en searchPatientTool
      const options = await Promise.all(
        searchRes.candidates.map(async (c) => {
          const snap = await loadPatientSnapshot(c.id).catch(() => null);
          return {
            id: c.id,
            syntheticId: c.syntheticId,
            displayName: snap?.patient.displayName ?? c.syntheticId,
            age: c.age,
          };
        }),
      );
      const namesList = options
        .map((o) => `${o.displayName} (${o.syntheticId})`)
        .join(", ");
      return {
        reply: `Encontré varios pacientes autorizados que coinciden: ${namesList}. ¿A cuál te refieres?`,
        resolvedPatient: null,
        ambiguousPatients: options,
        proposals: [],
        suggestedFollowUps: options.map((o) => `Resumen de ${o.syntheticId}`),
        toolsUsed: Array.from(new Set(toolsUsed)),
        source: "RULES_REAL_DATA",
        requiresValidation: true,
      };
    }
    if (searchRes.status === "FOUND") {
      matchedExplicitPatient = true;
      toolsUsed.push("get_patient_clinical_snapshot");
      snapshot = await loadPatientSnapshot(searchRes.patient.id);
      if (snapshot) {
        resolvedPatient = {
          id: snapshot.patient.id,
          syntheticId: snapshot.patient.syntheticId,
          displayName: snapshot.patient.displayName,
        };
      }
    } else if (!snapshot) {
      return {
        reply: `No encontré ningún paciente autorizado que coincida con "${parsed.patientQuery}".`,
        resolvedPatient: null,
        ambiguousPatients: [],
        proposals: [],
        suggestedFollowUps: ["Ver mis próximas citas"],
        toolsUsed: Array.from(new Set(toolsUsed)),
        source: "RULES_REAL_DATA",
        requiresValidation: true,
      };
    }
  }

  if (!snapshot) {
    return {
      reply:
        "Indícame el nombre o código (ej. PAC-001) del paciente asignado que deseas consultar, o pregúntame por tus próximas citas.",
      resolvedPatient: null,
      ambiguousPatients: [],
      proposals: [],
      suggestedFollowUps: ["Ver mis próximas citas"],
      toolsUsed: Array.from(new Set(toolsUsed)),
      source: "RULES_REAL_DATA",
      requiresValidation: true,
    };
  }

  // 3) Propuesta de nota clínica (sin escribir en BD)
  if (parsed.intent === "CREATE_NOTE") {
    const rawDraft =
      matchedExplicitPatient && parsed.clinicalText?.trim()
        ? parsed.clinicalText.trim()
        : message;
    proposals.push({
      kind: "NOTE_DRAFT",
      patientId: snapshot.patient.id,
      syntheticId: snapshot.patient.syntheticId,
      citaId: activeCitaId ?? undefined,
      originalTextDraft: rawDraft,
      sections: {
        ...emptySections(),
        notaClinica: rawDraft,
      },
    });
    return {
      reply: `Preparé un borrador de nota clínica para ${snapshot.patient.displayName} (${snapshot.patient.syntheticId}). Revísalo y confírmalo para guardarlo sin alterar el texto original.`,
      resolvedPatient,
      ambiguousPatients,
      proposals,
      suggestedFollowUps: ["¿Qué alergias tiene?", "Ver recetas activas"],
      toolsUsed: Array.from(new Set(toolsUsed)),
      source: "RULES_REAL_DATA",
      requiresValidation: true,
    };
  }

  // 4) Preguntas específicas sobre el paciente real
  if (/\b(alergia|alergias)\b/.test(lower)) {
    const reply = snapshot.patient.allergies
      ? `Alergias registradas para ${snapshot.patient.displayName}: ${snapshot.patient.allergies}.`
      : `${snapshot.patient.displayName} no registra alergias conocidas en su ficha actual.`;
    return {
      reply,
      resolvedPatient,
      ambiguousPatients,
      proposals,
      suggestedFollowUps: ["Ver recetas activas", "Ver últimos signos vitales"],
      toolsUsed: Array.from(new Set(toolsUsed)),
      source: "RULES_REAL_DATA",
      requiresValidation: true,
    };
  }

  if (/\b(receta|recetas|medicamento|medicamentos|medicación|medicacion|fármaco|farmaco|toma)\b/.test(lower)) {
    if (snapshot.activePrescriptions.length === 0) {
      return {
        reply: `${snapshot.patient.displayName} no tiene prescripciones activas registradas.`,
        resolvedPatient,
        ambiguousPatients,
        proposals,
        suggestedFollowUps: ["Ver último resumen clínico", "Ver alergias"],
        toolsUsed: Array.from(new Set(toolsUsed)),
        source: "RULES_REAL_DATA",
        requiresValidation: true,
      };
    }
    const meds = snapshot.activePrescriptions
      .slice(0, 5)
      .map((rx) =>
        [rx.medicationName, rx.dose, rx.frequency].filter(Boolean).join(" "),
      )
      .join("; ");
    return {
      reply: `Recetas activas de ${snapshot.patient.displayName}: ${meds}.`,
      resolvedPatient,
      ambiguousPatients,
      proposals,
      suggestedFollowUps: ["¿Tiene alergias registradas?", "Ver última nota confirmada"],
      toolsUsed: Array.from(new Set(toolsUsed)),
      source: "RULES_REAL_DATA",
      requiresValidation: true,
    };
  }

  if (/\b(signos|vitales|presión|presion|temperatura|saturación|saturacion|pulso|frecuencia|peso)\b/.test(lower)) {
    if (!snapshot.latestVitals) {
      return {
        reply: `No constan signos vitales registrados para ${snapshot.patient.displayName}.`,
        resolvedPatient,
        ambiguousPatients,
        proposals,
        suggestedFollowUps: ["Ver última nota confirmada", "Ver recetas activas"],
        toolsUsed: Array.from(new Set(toolsUsed)),
        source: "RULES_REAL_DATA",
        requiresValidation: true,
      };
    }
    const v = snapshot.latestVitals;
    return {
      reply: `Últimos signos vitales de ${snapshot.patient.displayName} (${formatDateShort(v.createdAt)}): PA ${v.systolicBP}/${v.diastolicBP} mmHg, FC ${v.heartRate} lpm, Temp ${v.temperature} °C, SatO2 ${v.oxygenSaturation}%, Peso ${v.weight} kg.`,
      resolvedPatient,
      ambiguousPatients,
      proposals,
      suggestedFollowUps: ["Ver recetas activas", "Ver antecedentes"],
      toolsUsed: Array.from(new Set(toolsUsed)),
      source: "RULES_REAL_DATA",
      requiresValidation: true,
    };
  }

  // 5) Resumen general basado exclusivamente en BD real
  const parts: string[] = [
    `${snapshot.patient.displayName} (${snapshot.patient.syntheticId}), ${snapshot.patient.age} años (${snapshot.patient.sex}).`,
  ];
  if (snapshot.patient.allergies) {
    parts.push(`Alergias: ${snapshot.patient.allergies}.`);
  }
  if (snapshot.patient.medicalHistory) {
    parts.push(`Antecedentes: ${snapshot.patient.medicalHistory}`);
  }
  if (snapshot.latestVitals) {
    const v = snapshot.latestVitals;
    parts.push(
      `Últimos vitales: PA ${v.systolicBP}/${v.diastolicBP} mmHg, FC ${v.heartRate} lpm, SatO2 ${v.oxygenSaturation}%.`,
    );
  }
  if (snapshot.activePrescriptions.length > 0) {
    parts.push(
      `Medicación activa (${snapshot.activePrescriptions.length}): ${snapshot.activePrescriptions
        .slice(0, 3)
        .map((r) => r.medicationName)
        .join(", ")}.`,
    );
  }
  if (snapshot.confirmedNotes.length > 0) {
    const lastNote = snapshot.confirmedNotes[0];
    parts.push(
      `Última nota confirmada (${formatDateShort(lastNote.createdAt)}): ${lastNote.valoracionClinica || lastNote.notaClinica || lastNote.motivoConsulta || "sin detalle resumido"}.`,
    );
  } else {
    parts.push("Aún no registra notas confirmadas.");
  }

  return {
    reply: parts.join(" "),
    resolvedPatient,
    ambiguousPatients,
    proposals,
    suggestedFollowUps: [
      "¿Qué recetas activas tiene?",
      "¿Cuáles son sus últimos signos vitales?",
    ],
    toolsUsed: Array.from(new Set(toolsUsed)),
    source: "RULES_REAL_DATA",
    requiresValidation: true,
  };
}
