// Consulta guiada por voz (CONS-01) — pantalla minimalista.
//
// El médico llega aquí al pulsar "Iniciar" en una cita. La pantalla solo tiene:
//   - cabecera con el paciente que se está atendiendo,
//   - cuatro vistas: Conversación (chat + micrófono), Historial clínico,
//     Certificado médico y Medicamentos,
//   - el micrófono, que se minimiza a una píldora flotante al cambiar de vista
//     para que la grabación siga mientras el médico consulta otra cosa.
//
// El micrófono transcribe la conversación en vivo. "Armar historia clínica"
// pide a DoctorIA una propuesta (secciones de la nota + medicamentos) que el
// médico revisa y confirma antes de guardarla (ConsultationReview).

import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Link as WaspRouterLink, routes } from "wasp/client/router";
import { useAuth } from "wasp/client/auth";
import {
  analyzeConsultationTranscript,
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
  Sparkles,
} from "lucide-react";
import { cn } from "../../client/utils";
import { toast } from "../../client/hooks/use-toast";
import { useConfirm } from "../../client/hooks/use-confirm";
import { useConsultationRecorder } from "../consultation/useConsultationRecorder";
import { MicButton, MicUnavailableNote, MiniRecorder } from "../consultation/MicControls";
import { ConsultationChat, type ChatMessage, type ChatRole } from "../consultation/ConsultationChat";
import { ConsultationReview } from "../consultation/ConsultationReview";
import {
  clearConversationDraft,
  loadConversationDraft,
  saveConversationDraft,
} from "../consultation/conversationDraft";
import {
  AllergyBanner,
  CertificatePanel,
  HistoryPanel,
  MedicationsPanel,
} from "../consultation/ConsultationPanels";
import type { ConsultationSession, SaveConsultationResult } from "../consultation";
import type { ConsultationExtraction } from "../services/consultationExtraction";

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
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    loadConversationDraft(cita.id),
  );
  const addMessage = (role: ChatRole, text: string) =>
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), role, text, at: new Date() }]);
  const recorder = useConsultationRecorder((text) => addMessage("transcripcion", text));
  const updateStatusFn = useAction(updateCitaStatus);
  const analyzeFn = useAction(analyzeConsultationTranscript);
  const { confirm, ConfirmDialog } = useConfirm();
  const [finishing, setFinishing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [savedNoteCount, setSavedNoteCount] = useState(session.savedNoteCount);
  // El médico pidió finalizar: al guardar la historia, la cita se completa.
  const [finishAfterSave, setFinishAfterSave] = useState(false);
  const [review, setReview] = useState<{
    transcript: string;
    extraction: ConsultationExtraction;
    aiAssisted: boolean;
  } | null>(null);

  const inProgress = cita.status === "IN_PROGRESS";

  useEffect(() => {
    saveConversationDraft(cita.id, messages);
  }, [cita.id, messages]);

  // Lo que se envía a la IA y queda como texto original de la nota: la
  // transcripción y lo escrito por el médico, sin los avisos de DoctorIA.
  const transcript = messages
    .filter((m) => m.role !== "asistente")
    .map((m) => m.text)
    .join("\n");

  const openManualReview = (text: string) =>
    setReview({
      transcript: text,
      aiAssisted: false,
      extraction: {
        sections: {
          motivoConsulta: cita.reason,
          notaClinica: text || null,
          examenFisico: null,
          valoracionClinica: null,
          planIndicaciones: null,
        },
        medications: [],
        unclassifiedContent: null,
        alertasFidelidad: [],
      },
    });

  // Devuelve false si el médico no llegó a la pantalla de revisión.
  const buildHistory = async (): Promise<boolean> => {
    if (recorder.status === "recording") recorder.pause();
    // Incluye la frase que se estaba escuchando al pausar.
    const text = [transcript, recorder.interim].filter(Boolean).join("\n").trim();
    if (!text) return false;
    setAnalyzing(true);
    try {
      const extraction = await analyzeFn({ citaId: cita.id, transcript: text });
      setReview({ transcript: text, extraction, aiAssisted: true });
      return true;
    } catch (err: any) {
      const ok = await confirm({
        title: "DoctorIA no pudo armar la historia",
        description: `${err?.message ?? "El asistente de IA no respondió."} Puedes completar la nota a mano con la conversación.`,
        confirmText: "Completar a mano",
        cancelText: "Volver a la conversación",
      });
      if (ok) openManualReview(text);
      return ok;
    } finally {
      setAnalyzing(false);
    }
  };

  const completeCita = async () => {
    setFinishing(true);
    try {
      recorder.stop();
      await updateStatusFn({ citaId: cita.id, status: "COMPLETED" });
      clearConversationDraft(cita.id);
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

  const onSaved = async (result: SaveConsultationResult) => {
    setReview(null);
    setSavedNoteCount((n) => n + 1);
    setMessages([
      {
        id: crypto.randomUUID(),
        role: "asistente",
        text:
          result.prescriptionCount > 0
            ? `Guardé la nota clínica y ${result.prescriptionCount} medicamento(s). Confírmala con su CIE-11 desde Historial clínico.`
            : "Guardé la nota clínica. Confírmala con su CIE-11 desde Historial clínico.",
        at: new Date(),
      },
    ]);
    toast({ title: "Historia clínica guardada" });
    if (finishAfterSave) {
      await completeCita();
      return;
    }
    setView(result.prescriptionCount > 0 ? "medicamentos" : "historial");
  };

  const cancelReview = () => {
    setReview(null);
    setFinishAfterSave(false);
  };

  // Cada cita queda registrada en la historia clínica: no se finaliza con
  // conversación sin guardar ni sin al menos una nota guardada en la cita.
  const finish = async () => {
    const hasPending = Boolean(transcript || recorder.interim);
    if (hasPending || savedNoteCount === 0) {
      const ok = await confirm({
        title: "Guarda la historia clínica antes de finalizar",
        description: hasPending
          ? "Esta conversación todavía no está en la historia clínica del paciente. Revísala y guárdala; después la cita se finalizará."
          : "Esta cita aún no tiene nota clínica. Complétala y guárdala; después la cita se finalizará.",
        confirmText: hasPending ? "Armar historia clínica" : "Completar nota",
        cancelText: "Seguir en consulta",
      });
      if (!ok) return;
      setView("conversacion");
      if (hasPending) {
        setFinishAfterSave(await buildHistory());
      } else {
        openManualReview("");
        setFinishAfterSave(true);
      }
      return;
    }

    const ok = await confirm({
      title: "¿Finalizar la cita?",
      description:
        "La cita pasará a Completada. Confirma la nota clínica con su CIE-11 desde el historial del paciente.",
      confirmText: "Finalizar cita",
      cancelText: "Seguir en consulta",
    });
    if (ok) await completeCita();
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
        {view === "conversacion" && review && (
          <ConsultationReview
            citaId={cita.id}
            transcript={review.transcript}
            extraction={review.extraction}
            aiAssisted={review.aiAssisted}
            onCancel={cancelReview}
            onSaved={onSaved}
            saveLabel={finishAfterSave ? "Guardar y finalizar cita" : undefined}
          />
        )}
        {view === "conversacion" && !review && (
          <>
            <AllergyBanner allergies={patient.allergies} />
            <ConsultationChat
              messages={messages}
              interim={recorder.interim}
              onSend={(text) => addMessage("medico", text)}
              disabled={!inProgress}
              patientFirstName={patient.firstName}
            />
            <div className="flex flex-col items-center gap-3 pt-1">
              <MicButton recorder={recorder} disabled={!inProgress || analyzing} />
              {!inProgress && <MicUnavailableNote />}
              {inProgress && (
                <button
                  type="button"
                  onClick={buildHistory}
                  disabled={analyzing || (!transcript && !recorder.interim)}
                  className="inline-flex items-center gap-2 rounded-lg border border-wine-300 px-4 py-2 text-sm font-medium text-wine-700 hover:bg-accent disabled:opacity-40 dark:text-wine-200"
                >
                  {analyzing ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Sparkles className="size-4" />
                  )}
                  {analyzing ? "DoctorIA está armando la historia…" : "Armar historia clínica"}
                </button>
              )}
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
