import { useEffect, useRef, useState } from "react";
import { useAction, useQuery } from "wasp/client/operations";
import {
  getDoctorsAgenda,
  getPatients,
  getAvailableSlots,
  manageCita,
} from "wasp/client/operations";
import { toast } from "../../client/hooks/use-toast";
import { Button } from "../../client/components/ui/button";
import { Input } from "../../client/components/ui/input";
import { Label } from "../../client/components/ui/label";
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
  DialogClose,
} from "../../client/components/ui/dialog";
import { Badge } from "../../client/components/ui/badge";
import { AlertCircle, CalendarCheck, CheckCircle2, Clock, Mic, Plus, UserCheck } from "lucide-react";
import {
  matchByName,
  type AppointmentDraft,
} from "../../client/voice/appointmentDraft";

export function NewAppointmentModal({
  open,
  onOpenChange,
  defaultPatientId,
  defaultDate,
  voiceDraft,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  defaultPatientId?: string;
  defaultDate?: Date;
  voiceDraft?: AppointmentDraft | null;
  onDone?: () => void;
}) {
  const [medicoId, setMedicoId] = useState("");
  const [patientId, setPatientId] = useState(defaultPatientId ?? "");
  const todayInput = (() => {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${now.getFullYear()}-${month}-${day}`;
  })();
  const [date, setDate] = useState(() => {
    if (!defaultDate) return "";
    const m = String(defaultDate.getMonth() + 1).padStart(2, "0");
    const d = String(defaultDate.getDate()).padStart(2, "0");
    return `${defaultDate.getFullYear()}-${m}-${d}`;
  });
  const [debouncedDate, setDebouncedDate] = useState("");
  const [time, setTime] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [voiceTimeWarning, setVoiceTimeWarning] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const appliedDraftRef = useRef<AppointmentDraft | null>(null);
  const [createdSummary, setCreatedSummary] = useState<{
    patientName: string;
    syntheticId: string;
    medicoName: string;
    date: string;
    time: string;
    reason?: string;
  } | null>(null);

  // Duración estándar fijada a 30 minutos
  const DURATION_MINUTES = 30;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedDate(date);
    }, 300);
    return () => clearTimeout(timer);
  }, [date]);

  const { data: medicosData, isLoading: loadingMedicos } = useQuery(
    getDoctorsAgenda,
    {},
    { enabled: open, staleTime: 60_000, refetchOnWindowFocus: false },
  );

  const { data: patientsData, isLoading: loadingPatients } = useQuery(
    getPatients,
    {
      page: 1,
      pageSize: 200,
    },
    { enabled: open, staleTime: 60_000, refetchOnWindowFocus: false },
  );

  const hasSlotParams = Boolean(
    open && medicoId && /^\d{4}-\d{2}-\d{2}$/.test(debouncedDate),
  );
  const { data: slots, isLoading: loadingSlots } = useQuery(
    getAvailableSlots,
    hasSlotParams
      ? {
          medicoId,
          date: debouncedDate,
          durationMinutes: DURATION_MINUTES,
          timezoneOffset: new Date().getTimezoneOffset(),
        }
      : ({} as any),
    { enabled: hasSlotParams, staleTime: 30_000, refetchOnWindowFocus: false },
  );

  const createCitaFn = useAction(manageCita);

  const resetForm = () => {
    setPatientId(defaultPatientId ?? "");
    setMedicoId("");
    setDate("");
    setTime("");
    setReason("");
    setBusy(false);
    setCreatedSummary(null);
    setVoiceTimeWarning(null);
  };

  useEffect(() => {
    if (open) {
      resetForm();
    }
  }, [open, defaultPatientId]);

  // Pre-reserva por voz: aplica el borrador UNA sola vez por draft (tras
  // cargar pacientes/médicos). "Agendar otra cita" no lo re-aplica.
  useEffect(() => {
    if (!open || !voiceDraft || appliedDraftRef.current === voiceDraft) return;
    if (!patientsData || !medicosData) return;
    appliedDraftRef.current = voiceDraft;
    const patients = patientsData.patients ?? [];
    const medicos = medicosData.medicos ?? [];
    if (voiceDraft.patientName) {
      const p = matchByName(patients, voiceDraft.patientName);
      if (p) setPatientId(p.id);
    }
    if (voiceDraft.medicoName) {
      const m = matchByName(medicos, voiceDraft.medicoName);
      if (m) setMedicoId(m.id);
    }
    if (
      voiceDraft.dateISO &&
      /^\d{4}-\d{2}-\d{2}$/.test(voiceDraft.dateISO) &&
      voiceDraft.dateISO >= todayInput
    ) {
      setDate(voiceDraft.dateISO);
    }
  }, [open, voiceDraft, patientsData, medicosData]);

  const allMedicos = medicosData?.medicos ?? [];
  const allPatients = patientsData?.patients ?? [];
  const freeSlots: string[] = slots?.freeSlots ?? [];

  // La hora del draft solo se aplica si el turno está libre (o cuando el
  // usuario completa médico+fecha y llegan los slots).
  useEffect(() => {
    if (!open || !voiceDraft?.time || !freeSlots.length) return;
    if (freeSlots.includes(voiceDraft.time)) {
      setTime(voiceDraft.time);
      setVoiceTimeWarning(null);
    } else {
      setVoiceTimeWarning(voiceDraft.time);
    }
  }, [open, voiceDraft, freeSlots]);

  // Paciente seleccionado y sus médicos autorizados
  const selectedPatient = allPatients.find((p: any) => p.id === patientId);
  const authorizedMedicoIds: string[] = (
    selectedPatient?.authorizedMedicos ?? []
  ).map((a: any) => a.medicoId);

  // Todos los médicos activos pueden ser seleccionados para la cita
  const availableMedicos = allMedicos;

  const handlePatientChange = (newPatientId: string) => {
    setPatientId(newPatientId);
    setTime("");
    const targetPatient = allPatients.find((p: any) => p.id === newPatientId);
    const authIds = (targetPatient?.authorizedMedicos ?? []).map(
      (a: any) => a.medicoId,
    );
    const validMedicos = allMedicos.filter((m: any) => authIds.includes(m.id));
    if (validMedicos.length === 1) {
      setMedicoId(validMedicos[0].id);
    }
  };

  const handleMedicoChange = (newMedicoId: string) => {
    setMedicoId(newMedicoId);
    setTime("");
  };

  const handleDateChange = (newDate: string) => {
    if (newDate && newDate < todayInput) {
      return;
    }
    setDate(newDate);
    setTime("");
  };

  const handleCreate = async () => {
    if (!medicoId || !patientId || !date || !time) {
      toast({
        title: "Campos requeridos",
        description: "Por favor complete médico, paciente, fecha y hora.",
        variant: "destructive",
      });
      return;
    }

    if (!freeSlots.includes(time)) {
      toast({
        title: "Horario no disponible",
        description: "El horario seleccionado no está disponible.",
        variant: "destructive",
      });
      return;
    }

    const scheduledAt = new Date(`${date}T${time}:00`);
    if (scheduledAt.getTime() <= Date.now()) {
      toast({
        title: "Fecha inválida",
        description: "La cita no puede programarse en el pasado.",
        variant: "destructive",
      });
      return;
    }

    setBusy(true);
    try {
      await createCitaFn({
        action: "CREATE",
        data: {
          medicoId,
          patientId,
          scheduledAt,
          durationMinutes: DURATION_MINUTES,
          reason: reason.trim() || undefined,
        },
      });

      const chosenDoctor = allMedicos.find((m: any) => m.id === medicoId);

      setCreatedSummary({
        patientName: selectedPatient
          ? `${selectedPatient.firstName} ${selectedPatient.lastName}`
          : "Paciente",
        syntheticId: selectedPatient?.syntheticId ?? "",
        medicoName: chosenDoctor?.fullName || chosenDoctor?.email || "Médico",
        date,
        time,
        reason: reason.trim() || undefined,
      });

      toast({ title: "Cita agendada correctamente" });
      onDone?.();
    } catch (err: any) {
      toast({
        title: "No se pudo crear la cita",
        description: err?.message,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const isSlotPast = (slotTime: string) => {
    if (!date) return false;
    const slotDate = new Date(`${date}T${slotTime}:00`);
    return slotDate.getTime() <= Date.now();
  };

  const ALL_DAY_SLOTS = [
    "07:00", "07:30", "08:00", "08:30", "09:00", "09:30",
    "10:00", "10:30", "11:00", "11:30", "12:00", "12:30",
    "13:00", "13:30", "14:00", "14:30", "15:00", "15:30",
    "16:00", "16:30", "17:00", "17:30", "18:00", "18:30",
    "19:00", "19:30", "20:00", "20:30",
  ];
  const baseSlots = Array.from(new Set([...ALL_DAY_SLOTS, ...freeSlots])).sort();

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {voiceDraft ? (
              <Mic className="size-5 text-primary" />
            ) : (
              <CalendarCheck className="size-5 text-primary" />
            )}
            {voiceDraft ? "Pre-reserva por voz" : "Nueva cita médica"}
          </DialogTitle>
        </DialogHeader>

        {createdSummary ? (
          /* Resumen de Cita Creada */
          <div className="space-y-4 py-2">
            <div className="flex items-center gap-3 rounded-lg border border-primary/30 bg-primary/10 p-4 text-primary">
              <CheckCircle2 className="size-6 shrink-0" />
              <div>
                <h4 className="font-semibold text-sm">
                  ¡Cita programada con éxito!
                </h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  La cita ha quedado registrada en la agenda y en la ficha del
                  paciente.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-outline-variant/60 bg-surface/50 p-4 space-y-2.5 text-xs">
              <div className="flex justify-between border-b border-outline-variant/40 pb-2">
                <span className="text-muted-foreground">Paciente:</span>
                <span className="font-semibold text-foreground">
                  {createdSummary.patientName} ({createdSummary.syntheticId})
                </span>
              </div>
              <div className="flex justify-between border-b border-outline-variant/40 pb-2">
                <span className="text-muted-foreground">Médico tratante:</span>
                <span className="font-medium text-foreground">
                  Dr. {createdSummary.medicoName}
                </span>
              </div>
              <div className="flex justify-between border-b border-outline-variant/40 pb-2">
                <span className="text-muted-foreground">Fecha y hora:</span>
                <span className="font-mono font-medium text-foreground">
                  {createdSummary.date} a las {createdSummary.time} (30 min)
                </span>
              </div>
              {createdSummary.reason && (
                <div className="flex justify-between pt-1">
                  <span className="text-muted-foreground">Motivo:</span>
                  <span className="italic text-foreground">
                    {createdSummary.reason}
                  </span>
                </div>
              )}
            </div>

            <DialogFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-2 pt-2">
              <Button
                variant="outline"
                onClick={resetForm}
                className="w-full sm:w-auto gap-1.5"
              >
                <Plus className="size-4" />
                Agendar otra cita
              </Button>
              <Button
                onClick={() => onOpenChange(false)}
                className="w-full sm:w-auto"
              >
                Ver en agenda
              </Button>
            </DialogFooter>
          </div>
        ) : (
          /* Formulario de Agendamiento */
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Card de pre-reserva: qué escuchó la voz + qué falta verificar */}
            {voiceDraft && (
              <div className="space-y-2 rounded-lg border border-primary/40 bg-primary/10 p-3 sm:col-span-2">
                <p className="mono-label flex items-center gap-1.5 text-[11px] uppercase tracking-widest text-primary">
                  <Mic className="size-3.5" />
                  Pre-reserva detectada
                </p>
                <p className="text-xs italic text-muted-foreground">
                  «{voiceDraft.raw}»
                </p>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {(
                    [
                      ["Paciente", voiceDraft.patientName],
                      ["Médico", voiceDraft.medicoName],
                      ["Fecha", voiceDraft.dateISO],
                      ["Hora", voiceDraft.time],
                    ] as Array<[string, string | undefined]>
                  ).map(([label, value]) => (
                    <span
                      key={label}
                      className={`rounded border px-1.5 py-0.5 font-mono ${
                        value
                          ? "border-primary/40 bg-background/60 text-foreground"
                          : "border-outline-variant/60 text-muted-foreground"
                      }`}
                    >
                      {label}: {value ?? "—"}
                    </span>
                  ))}
                </div>
                {selectedPatient?.phone && (
                  <p className="text-[11px] text-muted-foreground">
                    Teléfono:{" "}
                    <span className="font-mono text-foreground">
                      {selectedPatient.phone}
                    </span>
                  </p>
                )}
                <p className="text-[11px] text-muted-foreground">
                  Verifique los datos: nada se guarda hasta que pulse «Aceptar y
                  crear cita».
                </p>
                {voiceTimeWarning && (
                  <p className="text-[11px] text-amber-400">
                    La hora {voiceTimeWarning} no está disponible para este
                    médico/fecha; elija otro turno.
                  </p>
                )}
              </div>
            )}

            {/* Selección de Paciente */}
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Paciente</Label>
              <Select
                value={patientId || undefined}
                onValueChange={handlePatientChange}
                disabled={loadingPatients}
              >
                <SelectTrigger className="border-outline-variant bg-surface/70 backdrop-blur-sm">
                  <SelectValue
                    placeholder={
                      loadingPatients
                        ? "Cargando pacientes…"
                        : "Seleccione paciente"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {allPatients.map((p: any) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.firstName} {p.lastName} ({p.syntheticId})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Selección de Médico */}
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="flex items-center justify-between">
                <span>Profesional médico</span>
                {allMedicos.length > 0 && (
                  <span className="text-[11px] font-normal text-muted-foreground">
                    {allMedicos.length}{" "}
                    {allMedicos.length === 1
                      ? "profesional disponible"
                      : "profesionales disponibles"}
                  </span>
                )}
              </Label>
              <Select
                value={medicoId || undefined}
                onValueChange={handleMedicoChange}
                disabled={
                  !patientId ||
                  loadingMedicos ||
                  availableMedicos.length === 0
                }
              >
                <SelectTrigger className="border-outline-variant bg-surface/70 backdrop-blur-sm">
                  <SelectValue
                    placeholder={
                      !patientId
                        ? "Seleccione primero un paciente"
                        : availableMedicos.length === 0
                          ? "Sin médicos activos disponibles"
                          : "Seleccione profesional médico"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {availableMedicos.map((m: any) => {
                    const isAssigned = authorizedMedicoIds.includes(m.id);
                    return (
                      <SelectItem key={m.id} value={m.id}>
                        <div className="flex items-center gap-1.5">
                          <UserCheck className="size-3.5 text-primary" />
                          <span>{m.fullName || m.email}</span>
                          {m.specialty ? (
                            <span className="text-xs text-muted-foreground">
                              · {m.specialty}
                            </span>
                          ) : null}
                          {isAssigned && (
                            <Badge
                              variant="outline"
                              className="ml-1 text-[10px] py-0 px-1 text-primary border-primary/40"
                            >
                              Asignado
                            </Badge>
                          )}
                        </div>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            {/* Fecha */}
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="na-date">Fecha de la cita</Label>
              <Input
                id="na-date"
                type="date"
                min={todayInput}
                value={date}
                onChange={(e) => handleDateChange(e.target.value)}
                className="border-outline-variant bg-surface/70 font-mono backdrop-blur-sm"
              />
            </div>

            {/* Horarios Disponibles (Grid con diferenciación de color Disponible vs Ocupado) */}
            <div className="space-y-2 sm:col-span-2">
              <div className="flex items-center justify-between">
                <Label>Horarios del día</Label>
                {date && medicoId && (
                  <span className="text-[11px] font-normal text-muted-foreground">
                    {loadingSlots
                      ? "Consultando disponibilidad…"
                      : `${freeSlots.length} horarios libres`}
                  </span>
                )}
              </div>

              {!medicoId || !date ? (
                <div className="rounded-lg border border-dashed border-outline-variant/60 bg-surface/30 p-3 text-center text-xs text-muted-foreground">
                  Seleccione profesional y fecha para ver los turnos disponibles y ocupados.
                </div>
              ) : loadingSlots ? (
                <div className="flex items-center justify-center gap-2 rounded-lg border border-outline-variant/40 bg-surface/30 p-4 text-xs text-muted-foreground">
                  <span className="size-2 animate-pulse rounded-full bg-primary" />
                  Verificando disponibilidad de horarios…
                </div>
              ) : (
                <div className="space-y-2">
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

                  <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 max-h-48 overflow-y-auto p-1.5 border rounded-lg border-outline-variant/40 bg-surface/30">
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
                              ? "Horario ocupado por otra cita"
                              : isPast
                              ? "Horario pasado"
                              : "Disponible para agendar"
                          }
                          className={`flex flex-col items-center justify-center rounded-lg border py-2 px-1 text-xs font-mono font-medium transition-all ${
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

            {/* Motivo de la cita */}
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="na-reason">Motivo de la cita (opcional)</Label>
              <Input
                id="na-reason"
                placeholder="Ej: Control de rutina, revisión de exámenes, seguimiento…"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="border-outline-variant bg-surface/70 backdrop-blur-sm"
              />
            </div>

            <DialogFooter className="sm:col-span-2 pt-2">
              <DialogClose asChild>
                <Button variant="outline">Cancelar</Button>
              </DialogClose>
              <Button
                onClick={() => setShowConfirm(true)}
                disabled={
                  busy ||
                  !patientId ||
                  !medicoId ||
                  availableMedicos.length === 0 ||
                  !date ||
                  !time
                }
              >
                {busy ? "Agendando…" : voiceDraft ? "Aceptar y crear cita" : "Crear cita"}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>

    <Dialog open={showConfirm} onOpenChange={setShowConfirm}>
      <DialogContent className="max-w-md border-outline-variant bg-surface/95 backdrop-blur-xl">
        <DialogHeader>
          <DialogTitle>Confirmar creación de cita</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground py-2">
          ¿Estás seguro de proceder con la cita? Esta acción creará la cita en el sistema médico.
        </p>
        <DialogFooter className="flex-row justify-end gap-2 pt-2">
          <Button variant="outline" type="button" onClick={() => setShowConfirm(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={() => {
              setShowConfirm(false);
              handleCreate();
            }}
            disabled={busy}
          >
            Confirmar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}
