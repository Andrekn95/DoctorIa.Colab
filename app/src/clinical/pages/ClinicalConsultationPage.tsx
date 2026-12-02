// Consulta guiada por voz (CONS-01) — pantalla minimalista.
//
// El médico llega aquí al pulsar "Iniciar" en una cita. La pantalla solo tiene:
//   - cabecera con el paciente que se está atendiendo,
//   - cuatro vistas: Conversación (chat + micrófono), Historial clínico,
//     Certificado médico y Medicamentos,
//   - el micrófono, que se minimiza a una píldora flotante al cambiar de vista
//     para que la grabación siga mientras el médico consulta otra cosa.
//
// ESTRUCTURA: la captura de voz y el armado automático de la historia clínica
// llegan en la siguiente fase (ver CONS-01 y VOZ-01 en CONTEXT.md).

import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Link as WaspRouterLink, routes } from "wasp/client/router";
import { useAuth } from "wasp/client/auth";
import {
  getConsultationSession,
  updateCitaStatus,
  useAction,
  useQuery,
} from "wasp/client/operations";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  FileBadge,
  Loader2,
  MessagesSquare,
  Pill,
} from "lucide-react";
import { cn } from "../../client/utils";
import { toast } from "../../client/hooks/use-toast";
import { useConfirm } from "../../client/hooks/use-confirm";
import { useConsultationRecorder } from "../consultation/useConsultationRecorder";
import { MicButton, MicUnavailableNote, MiniRecorder } from "../consultation/MicControls";
import { ConsultationChat, type ChatMessage } from "../consultation/ConsultationChat";
import {
  AllergyBanner,
  CertificatePanel,
  HistoryPanel,
  MedicationsPanel,
} from "../consultation/ConsultationPanels";
import type { ConsultationSession } from "../consultation";

type View = "conversacion" | "historial" | "certificado" | "medicamentos";

const VIEWS: { id: View; label: string; icon: typeof Pill }[] = [
  { id: "conversacion", label: "Conversación", icon: MessagesSquare },
  { id: "historial", label: "Historial clínico", icon: ClipboardList },
  { id: "certificado", label: "Certificado médico", icon: FileBadge },
  { id: "medicamentos", label: "Medicamentos", icon: Pill },
];

const SEX_LABEL: Record<string, string> = { F: "Femenino", M: "Masculino", O: "Otro" };
const timeFmt = new Intl.DateTimeFormat("es-EC", { hour: "2-digit", minute: "2-digit" });

function ageFrom(birthDate: Date): number {
  const b = new Date(birthDate);
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
}

export function ClinicalConsultationPage() {
  const { citaId = "" } = useParams<{ citaId: string }>();
  const { data: user } = useAuth();
  const isMedico = Boolean(user?.isMedico && !user?.isAdmin);

  const { data: session, isLoading, error } = useQuery(
    getConsultationSession,
    { citaId },
    { enabled: Boolean(citaId) && isMedico, refetchOnWindowFocus: false },
  );

  if (user && !isMedico) {
    return <CenteredNotice title="Solo el médico de la cita puede abrir la consulta" />;
  }
  if (isLoading || !user) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );
  }
  if (error || !session) {
    return <CenteredNotice title="No encontramos esta consulta" />;
  }

  return <ConsultationScreen session={session} />;
}

