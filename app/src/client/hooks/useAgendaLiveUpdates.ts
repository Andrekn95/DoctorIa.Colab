// Escucha el aviso "agendaChanged" del servidor (ver src/server/webSocket.ts)
// e invalida las queries de agenda. Sin polling: solo hay una petición por
// query activa cuando alguien crea, edita o cancela una cita.

import { useQueryClient } from "@tanstack/react-query";
import { useSocketListener } from "wasp/client/webSocket";
import {
  getActiveConsultation,
  getAgenda,
  getAvailableSlots,
  getDoctorsAgenda,
  getPatientAppointments,
} from "wasp/client/operations";

const AGENDA_QUERIES = [
  getAgenda,
  getAvailableSlots,
  getDoctorsAgenda,
  getActiveConsultation,
  getPatientAppointments,
];

export function useAgendaLiveUpdates(): void {
  const queryClient = useQueryClient();

  useSocketListener("agendaChanged", () => {
    for (const query of AGENDA_QUERIES) {
      void queryClient.invalidateQueries({ queryKey: query.queryCacheKey });
    }
  });
}
