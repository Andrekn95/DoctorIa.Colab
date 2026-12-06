// Revisión de lo que DoctorIA armó con la conversación (CONS-01).
// Human-in-the-loop: la IA solo propone; el médico corrige, quita o añade y
// nada se guarda hasta pulsar "Guardar en la historia".

import { useState } from "react";
import { saveConsultationRecord, useAction } from "wasp/client/operations";
import { AlertTriangle, Loader2, Pill, Plus, Save, Sparkles, Trash2, X } from "lucide-react";
import { toast } from "../../client/hooks/use-toast";
import { cn } from "../../client/utils";
import { FidelityAlerts } from "../components/FidelityAlerts";
import { REQUIRED_SECTIONS, SECTION_LABELS } from "../services/noteValidation";
import type {
  ConsultationExtraction,
  ProposedMedication,
} from "../services/consultationExtraction";
import type { SaveConsultationResult } from "../consultation";

type EditableMedication = { key: string } & {
  [K in keyof ProposedMedication]: string;
};

const MEDICATION_INPUTS: { field: Exclude<keyof ProposedMedication, "medicationName">; label: string; placeholder: string }[] = [
  { field: "dose", label: "Dosis", placeholder: "500 mg" },
  { field: "frequency", label: "Frecuencia", placeholder: "cada 8 horas" },
  { field: "route", label: "Vía", placeholder: "oral" },
  { field: "duration", label: "Duración", placeholder: "7 días" },
  { field: "instructions", label: "Indicaciones", placeholder: "después de las comidas" },
];

function toEditable(m: Partial<ProposedMedication>): EditableMedication {
  return {
    key: crypto.randomUUID(),
    medicationName: m.medicationName ?? "",
    dose: m.dose ?? "",
    frequency: m.frequency ?? "",
    route: m.route ?? "",
    duration: m.duration ?? "",
    instructions: m.instructions ?? "",
  };
}

const inputClass =
  "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none placeholder:text-muted-foreground/70 focus-visible:ring-2 focus-visible:ring-ring";

export function ConsultationReview({
  citaId,
  transcript,
  extraction,
  aiAssisted,
  onCancel,
  onSaved,
  saveLabel = "Guardar en la historia",
}: {
  citaId: string;
  transcript: string;
  extraction: ConsultationExtraction;
  aiAssisted: boolean;
  onCancel: () => void;
  onSaved: (result: SaveConsultationResult) => void | Promise<void>;
  saveLabel?: string;
}) {
  const saveFn = useAction(saveConsultationRecord);
  const [sections, setSections] = useState(() =>
    Object.fromEntries(
      REQUIRED_SECTIONS.map((k) => [k, extraction.sections[k] ?? ""]),
    ) as Record<(typeof REQUIRED_SECTIONS)[number], string>,
  );
  const [medications, setMedications] = useState(() =>
    extraction.medications.map(toEditable),
  );
  const [saving, setSaving] = useState(false);

  const updateMedication = (key: string, field: keyof ProposedMedication, value: string) =>
    setMedications((prev) => prev.map((m) => (m.key === key ? { ...m, [field]: value } : m)));

  const missingName = medications.some((m) => !m.medicationName.trim());
  const isEmpty =
    REQUIRED_SECTIONS.every((k) => !sections[k].trim()) && medications.length === 0;

  const save = async () => {
    setSaving(true);
    try {
      const result = await saveFn({
        citaId,
        transcript,
        aiAssisted,
        alertasFidelidad: extraction.alertasFidelidad ?? [],
        sections,
        medications: medications.map(({ key: _key, ...m }) => m),
      });
      await onSaved(result);
    } catch (err: any) {
      toast({
        title: "No se pudo guardar",
        description: err?.message,
        variant: "destructive",
      });
      setSaving(false);
    }
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card">
      <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Sparkles className="size-4 text-wine-500" />
            Revisa la historia clínica
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {aiAssisted
              ? "DoctorIA organizó la conversación. Corrige lo que haga falta: nada se guarda hasta que lo confirmes."
              : "Completa las secciones a partir de la conversación. Nada se guarda hasta que lo confirmes."}
          </p>
          {/* Aviso de confidencialidad para cumplimiento Art. 12 LOPDP */}
          <div className="mt-2 rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-foreground">
            <strong className="font-semibold text-primary">
              Protección de datos:
            </strong>{" "}
            El dictado usa el servicio de voz del navegador; en Chrome, Google
            puede procesar el audio fuera del dispositivo. La transcripción se
            envía a OpenRouter para estructurar la nota. DoctorIA no sube ni
            almacena el audio en sus servidores; la transcripción íntegra queda
            como texto original del registro. Recuerde informar al paciente
            sobre este tratamiento (Art. 12 LOPDP).
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Volver a la conversación sin guardar"
        >
          <X className="size-4" />
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-4">
        {extraction.unclassifiedContent && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              <strong className="font-semibold">Requiere revisión:</strong>{" "}
              {extraction.unclassifiedContent}
            </span>
          </div>
        )}

        <FidelityAlerts alerts={extraction.alertasFidelidad} />

        <div className="space-y-4">
          {REQUIRED_SECTIONS.map((key) => (
            <label key={key} className="block">
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                {SECTION_LABELS[key]}
              </span>
              <textarea
                value={sections[key]}
                onChange={(e) => setSections((prev) => ({ ...prev, [key]: e.target.value }))}
                rows={key === "notaClinica" ? 4 : 2}
                placeholder="Sin información en la conversación"
                className={cn(inputClass, "mt-1 resize-y leading-relaxed")}
              />
            </label>
          ))}
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Pill className="size-4 text-wine-500" />
              Medicamentos ({medications.length})
            </h3>
            <button
              type="button"
              onClick={() => setMedications((prev) => [...prev, toEditable({})])}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-primary hover:bg-muted"
            >
              <Plus className="size-3.5" />
              Añadir
            </button>
          </div>

          {medications.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">
              No se mencionaron medicamentos. Añádelos a mano si hace falta.
            </p>
          ) : (
            <ul className="mt-3 space-y-3">
              {medications.map((m) => (
                <li key={m.key} className="rounded-xl border border-border p-3">
                  <div className="flex items-center gap-2">
                    <input
                      value={m.medicationName}
                      onChange={(e) => updateMedication(m.key, "medicationName", e.target.value)}
                      placeholder="Nombre del medicamento"
                      aria-label="Nombre del medicamento"
                      className={cn(inputClass, "font-medium")}
                    />
                    <button
                      type="button"
                      onClick={() => setMedications((prev) => prev.filter((x) => x.key !== m.key))}
                      className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      aria-label={`Quitar ${m.medicationName || "medicamento"}`}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {MEDICATION_INPUTS.map(({ field, label, placeholder }) => (
                      <label key={field} className="block">
                        <span className="text-[11px] text-muted-foreground">{label}</span>
                        <input
                          value={m[field]}
                          onChange={(e) => updateMedication(m.key, field, e.target.value)}
                          placeholder={placeholder}
                          className={cn(inputClass, "mt-0.5")}
                        />
                      </label>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3">
        {missingName && (
          <p className="mr-auto text-xs text-destructive">Falta el nombre de un medicamento.</p>
        )}
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          Volver a la conversación
        </button>
        <button
          type="button"
          onClick={save}
          disabled={saving || missingName || isEmpty}
          className="inline-flex items-center gap-2 rounded-lg bg-wine-600 px-4 py-2 text-sm font-medium text-white hover:bg-wine-700 disabled:opacity-40"
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          {saveLabel}
        </button>
      </footer>
    </section>
  );
}
