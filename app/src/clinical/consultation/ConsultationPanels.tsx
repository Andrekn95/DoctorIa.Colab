// Paneles de la consulta (CONS-01): Historial clínico, Certificado médico y
// Medicamentos. ESTRUCTURA: Historial usa datos reales (getPatientHistory);
// Certificado y Medicamentos muestran el armazón y lo que ya existe en la
// ficha, a la espera de sus modelos/acciones propios.

import { useState } from "react";
import { Link as WaspRouterLink, routes } from "wasp/client/router";
import { getPatientHistory, useQuery } from "wasp/client/operations";
import { AlertTriangle, FileText, Loader2, Pill } from "lucide-react";
import type { ConsultationSession } from "../consultation";
import { cn } from "../../client/utils";

type Patient = ConsultationSession["patient"];

const dateFmt = new Intl.DateTimeFormat("es-EC", { day: "2-digit", month: "short", year: "numeric" });

const NOTE_STATUS: Record<string, string> = {
  CONFIRMED: "Confirmada",
  DRAFT_AI_ASSISTED: "Borrador IA",
  DRAFT_MANUAL: "Borrador manual",
  REVIEWED: "Revisada",
};

function PanelShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card">
      <header className="border-b border-border px-5 py-4">
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
    </section>
  );
}

export function AllergyBanner({ allergies }: { allergies: string | null }) {
  if (!allergies) return null;
  return (
    <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <span>
        <strong className="font-semibold">Alergias:</strong> {allergies}
      </span>
    </div>
  );
}

// --- Historial clínico ------------------------------------------------------

