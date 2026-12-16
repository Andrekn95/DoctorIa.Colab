import type { MiddlewareConfigFn, MiddlewareConfig } from "wasp/server/middleware";
import express, { type RequestHandler } from "express";
import {
  publicDirectoryRateLimiterMiddleware,
  startPeriodicCleanup,
} from "./publicDirectoryRateLimiter";

// Iniciar temporizador de purga periódica liberable (.unref) para el almacén en memoria
startPeriodicCleanup();

let isTrustProxyInitialized = false;

export function resetTrustProxyFlagForTesting(): void {
  isTrustProxyInitialized = false;
}

/**
 * Lista blanca estricta de orígenes autorizados para CORS.
 * En producción: solo los dominios institucionales exactos.
 * En desarrollo (NODE_ENV !== "production"): se admiten orígenes locales estándar.
 */
export function getAllowedOrigins(): string[] {
  const isProduction = process.env.NODE_ENV === "production";

  // Orígenes extra separados por coma: staging, dominio en migración o la URL
  // de Render del static site mientras el dominio custom no apunta a él.
  const extraOrigins = (process.env.EXTRA_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((u) => u.trim());

  const exactOrigins = [
    "https://doctoria-client.onrender.com",
    "https://doctoria-client-0pwx.onrender.com",
    "https://doctoria.linkear.net",
    "https://doctoria-server.onrender.com",
    process.env.WASP_WEB_CLIENT_URL,
    ...extraOrigins,
  ]
    .filter((u): u is string => Boolean(u))
    .map((u) => u.replace(/\/$/, ""));

  if (!isProduction) {
    exactOrigins.push(
      "http://localhost:3000",
      "http://localhost:3001",
      "http://127.0.0.1:3000",
      "http://127.0.0.1:3001"
    );
  }

  return Array.from(new Set(exactOrigins));
}

// Un documento de 5 MB viaja en base64 dentro del JSON (~6,7 MB). Solo esta
// ruta recibe el límite ampliado; el resto conserva el límite por defecto.
export const DOCUMENT_UPLOAD_PATH = "/operations/upload-clinical-document";
const largeJsonParser = express.json({ limit: "8mb" });

export function withDocumentUploadJsonLimit(
  defaultJsonParser: RequestHandler,
): RequestHandler {
  return (req, res, next) =>
    req.path === DOCUMENT_UPLOAD_PATH
      ? largeJsonParser(req, res, next)
      : defaultJsonParser(req, res, next);
}

export const serverMiddlewareFn: MiddlewareConfigFn = (middlewareConfig) => {
  // 1. Reconstruir Map para insertar trustProxySetup en la primera posición absoluta
  const orderedMap: MiddlewareConfig = new Map<string, RequestHandler>();

  orderedMap.set("trustProxySetup", (req, _res, next) => {
    if (!isTrustProxyInitialized && req.app && typeof req.app.set === "function") {
      req.app.set("trust proxy", 1);
      isTrustProxyInitialized = true;
    }
    next();
  });

  // 2. Copiar los middlewares previos preservando la configuración base
  for (const [key, handler] of middlewareConfig.entries()) {
    orderedMap.set(key, handler);
  }

  const defaultJsonParser = middlewareConfig.get("express.json");
  if (defaultJsonParser) {
    orderedMap.set("express.json", withDocumentUploadJsonLimit(defaultJsonParser));
  }

  // 3. Reemplazar 'cors' con lista exacta y Vary: Origin
  orderedMap.set("cors", (req, res, next) => {
    // Requisito de seguridad: Emitir siempre Vary: Origin
    res.setHeader("Vary", "Origin");

    const origin = req.headers.origin as string | undefined;
    const allowedExactOrigins = getAllowedOrigins();

    const isAllowed = origin ? allowedExactOrigins.includes(origin) : true;

    if (origin && isAllowed) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader(
        "Access-Control-Allow-Methods",
        "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS"
      );
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, X-Requested-With, sentry-trace, baggage"
      );
    }

    if (req.method === "OPTIONS") {
      if (origin && !isAllowed) {
        // Rechazar preflight de orígenes no autorizados
        res.sendStatus(403);
        return;
      }
      res.sendStatus(204);
      return;
    }

    next();
  });

  // 4. Límite de tasa por IP / prefijo IPv6 /64 para getPublicSpecialistsDirectory (DESPUÉS de CORS)
  orderedMap.set("rateLimiter", publicDirectoryRateLimiterMiddleware);

  return orderedMap;
};
