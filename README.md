# DoctorIA — Asistente de IA para Historias Clínicas (CDSS Asistivo)

> **Capa de IA asistiva sobre historiales clínicos digitales (CDSS informativo).**
> NO es un EHR, NO decide clínicamente y NO reemplaza el criterio médico. La IA es EXCLUSIVAMENTE asistiva: organiza texto, jamás decide (Human-in-the-Loop estricto).

---

## 1. Descripción del Proyecto

DoctorIA es una plataforma web médica diseñada bajo estándares de gobernanza y seguridad clínica en español. Permite al profesional de salud dictar o redactar texto clínico libre, y la IA estructura la información en secciones formales (Formulario 002 MSP, notas clínicas y epicrisis).

### Principios Fundamentales (Constitución P1–P10)
- **Human-in-the-Loop siempre (P4):** La IA estructura borradores; el médico revisa, corrige y confirma expresamente. Nada se consolida sin autorización médica.
- **Texto original intacto (RNF-004):** `ClinicalNote.originalText` jamás se modifica ni se trunca. Las notas estructuradas son representaciones derivadas.
- **Inmutabilidad clínica:** Estados `DRAFT_MANUAL → DRAFT_AI_ASSISTED → REVIEWED → CONFIRMED`. Una vez en estado `CONFIRMED`, la nota es estrictamente inmutable; cualquier corrección posterior se efectúa mediante adenda referenciada (`parentNoteId` + `addendumReason`).
- **Roles mutuamente excluyentes:** `Médico`, `Secretaría`, `Paciente` y `Administrador`.
- **Protección de Datos Clínicos (P5):** Cero PII en logs y repositorios. Auditoría funcional (`AuditLog`) disociada de datos clínicos sensibles.
- **Autorización por Paciente (R-10):** Toda consulta o acción sobre un paciente valida `MedicoPatientAccess` a nivel de servidor con respuesta 404 unificada (sin filtrar existencia de expedientes).
- **Consentimiento informado (LOPDP):** El Aviso de Privacidad exige dos aceptaciones obligatorias —Términos y Condiciones y tratamiento de datos personales— antes de habilitar "Acepto". El dictado por voz informa que el audio puede ser procesado por el servicio de voz del navegador (en Chrome, Google) y que la transcripción se envía a OpenRouter para estructurar el texto; DoctorIA no sube ni almacena audio en sus servidores. La revisión de consulta muestra un aviso de confidencialidad Art. 12 LOPDP y el profesional confirma que informó al paciente.
- **Trazabilidad de IA:** Cada estructuración devuelve `alertasFidelidad` (puntos que el médico debe verificar); las secciones sin información se normalizan como vacías (`aiText.ts`) y nunca se rellenan con texto inventado. Los códigos **CIE-11** siguen siendo primarios y los **CIE-10** detectados se muestran como referencia.

---

## 2. Stack Tecnológico

