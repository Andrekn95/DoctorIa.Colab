import { useState } from "react";
import { Link as WaspRouterLink, routes } from "wasp/client/router";
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Clock,
  User,
  Plus,
  ExternalLink,
  Edit3,
  Activity,
  XCircle,
  Download,
  UserCheck,
  FileText,
  Phone,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { Button } from "../../client/components/ui/button";
import { Badge } from "../../client/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "../../client/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../../client/components/ui/dialog";
import { CitaBadge, initialsOf } from "./CitaBadge";
import { generateIcsFile, downloadIcsFile } from "../../shared/utils/icsGenerator";
import { toast } from "../../client/hooks/use-toast";
import {
  type CalendarViewMode,
  getCalendarHeaderTitle,
  getCitaStatusColor,
} from "../services/calendarFormat";

export type { CalendarViewMode };

interface CalendarViewProps {
  citas: any[];
  onSelectCita?: (cita: any) => void;
  onNewCitaAtDate?: (date: Date) => void;
  onEditCita?: (cita: any) => void;
  onRunTransition?: (citaId: string, status: string, label: string) => Promise<boolean | void>;
  busyCitaId?: string | null;
}

export function ClinicalCalendarView({
  citas,
  onSelectCita,
  onNewCitaAtDate,
  onEditCita,
  onRunTransition,
  busyCitaId,
}: CalendarViewProps) {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<CalendarViewMode>("week");
  const [selectedDetailCita, setSelectedDetailCita] = useState<any | null>(null);

  // Navegación de fechas
  const handlePrev = () => {
    const d = new Date(currentDate);
    if (viewMode === "day") d.setDate(d.getDate() - 1);
    else if (viewMode === "week") d.setDate(d.getDate() - 7);
    else if (viewMode === "month") d.setMonth(d.getMonth() - 1);
    else if (viewMode === "year") d.setFullYear(d.getFullYear() - 1);
    setCurrentDate(d);
  };

  const handleNext = () => {
    const d = new Date(currentDate);
    if (viewMode === "day") d.setDate(d.getDate() + 1);
    else if (viewMode === "week") d.setDate(d.getDate() + 7);
    else if (viewMode === "month") d.setMonth(d.getMonth() + 1);
    else if (viewMode === "year") d.setFullYear(d.getFullYear() + 1);
    setCurrentDate(d);
  };

  const handleToday = () => setCurrentDate(new Date());

  const handleCitaClick = (cita: any, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedDetailCita(cita);
    onSelectCita?.(cita);
  };

  const handleExportIcs = (cita: any) => {
    try {
      const start = new Date(cita.scheduledAt);
      const end = new Date(start.getTime() + (cita.durationMinutes || 30) * 60_000);
      const ics = generateIcsFile({
        summary: `Cita Médica - ${cita.patient?.firstName ?? ""} ${cita.patient?.lastName ?? ""} (${cita.patient?.syntheticId ?? ""})`,
        description: `Consulta médica programada en DoctorIA.\nPaciente: ${cita.patient?.firstName ?? ""} ${cita.patient?.lastName ?? ""}\nMotivo: ${cita.reason || "Consulta médica general"}`,
        location: "Consultorio Médico - DoctorIA",
        startTime: start,
        endTime: end,
        organizer: cita.medico?.fullName || "DoctorIA",
      });
      downloadIcsFile(`cita-${cita.patient?.syntheticId ?? "sin-id"}-${start.toISOString().slice(0, 10)}.ics`, ics);
      toast({
        title: "Calendario descargado",
        description: "El archivo .ics de la cita fue guardado con éxito.",
      });
    } catch (e: any) {
      toast({
        title: "Error al exportar",
        description: "No se pudo generar el archivo de calendario.",
        variant: "destructive",
      });
    }
  };

  // ----------------------------------------------------
  // VISTA D�?A (Day View)
  // ----------------------------------------------------
  // VISTA DÍA (Day View)
  // ----------------------------------------------------
  const renderDayView = () => {
    const dayStart = new Date(currentDate);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(currentDate);
    dayEnd.setHours(23, 59, 59, 999);

    const dayCitas = citas.filter((c) => {
      const d = new Date(c.scheduledAt);
      return d >= dayStart && d <= dayEnd;
    });

    const hours = Array.from({ length: 14 }, (_, i) => i + 7); // 7:00 a 20:00

    return (
      <div className="space-y-2 divide-y divide-outline-variant/30">
        {hours.map((hour) => {
          const hourCitas = dayCitas.filter((c) => {
            const d = new Date(c.scheduledAt);
            return d.getHours() === hour;
          });

          return (
            <div key={hour} className="flex min-h-16 gap-4 py-2 hover:bg-surface-high/20 transition-colors">
              <div className="w-16 shrink-0 text-right text-xs font-mono text-muted-foreground pt-1">
                {String(hour).padStart(2, "0")}:00
              </div>
              <div className="flex-1 space-y-1.5 min-w-0">
                {hourCitas.map((cita) => (
                  <div
                    key={cita.id}
                    onClick={(e) => handleCitaClick(cita, e)}
                    className={`cursor-pointer rounded-lg border p-2 text-xs transition-all shadow-sm flex items-center justify-between gap-2 hover:scale-[1.01] ${getCitaStatusColor(cita.status)}`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground truncate">
                          {cita.patient?.firstName ?? ""} {cita.patient?.lastName ?? ""} ({cita.patient?.syntheticId ?? ""})
                        </span>
                        <CitaBadge status={cita.status} />
                      </div>
                      <p className="text-muted-foreground text-[11px] truncate">
                        {new Date(cita.scheduledAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })} · {cita.durationMinutes} min · {cita.reason || "Consulta médica"}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button size="sm" variant="ghost" className="size-7 p-0" title="Ver detalles">
                        <ExternalLink className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // ----------------------------------------------------
  // VISTA SEMANA (Week View)
  // ----------------------------------------------------
  const renderWeekView = () => {
    const startOfWeek = new Date(currentDate);
    const day = startOfWeek.getDay() || 7;
    startOfWeek.setDate(startOfWeek.getDate() - day + 1);

    const weekDays = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(startOfWeek);
      d.setDate(d.getDate() + i);
      return d;
    });

    const isToday = (d: Date) => {
      const today = new Date();
      return (
        d.getDate() === today.getDate() &&
        d.getMonth() === today.getMonth() &&
        d.getFullYear() === today.getFullYear()
      );
    };

    return (
      <div className="grid grid-cols-7 gap-2 overflow-x-auto min-w-[700px]">
        {weekDays.map((date, idx) => {
          const dayCitas = citas.filter((c) => {
            const cd = new Date(c.scheduledAt);
            return (
              cd.getDate() === date.getDate() &&
              cd.getMonth() === date.getMonth() &&
              cd.getFullYear() === date.getFullYear()
            );
          });

          return (
            <div
              key={idx}
              className={`rounded-xl border p-2 min-h-[360px] flex flex-col justify-between transition-colors ${
                isToday(date)
                  ? "border-primary/50 bg-primary/5 shadow-[0_0_15px_rgba(224,72,121,0.1)]"
                  : "border-outline-variant/40 bg-surface/30"
              }`}
            >
              <div>
                <div className="text-center border-b border-outline-variant/40 pb-2 mb-2">
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground mono-label">
                    {date.toLocaleDateString("es-ES", { weekday: "short" })}
                  </p>
                  <p className={`text-base font-bold ${isToday(date) ? "text-primary" : "text-foreground"}`}>
                    {date.getDate()}
                  </p>
                </div>

                <div className="space-y-1.5 overflow-y-auto max-h-[260px] pr-0.5">
                  {dayCitas.map((cita) => (
                    <div
                      key={cita.id}
                      onClick={(e) => handleCitaClick(cita, e)}
                      className={`cursor-pointer rounded-lg border p-2 text-[11px] transition-transform hover:scale-[1.02] shadow-sm ${getCitaStatusColor(cita.status)}`}
                    >
                      <div className="font-semibold truncate flex items-center justify-between">
                        <span>
                          {new Date(cita.scheduledAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        <span className="text-[9px] opacity-80 uppercase tracking-wider">
                          {cita.durationMinutes || 30}m
                        </span>
                      </div>
                      <p className="font-medium text-foreground truncate mt-0.5">
                        {cita.patient?.firstName ?? ""} {cita.patient?.lastName ?? ""}
                      </p>
                      <p className="text-[10px] text-muted-foreground truncate">
                        {cita.patient?.syntheticId}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {onNewCitaAtDate && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full text-xs text-muted-foreground hover:text-primary mt-2 h-7"
                  onClick={() => onNewCitaAtDate(date)}
                >
                  <Plus className="size-3 mr-1" />
                  Cita
                </Button>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  // ----------------------------------------------------
  // VISTA MES (Month View - Google Calendar Style)
  // ----------------------------------------------------
  const renderMonthView = () => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const startOffset = (firstDay.getDay() + 6) % 7; // Lunes = 0
    const totalDays = lastDay.getDate();

    const days: (Date | null)[] = [];
    for (let i = 0; i < startOffset; i++) {
      days.push(null);
    }
    for (let d = 1; d <= totalDays; d++) {
      days.push(new Date(year, month, d));
    }

    const isToday = (d: Date | null) => {
      if (!d) return false;
      const today = new Date();
      return (
        d.getDate() === today.getDate() &&
        d.getMonth() === today.getMonth() &&
        d.getFullYear() === today.getFullYear()
      );
    };

    return (
      <div className="space-y-2">
        <div className="grid grid-cols-7 gap-1 text-center font-mono text-[11px] uppercase tracking-wider text-muted-foreground pb-1">
          <span>Lun</span>
          <span>Mar</span>
          <span>Mié</span>
          <span>Jue</span>
          <span>Vie</span>
          <span>Sáb</span>
          <span>Dom</span>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {days.map((date, idx) => {
            if (!date) {
              return <div key={`empty-${idx}`} className="min-h-24 rounded-lg bg-surface-container/20 opacity-30" />;
            }

            const dayCitas = citas.filter((c) => {
              const cd = new Date(c.scheduledAt);
              return (
                cd.getDate() === date.getDate() &&
                cd.getMonth() === date.getMonth() &&
                cd.getFullYear() === date.getFullYear()
              );
            });

            return (
              <div
                key={date.toISOString()}
                onClick={() => onNewCitaAtDate?.(date)}
                className={`group min-h-24 rounded-xl border p-2 flex flex-col justify-between transition-all cursor-pointer hover:border-primary/50 hover:bg-primary/5 ${
                  isToday(date)
                    ? "border-primary/60 bg-primary/10 shadow-[0_0_15px_rgba(224,72,121,0.15)] ring-1 ring-primary/40"
                    : "border-outline-variant/40 bg-surface/40"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-bold ${isToday(date) ? "text-primary" : "text-foreground"}`}>
                    {date.getDate()}
                  </span>
                  {dayCitas.length > 0 && (
                    <span className="flex size-4 items-center justify-center rounded-full bg-primary/20 text-[10px] font-bold text-primary">
                      {dayCitas.length}
                    </span>
                  )}
                </div>

                <div className="space-y-1 overflow-y-auto max-h-16 py-1">
                  {dayCitas.slice(0, 2).map((c) => (
                    <div
                      key={c.id}
                      onClick={(e) => handleCitaClick(c, e)}
                      className={`truncate rounded px-1.5 py-0.5 text-[10px] font-medium border hover:scale-[1.02] transition-transform ${getCitaStatusColor(c.status)}`}
                      title={`${c.patient?.firstName ?? ""} ${c.patient?.lastName ?? ""} - ${new Date(c.scheduledAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`}
                    >
                      {new Date(c.scheduledAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} {c.patient?.firstName ?? ""}
                    </div>
                  ))}
                  {dayCitas.length > 2 && (
                    <p className="text-[9px] text-muted-foreground text-center font-mono">
                      +{dayCitas.length - 2} más
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // ----------------------------------------------------
  // VISTA AÑO (Year View - 12 Months Heatmap)
  // ----------------------------------------------------
  const renderYearView = () => {
    const year = currentDate.getFullYear();
    const months = [
      "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
      "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
    ];

    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {months.map((mName, mIdx) => {
          const monthCitas = citas.filter((c) => {
            const cd = new Date(c.scheduledAt);
            return cd.getFullYear() === year && cd.getMonth() === mIdx;
          });

          return (
            <Card
              key={mName}
              onClick={() => {
                const target = new Date(currentDate);
                target.setMonth(mIdx);
                setCurrentDate(target);
                setViewMode("month");
              }}
              className="cursor-pointer border-outline-variant hover:border-primary/60 hover:bg-primary/5 transition-all p-3 text-center"
            >
              <h4 className="text-sm font-bold text-foreground">{mName}</h4>
              <p className="text-2xl font-bold text-primary my-2">{monthCitas.length}</p>
              <p className="text-[10px] text-muted-foreground mono-label uppercase">Citas agendadas</p>
            </Card>
          );
        })}
      </div>
    );
  };

  return (
    <>
      <Card className="overflow-hidden border-outline-variant/60 bg-surface/40 backdrop-blur-md shadow-lg">
        <CardHeader className="border-b border-outline-variant/40 bg-surface-container/30 p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            {/* Controles de Navegación de Fecha */}
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleToday} className="text-xs">
                Hoy
              </Button>
              <div className="flex items-center">
                <Button variant="ghost" size="sm" onClick={handlePrev} className="size-8 p-0">
                  <ChevronLeft className="size-4" />
                </Button>
                <Button variant="ghost" size="sm" onClick={handleNext} className="size-8 p-0">
                  <ChevronRight className="size-4" />
                </Button>
              </div>
              <h2 className="text-base sm:text-lg font-bold text-foreground capitalize">
                {getCalendarHeaderTitle(viewMode, currentDate)}
              </h2>
            </div>

            {/* Selector de Modo de Vista (Día | Semana | Mes | Año) */}
            <div className="flex items-center rounded-lg border border-outline-variant/60 bg-surface-container/50 p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setViewMode("day")}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  viewMode === "day" ? "bg-primary text-primary-foreground font-semibold shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Día
              </button>
              <button
                type="button"
                onClick={() => setViewMode("week")}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  viewMode === "week" ? "bg-primary text-primary-foreground font-semibold shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Semana
              </button>
              <button
                type="button"
                onClick={() => setViewMode("month")}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  viewMode === "month" ? "bg-primary text-primary-foreground font-semibold shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Mes
              </button>
              <button
                type="button"
                onClick={() => setViewMode("year")}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  viewMode === "year" ? "bg-primary text-primary-foreground font-semibold shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Año
              </button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-6">
          {viewMode === "day" && renderDayView()}
          {viewMode === "week" && renderWeekView()}
          {viewMode === "month" && renderMonthView()}
          {viewMode === "year" && renderYearView()}
        </CardContent>
      </Card>

      {/* Detalle de Cita tipo Ant Design / Sonner Floating Modal */}
      <Dialog
        open={Boolean(selectedDetailCita)}
        onOpenChange={(v) => !v && setSelectedDetailCita(null)}
      >
        <DialogContent className="max-w-lg border-outline-variant/80 bg-surface/95 backdrop-blur-xl shadow-2xl p-6">
          {selectedDetailCita && (
            <div className="space-y-5">
              <DialogHeader className="space-y-2 pb-3 border-b border-outline-variant/40">
                <div className="flex items-center justify-between">
                  <CitaBadge
                    status={selectedDetailCita.status}
                    patientInitials={
                      selectedDetailCita.patient
                        ? initialsOf(selectedDetailCita.patient)
                        : undefined
                    }
                  />
                  <span className="text-xs font-mono text-muted-foreground flex items-center gap-1.5">
                    <Clock className="size-3.5 text-primary" />
                    {selectedDetailCita.durationMinutes || 30} min
                  </span>
                </div>
                <DialogTitle className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
                  <CalendarDays className="size-5 text-primary" />
                  {new Date(selectedDetailCita.scheduledAt).toLocaleDateString("es-ES", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground font-mono">
                  Horario:{" "}
                  <span className="text-foreground font-bold">
                    {new Date(selectedDetailCita.scheduledAt).toLocaleTimeString("es-ES", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>{" "}
                  a{" "}
                  <span className="text-foreground font-bold">
                    {new Date(
                      new Date(selectedDetailCita.scheduledAt).getTime() +
                        (selectedDetailCita.durationMinutes || 30) * 60_000,
                    ).toLocaleTimeString("es-ES", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </DialogDescription>
              </DialogHeader>

              {/* Información del Paciente */}
              <div className="rounded-xl border border-outline-variant/60 bg-surface-container/40 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-9 items-center justify-center rounded-full bg-primary/20 text-primary font-bold text-xs ring-1 ring-primary/40">
                      {selectedDetailCita.patient?.firstName?.[0] || "P"}
                      {selectedDetailCita.patient?.lastName?.[0] || ""}
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-foreground">
                        {selectedDetailCita.patient?.firstName} {selectedDetailCita.patient?.lastName}
                      </h4>
                      <p className="text-[11px] font-mono text-muted-foreground">
                        Código: <span className="text-primary font-semibold">{selectedDetailCita.patient?.syntheticId}</span>
                      </p>
                    </div>
                  </div>
                  {selectedDetailCita.patient?.documento && (
                    <Badge variant="outline" className="text-[10px] font-mono">
                      Doc: {selectedDetailCita.patient.documento}
                    </Badge>
                  )}
                </div>

                {selectedDetailCita.patient?.phone && (
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground pt-1.5 border-t border-outline-variant/30">
                    <Phone className="size-3 text-primary" />
                    <span>Contacto: {selectedDetailCita.patient.phone}</span>
                  </div>
                )}
              </div>

              {/* Información del Médico y Motivo */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-outline-variant/60 bg-surface-container/30 p-3 space-y-1">
                  <span className="text-muted-foreground font-medium flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
                    <UserCheck className="size-3.5 text-primary" />
                    Médico Tratante
                  </span>
                  <p className="font-semibold text-foreground text-sm">
                    {selectedDetailCita.medico?.fullName || "Médico Asignado"}
                  </p>
                  {selectedDetailCita.medico?.specialty && (
                    <p className="text-muted-foreground text-[11px]">
                      {selectedDetailCita.medico.specialty}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-outline-variant/60 bg-surface-container/30 p-3 space-y-1">
                  <span className="text-muted-foreground font-medium flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
                    <FileText className="size-3.5 text-primary" />
                    Motivo de Consulta
                  </span>
                  <p className="text-foreground italic line-clamp-2">
                    {selectedDetailCita.reason || "Consulta médica general"}
                  </p>
                </div>
              </div>

              {/* Acciones Rápidas */}
              <div className="space-y-3 pt-2 border-t border-outline-variant/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      onClick={() => handleExportIcs(selectedDetailCita)}
                      className="text-xs gap-1.5 border-outline-variant"
                    >
                      <Download className="size-3.5" />
                      Descargar .ics
                    </Button>

                    {onEditCita && selectedDetailCita.status === "SCHEDULED" && (
                      <Button
                        size="sm"
                        variant="outline"
                        type="button"
                        onClick={() => {
                          const c = selectedDetailCita;
                          setSelectedDetailCita(null);
                          onEditCita(c);
                        }}
                        className="text-xs gap-1.5 border-outline-variant"
                      >
                        <Edit3 className="size-3.5" />
                        Editar Cita
                      </Button>
                    )}
                  </div>

                  {selectedDetailCita.patient?.id && (
                    <WaspRouterLink
                      to={routes.ClinicalPatientDetailRoute.to}
                      params={{ patientId: selectedDetailCita.patient.id }}
                    >
                      <Button size="sm" className="text-xs gap-1.5 shadow-[0_0_12px_rgba(224,72,121,0.3)]">
                        <span>Ir a Ficha Clínica</span>
                        <ArrowRight className="size-3.5" />
                      </Button>
                    </WaspRouterLink>
                  )}
                </div>

                {/* Transiciones de Estado Rápidas */}
                {onRunTransition && (
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    {selectedDetailCita.status === "SCHEDULED" && (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          type="button"
                          disabled={busyCitaId === selectedDetailCita.id}
                          onClick={async () => {
                            await onRunTransition(selectedDetailCita.id, "CANCELLED", "Cancelar");
                            setSelectedDetailCita(null);
                          }}
                          className="text-xs text-destructive hover:bg-destructive/10 h-8"
                        >
                          <XCircle className="size-3.5 mr-1" />
                          Cancelar Cita
                        </Button>
                        <Button
                          size="sm"
                          variant="default"
                          type="button"
                          disabled={busyCitaId === selectedDetailCita.id}
                          onClick={async () => {
                            const ok = await onRunTransition(selectedDetailCita.id, "IN_PROGRESS", "Iniciar atención");
                            if (ok !== false) {
                              setSelectedDetailCita((prev: any) => prev ? { ...prev, status: "IN_PROGRESS" } : null);
                            }
                          }}
                          className="text-xs bg-wine-600 hover:bg-wine-500 text-white h-8"
                        >
                          <Activity className="size-3.5 mr-1" />
                          Iniciar Atención
                        </Button>
                      </>
                    )}

                    {selectedDetailCita.status === "IN_PROGRESS" && (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          type="button"
                          disabled={busyCitaId === selectedDetailCita.id}
                          onClick={async () => {
                            await onRunTransition(selectedDetailCita.id, "CANCELLED", "Cancelar");
                            setSelectedDetailCita(null);
                          }}
                          className="text-xs text-destructive hover:bg-destructive/10 h-8"
                        >
                          <XCircle className="size-3.5 mr-1" />
                          Cancelar Cita
                        </Button>
                        <Button
                          size="sm"
                          variant="default"
                          type="button"
                          disabled={busyCitaId === selectedDetailCita.id}
                          onClick={async () => {
                            await onRunTransition(selectedDetailCita.id, "COMPLETED", "Completar");
                            setSelectedDetailCita((prev: any) => prev ? { ...prev, status: "COMPLETED" } : null);
                          }}
                          className="text-xs bg-emerald-600 hover:bg-emerald-500 text-white h-8"
                        >
                          <CheckCircle2 className="size-3.5 mr-1" />
                          Completar Consulta
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
