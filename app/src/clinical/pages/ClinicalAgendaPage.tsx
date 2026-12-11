import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Link as WaspRouterLink, routes } from "wasp/client/router";
import { useAction, useQuery } from "wasp/client/operations";
import {
  getAgenda,
  updateCitaStatus,
  confirmPatientAppointment,
} from "wasp/client/operations";
import { useAuth } from "wasp/client/auth";
import {
  Activity,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  FileCheck2,
  MessagesSquare,
  PhoneMissed,
  Plus,
  ShieldAlert,
  UserRound,
  Users,
  XCircle,
} from "lucide-react";
import { generateIcsFile, downloadIcsFile } from "../../shared/utils/icsGenerator";
import { Button } from "../../client/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../client/components/ui/card";
import { Badge } from "../../client/components/ui/badge";
import { toast } from "../../client/hooks/use-toast";
import { citaStatusLabel } from "../services/statusLabels";
import { NewAppointmentModal } from "../components/NewAppointmentModal";
import { RoleGuard } from "../../client/components/RoleGuard";
import type { AppointmentDraft } from "../../client/voice/appointmentDraft";
import { EditAppointmentModal } from "../components/EditAppointmentModal";
import { ClinicalCalendarView } from "../components/ClinicalCalendarView";
import { CitaBadge, initialsOf } from "../components/CitaBadge";

import { useConfirm } from "../../client/hooks/use-confirm";

