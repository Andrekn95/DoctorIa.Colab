// Cajón de chat de la consulta (CONS-01): la transcripción en vivo de la
// conversación (sin separar quién habla), lo que el médico escribe a mano y
// los avisos de DoctorIA.

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { SendHorizontal, Sparkles } from "lucide-react";
import { cn } from "../../client/utils";

export type ChatRole = "medico" | "paciente" | "asistente" | "transcripcion";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  at: Date;
}

const ROLE_LABEL: Record<ChatRole, string> = {
  medico: "Médico",
  paciente: "Paciente",
  asistente: "DoctorIA",
  transcripcion: "Conversación",
};

const timeFmt = new Intl.DateTimeFormat("es-EC", { hour: "2-digit", minute: "2-digit" });

export function ConsultationChat({
  messages,
  interim,
  onSend,
  disabled,
  patientFirstName,
}: {
  messages: ChatMessage[];
  interim?: string;
  onSend: (text: string) => void;
  disabled?: boolean;
  patientFirstName: string;
}) {
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, Boolean(interim)]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onSend(text);
    setDraft("");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6" aria-live="polite">
        {messages.length === 0 && !interim ? (
          <div className="mx-auto flex h-full max-w-sm flex-col items-center justify-center gap-3 text-center">
            <Sparkles className="size-6 text-wine-500" />
            <p className="text-sm font-medium text-foreground">
              La conversación con {patientFirstName} aparecerá aquí
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Pulsa el micrófono para grabar la consulta. DoctorIA transcribirá
              la conversación y armará el borrador de la historia clínica para
              que lo revises y lo confirmes.
            </p>
          </div>
        ) : (
          <ol className="flex flex-col gap-4">
            {messages.map((m) => (
              <li
                key={m.id}
                className={cn("flex flex-col gap-1", m.role === "medico" ? "items-end" : "items-start")}
              >
                <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  {ROLE_LABEL[m.role]} · {timeFmt.format(m.at)}
                </span>
                <p
                  className={cn(
                    "max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                    m.role === "medico" && "rounded-br-sm bg-wine-600 text-white",
                    (m.role === "paciente" || m.role === "transcripcion") &&
                      "rounded-bl-sm bg-muted text-foreground",
                    m.role === "asistente" &&
                      "rounded-bl-sm border border-wine-300/60 bg-accent text-accent-foreground",
                  )}
                >
                  {m.text}
                </p>
              </li>
            ))}
            {interim && (
              <li className="flex flex-col items-start gap-1">
                <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Escuchando…
                </span>
                <p className="max-w-[85%] rounded-2xl rounded-bl-sm border border-dashed border-border px-4 py-2.5 text-sm italic leading-relaxed text-muted-foreground">
                  {interim}
                </p>
              </li>
            )}
          </ol>
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={submit} className="flex items-end gap-2 border-t border-border p-3">
        <label htmlFor="consulta-chat-input" className="sr-only">
          Escribir en la consulta
        </label>
        <textarea
          id="consulta-chat-input"
          rows={1}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          disabled={disabled}
          placeholder="Escribe una nota o indicación…"
          className="max-h-32 min-h-10 flex-1 resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={disabled || !draft.trim()}
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-wine-600 text-white hover:bg-wine-700 disabled:opacity-40"
          aria-label="Enviar"
        >
          <SendHorizontal className="size-4" />
        </button>
      </form>
    </div>
  );
}
