import { useState, useEffect } from "react";
import { useAction, useQuery } from "wasp/client/operations";
import {
  getActiveDoctorsForPatient,
  getAvailableSlots,
  requestPatientAppointment,
  rescheduleMyAppointment,
  listMisDependientes,
} from "wasp/client/operations";
import { toast } from "../../client/hooks/use-toast";
import { Button } from "../../client/components/ui/button";
import { Label } from "../../client/components/ui/label";
import { Textarea } from "../../client/components/ui/textarea";
import { MonthCalendar } from "../../client/components/ui/month-calendar";
import {
  PATIENT_ATTENTION_CATEGORIES,
  filterDoctorsByCategory,
} from "../patientCategories";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../client/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../client/components/ui/dialog";
import { Badge } from "../../client/components/ui/badge";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Stethoscope,
  UserCheck,
} from "lucide-react";

export interface RescheduleCitaTarget {
  id: string;
  medicoId: string;
  medicoName?: string;
  specialty?: string;
  durationMinutes?: number;
}

interface RequestAppointmentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
  patientName?: string;
  patientId?: string;
  defaultMedicoId?: string;
  defaultCategory?: string;
  rescheduleCita?: RescheduleCitaTarget | null;
}

const ALL_DAY_SLOTS = [
  "08:00", "08:30", "09:00", "09:30", "10:00", "10:30",
  "11:00", "11:30", "12:00", "12:30", "13:00", "13:30",
  "14:00", "14:30", "15:00", "15:30", "16:00", "16:30",
  "17:00", "17:30", "18:00", "18:30", "19:00", "19:30",
];

