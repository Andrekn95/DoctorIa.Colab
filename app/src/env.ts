import { defineEnvValidationSchema } from "wasp/env";

import * as z from "zod";
import { authEnvSchema } from "./auth/env";

// Wasp merges this schema with its built-in env var validations and uses it
// to validate `process.env` at server startup. Access the validated env vars
// with `import { env } from 'wasp/server'` instead of using `process.env` directly.
export const serverEnvValidationSchema = defineEnvValidationSchema(
  z.object({
    ...authEnvSchema.shape,
    OPENROUTER_API_KEY: z.string().default(""),
    // Modelo de IA configurable (default: meta-llama/llama-3.3-70b-instruct:free o configurable vía env).
    OPENROUTER_MODEL: z
      .string()
      .default("meta-llama/llama-3.3-70b-instruct:free"),
    // Modelo por tarea de IA (aiService.ts → AITask). NOTES usa OPENROUTER_MODEL si no se define.
    AI_MODEL_NOTES: z.string().optional(),
    // Interpretación de órdenes de voz por IA: desactivada si no se define (se usan reglas).
    AI_MODEL_VOICE: z.string().optional(),
    // Modelo para el copiloto clínico conversacional (opcional; usa AI_MODEL_VOICE/AI_MODEL_NOTES/OPENROUTER_MODEL).
    AI_MODEL_COPILOT: z.string().optional(),
    // Soporte para OpenJarvis / Inferencia Local (On-Premise / Edge AI)
    OPENJARVIS_BASE_URL: z.string().optional(),
    OPENJARVIS_MODEL: z.string().optional(),
    OPENJARVIS_API_KEY: z.string().optional(),
    // ICD-11 (CIE-11) — API oficial de la OMS.
    ICD11_CLIENT_ID: z.string().optional(),
    ICD11_CLIENT_SECRET: z.string().optional(),
    // Lista de correos permitidos para el directorio público de especialistas (separados por coma)
    PUBLIC_DIRECTORY_EMAILS: z.string().optional(),
    // Observabilidad: Sentry es opcional. Sin DSN se usa solo logging JSON.
    SENTRY_SERVER_DSN: z.string().optional(),
    // Google Calendar OAuth2 / API (integración técnica real, no solo enlaces).
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    GOOGLE_CALENDAR_REDIRECT_URI: z.string().optional(),
  }),
);
