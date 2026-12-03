// Botón de micrófono de la consulta en sus dos formas:
//  - MicButton: grande, en la pestaña Conversación.
//  - MiniRecorder: píldora flotante cuando el médico cambia de pestaña con la
//    grabación activa. La grabación NO se detiene; solo se minimiza el control.

import { Mic, MicOff, Pause, Play, Square } from "lucide-react";
import { cn } from "../../client/utils";
import { formatElapsed, type ConsultationRecorder } from "./useConsultationRecorder";

const STATUS_LABEL = {
  idle: "Pulsa para empezar a grabar la consulta",
  recording: "Grabando la consulta",
  paused: "Grabación en pausa",
} as const;

export function MicButton({
  recorder,
  disabled,
}: {
  recorder: ConsultationRecorder;
  disabled?: boolean;
}) {
  const { status, elapsedMs } = recorder;
  const isRecording = status === "recording";

  const onMainClick = () => {
    if (status === "idle") recorder.start();
    else if (status === "recording") recorder.pause();
    else recorder.resume();
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative flex items-center justify-center">
        {isRecording && (
          <span
            aria-hidden
            className="absolute inset-0 rounded-full bg-wine-500/25 motion-safe:animate-ping"
          />
        )}
        <button
          type="button"
          onClick={onMainClick}
          disabled={disabled}
          aria-pressed={status !== "idle"}
          aria-label={
            status === "idle"
              ? "Iniciar grabación"
              : status === "recording"
                ? "Pausar grabación"
                : "Reanudar grabación"
          }
          className={cn(
            "relative flex size-20 items-center justify-center rounded-full text-white shadow-lg transition-all",
            "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-wine-300",
            "disabled:cursor-not-allowed disabled:opacity-40",
            status === "idle" && "bg-wine-600 hover:bg-wine-700",
            status === "recording" && "bg-wine-500 hover:bg-wine-600",
            status === "paused" && "bg-[#58595b] hover:bg-[#46474a]",
          )}
        >
          {status === "idle" && <Mic className="size-8" />}
          {status === "recording" && <Pause className="size-8" />}
          {status === "paused" && <Play className="size-8" />}
        </button>
      </div>

      <div className="flex items-center gap-3 text-sm">
        <span className="text-muted-foreground">{STATUS_LABEL[status]}</span>
        {status !== "idle" && (
          <>
            <span className="font-mono tabular-nums text-foreground">
              {formatElapsed(elapsedMs)}
            </span>
            <button
              type="button"
              onClick={recorder.stop}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Square className="size-3" />
              Detener
            </button>
          </>
        )}
      </div>
      {recorder.error && (
        <p role="alert" className="max-w-sm text-center text-xs text-destructive">
          {recorder.error}
        </p>
      )}
    </div>
  );
}

export function MiniRecorder({
  recorder,
  onExpand,
}: {
  recorder: ConsultationRecorder;
  onExpand: () => void;
}) {
  const { status, elapsedMs } = recorder;
  if (status === "idle") return null;
  const isRecording = status === "recording";

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "fixed z-40 flex items-center gap-1 rounded-full border border-border bg-card p-1.5 pl-2 shadow-xl",
        "bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] right-[calc(1rem+env(safe-area-inset-right,0px))]",
        "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4",
      )}
    >
      <button
        type="button"
        onClick={onExpand}
        className="flex items-center gap-2 rounded-full px-2 py-1 text-sm hover:bg-muted"
        aria-label="Volver a la conversación"
      >
        <span
          className={cn(
            "size-2.5 rounded-full",
            isRecording ? "bg-wine-500 motion-safe:animate-pulse" : "bg-[#58595b]",
          )}
        />
        <span className="font-medium">{isRecording ? "Grabando" : "En pausa"}</span>
        <span className="font-mono tabular-nums text-muted-foreground">
          {formatElapsed(elapsedMs)}
        </span>
      </button>
      <button
        type="button"
        onClick={isRecording ? recorder.pause : recorder.resume}
        className="flex size-9 items-center justify-center rounded-full bg-wine-600 text-white hover:bg-wine-700"
        aria-label={isRecording ? "Pausar grabación" : "Reanudar grabación"}
      >
        {isRecording ? <Pause className="size-4" /> : <Play className="size-4" />}
      </button>
    </div>
  );
}

export function MicUnavailableNote() {
  return (
    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <MicOff className="size-3.5" />
      La cita no está en curso: la grabación está desactivada.
    </p>
  );
}
