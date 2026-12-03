// Medicamentos registrados del paciente (CONS-01), de la consulta más reciente
// a la más antigua. Se usa en la consulta y en la ficha del paciente.

import { getPatientPrescriptions, useQuery } from "wasp/client/operations";
import { Link as WaspRouterLink, routes } from "wasp/client/router";
import { Loader2, Pill } from "lucide-react";

const dateFmt = new Intl.DateTimeFormat("es-EC", { day: "2-digit", month: "short", year: "numeric" });

export function PrescriptionList({ patientId }: { patientId: string }) {
  const { data, isLoading, error } = useQuery(
    getPatientPrescriptions,
    { patientId },
    { refetchOnWindowFocus: false },
  );

  if (isLoading) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Cargando medicamentos…
      </p>
    );
  }
  if (error) {
    return <p className="text-sm text-destructive">No se pudieron cargar los medicamentos.</p>;
  }
  if (!data || data.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-8 text-center">
        <Pill className="size-6 text-wine-500" />
        <p className="text-sm font-medium">Todavía no hay medicamentos registrados</p>
        <p className="max-w-sm text-xs text-muted-foreground">
          Los medicamentos que se mencionen en la consulta aparecerán aquí después de que
          revises y guardes la historia clínica.
        </p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {data.map((p) => {
        const details = [p.dose, p.frequency, p.route, p.duration].filter(Boolean).join(" · ");
        return (
          <li key={p.id} className="rounded-xl border border-border px-4 py-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <Pill className="size-4 shrink-0 text-wine-500" />
                {p.medicationName}
              </p>
              <span className="text-xs text-muted-foreground">
                {dateFmt.format(new Date(p.createdAt))} · {p.prescribedBy.fullName ?? "Profesional"}
              </span>
            </div>
            {details && <p className="mt-1 text-sm">{details}</p>}
            {p.instructions && (
              <p className="mt-1 text-xs text-muted-foreground">{p.instructions}</p>
            )}
            {p.clinicalNoteId && (
              <WaspRouterLink
                to={routes.ClinicalNoteRoute.to}
                params={{ noteId: p.clinicalNoteId }}
                target="_blank"
                className="mt-2 inline-block text-xs font-medium text-primary hover:underline"
              >
                Ver nota de la consulta
              </WaspRouterLink>
            )}
          </li>
        );
      })}
    </ul>
  );
}