// === COMPONENTE MetricTile ===
function MetricTile({
  value,
  label,
  color,
  active,
  onClick,
}: {
  value: number | string;
  label: string;
  color: "sky" | "amber" | "blue" | "emerald";
  active?: boolean;
  onClick?: () => void;
}) {
  const colorStyles = {
    sky: active
      ? "border-wine-400/70 bg-wine-500/20 text-wine-300 shadow-[0_0_18px_rgba(224,72,121,0.25)] ring-1 ring-wine-400/50"
      : "border-outline-variant/60 bg-surface/50 hover:border-wine-400/50 hover:bg-wine-500/10",
    amber: active
      ? "border-amber-400/70 bg-amber-500/20 text-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.25)] ring-1 ring-amber-400/50"
      : "border-outline-variant/60 bg-surface/50 hover:border-amber-400/50 hover:bg-amber-500/10",
    blue: active
      ? "border-wine-400/70 bg-wine-500/20 text-wine-300 shadow-[0_0_18px_rgba(224,72,121,0.25)] ring-1 ring-wine-400/50"
      : "border-outline-variant/60 bg-surface/50 hover:border-wine-400/50 hover:bg-wine-500/10",
    emerald: active
      ? "border-emerald-400/70 bg-emerald-500/20 text-emerald-300 shadow-[0_0_18px_rgba(52,211,153,0.25)] ring-1 ring-emerald-400/50"
      : "border-outline-variant/60 bg-surface/50 hover:border-emerald-400/50 hover:bg-emerald-500/10",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group w-full rounded-xl border p-3.5 text-center backdrop-blur-md shadow-sm transition-all duration-200 cursor-pointer active:scale-[0.98] ${colorStyles[color]}`}
    >
      <p className="text-2xl font-bold tracking-tight text-foreground">{value}</p>
      <p className="mono-label text-[10px] uppercase tracking-wider text-muted-foreground mt-0.5 group-hover:text-foreground">
        {label}
      </p>
    </button>
  );
}

export function ClinicalAgendaPage() {
  return (
    <RoleGuard allowedRoles={["medico", "secretaria", "admin"]}>
      <ClinicalAgendaPageContent />
    </RoleGuard>
  );
}

function ClinicalAgendaPageContent() {
  const { data: user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showNewCita, setShowNewCita] = useState(
    () => searchParams.get("new") === "1",
  );
  const [editingCita, setEditingCita] = useState<any | null>(null);
  const [displayMode, setDisplayMode] = useState<"calendar" | "list">("calendar");
  const [selectedNewCitaDate, setSelectedNewCitaDate] = useState<Date | undefined>(undefined);
  const [voiceDraft, setVoiceDraft] = useState<AppointmentDraft | null>(null);
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "SCHEDULED" | "IN_PROGRESS" | "COMPLETED"
  >(() => {
    const s = searchParams.get("status");
    return s === "SCHEDULED" || s === "IN_PROGRESS" || s === "COMPLETED"
      ? s
      : "ALL";
  });

  // Parametros de URL del asistente de voz flotante (?new=1, ?draft=..., ?status=...).
  // Se eliminan al abrir el modal: si quedaran en la URL, repetir el
  // comando de voz navegaría a la misma URL y el modal no volvería a abrirse.
  useEffect(() => {
    const draftParam = searchParams.get("draft");
    if (searchParams.get("new") === "1" || draftParam) {
      setShowNewCita(true);
      if (draftParam) {
        try {
          setVoiceDraft(JSON.parse(draftParam));
        } catch {
          setVoiceDraft(null);
        }
      }
      const next = new URLSearchParams(searchParams);
      next.delete("new");
      next.delete("draft");
      setSearchParams(next, { replace: true });
    }
    const s = searchParams.get("status");
    if (s === "SCHEDULED" || s === "IN_PROGRESS" || s === "COMPLETED") {
      setStatusFilter(s);
    }
  }, [searchParams, setSearchParams]);

  const { confirm, ConfirmDialog } = useConfirm();

  const { data: agenda, isLoading, refetch } = useQuery(
    getAgenda,
    {},
    { enabled: Boolean(user), staleTime: 15_000, refetchOnWindowFocus: false },
  );
  const updateStatusFn = useAction(updateCitaStatus);
  const confirmPatientAppointmentFn = useAction(confirmPatientAppointment);

  const handleConfirmRequest = async (
    citaId: string,
    patientName: string,
    doctorName: string,
  ) => {
    setBusyId(citaId);
    try {
      await confirmPatientAppointmentFn({ citaId });
      toast({
        title: "Solicitud y Asignación Aprobadas",
        description: `La cita de ${patientName} con el Dr(a). ${doctorName} ha sido validada y la asignación médica formalizada.`,
      });
      await refetch();
    } catch (err: any) {
      toast({
        title: "Error al validar solicitud",
        description: err?.message || "No se pudo confirmar la cita.",
        variant: "destructive",
      });
    } finally {
      setBusyId(null);
    }
  };

  const runTransition = async (
    citaId: string,
    status: string,
    label: string,
  ): Promise<boolean> => {
    if (status === "IN_PROGRESS") {
      const ok = await confirm({
        title: "¿Iniciar cita?",
        description: "¿Estás seguro de proceder a la cita médica?",
        confirmText: "Proceder a cita",
        cancelText: "Cancelar",
      });
      if (!ok) return false;
    }

    setBusyId(citaId);
    try {
      await updateStatusFn({ citaId, status });
      toast({ title: label });
      // CONS-01: el médico entra directo a la consulta guiada por voz.
      if (status === "IN_PROGRESS" && user?.isMedico && !user?.isAdmin) {
        navigate(routes.ClinicalConsultationRoute.build({ params: { citaId } }));
        return true;
      }
      await refetch();
      return true;
    } catch (err: any) {
      toast({
        title: "No se pudo actualizar la cita",
        description: err?.message,
        variant: "destructive",
      });
      return false;
    } finally {
      setBusyId(null);
    }
  };

  if (!(user?.isMedico || user?.isSecretaria || user?.isAdmin)) {
    return (
      <div className="mx-auto max-w-2xl">
        <Card className="border-outline-variant">
          <CardContent className="flex items-start gap-3 p-6 text-sm">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
            <span>No tienes acceso a este módulo clínico.</span>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isMedicoView = Boolean(user.isMedico && !user.isAdmin);
  const isEnCita = (agenda?.citas ?? []).some((c: any) => c.status === "IN_PROGRESS");

  const rawActiveCitas = (agenda?.citas ?? []).filter(
    (c) => c.status === "SCHEDULED" || c.status === "IN_PROGRESS",
  );
  const historyCitas = (agenda?.citas ?? []).filter(
    (c) => c.status !== "SCHEDULED" && c.status !== "IN_PROGRESS",
  );

  const pendingPatientRequests = (agenda?.citas ?? []).filter(
    (c: any) => c.status === "SCHEDULED" && !c.secretaryId,
  );

  const activeCitas =
    statusFilter === "ALL"
      ? rawActiveCitas
      : statusFilter === "COMPLETED"
        ? historyCitas.filter((c) => c.status === "COMPLETED")
        : rawActiveCitas.filter((c) => c.status === statusFilter);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mono-label mb-1 text-[11px] uppercase tracking-widest text-primary">
            {isMedicoView ? "Panel médico" : "Panel clínico"}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {isMedicoView ? "Mi agenda" : "Gestión de citas"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isMedicoView
              ? "Disponibilidad y citas del profesional."
              : "Programa citas, valida solicitudes de pacientes, confirma asistencia o cancela turnos."}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {isMedicoView && (
            <div
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium ${
                isEnCita
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                  : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              }`}
            >
              <span
                className={`size-2 rounded-full ${
                  isEnCita
                    ? "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.5)]"
                    : "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]"
                }`}
              />
              {isEnCita ? "En cita" : "Desocupado"}
            </div>
          )}
          <Button
            className="gap-1.5 shadow-[0_0_15px_rgba(224,72,121,0.25)]"
            onClick={() => {
              setSelectedNewCitaDate(undefined);
              setShowNewCita(true);
            }}
          >
            <Plus className="size-4" />
            Nueva cita
          </Button>
        </div>
      </div>

      {/* Solicitudes pendientes de pacientes (solo admin/secretaría) */}
      {!isMedicoView && pendingPatientRequests.length > 0 && (
          <Card className="border-amber-500/40 bg-amber-500/5">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-amber-300">
                <PhoneMissed className="size-5" />
                Solicitudes de pacientes ({pendingPatientRequests.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {pendingPatientRequests.map((req) => (
                <div key={req.id} className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-amber-500/20 bg-amber-500/5">
                  <div className="flex items-center gap-3">
                    <WaspRouterLink
                      to={routes.ClinicalPatientDetailRoute.to}
                      params={{ patientId: req.patient.id }}
                      className="group flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-primary transition-colors"
                    >
                      <span>
                        {req.patient.firstName} {req.patient.lastName}
                      </span>
                      <ExternalLink className="size-3.5 opacity-60 group-hover:opacity-100" />
                    </WaspRouterLink>
                    <Badge variant="outline" className="mono-label">
                      {req.patient.syntheticId}
                    </Badge>
                    <CitaBadge status={req.status} patientInitials={initialsOf(req.patient)} />
                    <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40 text-[10px]">
                      Solicitud Paciente
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3.5" />
                      {new Date(req.scheduledAt).toLocaleString()}
                    </span>
                    <span>· {req.durationMinutes} min</span>
                    {req.medico?.fullName && (
                      <span className="inline-flex items-center gap-1 font-medium text-foreground">
                        <UserRound className="size-3.5 text-primary" />
                        Dr. {req.medico.fullName}
                      </span>
                    )}
                    {req.reason && <span>· Motivo: {req.reason}</span>}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      disabled={busyId === req.id}
                      onClick={async () => {
                        const ok = await confirm({
                          title: "¿Aprobar solicitud de cita?",
                          description: `Se validará la solicitud de ${req.patient?.firstName} ${req.patient?.lastName} y se asignará el médico formalmente.`,
                          confirmText: "Sí, aprobar",
                        });
                        if (ok) {
                          await handleConfirmRequest(
                            req.id,
                            `${req.patient?.firstName} ${req.patient?.lastName}`,
                            req.medico?.fullName || req.medico?.email || "Médico",
                          );
                        }
                      }}
                      className="gap-1 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-sm"
                    >
                      <CheckCircle2 className="size-3.5" />
                      Aprobar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === req.id}
                      onClick={async () => {
                        const ok = await confirm({
                          title: "¿Rechazar solicitud de cita?",
                          description: `Se cancelará la solicitud de ${req.patient?.firstName} ${req.patient?.lastName} y se liberará el horario del médico.`,
                          confirmText: "Sí, rechazar solicitud",
                          variant: "destructive",
                        });
                        if (ok) {
                          await runTransition(
                            req.id,
                            "CANCELLED",
                            "Solicitud rechazada (horario liberado)",
                          );
                        }
                      }}
                      className="gap-1 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                    >
                      <XCircle className="size-3.5" />
                      Rechazar
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Selector de Modo: Calendario Google vs Lista */}
        <div className="flex items-center justify-between border-b border-outline-variant/40 pb-3">
          <div className="flex items-center rounded-lg border border-outline-variant/60 bg-surface-container/40 p-1 text-xs">
            <button
              type="button"
              onClick={() => setDisplayMode("calendar")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-all ${
                displayMode === "calendar"
                  ? "bg-primary text-primary-foreground shadow-sm font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <CalendarDays className="size-4" />
              Vista Calendario (Día / Sem / Mes / Año)
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode("list")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-all ${
                displayMode === "list"
                  ? "bg-primary text-primary-foreground shadow-sm font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <CalendarClock className="size-4" />
              Vista Lista & Métricas
            </button>
          </div>
        </div>

        {displayMode === "calendar" ? (
          <ClinicalCalendarView
            citas={agenda?.citas ?? []}
            onNewCitaAtDate={(date) => {
              setSelectedNewCitaDate(date);
              setShowNewCita(true);
            }}
            onEditCita={(cita) => setEditingCita(cita)}
            onRunTransition={runTransition}
            busyCitaId={busyId}
          />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MetricTile
                value={agenda?.metrics.citasHoy ?? 0}
                label="Citas hoy (Ver todas)"
                color="sky"
                active={statusFilter === "ALL"}
                onClick={() => setStatusFilter("ALL")}
              />
              <MetricTile
                value={rawActiveCitas.filter((c) => c.status === "SCHEDULED").length}
                label="Programadas"
                color="amber"
                active={statusFilter === "SCHEDULED"}
                onClick={() =>
                  setStatusFilter((f) => (f === "SCHEDULED" ? "ALL" : "SCHEDULED"))
                }
              />
              <MetricTile
                value={rawActiveCitas.filter((c) => c.status === "IN_PROGRESS").length}
                label="En curso"
                color="blue"
                active={statusFilter === "IN_PROGRESS"}
                onClick={() =>
                  setStatusFilter((f) => (f === "IN_PROGRESS" ? "ALL" : "IN_PROGRESS"))
                }
              />
              <MetricTile
                value={agenda?.metrics.citasCompletadasHoy ?? 0}
                label="Completadas hoy"
                color="emerald"
                active={statusFilter === "COMPLETED"}
                onClick={() =>
                  setStatusFilter((f) => (f === "COMPLETED" ? "ALL" : "COMPLETED"))
                }
              />
            </div>

            {isLoading && (
              <p className="text-sm text-muted-foreground">Cargando agenda de citas…</p>
            )}

            <Card className="overflow-hidden border-outline-variant/60 bg-surface/40 backdrop-blur-md shadow-sm">
              <CardHeader className="border-b border-outline-variant/40 bg-surface-container/30">
                <CardTitle className="flex items-center justify-between text-base font-semibold">
                  <span className="flex items-center gap-2">
                    <CalendarClock className="size-4 text-primary" />
                    {statusFilter === "ALL"
                      ? `Citas activas y agendadas (${activeCitas.length})`
                      : statusFilter === "COMPLETED"
                        ? `Citas completadas filtradas (${activeCitas.length})`
                        : `Citas filtradas: ${citaStatusLabel(statusFilter)} (${activeCitas.length})`}
                  </span>
                  {statusFilter !== "ALL" && (
                    <button
                      type="button"
                      onClick={() => setStatusFilter("ALL")}
                      className="text-xs text-primary hover:underline"
                    >
                      Ver todas
                    </button>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {!isLoading && activeCitas.length === 0 && (
                  <div className="p-6 text-sm text-muted-foreground">
                    No hay citas agendadas activas en este momento.
                  </div>
                )}
                <div className="divide-y divide-outline-variant/40">
                  {activeCitas.map((cita) => (
                    <div
                      key={cita.id}
                      className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition-all hover:bg-surface-high/30"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <WaspRouterLink
                            to={routes.ClinicalPatientDetailRoute.to}
                            params={{ patientId: cita.patient.id }}
                            className="group flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-primary transition-colors"
                          >
                            <span>
                              {cita.patient.firstName} {cita.patient.lastName}
                            </span>
                            <ExternalLink className="size-3.5 opacity-60 group-hover:opacity-100" />
                          </WaspRouterLink>
                          <Badge variant="outline" className="mono-label">
                            {cita.patient.syntheticId}
                          </Badge>
                          <CitaBadge status={cita.status} patientInitials={initialsOf(cita.patient)} />
                          {!cita.secretaryId && cita.status === "SCHEDULED" && (
                            <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40 text-[10px]">
                              Solicitud Paciente
                            </Badge>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3.5" />
                            {new Date(cita.scheduledAt).toLocaleString()}
                          </span>
                          <span>· {cita.durationMinutes} min</span>
                          {cita.medico?.fullName && (
                            <span className="inline-flex items-center gap-1 font-medium text-foreground">
                              <UserRound className="size-3.5 text-primary" />
                              Dr. {cita.medico.fullName}
                            </span>
                          )}
                          {cita.reason && <span>· Motivo: {cita.reason}</span>}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {!isMedicoView && !cita.secretaryId && cita.status === "SCHEDULED" && (
                          <Button
                            size="sm"
                            disabled={busyId === cita.id}
                            onClick={() =>
                              handleConfirmRequest(
                                cita.id,
                                `${cita.patient?.firstName} ${cita.patient?.lastName}`,
                                cita.medico?.fullName || cita.medico?.email || "Medico",
                              )
                            }
                            className="gap-1 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-sm"
                          >
                            <CheckCircle2 className="size-3.5" />
                            Aprobar
                          </Button>
                        )}

                        <WaspRouterLink
                          to={routes.ClinicalPatientDetailRoute.to}
                          params={{ patientId: cita.patient.id }}
                        >
                          <Button size="sm" variant="secondary" className="gap-1 text-xs">
                            <ExternalLink className="size-3.5" />
                            Pre-clinico
                          </Button>
                        </WaspRouterLink>

                        <Button
                          size="sm"
                          variant="ghost"
                          className="size-8 p-0"
                          title="Exportar cita a calendario (.ics)"
                          onClick={() => {
                            const start = new Date(cita.scheduledAt);
                            const end = new Date(start.getTime() + cita.durationMinutes * 60000);
                            const ics = generateIcsFile({
                              summary: `Consulta Medica: ${cita.patient.firstName} ${cita.patient.lastName}`,
                              description: `Cita Medica en DoctorIA. Motivo: ${cita.reason || "Consulta medica"}`,
                              startTime: start,
                              endTime: end,
                              organizer: cita.medico?.fullName || "Dr. Medico",
                            });
                            const dateStr = start.toISOString().split("T")[0];
                            downloadIcsFile(`Cita_${cita.patient.syntheticId}_${dateStr}`, ics);
                            toast({ title: "Cita exportada a .ics" });
                          }}
                        >
                          <Download className="size-3.5 text-muted-foreground hover:text-primary" />
                        </Button>

                        {cita.status === "SCHEDULED" && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busyId === cita.id}
                              onClick={() => setEditingCita(cita)}
                              className="gap-1 text-xs"
                            >
                              <Edit3 className="size-3.5" />
                              Editar
                            </Button>
                            <Button
                              size="sm"
                              disabled={busyId === cita.id}
                              onClick={() =>
                                runTransition(cita.id, "IN_PROGRESS", "Cita iniciada / Asistio")
                              }
                              className="gap-1 text-xs bg-blue-600 hover:bg-blue-500 text-white font-semibold shadow-sm"
                            >
                              <Activity className="size-3.5" />
                              Iniciar
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={busyId === cita.id}
                              onClick={() =>
                                runTransition(cita.id, "CANCELLED", "Cita cancelada")
                              }
                              className="gap-1 text-xs"
                            >
                              <XCircle className="size-3.5" />
                              Cancelar
                            </Button>
                          </>
                        )}

                        {cita.status === "IN_PROGRESS" && isMedicoView && (
                          <Button size="sm" asChild className="gap-1 text-xs">
                            <WaspRouterLink
                              to={routes.ClinicalConsultationRoute.to}
                              params={{ citaId: cita.id }}
                            >
                              <MessagesSquare className="size-3.5" />
                              Abrir consulta
                            </WaspRouterLink>
                          </Button>
                        )}
                        {cita.status === "IN_PROGRESS" && (
                          <Button
                            size="sm"
                            disabled={busyId === cita.id}
                            onClick={() =>
                              runTransition(cita.id, "COMPLETED", "Cita completada")
                            }
                            className="gap-1 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-sm"
                          >
                            <FileCheck2 className="size-3.5" />
                            Finalizar
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="overflow-hidden border-outline-variant/60 bg-surface/40 backdrop-blur-md shadow-sm">
              <CardHeader className="border-b border-outline-variant/40 bg-surface-container/30">
                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                  <CheckCircle2 className="size-4 text-primary" />
                  Historial de citas
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {!isLoading && historyCitas.length === 0 && (
                  <div className="p-6 text-sm text-muted-foreground">
                    Aún no hay historial de citas.
                  </div>
                )}
                {historyCitas.length > 0 && (
                  <div className="divide-y divide-outline-variant/40">
                    {historyCitas.map((cita) => (
                      <div
                        key={cita.id}
                        className="flex flex-wrap items-center gap-4 px-5 py-4"
                      >
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10">
                          <Users className="size-5 text-primary" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-foreground">
                              {cita.patient.firstName} {cita.patient.lastName}
                            </span>
                            <Badge variant="outline" className="mono-label">
                              {cita.patient.syntheticId}
                            </Badge>
                            <CitaBadge status={cita.status} patientInitials={initialsOf(cita.patient)} />
                          </div>
                          <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-1 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="size-3.5" />
                              {new Date(cita.scheduledAt).toLocaleString()}
                            </span>
                            <span>· {cita.durationMinutes} min</span>
                            {cita.reason && <span>· {cita.reason}</span>}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}

      {editingCita && (
        <EditAppointmentModal
          open={Boolean(editingCita)}
          onOpenChange={(v) => !v && setEditingCita(null)}
          cita={editingCita}
          onDone={() => refetch()}
        />
      )}

      {showNewCita && (
        <NewAppointmentModal
          open={Boolean(showNewCita)}
          onOpenChange={(v) => {
            setShowNewCita(v);
            if (!v) setVoiceDraft(null);
          }}
          defaultDate={selectedNewCitaDate}
          voiceDraft={voiceDraft}
          onDone={() => refetch()}
        />
      )}

      {ConfirmDialog}
    </div>
  );
}