export function HistoryPanel({ patient }: { patient: Patient }) {
  const { data, isLoading, error } = useQuery(
    getPatientHistory,
    { patientId: patient.id },
    { staleTime: 60_000, refetchOnWindowFocus: false },
  );

  return (
    <PanelShell title="Historial clínico" subtitle="Notas y epicrisis anteriores, de la más reciente a la más antigua">
      <div className="flex flex-col gap-4">
        <AllergyBanner allergies={patient.allergies} />

        {patient.medicalHistory && (
          <div className="rounded-xl bg-muted/60 px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Antecedentes
            </p>
            <p className="mt-1 text-sm leading-relaxed">{patient.medicalHistory}</p>
          </div>
        )}

        {isLoading && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Cargando historial…
          </p>
        )}
        {error && (
          <p className="text-sm text-destructive">
            No se pudo cargar el historial. Vuelve a abrir esta pestaña en unos segundos.
          </p>
        )}

        {data && data.notes.length === 0 && data.epicrises.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Este paciente aún no tiene notas ni epicrisis. La nota de esta consulta será la primera.
          </p>
        )}

        {data && data.notes.length > 0 && (
          <ol className="flex flex-col gap-3">
            {data.notes.map((n) => (
              <li key={n.id} className="rounded-xl border border-border px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    {dateFmt.format(new Date(n.createdAt))} · {n.author.fullName ?? "Profesional"}
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-medium",
                      n.status === "CONFIRMED"
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "bg-amber-500/10 text-amber-700 dark:text-amber-300",
                    )}
                  >
                    {NOTE_STATUS[n.status] ?? n.status}
                  </span>
                </div>
                <p className="mt-2 line-clamp-4 text-sm leading-relaxed">{n.originalText}</p>
                <WaspRouterLink
                  to={routes.ClinicalNoteRoute.to}
                  params={{ noteId: n.id }}
                  target="_blank"
                  className="mt-2 inline-block text-xs font-medium text-primary hover:underline"
                >
                  Abrir nota en otra pestaña
                </WaspRouterLink>
              </li>
            ))}
          </ol>
        )}

        {data && data.epicrises.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Epicrisis</p>
            {data.epicrises.map((e) => (
              <div key={e.id} className="rounded-xl border border-border px-4 py-3 text-sm">
                <span className="text-xs text-muted-foreground">{dateFmt.format(new Date(e.dateTime))}</span>
                <p className="mt-1">{e.reasonForAdmission ?? "Sin motivo registrado"}</p>
                {e.validatedDiagnoses && (
                  <p className="mt-1 text-xs text-muted-foreground">Dx: {e.validatedDiagnoses}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </PanelShell>
  );
}

// --- Certificado médico -----------------------------------------------------

function ageFrom(birthDate: Date): number {
  const b = new Date(birthDate);
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
}

export function CertificatePanel({
  session,
}: {
  session: ConsultationSession;
}) {
  const { patient, medico } = session;
  const [restDays, setRestDays] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const today = dateFmt.format(new Date());

  return (
    <PanelShell
      title="Certificado médico"
      subtitle="Vista previa. Se completará con lo que se diga en la consulta; tú lo revisas antes de emitirlo."
    >
      <div className="mx-auto flex max-w-2xl flex-col gap-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground" htmlFor="cert-dx">
            Diagnóstico (CIE-11)
            <input
              id="cert-dx"
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="Pendiente: lo propondrá DoctorIA"
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground" htmlFor="cert-days">
            Días de reposo
            <input
              id="cert-days"
              inputMode="numeric"
              value={restDays}
              onChange={(e) => setRestDays(e.target.value.replace(/\D/g, "").slice(0, 3))}
              placeholder="0"
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm tabular-nums text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
        </div>

        {/* Hoja del certificado: siempre papel blanco, como el documento impreso. */}
        <article className="rounded-xl border border-border bg-white p-6 text-[13px] leading-relaxed text-[#2b2b2d] shadow-sm sm:p-8">
          <img src="/Logo1.png" alt="Hospital Vozandes Quito" className="h-10 w-auto" />
          <h3 className="mt-6 text-center text-sm font-bold uppercase tracking-[0.15em] text-[#8e183e]">
            Certificado médico
          </h3>
          <p className="mt-5">
            Quito, {today}
          </p>
          <p className="mt-3">
            Certifico que el/la paciente <strong>{patient.firstName} {patient.lastName}</strong>,
            con cédula <strong>{patient.documento ?? "—"}</strong>, de {ageFrom(patient.birthDate)} años,
            fue atendido/a en consulta externa en la fecha indicada.
          </p>
          <p className="mt-3">
            Diagnóstico: <strong>{diagnosis || "________________________"}</strong>
          </p>
          <p className="mt-3">
            Se indica reposo de <strong>{restDays || "___"}</strong> día(s) a partir de la fecha.
          </p>
          <div className="mt-12 flex flex-col items-center gap-0.5 text-center">
            <span className="h-px w-56 bg-[#58595b]" />
            <span className="mt-2 font-semibold">{medico.fullName ?? "Médico tratante"}</span>
            <span className="text-xs text-[#58595b]">{medico.specialty ?? ""}</span>
          </div>
        </article>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <span className="text-xs text-muted-foreground">La emisión y firma llegan en la siguiente fase.</span>
          <button
            type="button"
            disabled
            className="inline-flex items-center gap-2 rounded-lg bg-wine-600 px-4 py-2 text-sm font-medium text-white opacity-40"
          >
            <FileText className="size-4" />
            Emitir certificado
          </button>
        </div>
      </div>
    </PanelShell>
  );
}

// --- Medicamentos -----------------------------------------------------------

export function MedicationsPanel({ patient }: { patient: Patient }) {
  return (
    <PanelShell
      title="Medicamentos"
      subtitle="Lo que toma el paciente. Se actualizará con lo que se diga en la consulta."
    >
      <div className="flex flex-col gap-4">
        <AllergyBanner allergies={patient.allergies} />

        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-8 text-center">
          <Pill className="size-6 text-wine-500" />
          <p className="text-sm font-medium">Todavía no hay medicamentos registrados</p>
          <p className="max-w-sm text-xs text-muted-foreground">
            Cuando el paciente mencione lo que toma (nombre, dosis y frecuencia), DoctorIA lo
            añadirá aquí como borrador para que lo confirmes.
          </p>
        </div>

        {patient.medicalHistory && (
          <div className="rounded-xl bg-muted/60 px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Antecedentes registrados
            </p>
            <p className="mt-1 text-sm leading-relaxed">{patient.medicalHistory}</p>
          </div>
        )}
      </div>
    </PanelShell>
  );
}