- **Framework Full-Stack:** [Wasp 0.25](https://wasp.sh) (Node.js ≥ 24, TypeScript 6.0)
- **Frontend:** React 19, Tailwind CSS v4, Radix UI, Lucide Icons, Vite
- **Backend:** Express (orquestado por Wasp), Prisma 5.19, PostgreSQL
- **IA / NLP:** OpenRouter (`meta-llama/llama-3.3-70b-instruct:free` por defecto, con fallbacks y modelo configurable vía `AI_MODEL_NOTES`/`OPENROUTER_MODEL`), soporte para OpenJarvis / LLM local
- **Testing:** Vitest 4.1.x (415 pruebas en 38 archivos, todas verdes), Playwright (E2E, 4 specs)
- **Infraestructura & Despliegue:** Render (`render.yaml`), PostgreSQL administrado, CDN / SSL automatizado

---

## 3. Arquitectura y Módulos del Sistema

```
app/
├── main.wasp.ts               # Manifiesto principal Wasp (rutas, auth, operaciones, seeds)
├── schema.prisma              # 13 modelos relacionales (User, SyntheticPatient, ClinicalNote, Epicrisis, Cita, Prescription, ClinicalDocument, etc.)
├── src/
│   ├── auth/                  # Autenticación email/contraseña, verificación y layout temático
│   ├── clinical/              # MÓDULO CLÍNICO CORE
│   │   ├── clinical.wasp.ts   # Declaración de operaciones y rutas clínicas
│   │   ├── actions.ts         # Operaciones mutables (notas, epicrisis, citas, adendas)
│   │   ├── queries.ts         # Consultas clínicas con control de acceso
│   │   ├── services/          # Guards RBAC, auditoría disociada, acceso médico-paciente, IA
│   │   │                      # aiService.ts (OpenRouter), aiText.ts (secciones vacías),
│   │   │                      # fidelityAlerts.ts, consultationExtraction.ts
│   │   ├── components/        # FidelityAlerts.tsx, PatientHistoryTimeline.tsx (CIE-10/11)
│   │   └── pages/             # Pacientes, Ficha clínica, Notas, Epicrisis, Agenda, Auditoría
│   ├── legal/                 # PrivacyPolicyPage.tsx, TermsOfServicePage.tsx (/privacidad, /terminos)
│   ├── patient/               # PORTAL DEL PACIENTE
│   │   ├── patient.wasp.ts    # Declaración de rutas y operaciones públicas y de paciente
│   │   ├── pages/             # Directorio de especialistas, solicitud de citas, vinculación de cédula
│   │   └── queries.ts         # Directorio público y consultas seguras
│   ├── server/                # SEGURIDAD Y CONFIGURACIÓN SERVER
│   │   ├── serverMiddleware.ts          # Trust proxy exacto, CORS estricto con lista blanca cerrada y Vary: Origin
│   │   ├── publicDirectoryRateLimiter.ts # Rate limiting (60 req/min) con LRU, IP real por CF-Connecting-IP / Express
│   │   └── scripts/dbSeeds.ts           # Semillas sintéticas protegidas (bloqueadas en producción)
│   └── shared/                # PrivacyNoticeModal.tsx (doble consentimiento), validación de cédula, helpers de fechas/formato
```

---

## 4. Seguridad, Red y Despliegue

### Rate Limiting y Anti-Falsificación de IP
- **Proxy de confianza:** Configurado con saltos exactos (`trust proxy = 1` en Render tras Cloudflare), priorizando `CF-Connecting-IP` cuando está presente.
- **Protección contra falsificación:** Prohibida la lectura ingenua de `X-Forwarded-For`.
- **Agrupación IPv6:** Las direcciones IPv6 se canonizan y agrupan por subred `/64` para neutralizar ataques de rotación de direcciones.
- **CORS Estricto:** Lista blanca explícita de dominios (`doctoria.linkear.net`, `doctoria-client.onrender.com`, `doctoria-server.onrender.com`), con rechazo tajante de comodines o orígenes derivados, y cabecera obligatoria `Vary: Origin`.

### Despliegue Seguro en Render
- **Migraciones estrictas:** El `startCommand` ejecuta `npm run db-migrate-prod` (`prisma migrate deploy`) deteniendo el despliegue si existe algún error de migración.
- **Eliminación de `db push`:** No se permite `prisma db push` en producción, garantizando la preservación de índices SQL nativos y la integridad del historial de esquema.
- **Protección de Semillas (P5):** Las semillas sintéticas de prueba (`seedSyntheticClinicalData`) requieren la bandera `RUN_SYNTHETIC_SEED="true"` y están bloqueadas en `NODE_ENV=production` salvo anulación explícita.

### Despliegue en Render + Supabase

La base de datos de staging/producción vive en **Supabase** (compartida con otra app) y el servidor y el cliente se despliegan en **Render** con el blueprint `render.yaml`.

**Aislamiento obligatorio:** al compartir la base con otra aplicación, DoctorIA usa su propio schema de Postgres (`doctoria`) mediante `?schema=doctoria`. Sin esto, tablas genéricas como `User` y la tabla interna `_prisma_migrations` colisionan con la otra app.

> Las migraciones comprueban tipos y constraints con `current_schema()` (nunca con `'public'` ni `pg_type` global). Si se añade una migración idempotente nueva, mantén ese patrón o volverá a saltarse objetos que existan en el schema de la otra app.

Prisma usa **una sola URL** (session pooler, válida para runtime y para `prisma migrate deploy`):

| Variable | Conexión Supabase |
|:---|:---|
| `DATABASE_URL` | **Session pooler** `5432` → `...?schema=doctoria&sslmode=require&connection_limit=5` |

1. En el **SQL Editor** de Supabase, crear el schema una sola vez: `create schema if not exists doctoria;`
2. Copiar las cadenas desde *Project Settings → Database → Connection string* (modo *Session pooler*) y añadir `?schema=doctoria&sslmode=require` (runtime: además `&connection_limit=5`).
3. En Render, *New → Blueprint* apuntando al repo (`render.yaml`). Rellenar los `sync: false`:
   - `DATABASE_URL` (la de Supabase con `schema=doctoria`)
   - `RESEND_API_KEY`, `ADMIN_EMAILS`, `PUBLIC_DIRECTORY_EMAILS`, `OPENROUTER_API_KEY`
   - `ICD11_CLIENT_ID`, `ICD11_CLIENT_SECRET`
   - `EXTRA_ALLOWED_ORIGINS` (opcional, ver nota de CORS)
   - `RUN_SYNTHETIC_SEED=true` **solo** en staging/demo con datos sintéticos (`PAC-NNN`)
   - `JWT_SECRET` se genera automáticamente.
4. El `startCommand` aplica `prisma migrate deploy` (con `DATABASE_URL`) y aborta el deploy si falla alguna migración.
5. Dominio: `doctoria.linkear.net` → servicio `doctoria-client`; `WASP_SERVER_URL` debe coincidir con el dominio real del servidor (afecta cookies y CORS).

> **CORS:** el servidor solo devuelve `Access-Control-Allow-Origin` para `WASP_WEB_CLIENT_URL` (y una lista fija de dominios onrender/linkear). Si el navegador abre el cliente por otra URL (por ejemplo la URL `*.onrender.com` del static site mientras el dominio custom no apunta a él), las llamadas fallan con 403 y el login no persiste. Añade ese origen exacto (sin barra final) a `EXTRA_ALLOWED_ORIGINS`, separado por comas si hay varios. Lo mismo aplica al WebSocket de Socket.IO, que usa `WASP_WEB_CLIENT_URL`.
>
> **Un solo par de servicios:** re-aplicar el blueprint cuando ya existen `doctoria-server`/`doctoria-client` crea duplicados con sufijo (`-afuj`, `-0pwx`). Usa un único par y borra los duplicados; si no, el dominio puede quedar enlazado a un static site viejo sin redeplegar.

> Notas: `sslmode=require` es obligatorio en Supabase. No uses la conexión directa `db.<ref>.supabase.co` desde Render (es IPv6-only). El **Transaction pooler** (`6543`) ahorra conexiones pero requiere `pgbouncer=true` y no admite advisory locks, así que no se usa para migrar. Wasp 0.25 genera el servidor con `engines.node >= 24.14.1`, por eso `render.yaml` fija `NODE_VERSION=24`.

---

## 5. Roles y Acceso a la Plataforma

| Rol | Descripción | Acceso Inicial |
|:---|:---|:---|
| **Administrador** (`isAdmin: true`) | Gobernanza, auditoría, gestión de usuarios y aprobación de solicitudes | Asignado por configuración de sistema |
| **Médico** (`isMedico: true`) | Consulta externa, dictado por voz, estructuración asistida, confirmación de notas | Habilitado por administración |
| **Secretaría** (`isSecretaria: true`) | Gestión de agenda, citas médicas y recepción | Habilitado por administración |
| **Paciente** (`isPaciente: true`) | Consulta de citas, visualización de historial y agendamiento | Requiere vinculación de cédula aprobada por administración |
| **Sin Rol / Nuevo Registro** | Acceso a `/pending-activation` con opción de solicitar vinculación de cédula en `/patient/link` | Estado por defecto al registrarse |

---

## 6. Comandos de Desarrollo y Verificación

```bash
# Instalar dependencias
cd app
npm install

# Verificación de tipos TypeScript
npx tsc --noEmit

# Ejecución de la suite completa de pruebas (415 tests, todos verdes)
npx vitest run

# Ejecutar pruebas en modo observador
npx vitest
```

### Arranque rápido con Docker

Requisito único: Docker Desktop. No hace falta instalar Wasp, Node ni PostgreSQL.

```bash
# Desde la raíz del repo
docker compose up --build      # primera vez (o tras cambiar código)
docker compose up              # siguientes arranques
docker compose down            # detener (los datos persisten)
docker compose down -v         # detener y borrar la base de datos
```

- Cliente: http://localhost:3000 · Servidor: http://localhost:3001.
- PostgreSQL local: `localhost:5435`, usuario `postgres`, clave `12345`, BD `doctoria` (contenedor `doctoria-db`); es a lo que apunta `app/.env.server` (`DATABASE_URL`). El `docker-compose.yml` completo, en cambio, publica la BD en `5434` con `doctoria/doctoria`: si usas ese camino, ajusta `DATABASE_URL` en `.env.server`.
- Al arrancar se aplican las migraciones y se carga el seed sintético (`PAC-NNN`). Cuentas demo: `admin@doctoria.com`, `medico1@doctoria.com`, `secretaria@doctoria.com`, `paciente1@doctoria.com` — contraseña `Doctoria2026!`.
- Variables opcionales (puertos, `OPENROUTER_API_KEY`, `RESEND_API_KEY`, ICD-11): copiar `.env.docker.example` a `.env` en la raíz.
- Archivos: `docker-compose.yml`, `docker/Dockerfile` (fuera de `app/` porque Wasp anexa `app/Dockerfile` al que genera), `docker/nginx.conf`.
- Solo para uso local/demo con datos sintéticos; el despliegue de producción sigue siendo `render.yaml`.

---

## 7. Estado Actual (dic-2026)

- **HEAD**: `5aa73a1` en `main`; cambios locales de la revisión 6-dic sin commitear (aviso LOPDP, limpieza y migración).
- **Completado recientemente**: consentimiento LOPDP con doble checkbox + toast, consentimiento previo al dictado por voz, aviso Art. 12 LOPDP en la revisión de consulta, detección/visualización de CIE-10, `alertasFidelidad` persistidas en notas y epicrisis, y fallback de IA ante HTTP 401/404.
- **Corrección de revisión (6-dic)**: aviso LOPDP ajustado para declarar el servicio de voz del navegador, OpenRouter y la conservación de la transcripción íntegra; clases `mint-*` reemplazadas por tokens válidos; `app/CONTEXT.md` eliminado; migración renombrada a `20261205012134_add_alertas_fidelidad`; bloque muerto `onPointerDown` eliminado. En entornos donde la migración ya estaba aplicada con el nombre viejo, actualizar `_prisma_migrations` antes de `prisma migrate deploy`. Se actualizaron además las 3 expectativas obsoletas de `PublicPatientPortal.test.tsx` (415/415 en verde).
- **Logout**: al cerrar sesión (`UserDropdown` o `UserMenuItems`) se limpia el token y se navega a `/` mostrando el portal público.
- **Bloqueantes antes de producción**: eliminar/rehacer `directVerifyUserEmail` y la autoverificación del registro (AUD-02), verificar el dominio de Resend y mover los documentos clínicos a object storage cifrado. El quick-login público ya fue retirado (AUD-01, 5-dic). Detalle en `CONTEXT.md` §7 y §10.

---

## 8. Licencia y Confidencialidad

Propiedad del proyecto DoctorIA. Todos los derechos reservados. Desarrollado bajo estándares éticos de asistencia médica con inteligencia artificial.
