import * as Sentry from "@sentry/react";

// Integración opcional: el DSN se inyecta desde .env.client con el prefijo
// REACT_APP_. Sin DSN no se inicializa nada y el reporte sigue yendo al
// endpoint interno /api/client-errors controlado por el servidor.
const dsn = import.meta.env.REACT_APP_SENTRY_CLIENT_DSN as string | undefined;

if (dsn) {
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    tracesSampleRate: 0,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    },
    beforeSend: (event) => {
      event.user = undefined;
      event.breadcrumbs = undefined;
      if (event.request) {
        event.request.headers = undefined;
        event.request.data = undefined;
        event.request.cookies = undefined;
      }
      return event;
    },
  });
}

export const setupClient = async () => {
  // La inicialización ocurre al cargar el módulo, antes de montar React.
};
