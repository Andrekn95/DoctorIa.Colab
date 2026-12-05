import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { useAction, useQuery } from "wasp/client/operations";
import {
  cancelMyAppointment,
  getActiveDoctorsForPatient,
  getPatientAppointments,
  getPatientClinicalHistory,
} from "wasp/client/operations";
import { useRole } from "../../client/hooks/useRole";
import { getRoleHomePath } from "../../client/roleHome";
import { useConfirm } from "../../client/hooks/use-confirm";
import { consumeAppointmentIntent } from "../appointmentIntent";
import {
  PATIENT_ATTENTION_CATEGORIES,
  filterDoctorsByCategory,
} from "../patientCategories";
import { downloadIcsFile, generateIcsFile } from "../../shared/utils/icsGenerator";
import { ClinicalCalendarView } from "../../clinical/components/ClinicalCalendarView";
import { ClinicalDocumentsPanel } from "../../clinical/components/ClinicalDocumentViewer";
import { STATUS_CONFIG, type AppointmentStatus } from "../../clinical/services/statusLabels";
import { Card, CardContent, CardHeader, CardTitle } from "../../client/components/ui/card";
import { Button } from "../../client/components/ui/button";
import { Badge } from "../../client/components/ui/badge";
import { toast } from "../../client/hooks/use-toast";
import { AppFooterBar } from "../../client/components/AppFooterBar";
import { PatientProfileModal } from "../components/PatientProfileModal";
import {
  RequestAppointmentModal,
  type RescheduleCitaTarget,
} from "../components/RequestAppointmentModal";
import { FamiliarDependientesPanel } from "../components/FamiliarDependientesPanel";
import {
  AlertCircle,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  HeartPulse,
  Home,
  Pill,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  UserRound,
  UsersRound,
  XCircle,
} from "lucide-react";

export function PatientCitaBadge({
  cita,
}: {
  cita: { status: string; secretaryId?: string | null };
}) {
  if (cita.status === "SCHEDULED") {
    if (!cita.secretaryId) {
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-500"
          title="Solicitud recibida, en espera de validación"
        >
          <span className="size-1.5 animate-pulse rounded-full bg-amber-500" />
          Por confirmar
        </span>
      );
    }
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-500"
        title="Cita confirmada por secretaría"
      >
        <span className="size-1.5 rounded-full bg-emerald-500" />
        Confirmada
      </span>
    );
  }

  if (cita.status === "IN_PROGRESS") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-wine-500/30 bg-wine-500/15 px-2.5 py-0.5 text-xs font-medium text-wine-400">
        <span className="size-1.5 animate-pulse rounded-full bg-wine-400" />
        {STATUS_CONFIG.IN_PROGRESS.label}
      </span>
    );
  }

  if (cita.status === "COMPLETED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-500">
        {STATUS_CONFIG.COMPLETED.label}
      </span>
    );
  }

  if (cita.status === "CANCELLED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-0.5 text-xs font-medium text-rose-500">
        {STATUS_CONFIG.CANCELLED.label}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center rounded-full border border-outline-variant bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
      {STATUS_CONFIG[cita.status as AppointmentStatus]?.label ?? cita.status}
    </span>
  );
}