function ConsultationScreen({ session }: { session: ConsultationSession }) {
  const navigate = useNavigate();
  const { cita, patient } = session;
  const [view, setView] = useState<View>("conversacion");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const recorder = useConsultationRecorder();
  const updateStatusFn = useAction(updateCitaStatus);
  const { confirm, ConfirmDialog } = useConfirm();
  const [finishing, setFinishing] = useState(false);

  const inProgress = cita.status === "IN_PROGRESS";

  const addMessage = (text: string) =>
    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "medico", text, at: new Date() },
    ]);

  const finish = async () => {
    const ok = await confirm({
      title: "¿Finalizar la cita?",
      description:
        "La cita pasará a Completada. Revisa y confirma la nota clínica después desde el historial del paciente.",
      confirmText: "Finalizar cita",
      cancelText: "Seguir en consulta",
    });
    if (!ok) return;
    setFinishing(true);
    try {
      recorder.stop();
      await updateStatusFn({ citaId: cita.id, status: "COMPLETED" });
      toast({ title: "Cita completada" });
      navigate(routes.ClinicalAgendaRoute.to);
    } catch (err: any) {
      toast({
        title: "No se pudo finalizar la cita",
        description: err?.message,
        variant: "destructive",
      });
      setFinishing(false);
    }
  };

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      {/* Cabecera: a quién estoy atendiendo */}
      <header className="border-b border-border bg-card">
        <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-3 px-[max(1rem,env(safe-area-inset-left,0px))] py-3 md:px-4">
          <WaspRouterLink
            to={routes.ClinicalAgendaRoute.to}
            className="flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Volver a la agenda (la cita sigue en curso)"
            title="Volver a la agenda (la cita sigue en curso)"
          >
            <ArrowLeft className="size-4" />
          </WaspRouterLink>

          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-wine-600 text-sm font-semibold text-white">
              {patient.firstName[0]}
              {patient.lastName[0]}
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Atendiendo a
              </p>
              <h1 className="truncate text-base font-semibold sm:text-lg">
                {patient.firstName} {patient.lastName}
              </h1>
              <p className="truncate text-xs text-muted-foreground">
                {ageFrom(patient.birthDate)} años · {SEX_LABEL[patient.sex] ?? patient.sex}
                {patient.bloodType ? ` · ${patient.bloodType}` : ""} ·{" "}
                <span className="font-mono">{patient.syntheticId}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right text-xs sm:block">
              <p className="text-muted-foreground">Cita {timeFmt.format(new Date(cita.scheduledAt))}</p>
              <p className="max-w-56 truncate font-medium" title={cita.reason ?? undefined}>
                {cita.reason ?? "Sin motivo registrado"}
              </p>
            </div>
            <button
              type="button"
              onClick={finish}
              disabled={!inProgress || finishing}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
            >
              <CheckCircle2 className="size-4" />
              Finalizar
            </button>
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      {/* Menú de vistas: columna a la izquierda en escritorio, fila arriba en móvil */}
      <nav
        aria-label="Secciones de la consulta"
        className="shrink-0 border-b border-border bg-card/60 md:w-60 md:border-b-0 md:border-r"
      >
        <div className="flex gap-1 overflow-x-auto px-[max(1rem,env(safe-area-inset-left,0px))] py-2 md:flex-col md:overflow-visible md:px-3 md:py-4">
          {VIEWS.map(({ id, label, icon: Icon }) => {
            const active = view === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setView(id)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors md:w-full md:py-2.5",
                  active
                    ? "bg-wine-600 text-white"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="size-4" />
                {label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Contenido */}
      <main className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col gap-4 px-[max(1rem,env(safe-area-inset-left,0px))] py-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] md:px-6">
        {view === "conversacion" && (
          <>
            <AllergyBanner allergies={patient.allergies} />
            <ConsultationChat
              messages={messages}
              onSend={addMessage}
              disabled={!inProgress}
              patientFirstName={patient.firstName}
            />
            <div className="flex flex-col items-center gap-2 pt-1">
              <MicButton recorder={recorder} disabled={!inProgress} />
              {!inProgress && <MicUnavailableNote />}
            </div>
          </>
        )}
        {view === "historial" && <HistoryPanel patient={patient} />}
        {view === "certificado" && <CertificatePanel session={session} />}
        {view === "medicamentos" && <MedicationsPanel patient={patient} />}
      </main>
      </div>

      {view !== "conversacion" && (
        <MiniRecorder recorder={recorder} onExpand={() => setView("conversacion")} />
      )}
      {ConfirmDialog}
    </div>
  );
}

function CenteredNotice({ title }: { title: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-4 text-center">
      <p className="text-base font-semibold text-foreground">{title}</p>
      <WaspRouterLink
        to={routes.ClinicalAgendaRoute.to}
        className="inline-flex items-center gap-2 rounded-lg bg-wine-600 px-4 py-2 text-sm font-medium text-white hover:bg-wine-700"
      >
        <ArrowLeft className="size-4" />
        Volver a la agenda
      </WaspRouterLink>
    </div>
  );
}
