import * as Sentry from "@sentry/node";
import type { ReportClientErrorApi } from "wasp/server/api";
import { z } from "zod";
import { logError } from "./logger";

const clientErrorSchema = z.object({
  errorId: z
    .string()
    .regex(/^ERR-[A-Z0-9]{6,12}$/)
    .max(16),
  name: z.string().trim().max(60).optional(),
  area: z.string().trim().max(40).optional(),
  component: z.string().trim().max(120).optional(),
});

const WINDOW_MS = 60_000;
const MAX_REPORTS_PER_IP = 10;
const hits = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((ts) => now - ts < WINDOW_MS);
  if (recent.length >= MAX_REPORTS_PER_IP) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 2000) {
    for (const [key, values] of hits.entries()) {
      if (values.every((ts) => now - ts >= WINDOW_MS)) hits.delete(key);
    }
  }
  return false;
}

// Endpoint público y deliberadamente mínimo: acepta solo IDENTIFICADORES y
// categorías. No acepta mensajes, stack traces, contenido clínico ni PII.
export const reportClientErrorApi: ReportClientErrorApi = async (req, res) => {
  if (isRateLimited(req.ip ?? "unknown")) {
    res.status(429).json({ accepted: false });
    return;
  }

  const parsed = clientErrorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ accepted: false });
    return;
  }

  const report = parsed.data;
  logError("client_error_reported", {
    errorId: report.errorId,
    name: report.name?.slice(0, 60),
    area: report.area?.slice(0, 40),
    component: report.component?.slice(0, 120),
  });

  if (process.env.SENTRY_SERVER_DSN) {
    Sentry.captureMessage("client_error_reported", {
      level: "error",
      extra: {
        errorId: report.errorId,
        name: report.name?.slice(0, 60),
        area: report.area?.slice(0, 40),
      },
    });
  }

  res.status(202).json({ accepted: true });
};