function getGoogleCalendarUrl(cita: any, patientName: string) {
  const start = new Date(cita.scheduledAt);
  const end = new Date(start.getTime() + (cita.durationMinutes || 30) * 60 * 1000);
  const formatGDate = (d: Date) => d.toISOString().replace(/-|:|\.\d\d\d/g, "");
  const title = encodeURIComponent(`Cita Médica DoctorIA - ${patientName}`);
  const details = encodeURIComponent(
    `Cita Médica en DoctorIA\nPaciente: ${patientName}\nMédico: ${cita.medico?.fullName || "Profesional asignado"} (${cita.medico?.specialty || "Medicina General"})\nMotivo: ${cita.reason || "Consulta médica general"}\nEstado: ${cita.secretaryId ? "Confirmada" : "Por confirmar"}`,
  );
  const location = encodeURIComponent("Consultorio DoctorIA");
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${formatGDate(start)}/${formatGDate(end)}&details=${details}&location=${location}`;
}

export function PatientDashboard() {
  const navigate = useNavigate();
  const { user, isLoading, isAuthenticated, role } = useRole();

  if (isLoading) {
    return (
      <div className="mx-auto flex max-w-4xl items-center justify-center gap-2 p-12 text-sm text-muted-foreground">
        <span className="size-3 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        Cargando tu portal…
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  if (role && role !== "paciente") {
    return (
      <div className="mx-auto max-w-lg p-6">
        <Card className="border-outline-variant bg-surface">
          <CardContent className="space-y-4 p-6 text-center">
            <p className="text-sm text-foreground">
              Tu sesión corresponde al perfil{" "}
              <strong className="capitalize text-primary">{role}</strong>.
            </p>
            <Button onClick={() => navigate(getRoleHomePath(role))}>
              Ir a mi panel ({role})
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!role) {
    return <Navigate to="/pending-activation" replace />;
  }

  return <PatientDashboardContent />;
}

type PatientTab = "inicio" | "citas" | "historial" | "familia";

function PatientDashboardContent() {
  const navigate = useNavigate();
  const { user } = useRole();
  const { confirm, ConfirmDialog } = useConfirm();

  const [activeTab, setActiveTab] = useState<PatientTab>("inicio");
  const [citasViewMode, setCitasViewMode] = useState<"list" | "calendar">("list");
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showAppointmentModal, setShowAppointmentModal] = useState(false);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string | undefined>(undefined);
  const [defaultCategory, setDefaultCategory] = useState<string | undefined>(undefined);
  const [rescheduleCita, setRescheduleCita] = useState<RescheduleCitaTarget | null>(null);
  const [doctorCategoryFilter, setDoctorCategoryFilter] = useState("all");
  const [isFirstTimeOnboarding, setIsFirstTimeOnboarding] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const {
    data: apptData,
    isLoading: loadingAppts,
    refetch: refetchAppts,
  } = useQuery(getPatientAppointments, {}, { enabled: Boolean(user) });

  const {
    data: historyData,
    isLoading: loadingHistory,
    refetch: refetchHistory,
  } = useQuery(getPatientClinicalHistory, {}, { enabled: Boolean(user) });

  const { data: doctorsData } = useQuery(
    getActiveDoctorsForPatient,
    {},
    { enabled: Boolean(user) },
  );

  const cancelCitaFn = useAction(cancelMyAppointment);

  const dataAppts = apptData as any;
  const dataHistory = historyData as any;
  const patient = dataAppts?.patient;
  const citas: any[] = dataAppts?.citas || [];
  const notes: any[] = dataHistory?.notes || [];
  const epicrises: any[] = dataHistory?.epicrises || [];
  const prescriptions: any[] = dataHistory?.prescriptions || [];
  const activeDoctors: any[] = Array.isArray(doctorsData) ? doctorsData : [];
  const filteredDoctors = filterDoctorsByCategory(activeDoctors, doctorCategoryFilter);

  useEffect(() => {
    if (!patient) return;

    const isPlaceholderName =
      !patient.firstName ||
      patient.firstName.includes("@") ||
      patient.firstName === "Paciente" ||
      patient.lastName?.startsWith("PAC-");
    const isMissingContact = !patient.phone || !patient.address;
    const seenKey = `patient_onboarding_prompted_${patient.id}`;

    if ((isPlaceholderName || isMissingContact) && !sessionStorage.getItem(seenKey)) {
      setIsFirstTimeOnboarding(true);
      setShowProfileModal(true);
      sessionStorage.setItem(seenKey, "true");
      return;
    }

    const intent = consumeAppointmentIntent();
    if (intent) {
      setDefaultCategory(intent.categoryId);
      setRescheduleCita(null);
      setShowAppointmentModal(true);
    }
  }, [patient]);

  if (loadingAppts || loadingHistory) {
    return (
      <div className="mx-auto flex max-w-4xl items-center justify-center gap-2 p-12 text-sm text-muted-foreground">
        <span className="size-3 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        Cargando tu historial y citas…
      </div>
    );
  }

  if (dataAppts && !dataAppts.linked) {
    return (
      <div className="mx-auto max-w-md p-6 text-center">
        <Card className="border-outline-variant bg-surface">
          <CardContent className="space-y-4 p-8">
            <AlertCircle className="mx-auto size-10 text-primary" />
            <h2 className="text-lg font-semibold text-foreground">Sin ficha vinculada</h2>
            <p className="text-xs text-muted-foreground">
              Vincula tu documento de identidad para acceder a tus citas, recetas e historial clínico.
            </p>
            <Button onClick={() => navigate("/patient/link")}>Vincular ficha</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const displayName =
    patient?.firstName === "Paciente" && patient?.lastName?.startsWith("PAC-")
      ? "Paciente"
      : `${patient?.firstName || ""} ${patient?.lastName || ""}`.trim() || "Paciente";

  const nowMs = Date.now();
  const upcomingCita = citas.find(
    (c) =>
      (c.status === "SCHEDULED" || c.status === "IN_PROGRESS") &&
      new Date(c.scheduledAt).getTime() >= nowMs - 3_600_000,
  );

  const canManageCita = (c: any) =>
    c.status === "SCHEDULED" && new Date(c.scheduledAt).getTime() > Date.now();

  const openNewAppointment = (medicoId?: string) => {
    setRescheduleCita(null);
    setSelectedDoctorId(medicoId);
    setDefaultCategory(undefined);
    setShowAppointmentModal(true);
  };

  const openReschedule = (c: any) => {
    setSelectedDoctorId(undefined);
    setDefaultCategory(undefined);
    setRescheduleCita({
      id: c.id,
      medicoId: c.medico?.id || c.medicoId,
      medicoName: c.medico?.fullName || "Médico asignado",
      specialty: c.medico?.specialty,
      durationMinutes: c.durationMinutes,
    });
    setShowAppointmentModal(true);
  };

  const handleCancelCita = async (c: any) => {
    const fecha = new Date(c.scheduledAt).toLocaleString("es-ES", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    const ok = await confirm({
      title: "¿Cancelar esta cita?",
      description: `Se liberará el turno del ${fecha} con ${c.medico?.fullName || "el profesional"}.`,
      confirmText: "Sí, cancelar cita",
      cancelText: "Mantener cita",
      variant: "destructive",
    });
    if (!ok) return;

    setCancellingId(c.id);
    try {
      await cancelCitaFn({ citaId: c.id });
      toast({ title: "Cita cancelada" });
      await refetchAppts();
    } catch (err: any) {
      toast({
        title: "No se pudo cancelar",
        description: err?.message ?? "Intenta nuevamente.",
        variant: "destructive",
      });
    } finally {
      setCancellingId(null);
    }
  };

  const handleExportIcs = (cita: any) => {
    const start = new Date(cita.scheduledAt);
    const end = new Date(start.getTime() + (cita.durationMinutes || 30) * 60000);
    const medicoName = cita.medico?.fullName || "Profesional de Turno";

    const ics = generateIcsFile({
      summary: `Consulta Médica DoctorIA - ${cita.reason || "Cita Programada"}`,
      description: `Cita médica con ${medicoName} (${cita.medico?.specialty || "Medicina General"}). Paciente: ${displayName} (${patient?.syntheticId}).`,
      startTime: start,
      endTime: end,
      organizer: medicoName,
    });

    const dateStr = start.toISOString().split("T")[0];
    downloadIcsFile(`Cita_DoctorIA_${patient?.syntheticId}_${dateStr}`, ics);
    toast({
      title: "Calendario (.ics) descargado",
      description: "Puedes importarlo en Google Calendar, Apple Calendar u Outlook.",
    });
  };

  const tabs: { id: PatientTab; label: string; icon: typeof Home; count?: number }[] = [
    { id: "inicio", label: "Inicio", icon: Home },
    { id: "citas", label: "Citas", icon: CalendarDays, count: citas.length },
    {
      id: "historial",
      label: "Historial y Recetas",
      icon: FileText,
      count: notes.length + prescriptions.length + epicrises.length,
    },
    { id: "familia", label: "Familia y Médicos", icon: UsersRound },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      {/* Cabecera minimalista */}
      <header className="flex flex-col gap-3 border-b border-outline-variant/60 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Hola, {displayName}
            </h1>
            {patient?.syntheticId && (
              <Badge variant="outline" className="font-mono text-[11px] text-primary">
                {patient.syntheticId}
              </Badge>
            )}
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5 text-emerald-500" />
            Portal personal · Historial y citas confirmadas
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => openNewAppointment()} className="gap-1.5 text-xs">
            <CalendarPlus className="size-3.5" />
            Solicitar cita
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setIsFirstTimeOnboarding(false);
              setShowProfileModal(true);
            }}
            className="gap-1.5 text-xs"
          >
            <Edit3 className="size-3.5" />
            Mi ficha
          </Button>
        </div>
      </header>

      {/* Navegación limpia */}
      <nav aria-label="Secciones del paciente" className="flex flex-wrap gap-1 rounded-xl border border-outline-variant bg-surface-container/50 p-1">
        {tabs.map(({ id, label, icon: Icon, count }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="size-3.5" />
              <span>{label}</span>
              {typeof count === "number" && count > 0 && (
                <span className={`font-mono text-[10px] ${active ? "opacity-90" : "opacity-60"}`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* TAB 1: INICIO */}
      {activeTab === "inicio" && (
        <div className="space-y-5 animate-in fade-in">
          {(!patient?.phone || !patient?.address || !patient?.bloodType) && (
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 sm:flex-row sm:items-center">
              <p className="text-xs text-foreground">
                Completa tu teléfono, dirección y grupo sanguíneo para agilizar tu atención.
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setIsFirstTimeOnboarding(false);
                  setShowProfileModal(true);
                }}
                className="shrink-0 text-xs"
              >
                Completar datos
              </Button>
            </div>
          )}

          {/* Próxima cita */}
          {upcomingCita ? (
            <Card className="border-primary/30 bg-surface">
              <CardHeader className="flex flex-row items-center justify-between border-b border-outline-variant/50 pb-3">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <CalendarClock className="size-4 text-primary" />
                  Próxima cita
                </CardTitle>
                <PatientCitaBadge cita={upcomingCita} />
              </CardHeader>
              <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <p className="text-base font-semibold capitalize text-foreground">
                    {new Date(upcomingCita.scheduledAt).toLocaleDateString("es-ES", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    })}
                  </p>
                  <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 font-medium text-foreground">
                      <Clock className="size-3.5 text-primary" />
                      {new Date(upcomingCita.scheduledAt).toLocaleTimeString("es-ES", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <span>·</span>
                    <span>
                      {upcomingCita.medico?.fullName || "Médico asignado"}
                      {upcomingCita.medico?.specialty ? ` (${upcomingCita.medico.specialty})` : ""}
                    </span>
                  </p>
                  {upcomingCita.reason && (
                    <p className="text-xs text-muted-foreground">Motivo: {upcomingCita.reason}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canManageCita(upcomingCita) && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1 text-xs"
                        onClick={() => openReschedule(upcomingCita)}
                      >
                        <RefreshCw className="size-3.5" />
                        Reprogramar
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={cancellingId === upcomingCita.id}
                        className="h-8 gap-1 text-xs text-destructive hover:text-destructive"
                        onClick={() => handleCancelCita(upcomingCita)}
                      >
                        <XCircle className="size-3.5" />
                        Cancelar
                      </Button>
                    </>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1 text-xs"
                    onClick={() => handleExportIcs(upcomingCita)}
                  >
                    <Download className="size-3.5" />
                    .ics
                  </Button>
                  <a
                    href={getGoogleCalendarUrl(upcomingCita, displayName)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-outline-variant px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    <ExternalLink className="size-3" />
                    Calendar
                  </a>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-outline-variant bg-surface/60">
              <CardContent className="flex flex-col items-center justify-between gap-3 p-6 text-center sm:flex-row sm:text-left">
                <div>
                  <p className="text-sm font-semibold text-foreground">Sin citas próximas</p>
                  <p className="text-xs text-muted-foreground">
                    Agenda una consulta eligiendo especialista y horario disponible.
                  </p>
                </div>
                <Button size="sm" onClick={() => openNewAppointment()} className="gap-1.5 text-xs">
                  <CalendarPlus className="size-3.5" />
                  Solicitar cita
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Resumen clínico esencial en 2 columnas limpias */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card className="border-outline-variant bg-surface">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <Pill className="size-4 text-primary" />
                  Última receta / indicaciones
                </CardTitle>
                {(prescriptions.length > 0 || notes.length > 0) && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("historial")}
                    className="text-xs text-primary hover:underline"
                  >
                    Ver todo
                  </button>
                )}
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {prescriptions.length > 0 ? (
                  prescriptions.slice(0, 3).map((p) => (
                    <div
                      key={p.id}
                      className="rounded-lg border border-outline-variant/50 bg-surface-container/40 px-3 py-2"
                    >
                      <p className="font-semibold text-foreground">{p.medicationName}</p>
                      <p className="text-muted-foreground">
                        {[p.dose, p.frequency, p.duration].filter(Boolean).join(" · ") || p.instructions || "Según indicación médica"}
                      </p>
                    </div>
                  ))
                ) : notes[0]?.planIndicaciones ? (
                  <p className="whitespace-pre-wrap rounded-lg bg-surface-container/40 p-3 text-foreground">
                    {notes[0].planIndicaciones}
                  </p>
                ) : (
                  <p className="py-2 text-muted-foreground">Sin recetas ni indicaciones recientes.</p>
                )}
              </CardContent>
            </Card>

            <Card className="border-outline-variant bg-surface">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <UserRound className="size-4 text-primary" />
                  Datos clave de atención
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between border-b border-outline-variant/40 py-1">
                  <span className="text-muted-foreground">Alergias</span>
                  <span className="font-medium text-foreground">{patient?.allergies || "Ninguna registrada"}</span>
                </div>
                <div className="flex justify-between border-b border-outline-variant/40 py-1">
                  <span className="text-muted-foreground">Grupo sanguíneo</span>
                  <span className="font-mono font-semibold text-primary">{patient?.bloodType || "—"}</span>
                </div>
                <div className="flex justify-between border-b border-outline-variant/40 py-1">
                  <span className="text-muted-foreground">Contacto de emergencia</span>
                  <span className="font-medium text-foreground">
                    {patient?.emergencyName || "—"} {patient?.emergencyPhone ? `(${patient.emergencyPhone})` : ""}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-muted-foreground">Teléfono</span>
                  <span className="font-medium text-foreground">{patient?.phone || "—"}</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: CITAS */}
      {activeTab === "citas" && (
        <div className="space-y-4 animate-in fade-in">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">Mis citas ({citas.length})</h2>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => openNewAppointment()} className="h-8 gap-1.5 text-xs">
                <CalendarPlus className="size-3.5" />
                Nueva cita
              </Button>
              <div className="flex rounded-lg border border-outline-variant bg-surface p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCitasViewMode("list")}
                  className={`rounded-md px-2.5 py-1 ${
                    citasViewMode === "list"
                      ? "bg-primary font-medium text-primary-foreground"
                      : "text-muted-foreground"
                  }`}
                >
                  Lista
                </button>
                <button
                  type="button"
                  onClick={() => setCitasViewMode("calendar")}
                  className={`rounded-md px-2.5 py-1 ${
                    citasViewMode === "calendar"
                      ? "bg-primary font-medium text-primary-foreground"
                      : "text-muted-foreground"
                  }`}
                >
                  Calendario
                </button>
              </div>
            </div>
          </div>

          {citasViewMode === "calendar" ? (
            <ClinicalCalendarView citas={citas} />
          ) : citas.length === 0 ? (
            <Card className="border-outline-variant">
              <CardContent className="p-8 text-center text-xs text-muted-foreground">
                No tienes citas registradas.
              </CardContent>
            </Card>
          ) : (
            <Card className="border-outline-variant overflow-hidden">
              <CardContent className="divide-y divide-outline-variant/40 p-0">
                {citas.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          {new Date(c.scheduledAt).toLocaleDateString("es-ES", {
                            weekday: "short",
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                        <span className="text-xs font-medium text-primary">
                          {new Date(c.scheduledAt).toLocaleTimeString("es-ES", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        <PatientCitaBadge cita={c} />
                        {c.familiarDependiente && (
                          <Badge variant="outline" className="text-[11px]">
                            {c.familiarDependiente.firstName} {c.familiarDependiente.lastName}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {c.medico?.fullName || "Médico asignado"}
                        {c.medico?.specialty ? ` (${c.medico.specialty})` : ""}
                        {c.reason ? ` · ${c.reason}` : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {canManageCita(c) && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1 text-xs"
                            onClick={() => openReschedule(c)}
                          >
                            <RefreshCw className="size-3.5" />
                            Reprogramar
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={cancellingId === c.id}
                            className="h-8 gap-1 text-xs text-destructive hover:text-destructive"
                            onClick={() => handleCancelCita(c)}
                          >
                            <XCircle className="size-3.5" />
                            Cancelar
                          </Button>
                        </>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="size-8 p-0"
                        title="Descargar (.ics)"
                        onClick={() => handleExportIcs(c)}
                      >
                        <Download className="size-3.5 text-muted-foreground" />
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* TAB 3: HISTORIAL, RECETAS Y DOCUMENTOS */}
      {activeTab === "historial" && (
        <div className="space-y-6 animate-in fade-in">
          {/* Recetas */}
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Pill className="size-4 text-primary" />
              Recetas y medicamentos ({prescriptions.length})
            </h2>
            {prescriptions.length === 0 ? (
              <Card className="border-outline-variant bg-surface/50">
                <CardContent className="p-5 text-center text-xs text-muted-foreground">
                  Aún no tienes recetas registradas en consultas confirmadas.
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {prescriptions.map((p) => {
                  const details = [p.dose, p.frequency, p.route, p.duration]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <Card key={p.id} className="border-outline-variant bg-surface">
                      <CardContent className="space-y-1.5 p-4 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-semibold text-foreground">
                            {p.medicationName}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {new Date(p.createdAt).toLocaleDateString("es-ES")}
                          </span>
                        </div>
                        {details && <p className="font-medium text-foreground/90">{details}</p>}
                        {p.instructions && (
                          <p className="text-muted-foreground">{p.instructions}</p>
                        )}
                        <p className="pt-1 text-[11px] text-muted-foreground">
                          {p.prescribedBy?.fullName || "Profesional tratante"}
                        </p>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          {/* Documentos clínicos (visor existente) */}
          {patient?.id && <ClinicalDocumentsPanel patientId={patient.id} canUpload={false} />}

          {/* Notas clínicas confirmadas */}
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <FileText className="size-4 text-primary" />
              Consultas confirmadas ({notes.length})
            </h2>
            {notes.length === 0 ? (
              <Card className="border-outline-variant bg-surface/50">
                <CardContent className="p-5 text-center text-xs text-muted-foreground">
                  No tienes notas clínicas confirmadas aún.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {notes.map((n) => (
                  <Card key={n.id} className="border-outline-variant bg-surface">
                    <CardContent className="space-y-2 p-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">
                          Dr(a). {n.author?.fullName || "Médico tratante"}
                        </span>
                        <span className="text-muted-foreground">
                          {new Date(n.confirmedAt || n.createdAt).toLocaleDateString("es-ES")}
                        </span>
                      </div>
                      {n.motivoConsulta && (
                        <p className="text-foreground">
                          <strong className="text-muted-foreground">Motivo: </strong>
                          {n.motivoConsulta}
                        </p>
                      )}
                      {n.planIndicaciones && (
                        <p className="whitespace-pre-wrap rounded-lg bg-surface-container/60 p-3 text-foreground">
                          {n.planIndicaciones}
                        </p>
                      )}
                      {n.cie11Code && (
                        <Badge variant="outline" className="text-[11px]">
                          CIE-11: {n.cie11Code} — {n.cie11Description}
                        </Badge>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* Epicrisis */}
          {epicrises.length > 0 && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <HeartPulse className="size-4 text-primary" />
                Epicrisis y altas ({epicrises.length})
              </h2>
              <div className="space-y-3">
                {epicrises.map((ep) => (
                  <Card key={ep.id} className="border-primary/25 bg-surface">
                    <CardContent className="space-y-2 p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground">Alta médica</span>
                        <span className="text-muted-foreground">
                          {new Date(ep.createdAt).toLocaleDateString("es-ES")}
                        </span>
                      </div>
                      {ep.reasonForAdmission && <p>{ep.reasonForAdmission}</p>}
                      {ep.followUpInstructions && (
                        <p className="whitespace-pre-wrap rounded-lg bg-surface-container/60 p-3">
                          {ep.followUpInstructions}
                        </p>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 4: FAMILIA Y MÉDICOS */}
      {activeTab === "familia" && (
        <div className="space-y-6 animate-in fade-in">
          <FamiliarDependientesPanel />

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Stethoscope className="size-4 text-primary" />
                Especialistas disponibles ({filteredDoctors.length})
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {PATIENT_ATTENTION_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setDoctorCategoryFilter(cat.id)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] ${
                      doctorCategoryFilter === cat.id
                        ? "border-primary bg-primary/15 font-medium text-primary"
                        : "border-outline-variant text-muted-foreground"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredDoctors.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No hay profesionales disponibles en esta categoría.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {filteredDoctors.map((doc: any) => (
                  <Card key={doc.id} className="border-outline-variant bg-surface">
                    <CardContent className="flex items-center justify-between gap-3 p-4">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {doc.fullName || "Médico"}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {doc.specialty || "Medicina General"}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="shrink-0 text-xs"
                        onClick={() => openNewAppointment(doc.id)}
                      >
                        Agendar
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <PatientProfileModal
        open={showProfileModal}
        onOpenChange={setShowProfileModal}
        patient={patient}
        isFirstTimeOnboarding={isFirstTimeOnboarding}
        onSuccess={() => {
          refetchAppts();
          refetchHistory();
        }}
      />

      <RequestAppointmentModal
        open={showAppointmentModal}
        onOpenChange={(open) => {
          setShowAppointmentModal(open);
          if (!open) {
            setSelectedDoctorId(undefined);
            setDefaultCategory(undefined);
            setRescheduleCita(null);
          }
        }}
        defaultMedicoId={selectedDoctorId}
        defaultCategory={defaultCategory}
        rescheduleCita={rescheduleCita}
        patientName={displayName}
        patientId={patient?.id}
        onDone={() => {
          setSelectedDoctorId(undefined);
          setDefaultCategory(undefined);
          setRescheduleCita(null);
          refetchAppts();
          setActiveTab("citas");
        }}
      />

      {ConfirmDialog}
      <AppFooterBar className="mt-8" />
    </div>
  );
}
