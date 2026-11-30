import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router";
import { useQuery } from "wasp/client/operations";
import { login } from "wasp/client/auth";
import {
  getPatientAppointments,
  getPatientClinicalHistory,
  getActiveDoctorsForPatient,
} from "wasp/client/operations";
import {
  PATIENT_ATTENTION_CATEGORIES,
  filterDoctorsByCategory,
} from "../patientCategories";
import { useRole } from "../../client/hooks/useRole";
import { getRoleHomePath } from "../../client/roleHome";
import { RoleGuard } from "../../client/components/RoleGuard";
import { generateIcsFile, downloadIcsFile } from "../../shared/utils/icsGenerator";
import { ClinicalCalendarView } from "../../clinical/components/ClinicalCalendarView";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../../client/components/ui/card";
import { Button } from "../../client/components/ui/button";
import { Badge } from "../../client/components/ui/badge";
import { StatusBadge } from "../../clinical/components/StatusBadge";
import {
  STATUS_CONFIG,
  type AppointmentStatus,
} from "../../clinical/services/statusLabels";
import { toast } from "../../client/hooks/use-toast";
import { AppFooterBar } from "../../client/components/AppFooterBar";
import { PatientProfileModal } from "../components/PatientProfileModal";
import { RequestAppointmentModal } from "../components/RequestAppointmentModal";
import { FamiliarDependientesPanel } from "../components/FamiliarDependientesPanel";
import {
  CalendarDays,
  CalendarClock,
  CalendarPlus,
  Clock,
  Download,
  FileText,
  HeartPulse,
  Mic,
  ShieldCheck,
  Sparkles,
  UserRound,
  UsersRound,
  Stethoscope,
  ChevronRight,
  AlertCircle,
  ExternalLink,
  Activity,
  AlertTriangle,
  Pill,
  Calendar as CalendarIcon,
  CheckCircle2,
  PhoneCall,
  Edit3,
  MapPin,
} from "lucide-react";

