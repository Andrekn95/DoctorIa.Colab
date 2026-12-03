// Grabación de la consulta (CONS-01): estado, cronómetro y transcripción en
// vivo con la entrada de voz única de la app (client/voice/speechInput.ts).
//
// Cada frase confirmada llega a la pantalla por onFinalText; el texto
// provisional se expone en `interim`. El navegador corta la sesión tras un
// silencio largo: mientras el médico siga grabando, se reabre sola.
//
// El estado vive en la página (no en la pestaña), así la grabación sigue
// aunque el médico cambie a Historial, Certificado o Medicamentos.

import { useCallback, useEffect, useRef, useState } from "react";
import {
  isSpeechInputSupported,
  speechErrorMessage,
  startSpeechSession,
  type SpeechSession,
} from "../../client/voice/speechInput";

export type RecorderStatus = "idle" | "recording" | "paused";

export interface ConsultationRecorder {
  status: RecorderStatus;
  elapsedMs: number;
  interim: string;
  error: string | null;
  start: () => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
}

// Una sesión que se cierra antes de QUICK_END_MS cuenta como fallo; tras
// MAX_QUICK_ENDS seguidas se deja de reabrir (evita un bucle si el servicio de
// voz falla en silencio). Los silencios largos de la consulta no cuentan.
const QUICK_END_MS = 1500;
const MAX_QUICK_ENDS = 3;

export function useConsultationRecorder(
  onFinalText: (text: string) => void,
): ConsultationRecorder {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);

  const accumulatedRef = useRef(0);
  const segmentStartRef = useRef<number | null>(null);
  const statusRef = useRef<RecorderStatus>("idle");
  const sessionRef = useRef<SpeechSession | null>(null);
  const emittedRef = useRef("");
  const interimRef = useRef("");
  const quickEndsRef = useRef(0);
  const onFinalTextRef = useRef(onFinalText);
  onFinalTextRef.current = onFinalText;

  useEffect(() => {
    if (status !== "recording") return;
    const id = window.setInterval(() => {
      const start = segmentStartRef.current ?? Date.now();
      setElapsedMs(accumulatedRef.current + (Date.now() - start));
    }, 500);
    return () => window.clearInterval(id);
  }, [status]);

  const setStatusBoth = (next: RecorderStatus) => {
    statusRef.current = next;
    setStatus(next);
  };

  const emit = (text: string) => {
    const clean = text.trim();
    if (clean) onFinalTextRef.current(clean);
  };

  const setInterimBoth = (text: string) => {
    interimRef.current = text;
    setInterim(text);
  };

  const closeSegment = () => {
    if (segmentStartRef.current != null) {
      accumulatedRef.current += Date.now() - segmentStartRef.current;
      segmentStartRef.current = null;
    }
    setElapsedMs(accumulatedRef.current);
  };

  // Al cortar la sesión a mano el navegador ya no entrega lo pendiente: lo
  // provisional se guarda como frase para no perder las últimas palabras.
  const stopListening = () => {
    sessionRef.current?.abort();
    sessionRef.current = null;
    emit(interimRef.current);
    setInterimBoth("");
  };

  const failWith = (message: string) => {
    stopListening();
    closeSegment();
    setError(message);
    setStatusBoth("paused");
  };

  const listen = () => {
    emittedRef.current = "";
    const startedAt = Date.now();
    sessionRef.current = startSpeechSession({
      continuous: true,
      interimResults: true,
      onResult: (t) => {
        if (t.final.length > emittedRef.current.length) {
          emit(t.final.slice(emittedRef.current.length));
          emittedRef.current = t.final;
        }
        setInterimBoth(t.interim);
      },
      onError: (code) => {
        if (code === "no-speech") return;
        failWith(speechErrorMessage(code));
      },
      onEnd: () => {
        sessionRef.current = null;
        emit(interimRef.current);
        setInterimBoth("");
        if (statusRef.current !== "recording") return;
        quickEndsRef.current =
          Date.now() - startedAt < QUICK_END_MS ? quickEndsRef.current + 1 : 0;
        if (quickEndsRef.current >= MAX_QUICK_ENDS) {
          failWith("El micrófono dejó de escuchar. Pulsa reanudar para seguir.");
          return;
        }
        listen();
      },
    });
  };

  const beginListening = () => {
    setError(null);
    quickEndsRef.current = 0;
    if (!isSpeechInputSupported()) {
      setError(speechErrorMessage("unsupported"));
      return false;
    }
    listen();
    return sessionRef.current !== null;
  };

  const start = useCallback(() => {
    accumulatedRef.current = 0;
    setElapsedMs(0);
    if (!beginListening()) return;
    segmentStartRef.current = Date.now();
    setStatusBoth("recording");
  }, []);

  const pause = useCallback(() => {
    setStatusBoth("paused");
    stopListening();
    closeSegment();
  }, []);

  const resume = useCallback(() => {
    if (!beginListening()) return;
    segmentStartRef.current = Date.now();
    setStatusBoth("recording");
  }, []);

  const stop = useCallback(() => {
    setStatusBoth("idle");
    stopListening();
    closeSegment();
  }, []);

  useEffect(() => () => sessionRef.current?.abort(), []);

  return { status, elapsedMs, interim, error, start, pause, resume, stop };
}

export function formatElapsed(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
