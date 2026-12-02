// "Volver a la consulta" (CONS-01): si el médico sale de la pantalla de
// consulta con una cita EN CURSO, este aviso le permite regresar a ella desde
// cualquier página. Desaparece al finalizar la cita (la action invalida la
// query) o cuando otro dispositivo la cambia (aviso "agendaChanged").
//
//  - variant="banner": franja bajo la barra superior del área clínica.
//  - variant="floating": píldora flotante para páginas fuera del área clínica.

import { Link as WaspRouterLink, routes } from "wasp/client/router";
import { useAuth } from "wasp/client/auth";
import { getActiveConsultation, useQuery } from "wasp/client/operations";
import { ArrowRight, Mic } from "lucide-react";
import { cn } from "../../client/utils";

export function ActiveConsultationReturn({
  variant = "banner",
}: {
  variant?: "banner" | "floating";
}) {
  const { data: user } = useAuth();
  const isMedico = Boolean(user?.isMedico && !user?.isAdmin);

  const { data: active } = useQuery(getActiveConsultation, undefined, {
    enabled: isMedico,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  if (!isMedico || !active) return null;

  const link = (
    <WaspRouterLink
      to={routes.ClinicalConsultationRoute.to}
      params={{ citaId: active.citaId }}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-[#8e183e] hover:bg-white/90",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
      )}
    >
      Volver a la consulta
      <ArrowRight className="size-4" />
    </WaspRouterLink>
  );

  if (variant === "floating") {
    return (
      <div
        role="status"
        className="fixed left-[calc(1rem+env(safe-area-inset-left,0px))] bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-2xl bg-wine-600 py-2 pl-4 pr-2 text-white shadow-xl"
      >
        <span className="size-2.5 shrink-0 rounded-full bg-white motion-safe:animate-pulse" />
        <span className="min-w-0 truncate text-sm">
          Consulta en curso · <strong>{active.patientName}</strong>
        </span>
        {link}
      </div>
    );
  }

  return (
    <div role="status" className="bg-wine-600 text-white">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 sm:px-6 lg:px-8">
        <span className="flex min-w-0 items-center gap-2 text-sm">
          <Mic className="size-4 shrink-0" />
          <span className="truncate">
            Tienes una consulta en curso con <strong>{active.patientName}</strong>
          </span>
        </span>
        {link}
      </div>
    </div>
  );
}