export function PatientCitaBadge({
  cita,
}: {
  cita: { status: string; secretaryId?: string | null };
}) {
  if (cita.status === "SCHEDULED") {
    if (!cita.secretaryId) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30 shadow-sm" title="Solicitud recibida, en espera de validación">
          <span className="size-1.5 rounded-full bg-amber-400 animate-pulse" />
          Por confirmar
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-sm" title="Cita confirmada por secretaría">
        <span className="size-1.5 rounded-full bg-emerald-400" />
        Confirmada
      </span>
    );
  }

  if (cita.status === "IN_PROGRESS") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-wine-500/15 text-wine-400 border border-wine-500/30 animate-pulse shadow-sm">
        <span className="size-1.5 rounded-full bg-wine-400" />
        {STATUS_CONFIG.IN_PROGRESS.label}
      </span>
    );
  }

  if (cita.status === "COMPLETED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-emerald-500/10 text-emerald-400/90 border border-emerald-500/20 shadow-sm">
        <span className="size-1.5 rounded-full bg-emerald-400/80" />
        {STATUS_CONFIG.COMPLETED.label}
      </span>
    );
  }

  if (cita.status === "CANCELLED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30 shadow-sm">
        <span className="size-1.5 rounded-full bg-rose-400" />
        {STATUS_CONFIG.CANCELLED.label}
      </span>
    );
  }

  if (cita.status === "NO_SHOW") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-slate-500/15 text-slate-400 border border-slate-500/30 shadow-sm">
        <span className="size-1.5 rounded-full bg-slate-400" />
        {STATUS_CONFIG.NO_SHOW.label}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-muted text-muted-foreground border border-outline-variant">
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
    `Cita Médica en DoctorIA\nPaciente: ${patientName}\nMédico: ${cita.medico?.fullName || cita.medico?.email} (${cita.medico?.specialty || "Medicina General"})\nMotivo: ${cita.reason || "Consulta médica general"}\nEstado: ${cita.secretaryId ? "Confirmada" : "Por confirmar"}`
  );
  const location = encodeURIComponent("Consultorio DoctorIA");
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${formatGDate(start)}/${formatGDate(end)}&details=${details}&location=${location}`;
}

function PatientPublicWelcomeView() {
  const navigate = useNavigate();
  const [loadingRole, setLoadingRole] = useState<string | null>(null);

  const handleQuickLogin = async (
    roleKey: "paciente" | "medico" | "secretaria" | "admin",
    email: string,
    destination: string
  ) => {
    try {
      setLoadingRole(roleKey);
      await login({ email, password: "Doctoria2026!" });
      toast({
        title: "Sesión iniciada con éxito",
        description: `Bienvenido a DoctorIA en el perfil de ${roleKey}.`,
      });
      navigate(destination);
    } catch (err: any) {
      navigate(`/login?email=${encodeURIComponent(email)}`);
    } finally {
      setLoadingRole(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-4 sm:p-6 lg:p-8 animate-in fade-in">
      {/* Encabezado Principal */}
      <div className="text-center space-y-3 max-w-2xl mx-auto pt-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3.5 py-1 text-xs font-semibold text-primary shadow-sm">
          <Stethoscope className="size-3.5" />
          <span>DoctorIA · Portal de Salud & Consultorios</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">
          Portal Clínico & de Pacientes
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
          Selecciona tu rol para acceder al sistema. Puedes ingresar directamente con un perfil de demostración o con tus credenciales.
        </p>
      </div>

      {/* Grid de Selección de Roles */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-4xl mx-auto">
        {/* Rol Paciente */}
        <Card className="border-primary/40 bg-surface/80 hover:border-primary hover:shadow-lg transition-all flex flex-col justify-between">
          <CardHeader className="p-6 pb-4">
            <div className="flex items-center gap-3">
              <div className="size-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/30 shrink-0">
                <UserRound className="size-5" />
              </div>
              <div>
                <CardTitle className="text-base font-bold text-foreground">
                  Portal del Paciente
                </CardTitle>
                <CardDescription className="text-xs">
                  Historial médico, recetas, citas y directorio de especialistas
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-6 pt-0 space-y-3">
            <Button
              className="w-full gap-2 text-xs bg-primary text-primary-foreground hover:bg-primary/90 font-semibold h-10 shadow-sm"
              disabled={Boolean(loadingRole)}
              onClick={() =>
                handleQuickLogin(
                  "paciente",
                  "paciente1@doctoria.com",
                  "/patient/dashboard"
                )
              }
            >
              {loadingRole === "paciente" ? (
                "Ingresando..."
              ) : (
                <>
                  <Sparkles className="size-4" />
                  Ingresar como Paciente (Demo)
                </>
              )}
            </Button>
            <div className="flex items-center justify-between text-xs pt-1 px-1">
              <Link
                to="/login"
                className="text-primary hover:underline font-medium"
              >
                Iniciar con mi cuenta
              </Link>
              <Link
                to="/signup"
                className="text-muted-foreground hover:text-foreground"
              >
                Crear cuenta nueva
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Rol Médico */}
        <Card className="border-outline-variant bg-surface/80 hover:border-primary/60 hover:shadow-lg transition-all flex flex-col justify-between">
          <CardHeader className="p-6 pb-4">
            <div className="flex items-center gap-3">
              <div className="size-11 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center border border-emerald-500/30 shrink-0">
                <Stethoscope className="size-5" />
              </div>
              <div>
                <CardTitle className="text-base font-bold text-foreground">
                  Profesional Médico
                </CardTitle>
                <CardDescription className="text-xs">
                  Consulta externa, notas SOAP guiadas con IA y epicrisis
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-6 pt-0 space-y-3">
            <Button
              variant="outline"
              className="w-full gap-2 text-xs border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/15 font-semibold h-10"
              disabled={Boolean(loadingRole)}
              onClick={() =>
                handleQuickLogin(
                  "medico",
                  "medico1@doctoria.com",
                  "/clinical/patients"
                )
              }
            >
              {loadingRole === "medico" ? (
                "Ingresando..."
              ) : (
                <>
                  <CheckCircle2 className="size-4" />
                  Ingresar como Médico (Demo)
                </>
              )}
            </Button>
            <div className="flex items-center justify-center text-xs pt-1">
              <Link
                to="/login"
                className="text-muted-foreground hover:text-primary transition-colors"
              >
                Acceso con credenciales médicas
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Rol Secretaria */}
        <Card className="border-outline-variant bg-surface/80 hover:border-primary/60 hover:shadow-lg transition-all flex flex-col justify-between">
          <CardHeader className="p-6 pb-4">
            <div className="flex items-center gap-3">
              <div className="size-11 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center border border-amber-500/30 shrink-0">
                <CalendarClock className="size-5" />
              </div>
              <div>
                <CardTitle className="text-base font-bold text-foreground">
                  Secretaría / Recepción
                </CardTitle>
                <CardDescription className="text-xs">
                  Agenda médica, asignación de turnos y pre-reservas
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-6 pt-0 space-y-3">
            <Button
              variant="outline"
              className="w-full gap-2 text-xs border-amber-500/40 text-amber-300 hover:bg-amber-500/15 font-semibold h-10"
              disabled={Boolean(loadingRole)}
              onClick={() =>
                handleQuickLogin(
                  "secretaria",
                  "secretaria@doctoria.com",
                  "/clinical/agenda"
                )
              }
            >
              {loadingRole === "secretaria" ? (
                "Ingresando..."
              ) : (
                <>
                  <CalendarDays className="size-4" />
                  Ingresar como Secretaria (Demo)
                </>
              )}
            </Button>
            <div className="flex items-center justify-center text-xs pt-1">
              <Link
                to="/login"
                className="text-muted-foreground hover:text-primary transition-colors"
              >
                Acceso a recepción clínica
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Rol Administrador */}
        <Card className="border-outline-variant bg-surface/80 hover:border-primary/60 hover:shadow-lg transition-all flex flex-col justify-between">
          <CardHeader className="p-6 pb-4">
            <div className="flex items-center gap-3">
              <div className="size-11 rounded-xl bg-wine-500/10 text-wine-300 flex items-center justify-center border border-wine-500/30 shrink-0">
                <ShieldCheck className="size-5" />
              </div>
              <div>
                <CardTitle className="text-base font-bold text-foreground">
                  Administración del Sistema
                </CardTitle>
                <CardDescription className="text-xs">
                  Auditoría completa, trazabilidad y gestión institucional
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-6 pt-0 space-y-3">
            <Button
              variant="outline"
              className="w-full gap-2 text-xs border-wine-500/40 text-wine-300 hover:bg-wine-500/15 font-semibold h-10"
              disabled={Boolean(loadingRole)}
              onClick={() =>
                handleQuickLogin(
                  "admin",
                  "admin@doctoria.com",
                  "/clinical/admin"
                )
              }
            >
              {loadingRole === "admin" ? (
                "Ingresando..."
              ) : (
                <>
                  <ShieldCheck className="size-4" />
                  Ingresar como Administrador (Demo)
                </>
              )}
            </Button>
            <div className="flex items-center justify-center text-xs pt-1">
              <Link
                to="/login"
                className="text-muted-foreground hover:text-primary transition-colors"
              >
                Panel de control y auditoría
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      <AppFooterBar className="mt-8" />
    </div>
  );
}

export function PatientDashboard() {
  const navigate = useNavigate();
  const { user, isLoading, isAuthenticated, role } = useRole();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl p-12 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
        <span className="size-3 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        Cargando portal...
      </div>
    );
  }

  // Si no hay sesión iniciada, se muestra directamente el selector de roles para entrar sin bloqueo
  if (!isAuthenticated || !user) {
    return <PatientPublicWelcomeView />;
  }

  // Si está autenticado pero con otro rol (ej: médico, secretaria o admin), avisar con banner de acceso
  if (role && role !== "paciente") {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6 lg:p-8">
        <div className="rounded-xl border border-primary/40 bg-primary/10 p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3 text-xs">
            <span className="size-2 rounded-full bg-primary animate-pulse shrink-0" />
            <p className="text-foreground">
              Estás conectado con el perfil de <strong className="capitalize text-primary">{role}</strong>. Puedes visualizar el portal de paciente o regresar a tu área de trabajo.
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => navigate(getRoleHomePath(role))}
            className="text-xs shrink-0"
          >
            Ir a mi panel ({role})
          </Button>
        </div>
        <PatientDashboardContent />
      </div>
    );
  }

  return <PatientDashboardContent />;
}

type PatientTab =
  | "resumen"
  | "especialistas"
  | "citas"
  | "dependientes"
  | "historial"
  | "epicrisis";

function PatientDashboardContent() {
  const navigate = useNavigate();
  const { user } = useRole();
  const [activeTab, setActiveTab] = useState<PatientTab>("resumen");
  const [citasViewMode, setCitasViewMode] = useState<"list" | "calendar">("list");
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showRequestAppointmentModal, setShowRequestAppointmentModal] = useState(false);
  const [selectedDoctorForModal, setSelectedDoctorForModal] = useState<string | undefined>(undefined);
  const [doctorCategoryFilter, setDoctorCategoryFilter] = useState("all");
  const [isFirstTimeOnboarding, setIsFirstTimeOnboarding] = useState(false);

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

  const { data: doctorsData, isLoading: loadingDoctors } = useQuery(
    getActiveDoctorsForPatient,
    {},
    { enabled: Boolean(user) },
  );

  const dataAppts = apptData as any;
  const dataHistory = historyData as any;
  const patient = dataAppts?.patient;
  const citas = dataAppts?.citas || [];
  const notes = dataHistory?.notes || [];
  const epicrises = dataHistory?.epicrises || [];
  const activeDoctors: any[] = Array.isArray(doctorsData) ? doctorsData : [];
  const filteredDoctors = filterDoctorsByCategory(activeDoctors, doctorCategoryFilter);

  // Detección automática de primer ingreso o datos pendientes al vincular cuenta (Hook en el nivel superior)
  useEffect(() => {
    if (patient) {
      const isPlaceholderName =
        !patient.firstName ||
        patient.firstName.includes("@") ||
        patient.firstName === "Paciente" ||
        patient.lastName?.startsWith("PAC-");
      const isMissingContact = !patient.phone || !patient.address;
      const seenKey = `patient_onboarding_prompted_${patient.id}`;
      const alreadyPrompted = sessionStorage.getItem(seenKey);

      if ((isPlaceholderName || isMissingContact) && !alreadyPrompted) {
        setIsFirstTimeOnboarding(true);
        setShowProfileModal(true);
        sessionStorage.setItem(seenKey, "true");
      }
    }
  }, [patient]);

  if (loadingAppts || loadingHistory) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6 lg:p-8">
        <div className="flex items-center justify-center p-12 text-sm text-muted-foreground gap-3">
          <span className="size-3 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          Cargando tu portal de paciente...
        </div>
      </div>
    );
  }

  if (dataAppts && !dataAppts.linked) {
    return (
      <div className="mx-auto max-w-xl p-6 text-center">
        <Card className="border-outline-variant bg-surface/90 shadow-xl">
          <CardContent className="p-8 space-y-4">
            <AlertCircle className="size-12 text-primary mx-auto" />
            <h2 className="text-xl font-bold text-foreground">Sin Perfil Vinculado</h2>
            <p className="text-sm text-muted-foreground">
              Aún no has vinculado tu código de paciente. Solicita la vinculación con tu documento de identidad para ver tus citas y registros.
            </p>
            <Button onClick={() => navigate("/patient/link")}>
              Vincular Ficha de Paciente
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const displayName =
    patient?.firstName === "Paciente" && patient?.lastName?.startsWith("PAC-")
      ? "Paciente"
      : `${patient?.firstName || ""} ${patient?.lastName || ""}`.trim() || "Paciente";

  const now = new Date();
  const upcomingCita = citas.find(
    (c: any) =>
      (c.status === "SCHEDULED" || c.status === "IN_PROGRESS") &&
      new Date(c.scheduledAt).getTime() >= now.getTime() - 3600000,
  );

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
      title: "📅 Calendario (.ics) Descargado",
      description: "Puedes importar este archivo en Google Calendar, Apple Calendar u Outlook.",
    });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6 lg:p-8">
      {/* Header del Paciente */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-outline-variant/60 pb-5">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Hola, {displayName}
            </h1>
            <Badge variant="outline" className="font-mono text-xs text-primary border-primary/40 bg-primary/5 px-2.5 py-0.5">
              {patient?.syntheticId}
            </Badge>
            {patient?.documento && (
              <Badge className="text-xs bg-surface border border-outline-variant text-muted-foreground">
                {patient.tipoDocumento || "CI"}: {patient.documento}
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-emerald-400" />
            Portal de Paciente · Historial clínico confidencial y citas confirmadas
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <Button
            size="sm"
            onClick={() => setShowRequestAppointmentModal(true)}
            className="gap-1.5 text-xs bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
          >
            <CalendarPlus className="size-3.5" />
            Solicitar Cita Médica
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setIsFirstTimeOnboarding(false);
              setShowProfileModal(true);
            }}
            className="gap-1.5 text-xs border-primary/40 text-primary hover:bg-primary/10"
          >
            <Edit3 className="size-3.5" />
            Actualizar mis datos
          </Button>

          <a
            href="https://calendar.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-surface-container transition-colors shadow-sm"
          >
            <ExternalLink className="size-3.5" />
            Google Calendar
          </a>
        </div>
      </div>

      {/* Tarjeta de Ficha de Salud Rápida */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="border-outline-variant bg-surface/60 shadow-sm p-3.5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-primary/10 text-primary shrink-0">
              <CalendarClock className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Citas</p>
              <p className="text-sm font-bold text-foreground truncate">{citas.length} registradas</p>
            </div>
          </div>
        </Card>

        <Card className="border-outline-variant bg-surface/60 shadow-sm p-3.5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 shrink-0">
              <FileText className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Consultas</p>
              <p className="text-sm font-bold text-foreground truncate">
                {notes.length > 0
                  ? `${notes.length} confirmada${notes.length > 1 ? "s" : ""}`
                  : `${citas.filter((c: any) => c.status === "COMPLETED").length} realizada${citas.filter((c: any) => c.status === "COMPLETED").length !== 1 ? "s" : ""}`}
              </p>
            </div>
          </div>
        </Card>

        <Card className="border-outline-variant bg-surface/60 shadow-sm p-3.5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 shrink-0">
              <AlertTriangle className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Alergias</p>
              <p className="text-xs font-medium text-foreground truncate" title={patient?.allergies || "Ninguna registrada"}>
                {patient?.allergies ? patient.allergies : "Ninguna"}
              </p>
            </div>
          </div>
        </Card>

        <Card className="border-outline-variant bg-surface/60 shadow-sm p-3.5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-wine-500/10 text-wine-300 shrink-0">
              <HeartPulse className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Epicrisis</p>
              <p className="text-sm font-bold text-foreground truncate">{epicrises.length} emitidas</p>
            </div>
          </div>
        </Card>
      </div>

      {/* Navegación por Pestañas del Portal */}
      <div className="flex flex-wrap gap-1 rounded-lg border border-outline-variant bg-surface-container/60 p-1 text-xs">
        <button
          type="button"
          onClick={() => setActiveTab("resumen")}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-all ${
            activeTab === "resumen"
              ? "bg-primary text-primary-foreground font-semibold shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Activity className="size-4" />
          Resumen de Salud
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("especialistas")}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-all ${
            activeTab === "especialistas"
              ? "bg-primary text-primary-foreground font-semibold shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Stethoscope className="size-4" />
          Especialistas de Turno ({activeDoctors.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("citas")}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-all ${
            activeTab === "citas"
              ? "bg-primary text-primary-foreground font-semibold shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <CalendarDays className="size-4" />
          Mis Citas ({citas.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("dependientes")}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-all ${
            activeTab === "dependientes"
              ? "bg-primary text-primary-foreground font-semibold shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <UsersRound className="size-4" />
          Dependientes
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("historial")}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-all ${
            activeTab === "historial"
              ? "bg-primary text-primary-foreground font-semibold shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <FileText className="size-4" />
          Consultas & Recetas ({notes.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("epicrisis")}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-all ${
            activeTab === "epicrisis"
              ? "bg-primary text-primary-foreground font-semibold shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <HeartPulse className="size-4" />
          Epicrisis y Altas ({epicrises.length})
        </button>
      </div>

      {/* CONTENIDO DE PESTAÑA: RESUMEN DE SALUD */}
      {activeTab === "resumen" && (
        <div className="space-y-6 animate-in fade-in">
          {(!patient?.phone || !patient?.address || !patient?.bloodType) && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 backdrop-blur-sm">
              <div className="flex items-center gap-3 text-xs">
                <AlertTriangle className="size-5 text-amber-400 shrink-0" />
                <div className="space-y-0.5">
                  <p className="font-semibold text-foreground">
                    Ficha de paciente pendiente de completar
                  </p>
                  <p className="text-muted-foreground">
                    Por favor registra tu teléfono, dirección domiciliaria y grupo sanguíneo para la atención clínica.
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setIsFirstTimeOnboarding(false);
                  setShowProfileModal(true);
                }}
                className="text-xs shrink-0 border-amber-500/40 text-amber-300 hover:bg-amber-500/20 w-full sm:w-auto"
              >
                Completar mis datos
              </Button>
            </div>
          )}

          {/* Próxima Cita */}
          {upcomingCita ? (
            <Card className="border-primary/40 bg-gradient-to-br from-primary/10 to-surface shadow-md">
              <CardHeader className="pb-2 border-b border-primary/20">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-sm font-bold text-primary">
                    <CalendarClock className="size-4" />
                    {upcomingCita.status === "SCHEDULED" && !upcomingCita.secretaryId
                      ? "Solicitud de Cita Médica (Por confirmar)"
                      : "Próxima Cita Médica Confirmada"}
                  </CardTitle>
                  <PatientCitaBadge cita={upcomingCita} />
                </div>
              </CardHeader>
              <CardContent className="p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-base sm:text-lg font-bold text-foreground capitalize">
                    {new Date(upcomingCita.scheduledAt).toLocaleDateString("es-ES", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                      <Clock className="size-3.5 text-primary" />
                      {new Date(upcomingCita.scheduledAt).toLocaleTimeString("es-ES", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      ({upcomingCita.durationMinutes || 30} min)
                    </span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Stethoscope className="size-3.5 text-primary" />
                      {upcomingCita.medico?.fullName || "Médico Asignado"} ({upcomingCita.medico?.specialty || "Medicina General"})
                    </span>
                  </div>
                  {upcomingCita.reason && (
                    <p className="text-xs text-muted-foreground pt-1">
                      Motivo: <span className="text-foreground font-medium">{upcomingCita.reason}</span>
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  <a
                    href={getGoogleCalendarUrl(upcomingCita, displayName)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs bg-primary text-primary-foreground hover:bg-primary/90 px-3 py-2 rounded-lg font-medium shadow-sm transition-colors"
                  >
                    <ExternalLink className="size-3.5" />
                    Google Calendar
                  </a>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 border-outline-variant hover:bg-surface-container text-xs h-9"
                    onClick={() => handleExportIcs(upcomingCita)}
                  >
                    <Download className="size-3.5" />
                    Descargar .ics
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-outline-variant bg-surface/50">
              <CardContent className="p-6 text-center space-y-2">
                <CalendarDays className="size-8 text-muted-foreground/60 mx-auto mb-1" />
                <p className="text-sm font-semibold text-foreground">No tienes citas médicas pendientes</p>
                <p className="text-xs text-muted-foreground">
                  Comunícate con recepción o solicita tu próxima consulta seleccionando tu médico y horario.
                </p>
                <div className="pt-2">
                  <Button
                    size="sm"
                    onClick={() => setShowRequestAppointmentModal(true)}
                    className="gap-1.5 text-xs bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    <CalendarPlus className="size-3.5" />
                    Solicitar Cita Médica
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Últimas Indicaciones y Notas Clínicas */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="border-outline-variant shadow-sm">
              <CardHeader className="border-b border-outline-variant/60 bg-surface-container/40 pb-3">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Pill className="size-4 text-primary" />
                  Últimas Indicaciones Médicas
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-3">
                {notes.length === 0 || !notes[0]?.planIndicaciones ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">
                    Sin indicaciones médicas recientes.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">
                        Dr(a). {notes[0]?.author?.fullName || "Médico Tratante"}
                      </span>
                      <span>
                        {new Date(notes[0]?.confirmedAt || notes[0]?.createdAt).toLocaleDateString("es-ES")}
                      </span>
                    </div>
                    <div className="rounded-lg bg-surface-container/60 border border-outline-variant/40 p-3 text-xs leading-relaxed text-foreground whitespace-pre-wrap font-sans">
                      {notes[0].planIndicaciones}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-outline-variant shadow-sm">
              <CardHeader className="border-b border-outline-variant/60 bg-surface-container/40 pb-3">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <UserRound className="size-4 text-primary" />
                  Datos Clínicos de Emergencia
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-outline-variant/40">
                  <span className="text-muted-foreground">Contacto de Emergencia:</span>
                  <span className="font-semibold text-foreground">
                    {patient?.emergencyName || "No registrado"} {patient?.emergencyPhone ? `(${patient.emergencyPhone})` : ""}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-outline-variant/40">
                  <span className="text-muted-foreground">Seguro Médico:</span>
                  <span className="font-medium text-foreground">{patient?.insurance || "Particular / Ninguno"}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-outline-variant/40">
                  <span className="text-muted-foreground">Teléfono de Contacto:</span>
                  <span className="font-medium text-foreground">{patient?.phone || "No registrado"}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-outline-variant/40">
                  <span className="text-muted-foreground">Dirección:</span>
                  <span className="font-medium text-foreground truncate max-w-[200px]" title={patient?.address || ""}>
                    {patient?.address || "No registrada"}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-outline-variant/40">
                  <span className="text-muted-foreground">Grupo Sanguíneo:</span>
                  <span className="font-mono font-bold text-primary">{patient?.bloodType || "No registrado"}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-outline-variant/40">
                  <span className="text-muted-foreground">Etnia:</span>
                  <span className="font-medium text-foreground">{patient?.ethnicity || "No registrada"}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-outline-variant/40">
                  <span className="text-muted-foreground">Talla / Peso:</span>
                  <span className="font-medium text-foreground font-mono">
                    {patient?.heightCm ? `${patient.heightCm} cm` : "—"} · {patient?.weightKg ? `${patient.weightKg} kg` : "—"}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-outline-variant/40">
                  <span className="text-muted-foreground">Fecha de Nacimiento:</span>
                  <span className="font-medium text-foreground">
                    {patient?.birthDate ? new Date(patient.birthDate).toLocaleDateString("es-ES") : "No registrada"}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-muted-foreground">Alergias Conocidas:</span>
                  <span className="font-medium text-amber-400">{patient?.allergies || "Ninguna"}</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* CONTENIDO DE PESTAÑA: ESPECIALISTAS Y MÉDICOS DE TURNO */}
      {activeTab === "especialistas" && (
        <div className="space-y-6 animate-in fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-outline-variant/60 pb-4">
            <div>
              <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                <Stethoscope className="size-5 text-primary" />
                Directorio de Especialistas y Médicos de Turno
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Consulta los profesionales disponibles según tu necesidad de atención y agenda directamente.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => {
                setSelectedDoctorForModal(undefined);
                setShowRequestAppointmentModal(true);
              }}
              className="gap-1.5 text-xs bg-primary text-primary-foreground hover:bg-primary/90 shrink-0"
            >
              <CalendarPlus className="size-3.5" />
              Solicitar Cita General
            </Button>
          </div>

          {/* Filtro por Necesidades de Atención */}
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
              Necesidad de Atención Médica:
            </label>
            <div className="flex flex-wrap gap-2">
              {PATIENT_ATTENTION_CATEGORIES.map((cat) => {
                const isSelected = doctorCategoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setDoctorCategoryFilter(cat.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                      isSelected
                        ? "bg-primary text-primary-foreground font-semibold shadow-sm ring-2 ring-primary/40"
                        : "bg-surface border border-outline-variant text-muted-foreground hover:text-foreground hover:bg-surface-container"
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Grid de Cards de Médicos */}
          {loadingDoctors ? (
            <div className="p-12 text-center text-xs text-muted-foreground">
              Cargando directorio de profesionales médicos...
            </div>
          ) : filteredDoctors.length === 0 ? (
            <Card className="border-outline-variant bg-surface/50">
              <CardContent className="p-8 text-center space-y-3">
                <Stethoscope className="size-8 text-muted-foreground/60 mx-auto" />
                <p className="text-sm font-semibold text-foreground">
                  No hay profesionales disponibles en esta categoría
                </p>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Puedes cambiar el filtro a &quot;Todos&quot; para ver el equipo médico completo de DoctorIA o solicitar una cita general.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setDoctorCategoryFilter("all")}
                  className="text-xs"
                >
                  Ver todos los profesionales
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredDoctors.map((doc: any) => {
                const docName = doc.fullName || doc.email || "Profesional Médico";
                const initials = docName
                  .split(" ")
                  .map((p: string) => p[0])
                  .filter(Boolean)
                  .slice(0, 2)
                  .join("")
                  .toUpperCase() || "DR";

                return (
                  <Card
                    key={doc.id}
                    className="border-outline-variant/80 bg-surface/70 hover:border-primary/50 hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <CardHeader className="p-5 pb-3">
                      <div className="flex items-start gap-3.5">
                        <div className="size-11 rounded-full bg-gradient-to-br from-primary/30 to-primary/10 border border-primary/40 flex items-center justify-center font-bold text-sm text-primary shrink-0 shadow-inner">
                          {initials}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <CardTitle className="text-sm font-bold text-foreground leading-tight truncate">
                            Dr(a). {docName}
                          </CardTitle>
                          <Badge
                            variant="outline"
                            className="text-[11px] font-medium border-primary/40 text-primary bg-primary/5 px-2 py-0"
                          >
                            {doc.specialty || "Medicina General"}
                          </Badge>
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="p-5 pt-0 space-y-3">
                      <div className="space-y-1.5 border-t border-outline-variant/40 pt-3 text-xs text-muted-foreground">
                        <div className="flex items-center gap-2">
                          <Clock className="size-3.5 text-primary shrink-0" />
                          <span>Turnos: Lun - Vie (08:00 - 18:00)</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin className="size-3.5 text-primary shrink-0" />
                          <span className="truncate">Consultorios DoctorIA · Presencial / Virtual</span>
                        </div>
                      </div>

                      <Button
                        size="sm"
                        onClick={() => {
                          setSelectedDoctorForModal(doc.id);
                          setShowRequestAppointmentModal(true);
                        }}
                        className="w-full gap-1.5 text-xs bg-primary text-primary-foreground hover:bg-primary/90 mt-2 shadow-sm font-semibold"
                      >
                        <CalendarPlus className="size-3.5" />
                        Agendar Cita
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CONTENIDO DE PESTAÑA: MIS CITAS */}
      {activeTab === "citas" && (
        <div className="space-y-4 animate-in fade-in">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <CalendarDays className="size-4 text-primary" />
              Historial de Citas Médicas ({citas.length})
            </h3>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowRequestAppointmentModal(true)}
                className="gap-1.5 text-xs border-primary/40 text-primary hover:bg-primary/10 h-8"
              >
                <CalendarPlus className="size-3.5" />
                Nueva Solicitud
              </Button>
              <div className="flex items-center rounded-lg border border-outline-variant bg-surface p-0.5 text-xs">
                <button
                  type="button"
                  className={`px-2.5 py-1 rounded-md transition-all ${
                    citasViewMode === "list"
                      ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  onClick={() => setCitasViewMode("list")}
                >
                  Lista
                </button>
                <button
                  type="button"
                  className={`px-2.5 py-1 rounded-md transition-all ${
                    citasViewMode === "calendar"
                      ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  onClick={() => setCitasViewMode("calendar")}
                >
                  Calendario
                </button>
              </div>
            </div>
          </div>

          {citasViewMode === "calendar" ? (
            <ClinicalCalendarView citas={citas} />
          ) : (
            <Card className="border-outline-variant shadow-sm overflow-hidden">
              <CardContent className="p-0 divide-y divide-outline-variant/40">
                {citas.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <CalendarDays className="size-8 text-muted-foreground/60 mx-auto" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-foreground">No tienes citas médicas registradas en el sistema</p>
                      <p className="text-xs text-muted-foreground">
                        Solicita tu primera cita seleccionando el médico de tu preferencia y un horario disponible.
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => setShowRequestAppointmentModal(true)}
                      className="gap-1.5 text-xs bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                      <CalendarPlus className="size-3.5" />
                      Solicitar Cita Médica
                    </Button>
                  </div>
                ) : (
                  citas.map((c: any) => (
                    <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-surface-container/30 transition-colors">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-foreground">
                            {new Date(c.scheduledAt).toLocaleDateString("es-ES", {
                              weekday: "short",
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                          <span className="text-xs font-semibold text-primary">
                            {new Date(c.scheduledAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}
                          </span>
                          <PatientCitaBadge cita={c} />
                          {c.familiarDependiente && (
                            <Badge variant="outline" className="text-[11px] border-primary/40 text-primary bg-primary/5">
                              {c.familiarDependiente.firstName} {c.familiarDependiente.lastName}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Médico: <strong className="text-foreground">{c.medico?.fullName || "Médico Asignado"}</strong> ({c.medico?.specialty || "Medicina General"})
                          {c.reason && ` · Motivo: ${c.reason}`}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <a
                          href={getGoogleCalendarUrl(c, displayName)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs border border-primary/40 bg-primary/10 px-2.5 py-1.5 rounded-md text-primary hover:bg-primary/20 transition-colors shadow-sm font-medium"
                          title="Añadir a Google Calendar"
                        >
                          <ExternalLink className="size-3" />
                          Google Calendar
                        </a>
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
                  ))
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* CONTENIDO DE PESTAÑA: DEPENDIENTES */}
      {activeTab === "dependientes" && (
        <div className="animate-in fade-in">
          <FamiliarDependientesPanel />
        </div>
      )}

      {/* CONTENIDO DE PESTAÑA: CONSULTAS & NOTAS */}
      {activeTab === "historial" && (
        <div className="space-y-6 animate-in fade-in">
          {/* Sección de Consultas / Citas Médicas Completadas */}
          <div className="space-y-4">
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <CheckCircle2 className="size-4 text-emerald-400" />
              Consultas Médicas Atendidas & Completadas ({citas.filter((c: any) => c.status === "COMPLETED").length})
            </h3>

            {citas.filter((c: any) => c.status === "COMPLETED").length === 0 ? (
              <Card className="border-outline-variant bg-surface/50">
                <CardContent className="p-6 text-center text-xs text-muted-foreground">
                  Aún no tienes citas médicas marcadas como completadas.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {citas
                  .filter((c: any) => c.status === "COMPLETED")
                  .map((c: any) => (
                    <Card key={c.id} className="border-emerald-500/30 bg-emerald-500/5 shadow-sm">
                      <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-foreground">
                              {new Date(c.scheduledAt).toLocaleDateString("es-ES", {
                                weekday: "short",
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })}
                            </span>
                            <span className="text-xs font-semibold text-primary">
                              {new Date(c.scheduledAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}
                            </span>
                            <PatientCitaBadge cita={c} />
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Médico: <strong className="text-foreground">{c.medico?.fullName || "Médico Asignado"}</strong> ({c.medico?.specialty || "Medicina General"})
                            {c.reason && ` · Motivo: ${c.reason}`}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-xs gap-1.5 border-outline-variant"
                            onClick={() => handleExportIcs(c)}
                          >
                            <Download className="size-3.5" />
                            Descargar .ics
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
              </div>
            )}
          </div>

          {/* Sección de Notas e Indicaciones Confirmadas */}
          <div className="space-y-4 pt-2">
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <FileText className="size-4 text-primary" />
              Notas Clínicas & Indicaciones Confirmadas ({notes.length})
            </h3>

            {notes.length === 0 ? (
              <Card className="border-outline-variant bg-surface/50">
                <CardContent className="p-6 text-center text-xs text-muted-foreground">
                  Aún no tienes notas clínicas confirmadas por tus doctores.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {notes.map((n: any) => (
                  <Card key={n.id} className="border-outline-variant shadow-sm">
                    <CardHeader className="border-b border-outline-variant/60 bg-surface-container/40 p-4 pb-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <FileText className="size-4 text-primary" />
                          <span className="text-sm font-bold text-foreground">
                            Consulta con Dr(a). {n.author?.fullName || "Médico Tratante"}
                          </span>
                          <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-400">
                            Confirmada
                          </Badge>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {new Date(n.createdAt).toLocaleDateString("es-ES", {
                            day: "2-digit",
                            month: "long",
                            year: "numeric",
                          })}
                        </span>
                      </div>
                    </CardHeader>
                    <CardContent className="p-4 space-y-3 text-xs">
                      {n.motivoConsulta && (
                        <div>
                          <strong className="text-muted-foreground block mb-0.5">Motivo de Consulta:</strong>
                          <p className="text-foreground font-medium">{n.motivoConsulta}</p>
                        </div>
                      )}

                      {n.planIndicaciones && (
                        <div className="rounded-lg bg-surface-container/80 border border-primary/20 p-3 space-y-1">
                          <strong className="text-primary font-bold flex items-center gap-1.5">
                            <Pill className="size-3.5" />
                            Plan de Tratamiento e Indicaciones Médicas:
                          </strong>
                          <p className="text-foreground whitespace-pre-wrap leading-relaxed">
                            {n.planIndicaciones}
                          </p>
                        </div>
                      )}

                      {n.cie11Code && (
                        <div className="pt-1">
                          <Badge variant="outline" className="text-[11px] border-primary/40 text-primary font-medium">
                            Diagnóstico CIE-11: {n.cie11Code} - {n.cie11Description}
                          </Badge>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CONTENIDO DE PESTAÑA: EPICRISIS */}
      {activeTab === "epicrisis" && (
        <div className="space-y-4 animate-in fade-in">
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <HeartPulse className="size-4 text-primary" />
            Epicrisis y Altas Médicas ({epicrises.length})
          </h3>

          <div className="space-y-4">
            {epicrises.length === 0 ? (
              <Card className="border-outline-variant">
                <CardContent className="p-8 text-center text-xs text-muted-foreground">
                  No tienes registros de epicrisis o altas hospitalarias emitidas.
                </CardContent>
              </Card>
            ) : (
              epicrises.map((ep: any) => (
                <Card key={ep.id} className="border-primary/30 bg-primary/5 shadow-sm">
                  <CardHeader className="border-b border-primary/20 p-4 pb-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <Sparkles className="size-4 text-primary" />
                        <span className="text-sm font-bold text-foreground">
                          Epicrisis de Alta Médica
                        </span>
                        <Badge className="bg-primary/20 text-primary text-[10px] border-primary/30">
                          Alta Médica
                        </Badge>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {new Date(ep.createdAt).toLocaleDateString("es-ES", {
                          day: "2-digit",
                          month: "long",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="p-4 space-y-3 text-xs">
                    {ep.reasonForAdmission && (
                      <div>
                        <strong className="text-muted-foreground block mb-0.5">Motivo de Ingreso / Atención:</strong>
                        <p className="text-foreground font-medium">{ep.reasonForAdmission}</p>
                      </div>
                    )}

                    {ep.evolutionSummary && (
                      <div>
                        <strong className="text-muted-foreground block mb-0.5">Resumen de Evolución:</strong>
                        <p className="text-foreground whitespace-pre-wrap">{ep.evolutionSummary}</p>
                      </div>
                    )}

                    {ep.followUpInstructions && (
                      <div className="rounded-lg bg-surface border border-primary/30 p-3 space-y-1">
                        <strong className="text-primary font-bold block">
                          Instrucciones de Cuidado y Seguimiento al Alta:
                        </strong>
                        <p className="text-foreground whitespace-pre-wrap leading-relaxed">
                          {ep.followUpInstructions}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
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
        open={showRequestAppointmentModal}
        onOpenChange={(open) => {
          setShowRequestAppointmentModal(open);
          if (!open) setSelectedDoctorForModal(undefined);
        }}
        defaultMedicoId={selectedDoctorForModal}
        patientName={displayName}
        patientId={patient?.id}
        onDone={() => {
          setSelectedDoctorForModal(undefined);
          refetchAppts();
          setActiveTab("citas");
        }}
      />

      <AppFooterBar className="mt-10" />
    </div>
  );
}