export function RequestAppointmentModal({
  open,
  onOpenChange,
  onDone,
  defaultMedicoId,
  defaultCategory,
  rescheduleCita,
}: RequestAppointmentModalProps) {
  const isReschedule = Boolean(rescheduleCita);
  const [medicoId, setMedicoId] = useState(
    rescheduleCita?.medicoId ?? defaultMedicoId ?? "",
  );
  const [category, setCategory] = useState(defaultCategory ?? "all");
  const [date, setDate] = useState("");
  const [debouncedDate, setDebouncedDate] = useState("");
  const [time, setTime] = useState("");
  const [reason, setReason] = useState("");
  const [familiarDependienteId, setFamiliarDependienteId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedCita, setSubmittedCita] = useState<any | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedDate(date);
    }, 300);
    return () => clearTimeout(timer);
  }, [date]);

  const { data: doctorsData, isLoading: loadingDoctors } = useQuery(
    getActiveDoctorsForPatient,
    {},
    { enabled: open, staleTime: 60_000, refetchOnWindowFocus: false }
  );

  const hasSlotParams = Boolean(
    open && medicoId && /^\d{4}-\d{2}-\d{2}$/.test(debouncedDate)
  );
  const { data: slotsData, isLoading: loadingSlots } = useQuery(
    getAvailableSlots,
    hasSlotParams
      ? {
          medicoId,
          date: debouncedDate,
          durationMinutes: rescheduleCita?.durationMinutes ?? 30,
          timezoneOffset: new Date().getTimezoneOffset(),
        }
      : ({} as any),
    { enabled: hasSlotParams, staleTime: 30_000, refetchOnWindowFocus: false }
  );

  const { data: dependientesData } = useQuery(
    listMisDependientes,
    {},
    { enabled: open && !isReschedule, staleTime: 60_000, refetchOnWindowFocus: false },
  );

  const dependientes: any[] = Array.isArray(dependientesData)
    ? dependientesData
    : [];
  const selectedDependiente = dependientes.find(
    (d) => d.id === familiarDependienteId,
  );
  const dependienteLabel = selectedDependiente
    ? `${selectedDependiente.firstName} ${selectedDependiente.lastName}`
    : "";

  const requestAppointmentFn = useAction(requestPatientAppointment);
  const rescheduleAppointmentFn = useAction(rescheduleMyAppointment);

  const resetForm = () => {
    setMedicoId(rescheduleCita?.medicoId ?? defaultMedicoId ?? "");
    setCategory(defaultCategory ?? "all");
    setDate("");
    setTime("");
    setReason("");
    setFamiliarDependienteId("");
    setIsSubmitting(false);
    setSubmittedCita(null);
  };

  useEffect(() => {
    if (open) {
      resetForm();
    }
  }, [open, defaultMedicoId, defaultCategory, rescheduleCita]);

  const doctors: any[] = Array.isArray(doctorsData) ? doctorsData : [];
  const filteredDoctors = filterDoctorsByCategory(doctors, category);
  const freeSlots: string[] = (slotsData as any)?.freeSlots ?? [];
  const baseSlots = Array.from(new Set([...ALL_DAY_SLOTS, ...freeSlots])).sort();

  const selectedDoctor = doctors.find((d) => d.id === medicoId);

  const handleCategoryChange = (categoryId: string) => {
    setCategory(categoryId);
    if (medicoId) {
      const stillVisible = filterDoctorsByCategory(doctors, categoryId).some(
        (d) => d.id === medicoId,
      );
      if (!stillVisible) {
        setMedicoId("");
        setTime("");
      }
    }
  };

  const isSlotPast = (slotTime: string) => {
    if (!date) return false;
    const slotDate = new Date(`${date}T${slotTime}:00`);
    return slotDate.getTime() <= Date.now();
  };

  const todayStr = new Date().toISOString().split("T")[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!medicoId || !date || !time) {
      toast({
        title: "Campos requeridos",
        description: "Por favor selecciona un médico, fecha y horario disponible.",
        variant: "destructive",
      });
      return;
    }

    if (!freeSlots.includes(time)) {
      toast({
        title: "Horario no disponible",
        description: "El horario seleccionado ya está ocupado o no está habilitado.",
        variant: "destructive",
      });
      return;
    }

    const scheduledAt = new Date(`${date}T${time}:00`);
    if (scheduledAt.getTime() <= Date.now()) {
      toast({
        title: "Horario inválido",
        description: "La cita debe programarse en un horario futuro.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      if (rescheduleCita) {
        await rescheduleAppointmentFn({
          citaId: rescheduleCita.id,
          scheduledAt: scheduledAt.toISOString(),
        });
        toast({
          title: "Cita reprogramada",
          description: "El nuevo horario quedó registrado y pendiente de confirmación de secretaría.",
        });
        onDone?.();
        onOpenChange(false);
        return;
      }

      const res: any = await requestAppointmentFn({
        medicoId,
        scheduledAt: scheduledAt.toISOString(),
        durationMinutes: 30,
        reason: reason.trim() || "Consulta médica general",
        familiarDependienteId: familiarDependienteId || null,
      });

      setSubmittedCita({
        ...(res?.cita || {}),
        doctorName: selectedDoctor?.fullName || "Médico asignado",
        specialty: selectedDoctor?.specialty || "Medicina General",
        date,
        time,
        reason: reason.trim() || "Consulta médica general",
        patientLabel: dependienteLabel || "",
      });

      toast({
        title: "Solicitud de cita registrada",
        description: `Tu cita con ${selectedDoctor?.fullName || "el profesional"} quedó pendiente de confirmación${dependienteLabel ? ` para ${dependienteLabel}` : ""}.`,
      });

      if (onDone) {
        onDone();
      }
    } catch (err: any) {
      toast({
        title: isReschedule ? "Error al reprogramar cita" : "Error al solicitar cita",
        description:
          err?.message ||
          "No se pudo completar la operación. Por favor intenta otro horario.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto max-w-lg border-outline-variant bg-surface text-foreground shadow-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold text-foreground">
            <CalendarDays className="size-5 text-primary" />
            {isReschedule ? "Reprogramar cita" : "Solicitar cita médica"}
          </DialogTitle>
        </DialogHeader>

        {submittedCita ? (
          <div className="space-y-4 py-3">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-300">
              <CheckCircle2 className="size-6 shrink-0 text-emerald-400 mt-0.5" />
              <div className="space-y-1">
                <h4 className="font-bold text-sm text-foreground">
                  ¡Solicitud registrada (por confirmar)!
                </h4>
                <p className="text-xs text-muted-foreground">
                  El turno quedó reservado en agenda. Secretaría confirmará tu cita antes de la atención clínica.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-outline-variant/60 bg-surface-container/40 p-4 space-y-2.5 text-xs">
              {submittedCita.patientLabel && (
                <div className="flex justify-between py-1 border-b border-outline-variant/40">
                  <span className="text-muted-foreground">Paciente atendido:</span>
                  <span className="font-semibold text-foreground">
                    {submittedCita.patientLabel}
                  </span>
                </div>
              )}
              <div className="flex justify-between py-1 border-b border-outline-variant/40">
                <span className="text-muted-foreground">Médico:</span>
                <span className="font-semibold text-foreground">
                  {submittedCita.doctorName}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-outline-variant/40">
                <span className="text-muted-foreground">Especialidad:</span>
                <Badge variant="outline" className="border-primary/40 text-primary">
                  {submittedCita.specialty}
                </Badge>
              </div>
              <div className="flex justify-between py-1 border-b border-outline-variant/40">
                <span className="text-muted-foreground">Fecha y Hora:</span>
                <span className="font-mono font-bold text-primary">
                  {new Date(`${submittedCita.date}T${submittedCita.time}:00`).toLocaleDateString("es-ES", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}{" "}
                  - {submittedCita.time}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-muted-foreground">Motivo:</span>
                <span className="font-medium text-foreground text-right max-w-[240px] truncate">
                  {submittedCita.reason}
                </span>
              </div>
            </div>

            <DialogFooter className="flex gap-2 sm:justify-between pt-2">
              <a
                href={`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
                  `Cita Médica - ${submittedCita.doctorName}`
                )}&dates=${submittedCita.date.replace(/-/g, "")}T${submittedCita.time.replace(/:/g, "")}00/${submittedCita.date.replace(/-/g, "")}T${submittedCita.time.replace(/:/g, "")}00&details=${encodeURIComponent(
                  `Cita médica con ${submittedCita.doctorName} (${submittedCita.specialty}). Motivo: ${submittedCita.reason}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-xs font-medium text-primary hover:bg-primary/20 transition-colors"
              >
                <ExternalLink className="size-3.5" />
                Añadir a Google Calendar
              </a>
              <Button
                type="button"
                onClick={() => onOpenChange(false)}
                className="bg-primary text-primary-foreground hover:bg-primary/90 text-xs"
              >
                Cerrar y Ver Mis Citas
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 py-2">
            {isReschedule ? (
              <div className="rounded-lg border border-outline-variant bg-surface-container/40 px-3.5 py-2.5 text-xs">
                <span className="text-muted-foreground">Profesional: </span>
                <strong className="text-foreground">
                  {rescheduleCita?.medicoName || selectedDoctor?.fullName || "Médico asignado"}
                </strong>
                {rescheduleCita?.specialty && (
                  <span className="text-muted-foreground"> ({rescheduleCita.specialty})</span>
                )}
              </div>
            ) : (
              <>
                {/* 1. Titular o dependiente */}
                <div className="space-y-1.5">
              <Label htmlFor="cita-paciente" className="text-xs font-semibold text-foreground">
                1. ¿Para quién es la cita? *
              </Label>
              <Select
                value={familiarDependienteId || "yo"}
                onValueChange={(val) =>
                  setFamiliarDependienteId(val === "yo" ? "" : val)
                }
              >
                <SelectTrigger
                  id="cita-paciente"
                  className="border-outline-variant bg-surface-container/60 text-xs h-10"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="border-outline-variant bg-surface text-xs">
                  <SelectItem value="yo">Para mí (titular)</SelectItem>
                  {dependientes.map((dep: any) => (
                    <SelectItem key={dep.id} value={dep.id}>
                      {dep.firstName} {dep.lastName} · {dep.parentesco}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {dependientes.length === 0 && (
                <p className="text-[11px] text-muted-foreground">
                  Para agendar a nombre de un familiar, regístralo primero en la pestaña “Dependientes”.
                </p>
              )}
            </div>

            {/* 2. Selección de Médico */}
            <div className="space-y-1.5">
              <Label htmlFor="doctor-select" className="text-xs font-semibold text-foreground">
                2. Selecciona Profesional Médico *
              </Label>
              <div
                className="flex flex-wrap gap-1.5 pb-0.5"
                role="group"
                aria-label="Filtrar por necesidad de atención"
              >
                {PATIENT_ATTENTION_CATEGORIES.map((cat) => {
                  const isActive = category === cat.id;
                  const count = filterDoctorsByCategory(doctors, cat.id).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleCategoryChange(cat.id)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all ${
                        isActive
                          ? "border-primary bg-primary/15 text-primary shadow-[0_0_8px_rgba(224,72,121,0.25)]"
                          : "border-outline-variant bg-surface-container/50 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                      }`}
                    >
                      {cat.label}
                      <span
                        className={`font-mono text-[10px] ${isActive ? "text-primary" : "text-muted-foreground/70"}`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
              <Select
                value={medicoId}
                onValueChange={(val) => {
                  setMedicoId(val);
                  setTime("");
                }}
              >
                <SelectTrigger
                  id="doctor-select"
                  className="border-outline-variant bg-surface-container/60 text-xs h-10"
                >
                  <SelectValue
                    placeholder={
                      loadingDoctors
                        ? "Cargando médicos disponibles…"
                        : filteredDoctors.length === 0
                        ? "Sin médicos en esta categoría"
                        : "Selecciona un médico"
                    }
                  />
                </SelectTrigger>
                <SelectContent className="border-outline-variant bg-surface text-xs">
                  {filteredDoctors.map((doc: any) => (
                    <SelectItem key={doc.id} value={doc.id}>
                      <div className="flex items-center gap-2">
                        <Stethoscope className="size-3.5 text-primary" />
                        <span className="font-medium text-foreground">{doc.fullName || "Médico"}</span>
                        {doc.specialty && (
                          <Badge variant="outline" className="text-[10px] py-0 px-1 border-outline-variant text-muted-foreground">
                            {doc.specialty}
                          </Badge>
                        )}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {selectedDoctor && (
                <div className="flex items-center gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-[11px] text-muted-foreground mt-1.5">
                  <UserCheck className="size-3.5 text-primary shrink-0" />
                  <span>
                    Solicitarás turno con <strong className="text-foreground">{selectedDoctor.fullName || "el profesional"}</strong>. Secretaría confirmará tu cita antes de la consulta.
                  </span>
                </div>
              )}
            </div>
              </>
            )}

            {/* 3. Selección de Fecha (calendario visual) */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">
                3. Fecha deseada *
              </Label>
              <MonthCalendar
                selected={date || undefined}
                onSelect={(d) => {
                  setDate(d);
                  setTime("");
                }}
                minDate={todayStr}
              />
            </div>

            {/* 4. Selección de Horario (Disponibilidad en tiempo real) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-foreground">
                  3. Horarios disponibles *
                </Label>
                {medicoId && date && (
                  <span className="text-[11px] text-muted-foreground font-mono">
                    {loadingSlots ? "Consultando..." : `${freeSlots.length} turnos libres`}
                  </span>
                )}
              </div>

              {!medicoId || !date ? (
                <div className="rounded-xl border border-dashed border-outline-variant/60 bg-surface-container/30 p-4 text-center text-xs text-muted-foreground">
                  Selecciona primero un médico y una fecha para consultar la disponibilidad en tiempo real.
                </div>
              ) : loadingSlots ? (
                <div className="flex items-center justify-center gap-2 rounded-xl border border-outline-variant/40 bg-surface-container/30 p-6 text-xs text-muted-foreground">
                  <Loader2 className="size-4 animate-spin text-primary" />
                  Verificando turnos disponibles con el profesional…
                </div>
              ) : (
                <div className="space-y-2.5">
                  {/* Leyenda de colores */}
                  <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono px-1 text-muted-foreground">
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <span className="size-2 rounded-full bg-emerald-400" />
                      Disponible
                    </span>
                    <span className="inline-flex items-center gap-1 text-rose-400">
                      <span className="size-2 rounded-full bg-rose-400" />
                      Ocupado
                    </span>
                    <span className="inline-flex items-center gap-1 text-muted-foreground/60">
                      <span className="size-2 rounded-full bg-muted-foreground/40" />
                      Pasado
                    </span>
                  </div>

                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 max-h-48 overflow-y-auto p-2 rounded-xl border border-outline-variant/40 bg-surface-container/30">
                    {baseSlots.map((s) => {
                      const isPast = isSlotPast(s);
                      const isBusy = !freeSlots.includes(s) && !isPast;
                      const isFree = freeSlots.includes(s) && !isPast;
                      const isSelected = time === s;

                      return (
                        <button
                          key={s}
                          type="button"
                          disabled={!isFree}
                          onClick={() => setTime(s)}
                          title={
                            isSelected
                              ? "Horario seleccionado"
                              : isBusy
                              ? "Horario ocupado"
                              : isPast
                              ? "Horario pasado"
                              : "Disponible para solicitar"
                          }
                          className={`flex flex-col items-center justify-center rounded-lg border py-2 px-1 text-xs font-mono transition-all ${
                            isSelected
                              ? "border-primary bg-primary text-primary-foreground font-bold shadow-[0_0_15px_rgba(224,72,121,0.4)] scale-105 ring-2 ring-primary"
                              : isBusy
                              ? "border-rose-500/40 bg-rose-500/10 text-rose-400 line-through cursor-not-allowed opacity-80 select-none"
                              : isPast
                              ? "border-outline-variant/30 bg-surface/20 text-muted-foreground/40 line-through cursor-not-allowed select-none"
                              : "border-emerald-500/50 bg-emerald-500/10 text-emerald-300 hover:border-emerald-400 hover:bg-emerald-500/25 hover:shadow-[0_0_10px_rgba(52,211,153,0.25)] cursor-pointer"
                          }`}
                        >
                          <span className="flex items-center gap-1">
                            {isSelected ? (
                              <CheckCircle2 className="size-3 text-primary-foreground" />
                            ) : isBusy ? (
                              <span className="size-1.5 rounded-full bg-rose-400" />
                            ) : isPast ? null : (
                              <Clock className="size-3 opacity-80" />
                            )}
                            {s}
                          </span>
                          {isBusy && (
                            <span className="text-[9px] font-sans text-rose-400/90 tracking-tight mt-0.5">
                              Ocupado
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* 5. Motivo de la Cita */}
            {!isReschedule && (
              <div className="space-y-1.5">
                <Label htmlFor="appointment-reason" className="text-xs font-semibold text-foreground">
                  5. Motivo de consulta (opcional)
                </Label>
                <Textarea
                  id="appointment-reason"
                  placeholder="Describe brevemente tus síntomas o el motivo de la consulta (ej. Control de presión arterial, chequeo anual, etc.)"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="border-outline-variant bg-surface-container/60 text-xs min-h-[70px] resize-none"
                />
              </div>
            )}

            <DialogFooter className="pt-3 gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => onOpenChange(false)}
                className="text-xs border-outline-variant text-muted-foreground"
                disabled={isSubmitting}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={!medicoId || !date || !time || isSubmitting}
                className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold shadow-sm"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    {isReschedule ? "Reprogramando…" : "Procesando solicitud…"}
                  </>
                ) : (
                  <>
                    <CalendarDays className="size-3.5" />
                    {isReschedule ? "Confirmar nuevo horario" : "Confirmar solicitud de cita"}
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
