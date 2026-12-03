// Borrador de la conversación de una cita en curso (CONS-01): sobrevive a
// recargar la página o salir a la agenda y volver. Se usa sessionStorage (y no
// localStorage) para que el texto clínico se borre al cerrar la pestaña y no
// quede en equipos compartidos (P5). Se elimina al guardar o finalizar.

import type { ChatMessage } from "./ConsultationChat";

const keyFor = (citaId: string) => `doctoria:consulta:${citaId}`;

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function loadConversationDraft(citaId: string): ChatMessage[] {
  const raw = storage()?.getItem(keyFor(citaId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((m) => m && typeof m.id === "string" && typeof m.text === "string")
      .map((m) => ({ id: m.id, role: m.role, text: m.text, at: new Date(m.at) }));
  } catch {
    return [];
  }
}

export function saveConversationDraft(citaId: string, messages: ChatMessage[]): void {
  const store = storage();
  if (!store) return;
  try {
    if (messages.length === 0) store.removeItem(keyFor(citaId));
    else store.setItem(keyFor(citaId), JSON.stringify(messages));
  } catch {
    // Sin espacio o almacenamiento bloqueado: la conversación sigue en memoria.
  }
}

export function clearConversationDraft(citaId: string): void {
  storage()?.removeItem(keyFor(citaId));
}
