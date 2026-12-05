// Avisos en tiempo real de cambios de agenda (Socket.IO integrado de Wasp).
//
// El servidor solo emite "agendaChanged" cuando una action crea, edita, cancela
// o cambia el estado de una cita. El cliente no hace polling: al recibir el
// aviso invalida las queries de agenda y React Query las pide UNA vez.
//
// P5: el evento no lleva datos clínicos ni PII, solo el aviso. Los datos se
// vuelven a pedir por las queries normales, que aplican RBAC server-side.
//
// Salas:
//   - "medico:<userId>": cada médico recibe solo los cambios de SU agenda.
//   - "staff": secretaría y admin ven todas las agendas.
//   - "paciente:<userId>": cada paciente recibe actualizaciones de SUS citas.
// Usuarios anónimos o sin rol no reciben eventos clínicos.

import type { WebSocketDefinition } from "wasp/server/webSocket";

export interface ServerToClientEvents {
  agendaChanged: () => void;
}
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface ClientToServerEvents {}
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface InterServerEvents {}

type AgendaIo = Parameters<
  WebSocketDefinition<ClientToServerEvents, ServerToClientEvents, InterServerEvents>
>[0];

let ioRef: AgendaIo | null = null;

export const webSocketFn: WebSocketDefinition<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents
> = (io) => {
  ioRef = io;

  io.on("connection", (socket) => {
    const user = socket.data.user as
      | {
          id: string;
          isMedico?: boolean;
          isSecretaria?: boolean;
          isAdmin?: boolean;
          isPaciente?: boolean;
          isActive?: boolean;
        }
      | undefined;
    if (!user || user.isActive === false) return;

    if (user.isMedico) void socket.join(`medico:${user.id}`);
    if (user.isSecretaria || user.isAdmin) void socket.join("staff");
    if (user.isPaciente) void socket.join(`paciente:${user.id}`);
  });
};

// Notifica a los médicos afectados y al staff. Nunca lanza: un fallo del aviso
// no debe romper la action que ya guardó la cita.
export function notifyAgendaChanged(...medicoIds: Array<string | null | undefined>): void {
  if (!ioRef) return;
  try {
    const rooms = [
      "staff",
      ...new Set(medicoIds.filter((id): id is string => Boolean(id)).map((id) => `medico:${id}`)),
    ];
    ioRef.to(rooms).emit("agendaChanged");
  } catch {
    // Ignorado a propósito (ver comentario arriba).
  }
}

export function notifyPatientAgendaChanged(patientUserId?: string | null): void {
  if (!ioRef || !patientUserId) return;
  try {
    ioRef.to(`paciente:${patientUserId}`).emit("agendaChanged");
  } catch {
    // Ignorado a propósito.
  }
}
