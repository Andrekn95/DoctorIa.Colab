// Estado de la grabación de la consulta (CONS-01).
//
// ESTRUCTURA: por ahora solo maneja el estado (inactiva / grabando / en pausa)
// y el cronómetro. La captura real de audio y la transcripción llegan en la
// siguiente fase (ver VOZ-01 en CONTEXT.md: MediaRecorder + transcripción en
// el servidor, para que funcione en cualquier navegador).
//
// El estado vive en la página (no en la pestaña), así la grabación sigue
// aunque el médico cambie a Historial, Certificado o Medicamentos.

import { useCallback, useEffect, useRef, useState } from "react";

export type RecorderStatus = "idle" | "recording" | "paused";

export interface ConsultationRecorder {
  status: RecorderStatus;
  elapsedMs: number;
  start: () => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
}

export function useConsultationRecorder(): ConsultationRecorder {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [elapsedMs, setElapsedMs] = useState(0);
  // Tiempo acumulado antes del tramo actual + inicio del tramo actual.
  const accumulatedRef = useRef(0);
  const segmentStartRef = useRef<number | null>(null);

  useEffect(() => {
    if (status !== "recording") return;
    const id = window.setInterval(() => {
      const start = segmentStartRef.current ?? Date.now();
      setElapsedMs(accumulatedRef.current + (Date.now() - start));
    }, 500);
    return () => window.clearInterval(id);
  }, [status]);

  const closeSegment = () => {
    if (segmentStartRef.current != null) {
      accumulatedRef.current += Date.now() - segmentStartRef.current;
      segmentStartRef.current = null;
    }
    setElapsedMs(accumulatedRef.current);
  };

  const start = useCallback(() => {
    accumulatedRef.current = 0;
    segmentStartRef.current = Date.now();
    setElapsedMs(0);
    setStatus("recording");
    // TODO(VOZ-01): pedir micrófono y arrancar MediaRecorder.
  }, []);

  const pause = useCallback(() => {
    closeSegment();
    setStatus("paused");
  }, []);

  const resume = useCallback(() => {
    segmentStartRef.current = Date.now();
    setStatus("recording");
  }, []);

  const stop = useCallback(() => {
    closeSegment();
    setStatus("idle");
    // TODO(VOZ-01): cerrar MediaRecorder y enviar el último tramo a transcribir.
  }, []);

  return { status, elapsedMs, start, pause, resume, stop };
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
