import * as Sentry from "@sentry/node";
import type { ServerSetupFn } from "wasp/server";
import { logInfo } from "./server/logger";

// Sentry es opcional: sin DSN la app funciona solo con logging estructurado.
// dataCollection deshabilita user/cookies/headers/query params/bodies y
// beforeSend elimina lo que quede, para no enviar contenido clínico ni
// identificadores personales (P5 / RNF-002).
if (process.env.SENTRY_SERVER_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_SERVER_DSN,
    environment: process.env.NODE_ENV ?? "development",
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
      if (event.request) {
        event.request.headers = undefined;
        event.request.data = undefined;
        event.request.cookies = undefined;
      }
      event.breadcrumbs = undefined;
      return event;
    },
  });
}

export const setupServer: ServerSetupFn = async ({ app }) => {
  if (process.env.SENTRY_SERVER_DSN) {
    Sentry.setupExpressErrorHandler(app);
  }
  logInfo("server_started", {
    sentryEnabled: Boolean(process.env.SENTRY_SERVER_DSN),
    environment: process.env.NODE_ENV ?? "development",
  });
};
