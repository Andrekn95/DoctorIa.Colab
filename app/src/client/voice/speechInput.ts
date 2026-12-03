// Entrada de voz única de la app: todas las pantallas piden el micrófono aquí.
// Hoy transcribe la Web Speech API del navegador; el cambio a transcripción
// propia en el servidor (VOZ-01: MediaRecorder + proveedor) se hace solo en
// este archivo, sin tocar las pantallas.
//
// Regla de la sesión: cuando la pantalla llama a stop()/abort(), no recibe más
// eventos. onEnd/onError solo avisan de lo que la pantalla no provocó.

export type SpeechErrorCode =
  | "unsupported"
  | "not-allowed"
  | "no-speech"
  | "network"
  | "start-failed"
  | "unknown";

export interface SpeechTranscript {
  // Frases confirmadas de toda la sesión.
  final: string;
  // Texto provisional aún no confirmado.
  interim: string;
  // Solo lo que trajo este evento (desde resultIndex).
  latest: string;
  latestIsFinal: boolean;
}

export interface SpeechSessionOptions {
  continuous?: boolean;
  interimResults?: boolean;
  lang?: string;
  onStart?: () => void;
  onResult: (transcript: SpeechTranscript) => void;
  onError?: (code: SpeechErrorCode) => void;
  onEnd?: () => void;
}

export interface SpeechSession {
  stop: () => void;
  abort: () => void;
}

type RecognitionCtor = new () => any;

function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechInputSupported(): boolean {
  return getRecognitionCtor() !== null;
}

function isBraveBrowser(): boolean {
  return typeof navigator !== "undefined" && Boolean((navigator as any).brave);
}

export function readSpeechResults(event: any): SpeechTranscript {
  const results = event?.results ?? [];
  const from = typeof event?.resultIndex === "number" ? event.resultIndex : 0;
  let final = "";
  let interim = "";
  let latest = "";
  for (let i = 0; i < results.length; i++) {
    const text = results[i]?.[0]?.transcript ?? "";
    if (results[i].isFinal) final += `${text} `;
    else interim += `${text} `;
    if (i >= from) latest += text;
  }
  const last = results.length > 0 ? results[results.length - 1] : null;
  return {
    final: final.trim(),
    interim: interim.trim(),
    latest: latest.trim(),
    latestIsFinal: Boolean(last?.isFinal),
  };
}

export function normalizeSpeechError(raw: unknown): SpeechErrorCode {
  switch (raw) {
    case "not-allowed":
    case "service-not-allowed":
      return "not-allowed";
    case "no-speech":
      return "no-speech";
    case "network":
      return "network";
    default:
      return "unknown";
  }
}

export function speechErrorMessage(code: SpeechErrorCode): string {
  switch (code) {
    case "unsupported":
      return "Tu navegador no soporta entrada de voz. Usa Chrome o Edge.";
    case "network":
      return isBraveBrowser()
        ? "Brave no ofrece dictado por voz. Usa Chrome o Edge."
        : "No se pudo conectar con el servicio de voz. Revisa tu conexión o usa Chrome o Edge.";
    case "not-allowed":
      return "Permiso de micrófono denegado.";
    case "no-speech":
      return "No se detectó voz. Intenta de nuevo.";
    case "start-failed":
      return "No se pudo iniciar el micrófono.";
    default:
      return "No se pudo escuchar. Intenta de nuevo.";
  }
}

// Devuelve null si no hay entrada de voz o el micrófono no arrancó; en ambos
// casos avisa por onError ("unsupported" / "start-failed").
export function startSpeechSession(
  options: SpeechSessionOptions,
): SpeechSession | null {
  const Ctor = getRecognitionCtor();
  if (!Ctor) {
    options.onError?.("unsupported");
    return null;
  }

  const rec = new Ctor();
  rec.lang = options.lang ?? "es-ES";
  rec.continuous = options.continuous ?? false;
  rec.interimResults = options.interimResults ?? false;
  rec.maxAlternatives = 1;

  let closed = false;
  const detach = () => {
    closed = true;
    rec.onstart = null;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
  };

  rec.onstart = () => {
    if (!closed) options.onStart?.();
  };
  rec.onresult = (e: any) => {
    if (!closed) options.onResult(readSpeechResults(e));
  };
  rec.onerror = (e: any) => {
    if (!closed) options.onError?.(normalizeSpeechError(e?.error));
  };
  rec.onend = () => {
    if (closed) return;
    closed = true;
    options.onEnd?.();
  };

  try {
    rec.start();
  } catch {
    detach();
    options.onError?.("start-failed");
    return null;
  }

  return {
    stop: () => {
      detach();
      try {
        rec.stop();
      } catch {
        // ya detenido
      }
    },
    abort: () => {
      detach();
      try {
        rec.abort();
      } catch {
        try {
          rec.stop();
        } catch {
          // ya detenido
        }
      }
    },
  };
}
