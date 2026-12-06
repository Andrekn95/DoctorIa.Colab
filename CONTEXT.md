# CONTEXT: DoctorIA MVP — Estado actual del proyecto (para IA colaboradora)

**Última actualización**: 2026-12-06 · **Rama de trabajo**: `main` · **HEAD**: `5aa73a1`
**Autor de este contexto**: agente principal del equipo DoctorIA

> **Reglas de comportamiento para agentes** (dominio, arquitectura, off-limits, comandos): ver [AGENTS.md](AGENTS.md) en la raíz. Este `CONTEXT.md` documenta el **estado mutable** del proyecto (cambia cada sesión); `AGENTS.md` documenta lo **casi-estático**.

Este documento resume el estado completo del proyecto para que una IA colaboradora entre en contexto rápido sin perder los lineamientos (Constitución P1–P10, especificación, plan técnico, y el avance real del sprint).

> ✅ **Estado 5-dic-2026 (commits `53816bc` → `5aa73a1`; árbol limpio y sincronizado con `origin/main`)**: se completó el lote de privacidad y fidelidad clínica — aviso de privacidad con doble consentimiento obligatorio + toast, consentimiento explícito antes de dictar por voz, aviso de confidencialidad Art. 12 LOPDP en la revisión de consulta, detección/visualización de CIE-10 y `alertasFidelidad` persistidas en notas y epicrisis. `tsc --noEmit` y `wasp build` limpios. De la auditoría del 27-nov, **AUD-01 quedó resuelto** (quick-login retirado y `/patient/dashboard` con `authRequired`); **AUD-02** (verificación directa de email) sigue **pendiente de decisión del usuario** (§7/§10).

> 🔧 **Correcciones de revisión 6-dic-2026 (cambios locales sin commitear)**: se corrigió el aviso de protección de datos para reflejar que el dictado usa el servicio de voz del navegador (en Chrome, Google), que la transcripción se envía a OpenRouter y que la transcripción íntegra se conserva como `originalText`. El popup del asistente pasó a ser una constatación interna del profesional y el aviso del paciente (`PrivacyNoticeModal`) ahora informa de terceros y del tratamiento del audio/transcripción. Se reemplazaron las clases inexistentes `mint-*` por tokens semánticos en `ConsultationReview`, se eliminó el bloque muerto `onPointerDown`, se borró `app/CONTEXT.md` y se renombró la migración a `20261205012134_add_alertas_fidelidad`. Siguen pendientes la persistencia del consentimiento y AUD-02 (no se tocaron en este lote). ⚠️ La migración ya estaba aplicada en la BD local con el nombre anterior; se actualizó `_prisma_migrations` localmente. En staging/producción debe ejecutarse el mismo `UPDATE "_prisma_migrations" SET migration_name = '20261205012134_add_alertas_fidelidad' WHERE migration_name = '20261205012134_';` (o `prisma migrate resolve`) antes de `prisma migrate deploy`, para evitar el error de columna duplicada. También se actualizaron las 3 expectativas obsoletas de `PublicPatientPortal.test.tsx`: la suite queda **415/415**.

---

## 1. Qué es DoctorIA

MVP de un **SaaS de asistencia de IA para historias clínicas** en español. El médico dicta/escribe texto libre y DoctorIA lo estructura en secciones predefinidas de la nota clínica (y epicrisis). La IA es **exclusivamente asistiva**: nunca confirma, diagnostica ni prescribe (Constitución P4). En producción opera con datos de pacientes reales protegidos; dev/demo usan datos sintéticos (Constitución P5).

### Estructura de 8 semanas (curso de emprendimiento, 7 Doers)

| Semana | Fechas | Estado |
|:--|:--|:--|
| 1. Investigación (campo/mercado) | 13–19 jul | ⚠️ Parcial — 5/8 entrevistas; cuadro competitivo e investigación técnica documentadas |
| 2. Especificación | 20–26 jul | ✅ spec.md + plan.md + research.md (fechados 08-ago, desfase documentado) |
| 3. Desarrollo del Core | 27 jul–2 ago | ✅ CERRADA — MVP funcional en staging + tasks.md T001–T020 |
| 4. QA y Producción | 3–9 ago | ✅ CERRADA — HTTPS, QA 5/5, production-checklist |
| 5. Estrategia comercial | 10–16 ago | ✅ según tasks.md (T032–T035) — plan de adquisición + agenda de 5 contactos (`week5-commercial-plan.md`) |
| 6. Ejecución comercial | 17–23 ago | ✅ según tasks.md (T036–T039) |
| 7. Iteración con datos | 24–30 ago | ✅ según tasks.md (T040–T043) |
| 8. Demo Day | 31 ago–6 sep | ✅ según tasks.md (T044–T047) |

---

## 2. Stack y arquitectura

- **Framework**: Wasp 0.25.0 (template Open SaaS) — app monolítica, TypeScript 6.0.3, Node ≥24.14.1 (local WSL: Node v24.19.0 vía nvm; Render fija `NODE_VERSION=22` — discrepancia documentada en §10)
- **Frontend**: React 19.2.x, TailwindCSS 4.x, Radix UI, lucide-react
- **Backend**: Express (Wasp), Prisma 5.19.1 + PostgreSQL
- **Pruebas**: Vitest 4.1.x (unit/integration, 415 tests / 38 archivos, todos verdes), Playwright 1.55.1 (E2E, 4 specs)
- **Despliegue**: Render (blueprint `render.yaml`) — client estático Vite + server Node + Postgres 18 free tier (startCommand estricto con `npm run db-migrate-prod`, sin `db push`, seeds sintéticos condicionales a `RUN_SYNTHETIC_SEED="true"`)
- **Email**: Resend (remitente provisional `onboarding@resend.dev`; solo entrega a la cuenta Resend registrada)
- **Tooling (verificado 5-dic)**: `app/package.json` tiene solo `scripts` de arranque (`dev`, `dev:win`, `docker`); no existen `test`/`build`/`typecheck`, así que los tests se lanzan con `node node_modules/vitest/dist/cli.js run`. Sigue **sin ESLint, sin CI** (`.github/workflows` ausente); `prettier` figura como dependencia pero sin configuración de proyecto.

### Estructura del código (`app/`)

```
app/
├── main.wasp.ts              # Composición de la app (app, auth, db.seeds, emailSender, routes)
├── schema.prisma             # 13 modelos (User, SyntheticPatient, PatientLinkRequest, MedicoPatientAccess, Cita, VitalSign, PreClinicalRecord, ClinicalNote, Epicrisis, AuditLog, FamiliarDependiente, ClinicalDocument, Prescription) + 4 enums
├── src/
│   ├── auth/                 # Auth email/password + ADMIN_EMAILS (isAdmin por signup)
│   ├── clinical/             # MÓDULO CLÍNICO (core del MVP)
│   │   ├── clinical.wasp.ts  # Routes/queries/actions spec (7 rutas /clinical/*)
│   │   ├── operations.ts     # Implementaciones server
│   │   ├── queries.ts / actions.ts
│   │   ├── services/         # authorization.ts (guards RBAC), ai-structuring.ts (contrato IA), audit.ts, immutability.ts, note-validation.ts, voiceAssistant.ts
│   │   └── pages/            # Patients, PatientDetail, Note, Epicrisis, Audit, Admin, Voice
│   ├── landing-page/         # Landing (Hero, FeaturesGrid, FinalCTA, Testimonials, FAQ, Footer, VoiceOrbHero)
│   ├── auth/                 # Auth email/password + layout "Ambient Voice Interface" (AuthPageLayout, ambientAuthTheme)
│   ├── user/                 # Operaciones de usuarios (admin)
│   ├── client/               # App root, componentes UI (ui/, clinical-layout/), layout
│   ├── server/               # env, scripts/dbSeeds.ts
│   └── shared/
├── .wasp/out/                # Build generado (SDK, server, web-app) — NO editar
└── e2e-tests/                # Playwright (corren desde Windows contra localhost:3000)
```

### Rutas clínicas (authRequired)

- `/clinical/patients` — listado y búsqueda de pacientes
- `/clinical/patients/:patientId` — detalle + historial
- `/clinical/notes/:noteId` — nota clínica
- `/clinical/epicrises/:epicrisisId` — epicrisis
- `/clinical/audit` — auditoría personal
- `/clinical/admin` — administración
- `/clinical/voice` — **asistencia guiada por voz (flujo de intake)**
- `/` — landing (prerender) · `/login`, `/signup` — auth

---

## 3. Modelo de roles y autorización (RBAC)

| isAdmin | isMedico | Rol funcional |
|:--|:--|:--|
| false | false | Autenticado sin acceso clínico |
| false | true | **Médico** — opera sobre pacientes autorizados |
| true | false | **Administrador** — gestión de cuentas, roles, pacientes sintéticos |
| true | true | INVÁLIDO — bloqueado por guards (403) |

Reglas clave:
- El signup es público; un usuario NO obtiene acceso clínico hasta que un admin habilite `isMedico`.
- `ensureMedico` (requiere isMedico && !isAdmin) y `ensureAdmin` en toda operación server.
- **Médico↔Paciente**: acceso por tabla `MedicoPatientAccess`; verificación server-side en cada operación patient-scoped.
- Registro clínico CONFIRMED es inmutable; corrección solo vía **adenda** (nuevo registro self-ref con `addendumReason` obligatorio).
- Auditoría funcional en `AuditLog` (sin contenido clínico); logs técnicos separados.

---

## 4. Estado de despliegue (staging)

- **Client**: `https://doctoria.linkear.net` (custom domain; legacy `doctoria-client.onrender.com` apunta al mismo servicio, SPA fallback `200.html`)
- **Server API**: `https://doctoria-server.onrender.com`
- **DB**: `doctoria-db` (Postgres 18, free — expira en 30 días)
- **Deploy**: Render con blueprint `render.yaml` (rootDir `app`, branch `main`). El `startCommand` del server ejecuta `npm run db-migrate-prod` estricto (falla si hay error de migración), sin `prisma db push` que corrompa índices SQL, con ejecución de seeds protegida (`RUN_SYNTHETIC_SEED="true"` requerido) y arranque en `NODE_ENV=production`.
- **Free tier caveats**: el server duerme tras ~15 min (primer request tarda 30–50 s); deploy del client a veces requiere Manual Deploy (verificado 13-ago).

### Cuentas de acceso (sembradas en staging)

| Rol | Email | Password |
|:--|:--|:--|
| Admin | `admin@doctoria.com` | `Doctoria2026!` |
| Médico | `medico1@doctoria.com` | `Doctoria2026!` |
| Médico | `medico2@doctoria.com` | `Doctoria2026!` |

Pacientes sintéticos: PAC-001 … PAC-006 (historia clínica + alergias). 12 accesos médico↔paciente.

---

## 5. QA (Semana 4 — cerrada)

- **5/5 flujos E2E superados** contra staging: (1) Home→Comenzar→intake, (2) entry points visibles, (3) login desde home, (4) sesión persistente, (5) credenciales inválidas controladas.
- **Defecto D-01 corregido** (commit `94b6fe0`): el CTA `Comenzar` (Hero + FinalCTA) apuntaba a `SignupRoute`; ahora apunta a `ClinicalVoiceRoute` (`/clinical/voice`), que redirige a `/login` por auth guard — en vez de signup.
- Documentos: `specs/001-doctoria-mvp/qa/week4-qa-report.md` y `specs/001-doctoria-mvp/checklists/production.md`.
- **E2E flujo clínico completo (16-ago)**: verificado por API contra producción (login → create-note → IA → edición draft → confirm → audit, 6/6 pasos). Hallazgo **CRITICAL**: `requestAIStructuring` (actions.ts L197-210) escribe sin revalidar el estado de la nota, de modo que una llamada IA que quedó en vuelo puede sobrescribir ediciones manuales del médico; reportado en `week4-qa-report.md` (sección *Flujo clínico completo*) — **corregido el 24-ago** (`daba56e`: CAS `expectedUpdatedAt` server-side + envío desde el cliente).
- Suites locales: Vitest **195/195** verde (13 archivos; era 43 al cierre de Semana 4), Playwright E2E 10/10 verde.

### Sesión nov-2026 (5–8 nov) — Asistente de voz flotante + asistencia híbrida — COMPLETO

- **Asistente de voz flotante** (`client/components/FloatingVoiceAssistant.tsx` + `client/voice/floatingVoice.ts`): botón-orbe fijo con Web Speech API (dictado), router de intención (navegación a rutas clínicas), TTS con respaldo; overlay `z-[100]` por encima de modales Radix (anillos decorativos `pointer-events-none`; `onMouseDown` `stopPropagation` para no robar el foco del micrófono).
- **Correcciones de voz**: verbos `busca|abre|consulta|mostrar` + `agenda (una|la) cita`; `stopListening()` explícito tras cada resultado del recognizer (micrófono no se congela); guard de estado obsoleto en `toggleListening`; `?new=1` se limpia al abrir el modal para reabrir en cada comando.
- **Asistente híbrido (RF-030 + RF-031)**: el flotante —solo médico, gates `wantsCreateNote`/`wantsPatientSummary` en `floatingVoice.ts`— ejecuta `getVoiceAssistantResponse` (resumen de paciente en panel expandido `w-80`, viñetas, aviso P4, enlace "Ver ficha completa") y `createNoteFromVoice` (nota creada → panel + TTS + enlace a la nota). Ambas operations server-side con `ensureMedico` + auditoría (RNF-002). La página `/clinical/voice` se conserva (chips, sparkline, demo, transcripción progresiva).
- **Navegación**: link "Asistente de voz" retirado del sidebar/topbar (`nav-items.ts`, `NavBar/constants.ts`) y del detalle de paciente; `/clinical/voice` queda accesible por CTA de landing (`Hero`/`FinalCTA`), comando de voz y URL directa (con título de sección).
- **Búsqueda de pacientes sin tildes**: fold de acentos server-side — "andres" encuentra "Andrés" (`fc277ce`).
- **Docs**: Constitución P5 → "Protección de Datos Clínicos" v2.0.0 (prod con datos reales cifrados; dev/demo solo sintéticos) — `6a4d2c9`.
- **Validación**: Vitest **195/195** + `tsc --noEmit` limpio (copia Windows); builds/migraciones validados en Render tras cada push. Commits `f43264d`…`8b6245a` en `main`.
- **8-nov (cierre)**: deuda CRITICAL del race `requestAIStructuring` documentada como resuelta (ya implementada desde `daba56e`); `@unique` en `SyntheticPatient.documento` + migración `20261108235104` aplicada en local y staging (`f756540`; chequeo de duplicados OK, seeds upsert idempotentes, deploy verificado 200/200); badges de citas unificados con `STATUS_CONFIG` + iniciales + inmutabilidad en `MedicoAgendaPanel` (`8f368a5`); Docker apartado del flujo de BD (contenedor `doctoria-db` devuelto a su estado original; sin cambios estructurales pendientes).
- **9-nov — Captura guiada conversacional (FSM Formulario 002)**: máquina de estados pura `client/voice/captureFsm.ts` (IDLE→ASK→LISTEN→CONFIRM→COMMIT por campo→DONE/CANCELLED) que recorre los 6 campos del Formulario 002 MSP (motivo, antecedentes, enfermedad actual, examen físico, diagnóstico, plan) con eco TTS + confirmación sí/no, comandos «omitir/cancelar/terminar» y anti-falsos-positivos («sí»/«no» solo significan confirmación en CONFIRM). Parser local sin IA (números en palabras reservados para fase 2). Host en `ClinicalNotePage`: barge-in (mic pausado durante TTS, reanudado con `TTS_DONE`), commits vía `persistDraft` (RNF-004 intacto), panel de estado campo N/6 con botones Omitir/Cancelar. **Fase 2 (diseñado, no implementado)**: §5 signos vitales → `createVitalSignAction`; fallback IA por turno (requiere operation nueva Wasp, codegen solo WSL). Tests +24 → **271/271** (T066).

### Rediseño visual "Clinical Intelligence" (frente de UI, 17–18 ago) — COMPLETO

- **Tokens + tipografía** (`app/src/client/Main.css`): paleta dark exacta de la referencia (#111318 fondo, #00daf3 primary, surfaces, outlines) + light adaptada; `@theme inline` con `surface`, `surface-container`, `surface-high`, `surface-highest`, `outline`, `outline-variant`, `primary-bright`; fuentes **Hanken Grotesk** (sans) + **JetBrains Mono** (mono) vía `head.wasp.ts`; utilities `glass-panel`, `text-glow-primary`, `mono-label`.
- **Layout clínico** (`app/src/client/components/clinical-layout/`): `Sidebar` (256px, grupos Clínica/Gestión, item activo cyan con glow, footer usuario), `Topbar` (título de sección + breadcrumb mono + dark mode + user dropdown), `ClinicalLayout` (sidebar desktop + Sheet móvil), `nav-items.ts` (`isClinicalNavItemActive`). `App.tsx`: `/clinical/*` → `ClinicalLayout`; landing y auth intactas.
- **Páginas clínicas rediseñadas** (misma lógica/queries/RBAC/rutas): Pacientes (dashboard con stats reales + tabla profesional + badges), Detalle de paciente (identidad + contadores + historial), Nota clínica (texto original inmutable RNF-004 + secciones + adendas), Epicrisis, Auditoría (timeline), Admin (tarjetas de gestión), Voz (pase de consistencia; orbe intacto).
- **Componentes nuevos**: `client/components/ui/badge.tsx`, `clinical/components/StatusBadge.tsx`, `clinical/services/clinicalFormat.ts`.
- **Auth "Ambient Voice Interface"** (`app/src/auth/`): fondo oscuro + gradientes cyan/violeta/verde + orbe decorativo + tarjeta glass (`AuthPageLayout`), formularios Wasp tematizados vía prop oficial `appearance` + CSS scoped (`ambientAuthTheme.ts`) en Login, Signup, Reset y Verify. **Solo capa visual** — no se tocó `useAuth`, validación, campos ni redirects.
- **Validación visual contra prod (18-ago)**: Playwright `e2e-tests/playwright.prod.config.ts` + `tests/redesignProdValidation.spec.ts` → **4/4 verde** contra `doctoria-client.onrender.com` (login ambiental, dashboard médico, detalle de paciente, auditoría + voz). `tsc -p tsconfig.src.json` limpio salvo el error preexistente `aiService.ts:57` (OPENROUTER_API_KEY del SDK); Vitest no-IA 36/36.
- Commits: `26be1fa` (tokens+layout), `3984528` (fix build crossorigin), `27fe648` (páginas clínicas), `61dca5b` (auth ambiental). Todos en `main`.

### Rebrand institucional **** 2026 (10-nov) — COMPLETO

- **Fuente**: Manual de Marca **** 2026 — colores corporativos **`#8e183e` (vino)**, `#7e0d42` (vino oscuro), `#58595b` (gris); tipografía **Montserrat**. Decisión del usuario: rebrand completo (app + landing + auth + emails), Montserrat en toda la app (JetBrains Mono se mantiene para datos/labels), gradiente auth en vino.
- **Colores** (`app/src/client/Main.css`): rampa `--color-wine-300..900` en `@theme` (`300 #f0a3bb`, `400 #e04879`, `500 #c22d5c`, `600 #8e183e`, `700 #7e0d42`, `900 #4a0a24`); `--primary` light `341 71% 33%` (#8e183e exacto, blanco 8.9:1), dark `341 71% 58%` (#e04879, contraste 4.7:1 — el vino exacto no pasa contraste como texto en oscuro); `--ring`/`--primary-bright`/`--secondary` y neutros (`--muted-foreground/--outline/--border`) → gris corporativo `210 3% x`; auroras, glass-card/input, keyframes y gradiente light `global-futuristic-bg` → tinte vino.
- **Fuentes**: Montserrat (`head.wasp.ts` Google Fonts + `--font-sans`), reemplaza Hanken Grotesk.
- **Auth**: barra `AuthPageLayout` → `from-wine-600 via-violet-900 to-[#58595b]`; `ambientAuthTheme.ts` brand `#8e183e` / accent `#e04879` / focus+submit glows vino.
- **Bulk replace** (~19 archivos): glows `rgba(cianes)` → `rgba(224,72,121`, clases `cyan/sky/teal/indigo-400|500`, `emerald-300|500` de marca → `wine-*`, conic gradients de VoiceOrb/FloatingVoiceAssistant → rampa wine, auroras hex de DoctorMascot → wine, botones DoctorMascot → `bg-wine-500 text-white`.
- **Regla de consistencia (clave)**: marca (cyan/sky/teal/blue/indigo antiguos) → wine; **semánticos se conservan verdes**: `emerald` = éxito/approbación (badges "Operativa/Confirmada/Completada", botones "Aprobar/Completar/Crear Ficha" con hover `emerald-500`, paneles de éxito, slots "disponibles", dots online, `rule.ok`, tendencia vital up, COMPLETED en `calendarFormat`), `amber` = warning, `destructive` = rojo. Estados del orbe de voz: listening wine, processing violet, responding emerald.
- **Sin imagen de fondo** (10-nov): el JPG holograma HUD cian y `bg-medical-futuristic` fueron eliminados (decisión del usuario); los fondos auth/global son ahora solo gradientes (tinte vino en claro, cabina obsidiana en oscuro). Validación: `tsc --noEmit` limpio + Vitest **277/277** (21 archivos, cierre de T068). Tareas T067–T068 en `tasks.md`.

### Footer + agendamiento del portal paciente (10-nov) — T068

- **Fat footer landing** (`landing-page/components/Footer.tsx` + `footerNavigation` en `contentSections.tsx`): columna de marca (wordmark DoctorIA, tagline, contacto "Quito · Ecuador" + horario clínico Lun–Vie 08:00–19:30, redes sociales con `href="#"` placeholders — sin URLs inventadas), columnas Aplicación / Proyecto / Legal, acento gradiente wine al borde superior y **sub-footer oscuro** `#141016` con "© 2026 DoctorIA — Todos los derechos reservados" + Política de Privacidad / Términos (`#` pendientes de contenido legal).
- **Barras en app**: componente compartido `client/components/AppFooterBar.tsx` (copyright + enlaces legales) montado en `ClinicalLayout` (bajo `<main>`) y al cierre de `PatientDashboard`.
- **Calendario visual**: nuevo `client/components/ui/month-calendar.tsx` (grid lu–do, navegación de meses, `minDate` hoy, día seleccionado en primary con glow, hoy con borde) reemplaza al `<input type="date">` nativo en `RequestAppointmentModal`; las píldoras de horario en tiempo real (`getAvailableSlots`) se conservan.
- **Selector de necesidades de atención**: `patient/patientCategories.ts` — 6 categorías estáticas (Todos, Atención General, Odontología, Pediatría, Urgencias, Especialidades como catch-all) con keywords sin acentos (`matchesCategory`/`filterDoctorsByCategory`); chips con conteo en el paso 1 del modal que filtran el select de médicos (cambio de categoría limpia médico/horario si sale del filtro). Tests +6 → **277/277** (21 archivos).
- **Separación por roles (alcance del usuario)**: el portal del paciente queda visual y directo (agendador + calendario + píldoras, sin complejidad); la interfaz conversacional con cards de aprobación queda reservada a médico/secretaría/admin (ya es así: la FSM de captura y los cards de aprobación viven en `/clinical/*`). **Actualizado 29-nov**: implementado directorio público destacado con fotos, subespecialidades y modal en `PublicPatientPortal.tsx` (pendiente persistir campos de foto/horario/ubicación en BD cuando se requiera gestión dinámica).

### CTA "Comenzar" con destino por rol (10-nov) — T069

- **Problema reportado**: botón "Comenzar" → `https://doctoria.linkear.net/clinical/voice` "ya no existe" tras ciclo login→logout→login. Reproducido con Playwright en producción (cuentas admin y médico): el localStorage (`wasp:sessionId`) NO era la causa — el ciclo funciona bien; la causa real es el `RoleGuard allowedRoles=["medico"]` de `ClinicalVoicePage.tsx` que rebotea a `/clinical/patients` a los no-médicos. `/clinical/voice` es ruta oculta (entrada solo por CTA/voz — `nav-items.ts`).
- **Fix** (decisión del usuario: "home según rol"): helper puro `client/roleHome.ts` → `getRoleHomePath(role)`: sin sesión → `/login`, médico → `/clinical/voice`, admin/secretaria → `/clinical/patients`, paciente → `/patient/dashboard`. Consumido por `Hero.tsx`, `FinalCTA.tsx` (CTA "Comenzar") y el link "Panel clínico" del `Footer.tsx`. Tests +5 → **282/282** (22 archivos).

### Card de pre-reserva de cita por voz/texto (10-nov) — T070

- **Alcance** (decisión del usuario en su mapeo "conversacional para médico/secretaría/admin"): comando "agendar cita / nueva cita …" con datos → **card de pre-reserva** en la agenda con Paciente/Médico/Fecha/Hora (+ teléfono del paciente) y botón **"Aceptar y crear cita"**; nada se guarda sin confirmación explícita (P4/HITL).
- **Parser puro** `client/voice/appointmentDraft.ts`: `parseAppointmentDraft` (intención agendar + extracción: paciente tras "para/cita de", médico con título "dr./dra./doctor" — segunda palabra excluye fechas/horas —, fecha relativa hoy/mañana/pasado mañana/día de semana, fecha absoluta "25 de noviembre", hora "a las 10:30" / "10 y media" / meridiano "de la tarde"), `describeDraft`, `buildDraftPath` y `matchByName` (prefill solo con coincidencia única — ambigüedad → null, nunca adivinar paciente; acepta nombre, email o `PAC-NNN`).
- **Wiring**: orbe flotante (`FloatingVoiceAssistant`) y `/clinical/voice` (voz/texto) → `/clinical/agenda?new=1&draft=<json>`; `ClinicalAgendaPage` lee/limpia el parámetro y lo pasa a `NewAppointmentModal` — banner "Pre-reserva detectada" (cita hablada + chips Paciente/Médico/Fecha/Hora + teléfono + "nada se guarda hasta Aceptar"), prefills de paciente/médico/fecha, hora aplicada solo si el turno está libre (si no, aviso amber), botón "Aceptar y crear cita" → `manageCita` (admin/médico/secretaria ya soportados server-side). **Costo fuera de alcance**: `Cita` no tiene ese campo en el modelo (anotado en el parser).
- Tests +20 → **302/302** (23 archivos); `tsc --noEmit` + `wasp build` OK.

### Sesión 29-nov-2026 — Portal público con directorio, calendario unificado y confirmaciones HITL (integrado en `5aa73a1`)

- **Portal público (`patient/pages/PublicPatientPortal.tsx` + `patientCategories.ts`)**: integrado catálogo destacado `FEATURED_SPECIALISTS` con fotos en `app/public/medicos/` (Dr. Javier Morales, Dra. Laura Méndez, Dr. Carlos Vega), subespecialidades, modal "Ver perfil", estado vacío "Consulta Externa Disponible" para categorías sin oferta y filtro por *Necesidades de Atención* (`filterDoctorsByCategory` prioriza `category` explícita manteniendo compatibilidad con keywords).
- **Agenda clínica unificada (`clinical/pages/ClinicalAgendaPage.tsx`)**: saneado UTF-8/BOM y unificada la vista de médicos, secretaría y admin para mostrar `ClinicalCalendarView` por defecto (Día/Semana/Mes/Año + Vista Lista & Métricas + Historial de citas).
- **Confirmaciones en flujo de citas (HITL)**:
  - `NewAppointmentModal.tsx`: diálogo hermano de confirmación previa antes de crear cita (`showConfirm`).
  - Confirmación *"¿Iniciar cita? → Proceder a cita / Cancelar"* (`useConfirm`) antes de transicionar a `IN_PROGRESS` en `ClinicalAgendaPage.tsx`, `ClinicalCalendarView.tsx`, `ClinicalPatientDetailPage.tsx`, `ClinicalAdminPage.tsx` y `MedicoAgendaPanel.tsx`.
- **Login (`auth/AuthForms.tsx`)**: validación `onBlur` y *debounced* (800 ms) con atributos ARIA en email y contraseña.
- **Validación posterior**: `tsc --noEmit` limpio; suite Vitest en WSL 412/415 (solo quedan los fallos de `PublicPatientPortal`) y `wasp build` OK.

### Sesión 30-nov-2026 — Seis mejoras (PWA, dependientes, telemedicina, observabilidad, documentos, recordatorios) — COMMITEADO en `5aa73a1`

- **PWA instalable**: `app/public/manifest.webmanifest` + iconos 192/512 + `sw.js` + `offline.html`; tags en `head.wasp.ts` y registro condicionado a `import.meta.env.PROD` en `App.tsx`. El service worker **solo cachea app shell y estáticos**; excluye `/api/`, `/_wasp` y cualquier respuesta de operaciones/datos clínicos (P5). Offline muestra pantalla neutra, sin datos en el dispositivo.
- **Dependientes**: modelo `FamiliarDependiente` (titular `SyntheticPatient`), migración `20261130044008_add_dependientes_documents_reminders` aplicada. Operaciones `listMisDependientes`/`manageFamiliarDependiente` (`patient/dependientes.ts`), panel CRUD en `FamiliarDependientesPanel.tsx` (pestaña "Dependientes" del portal) y selector "Para mí / dependiente" en `RequestAppointmentModal`. `Cita.familiarDependienteId` se valida server-side contra el titular; la ficha clínica y `MedicoPatientAccess` siguen asociados al titular. Auditoría `ADMIN_MANAGE_DATA` con metadata, sin PII.
- **Documentos clínicos**: modelo `ClinicalDocument` (contenido `Bytes` en BD — **solo datos sintéticos en dev**; producción debe migrar a object storage cifrado). Operaciones en `clinical/documents.ts`: upload base64 (allowlist PDF/PNG/JPEG/WEBP, máx. 5 MB), listado y lectura con `MedicoPatientAccess` (médico) o paciente dueño; borrado lógico (`isActive=false`). `AuditAction` ampliada con `UPLOAD_DOCUMENT`/`VIEW_DOCUMENT`/`DELETE_DOCUMENT` y `AuditResourceType` con `DOCUMENT`. Visor `ClinicalDocumentViewer.tsx` (imagen `<img>` / PDF `<iframe>` + descarga) integrado en `ClinicalPatientDetailPage`. Constantes compartidas en `src/shared/clinicalDocuments.ts` para no arrastrar imports de servidor al cliente.
- **Observabilidad**: `src/server/logger.ts` (JSON estructurado con redacción de PII/clínico), `serverSetup.ts` + `clientSetup.ts` con Sentry **env-gateado** (`SENTRY_SERVER_DSN` / `REACT_APP_SENTRY_CLIENT_DSN`) y `dataCollection` cerrado (Sentry 11 ya no usa `sendDefaultPii`). Endpoint público `POST /api/client-errors` (`ReportClientErrorApi`) con rate limit y **solo identificadores** (`ERR-XXXXXXXX`, tipo, área, componente) — sin mensajes ni stack. `ErrorBoundary` reporta desde `componentDidCatch` sin interrumpir la UI.
- **Recordatorios de citas**: job PgBoss `sendAppointmentReminders` (`src/server/appointmentReminders.ts`, `jobs.wasp.ts`, cron `0 7 * * *`) sobre citas `SCHEDULED` confirmadas de 24–48 h; envío con `emailSender.send`, sin contenido clínico; estados `reminderStatus` (`SENT`/`FAILED`/`SKIPPED`) y `reminderSentAt` (FAILED deja `null` para reintentar al día siguiente).
- **Telemedicina**: evaluación documentada en `specs/001-doctoria-mvp/telemedicine-evaluation.md` — **NO implementado**. Recomendación: diferir en MVP; fase posterior con proveedor gestionado (opción B) tras DPA/BAA, región UE y grabación desactivada. Decisiones PD-T1..T4 abiertas.
- **Validación (30-nov)**: `wasp compile` OK, `tsc --noEmit -p tsconfig.src.json` limpio, **17/17 tests nuevos** (`dependientes`, `clinicalDocuments`, `appointmentReminders`). Suite completa: 365 pasan / 16 fallan — todos preexistentes y ajenos a este lote: 13 en `aiService.test.ts` (sin `OPENROUTER_API_KEY` en el entorno local) y 3 en `PublicPatientPortal.test.tsx` (textos esperados ya no presentes tras el cambio del directorio del 29-nov). `@sentry/*` fijado a `11.16.0` por `min-release-age=7` de `.npmrc`.
- **Aviso de privacidad (ajuste 30-nov)**: **no se abre al cargar `/`**; `usePrivacyNotice()` arranca con `show=false` y expone `reveal()`. `PublicPatientPortal` delega `onClick` en su contenedor raíz: cualquier `button`/`a`/`[role=button]` del portal (filtros, "Ver perfil", "Agendar cita", accesos, footer, ECU 911, reintentos) abre el aviso; se ignoran los clics dentro de `[role="dialog"]` para que los controles del propio aviso y del modal de especialista no lo reabran. Los controles del aviso —"Acepto", ambos enlaces a la política y la X— lo cierran y registran la decisión en `localStorage`; `mandatory` sigue bloqueando Escape/backdrop.
- **Bloqueante para producción**: el remitente de Resend sigue siendo `onboarding@resend.dev`; se necesita dominio verificado para que lleguen los recordatorios a pacientes reales.

### Sesión 5-dic-2026 — Privacidad LOPDP, CIE-10 y alertas de fidelidad (commits `53816bc`…`5aa73a1`) — COMPLETO

- **Aviso de Privacidad con doble consentimiento** (`shared/components/PrivacyNoticeModal.tsx`): dos checkboxes obligatorios —Términos y Condiciones + tratamiento de datos personales, con enlaces a `/terminos` y `/privacidad`—. El botón **"Acepto" permanece deshabilitado** hasta marcar ambos; al aceptar emite un toast ("Consentimiento registrado… Acepto el tratamiento de sus datos personales…") y persiste la decisión en `localStorage`. `DialogContent` (`client/components/ui/dialog.tsx`) acepta `hideClose` para ocultar la X cuando el aviso es `mandatory`; Escape y clic en backdrop siguen bloqueados.
- **Consentimiento antes de dictar** (`client/components/FloatingVoiceAssistant.tsx`): al pulsar el micrófono se abre un popup Art. 12 LOPDP con checkbox; el botón para iniciar queda deshabilitado hasta marcar el consentimiento y no se abre si el navegador no soporta Web Speech.
- **Confidencialidad en consulta** (`clinical/consultation/ConsultationReview.tsx`): banner visible que informa que el dictado usa el servicio de voz del navegador (en Chrome, Google), que la transcripción se envía a OpenRouter y que la transcripción íntegra queda como texto original; incluye el recordatorio de informar al paciente (Art. 12 LOPDP).
- **CIE-10 visible sin cambiar la BD** (`clinical/components/PatientHistoryTimeline.tsx`): regex `\b[A-T][0-9]{2}(\.[0-9A-Z]{1,2})?\b` sobre `originalText` para detectar códigos y mostrarlos como badge junto a CIE-11. **CIE-11 sigue siendo el código primario** (`cie11Code`/`cie11Description`); no hubo cambio de esquema.
- **Alertas de fidelidad de la IA** (`alertasFidelidad`): columna `Json?` nueva en `ClinicalNote` y `Epicrisis` (migración `20261205012134_add_alertas_fidelidad`), normalizada a `string[]` con `toAlertList` (`clinical/services/fidelityAlerts.ts`; máx. 20 avisos de 300 caracteres). `aiService.ts` solicita `alertas_fidelidad` al estructurar nota, generar epicrisis y adenda; `consultationExtraction.ts` también lo extrae. UI: `clinical/components/FidelityAlerts.tsx` ("Puntos a verificar (sugeridos por la IA)") en nota, epicrisis y revisión de consulta; se persiste vía `updateClinicalNoteDraft`.
- **Secciones vacías sin texto inventado**: `clinical/services/aiText.ts` (`isEmptyPlaceholder`) normaliza `""`, `"null"`, `"N/A"`, `"No mencionado"` y `"No mencionado en la consulta"` a `null`, de modo que la IA no rellena secciones sin información y la UI no muestra contenido ficticio.
- **Transporte IA robusto** (`clinical/services/aiService.ts`): `FALLBACK_MODELS` = `meta-llama/llama-3.3-70b-instruct:free` (modelo por defecto), `openrouter/free`, `google/gemini-2.0-flash-exp:free`, `qwen/qwen-2.5-72b-instruct:free`; se retiró `mistralai/mistral-small-24b-instruct-2501:free`. HTTP **401** (clave sin acceso al modelo) se trata como reintentable y pasa al siguiente modelo, igual que 404/429/5xx; antes un 401 cortaba la operación.
- **Validación (5-dic)**: `tsc --noEmit` limpio y `wasp build` OK. Vitest **412/415 en 38 archivos**: los 3 fallos son de `PublicPatientPortal.test.tsx` (esperan textos del directorio anterior: "Sede Principal · Consulta Externa", `href="#privacidad"`, etc.); los 13 de `aiService.test.ts` dejan de fallar cuando `OPENROUTER_API_KEY` está disponible en el entorno de test.

### Revisión de `feature/doctorIA-mis-cambios` (30-nov-2026) — rama local `integracion`

El lote anterior llegó en la rama `feature/doctorIA-mis-cambios` (remoto `colab`). La revisión de código encontró 10 hallazgos; se corrigieron 7 en `integracion` (commit `056a3aa`, `wasp build` y `tsc` limpios, mismos 16 fallos preexistentes):
- Marca de conflicto sin resolver en `UserDropdown.tsx` (no compilaba).
- Subida de documentos: límite JSON de 8 MB solo en `/operations/upload-clinical-document` (`serverMiddleware.ts`); el resto conserva 100 KB.
- Visor de documentos con Blob URL (Chromium rechaza `data:` > 2 MB).
- Aviso de privacidad: `usePrivacyNotice` ahora lee la aceptación de `localStorage`; ya no reabre el aviso ni cierra "Ver perfil" tras aceptar.
- Recordatorios formateados en `America/Guayaquil` (Render corre en UTC).
- Botón "Aprobar" oculto en la vista del médico (`confirmPatientAppointment` es solo admin/secretaría).
- Dependiente desactivado se reactiva al volver a agregar el mismo documento (antes 409).

**Diferidos a propósito (fase de pruebas, decisión del usuario 30-nov)** — ver §7:
- AUD-02 sigue abierto: tras el registro, `SignupFormES` llama a `directVerifyUserEmail` con la contraseña recién creada, así que cualquiera puede registrar un correo ajeno y dejarlo verificado. Fix: quitar la autoverificación post-registro y exigir token por correo o acción de admin.
- Recordatorios: ventana fija 24–48 h con `take: 200`; citas que exceden 200 o quedan `FAILED` nunca se reintentan. Fix: consultar now..+48 h sin `SENT` y paginar.
- `getClinicalDocument` registra `VIEW_DOCUMENT` y declara `AuditLog` en sus entities, así que se refetchea (y re-audita) con cualquier action que escriba auditoría. Fix: quitar `AuditLog` de las entities o mover la vista a una action.
- Limpieza: `mejoras.txt` en la raíz (notas de trabajo) y confirmar origen/autorización de las fotos de `app/public/medicos/`.

---

## 6. Repositorio y flujo de trabajo

- **Remote**: `https://github.com/JorgeMinda/DoctorIA` (user `JorgeMinda`)
- **Rama de trabajo**: `main` directo (desde la sesión nov-2026; antes se trabajaba en `001-doctoria-mvp` y se promovía a `main`). Render deploya `main` en ~2 min. HEAD actual: `5aa73a1` (5-dic-2026), árbol limpio y sincronizado con `origin/main`.
- **Copia activa (dic-2026)**: Windows `C:\Users\minda\Desktop\DoctorIA_v2\DoctorIa.Colab` — desarrollo, commits y push desde aquí (Git Credential Manager). Tests: `node node_modules/vitest/dist/cli.js run` (workdir `app/`, vía WSL con nvm para evitar el fallo de binding nativo de rolldown en Windows).
- **Copia WSL** `/home/minda/DoctorIA`: histórica; única conocida con `wasp` instalado (`wasp build`, `wasp db migrate dev`). En Windows NO hay `wasp` — build y migraciones se validan/aplican en Render. El WSL git NO tiene credenciales GitHub (push desde WSL queda colgado).
- **Documentación**: el `CONTEXT.md` autoritativo es **el de la raíz**. `app/CONTEXT.md` (copia antigua del 19-nov reincorporada por el merge `5aa73a1`) fue eliminado el 6-dic-2026 para evitar deriva documental.

### Comandos útiles (desde WSL nativo `/home/minda/DoctorIA/app`)

```bash
# Build (genera .wasp/out)
export PATH=/home/minda/.nvm/versions/node/v24.19.0/bin:$PATH
wasp build
# Server local (dev): wasp start; e2e desde Windows contra localhost:3000/3001
```

### Documentación del feature (fuente de verdad)

```
specs/001-doctoria-mvp/
├── spec.md                # Especificación funcional (29 RF, 13 RNF, C-01..C-05)
├── plan.md                # Plan técnico + Constitution checks
├── research.md            # Decisiones técnicas (R-01..R-10)
├── data-model.md          # Modelo de datos + máquina de estados
├── quickstart.md          # Guía de validación E2E
├── contracts/clinical-operations.md  # Contratos de operaciones + AI service
├── checklists/
│   ├── requirements.md    # QA de la spec
│   └── production.md      # Checklist producción (Semana 4, 100%)
├── qa/week4-qa-report.md  # Reporte QA (D-01 + verificación 5/5 + flujo clínico completo 16-ago)
├── qa/week34-informe.md   # Informe detallado de las Semanas 3-4 (16-ago, mismo formato que Semana 2)
└── tasks.md               # Registro de tareas T001–T070 (Semanas 3–8 + sesiones nov/dic-2026)
```

---

## 7. Decisiones pendientes y deudas técnicas

| Proveedor de IA (PD-01) | ✅ **RESUELTO** — Integrado vía **OpenRouter** (`https://openrouter.ai/api/v1/chat/completions`). Modelo por defecto `meta-llama/llama-3.3-70b-instruct:free` (configurable con `AI_MODEL_NOTES`/`OPENROUTER_MODEL`), con fallbacks `openrouter/free`, `google/gemini-2.0-flash-exp:free` y `qwen/qwen-2.5-72b-instruct:free`; `AI_MODEL_VOICE` es opt-in para órdenes de voz. Un HTTP 401 ya no corta la operación: pasa al siguiente modelo. Gemini quedó bloqueado (403); para producción usar clave paga/BYOK y modelo superior. |
| Email verificado en Resend | PENDIENTE — `onboarding@resend.dev` no permite verificar cuentas arbitrarias ni enviar recordatorios a pacientes reales; para pilotos se necesita dominio verificado (afecta verificación de cuenta y job `sendAppointmentReminders`) |
| Telemedicina (PD-T1..T4) | PENDIENTE (30-nov) — evaluación en `specs/001-doctoria-mvp/telemedicine-evaluation.md`. Recomendado diferir; definir presupuesto, región/DPA-BAA, grabación y alcance con dependientes antes de elegir proveedor |
| Entrevistas de Semana 1 | Deuda — 5/8; continúa validación con pilotos |
| Google Stitch (PD-03) | ✅ **HECHO** — pantallas del flujo clínico diseñadas e implementadas (UI directa validada, 15-ago) |
| Deploy manual del client | Documentado como caveat del free tier |
| Race en `requestAIStructuring` | ✅ **RESUELTO** (24-ago, `daba56e`, FASE 3+7) — CAS con `expectedUpdatedAt`: fail-fast 409 antes de gastar la llamada IA + `update` atómico `where:{id,updatedAt}` tras la IA (P2025→409); el cliente envía `expectedUpdatedAt` y maneja 409/502 con mensaje unificado (`ClinicalNotePage.tsx:317-324`) |
| Latencia IA (residual ~25–55 s) | PENDIENTE — **MAJOR, parcialmente mitigado**: ya `AI_MAX_RETRIES=1` y `AI_TIMEOUT_MS=25_000` en `aiService.ts` (máx. 2 intentos ≈ 55 s; el registro de 120–130 s era con 3×30 s, 16-ago). **8-nov**: cola single-slot FIFO en memoria (`services/aiQueue.ts`, sin tablas) + progreso visible en la nota (colado/posición/segundos vía `aiProgress` en `getClinicalNote`, T065). Sigue pendiente el techo de latencia del proveedor free |
| IA no determinista | ✅ **MITIGADO** (8-nov verificado) — `temperature: 0` ya aplicado en `aiService.ts` (L185, L315); queda solo variabilidad intrínseca del modelo free, seguimiento en QA manual |
| DB free expira 30 días | Requiere plan pagado para pilotos largos |
| CORS (fix `b62bf4e`) | ✅ **VERIFICADO EN VIVO** (8-nov) — `GET /auth/me` y preflight `OPTIONS /auth/email/login` responden desde producción: `access-control-allow-origin: https://doctoria-client.onrender.com` + `allow-credentials: true` + métodos/headers completos (200/204) |
| UX conflicto CAS: devolver `aiDraft` en 409 | ✅ **RESUELTO** (8-nov, T064) — `requestAIStructuring` devuelve `{status:"CONFLICT", aiDraft}` en P2025 (audita `status:CONFLICT`; el fail-fast pre-IA sigue lanzando 409) y `ClinicalNotePage` ofrece "Aplicar borrador IA" vs "Conservar mis cambios" con `useConfirm` |
| `schema.prisma`: `documento @unique` | ✅ **RESUELTO** (8-nov, `f756540`) — `SyntheticPatient.documento` con `@unique`; migración `20261108235104_add_unique_synthetic_patient_documento` generada con `prisma migrate diff` y aplicada en local + staging (deploy verificado 200/200); chequeo de duplicados OK; seeds idempotentes (upsert por `syntheticId`). Docker NO es requisito de la BD |
| UI badges de estado de cita | ✅ **RESUELTO** (8-nov) — componente compartido `clinical/components/CitaBadge.tsx` + `STATUS_CONFIG` como fuente única (label/short/variant): panel médico (`8f368a5`), **lista de agenda** (4 vistas, con iniciales), **calendario** (bloque de día + diálogo de detalle con iniciales), **portal del paciente** (píldora propia con labels desde `STATUS_CONFIG`; conserva los casos "Por confirmar/Confirmada" de secretaría), **detalle de paciente** (vista médico y secretaría) y **panel de admin** (T062, reemplaza `AdminCitaBadge` local). Label COMPLETED unificado a **"Completada"**. Descartado: campos `formCost/formObservation` (sin columnas nuevas en `Cita`, decisión 8-nov) |
| Email de vinculación de paciente | PENDIENTE — **MINOR**: `getPatientLinkEmailContent` (`auth/email-and-pass/emails.ts:28`) está definido pero NUNCA se usa; el flujo `PatientLinkRequest` no envía ningún email (la notificación es solo visual en UI) |
| Seeds: cuentas paciente sin vínculo | PENDIENTE — **MINOR**: `dbSeeds.ts:239-244` crea 6 cuentas (`PAC-008..013`) que no existen como pacientes (solo se siembran PAC-001..006) → esas cuentas quedan sin vínculo a ningún paciente (portal vacío). Corregir para que apunten a PAC-001..006 o crear esos pacientes |
| Saneamiento de despliegue y seeds (Fase 0.5 y 0.3) | ✅ **RESUELTO** (19-nov) — Eliminado `prisma db push --accept-data-loss` de `render.yaml` (protege índices SQL); `npm run db-migrate-prod` estricto sin `|| true`; seeds sintéticas condicionadas a `RUN_SYNTHETIC_SEED="true"` y bloqueadas en producción salvo opt-in explícito (P5). Tests en `dbSeeds.test.ts` (4). |
| Seguridad HTTP y Rate Limit (Fase 0.1 y F1) | ✅ **RESUELTO** (19-nov) — `publicDirectoryRateLimiter` en memoria LRU $O(1)$ (60 req/min), Express `req.ip` (`trust proxy = 1` único en arranque) con priorización de `CF-Connecting-IP`, canonicalización IPv6 por prefijo `/64`, normalización de bypass de rutas y CORS estricto con lista cerrada y `Vary: Origin`. Tests en `serverMiddleware.test.ts` (13). |
| Onboarding de paciente y 404 unificado (Fase 0.2) | ✅ **RESUELTO** (19-nov) — Opción (a) rematada: `/pending-activation` con badge institucional y botón hacia `/patient/link`, textos de "Solicitar Acceso Paciente" en portada, rate limiting de 5 req/hora en `requestPatientLink` para prevenir fuerza bruta sobre cédulas, y `assertMedicoPatientAccess` con 404 unificado ("Recurso no encontrado") para evitar enumeración de expedientes. |
| Cobertura de tests | ✅ **ACTUALIZADO** (6-dic) — **415 tests en 38 archivos, todos verdes**. Se actualizaron las 3 expectativas obsoletas de `PublicPatientPortal.test.tsx` (directorio destacado, contador y `href="/privacidad"`). `tsc --noEmit` limpio; los tests de IA requieren `OPENROUTER_API_KEY` para pasar. |
| Seguridad — login demo embebido (AUD-01) | ✅ **RESUELTO** (5-dic, `5aa73a1`) — `PatientDashboard` quedó con `authRequired: true` (`patient.wasp.ts`), ya no ofrece botones de acceso directo ni contiene la contraseña demo en el bundle; `Doctoria2026!` solo permanece en `dbSeeds.ts` para cuentas sintéticas. Mantener la rotación de credenciales de staging como higiene. |
| Seguridad — verificación de email sin guard (AUD-02) | 🟠 **ALTO PENDIENTE** (27-nov; mitigado 5-dic) — `clinical/actions.ts:3342-3410` + `clinical.wasp.ts:309`: `directVerifyUserEmail` es una action pública que escribe `isEmailVerified=true` en `AuthIdentity`. Ya exige sesión propia/admin o la contraseña correcta, con límite de intentos y error genérico (sin enumerar cuentas), pero **no audita** y el registro sigue autoverificándose con la contraseña recién creada (`SignupFormES` → `directVerifyUserEmail`), por lo que un tercero puede registrar y verificar un correo ajeno. Decisión pendiente: eliminar (solo link de Wasp) o reconstruir con token de un solo uso + flag `DEV_ONLY`. Diferido por el usuario mientras se está en pruebas; retomar antes de producción. |
| Roles — CHECK parcial (AUD-03) | 🟠 **ALTO PENDIENTE** (27-nov) — **CORRECCIÓN a la auditoría inicial**: sí existe `User_role_exclusivity` en `migrations/20260826000000_role_exclusivity_check`, pero cubre solo `isAdmin/isMedico/isSecretaria`; **falta `isPaciente`**, por lo que `isMedico+isPaciente` es persistible. Además `user/operations.ts:17-44` (`updateIsUserAdminById`) no valida `isActive`, no audita y delega el rechazo al constraint de BD en vez de devolver 409. |
| Deuda arquitectónica (AUD-04..07) | 🟠 **ALTO PENDIENTE** (27-nov) — `actions.ts` ~3.400 líneas/33 ops y `queries.ts` ~1.400/18 ops sin capa de aplicación; 9 actions con firma `any` (`actions.ts:1574,1650,2512,2758,2888,3132,3189,3321,3375`); lógica de roles duplicada en `services/guards.ts:15,36-47` y `client/hooks/useRole.ts:3-27` con casts `as any`; ciclo `client ↔ clinical` (131 imports `clinical→client`, más `FloatingVoiceAssistant.tsx:11-12` y `client/voice/floatingVoice.ts:9` en sentido inverso) y `patient→clinical/services`. |
| Observabilidad y QA gates (AUD-08) | 🟠 **ALTO PENDIENTE** (27-nov) — 0 `ErrorBoundary`/`componentDidCatch` en `src/`; tests `.tsx` con `environment: "node"` y `renderToString` (sin `@testing-library/react`/jsdom), sin tests de interacción; 4 specs Playwright reales + ~12 scripts `debug-*`/`probe-*` sueltos en `e2e-tests/`. |
| Búsqueda de pacientes escalable (AUD-09) | 🟡 **MEDIO PENDIENTE** (27-nov) — `clinical/queries.ts:103-120` hace `findMany({ take: 5000 })` + filtro JS con plegado de acentos por request. Migrar a `unaccent` de Postgres + índice funcional. |
| Deriva de configs y docs (AUD-10) | 🟢 **BAJO** (27-nov) — `main.wasp.ts:40-41`: `/` → `RootPortalPage`, `/producto` → `LandingPage` (esta sección §2 dice `/` = landing); `.env.server.example` referencia `SENDGRID_API_KEY` aunque se usa Resend; `ClinicalNote.status` y `Epicrisis.status` son `String` (no enum, a diferencia de `CitaStatus`). |
| Consulta guiada por voz (CONS-01) | ✅ **IMPLEMENTADO Y COMMITEADO** (`53816bc`/`5aa73a1`, 5-dic) — Pedido del product owner: interfaz minimalista y cita guiada por voz. Al pulsar "Iniciar", el médico va a `/clinical/consulta/:citaId` (`ClinicalAgendaPage`, calendario y `ClinicalPatientDetailPage`; en agenda, botón "Abrir consulta" para citas en curso). Pantalla completa sin `ClinicalLayout` ni asistente flotante (`App.tsx`): cabecera "Atendiendo a" + alergias, vistas Conversación (chat + micrófono) / Historial clínico (datos reales de `getPatientHistory`) / Certificado médico (vista previa con logo HVQ, emisión deshabilitada) / Medicamentos (conectado después a `Prescription`) y botón Finalizar (→ `COMPLETED`). Al cambiar de vista con la grabación activa, el micrófono se minimiza a una píldora flotante y la grabación sigue (estado en la página). Query nueva `getConsultationSession` (`clinical/consultation.ts`, solo el médico dueño de la cita, 404 unificado). Menú de vistas en columna a la izquierda (fila arriba en móvil). Si el médico sale con una cita en curso, `ActiveConsultationReturn` muestra "Volver a la consulta" (franja bajo el Topbar en `ClinicalLayout`, píldora flotante fuera del área clínica) usando `getActiveConsultation`; se oculta al finalizar. Ojo: los mensajes del chat viven solo en memoria y se pierden al salir de la pantalla (persistir borrador en la fase de voz). Componentes en `clinical/consultation/`. **Pendiente al 2-dic**: captura real de audio + transcripción (VOZ-01), armado automático de la nota clínica, modelo de medicamentos, emisión y firma del certificado; **resuelto más tarde en la misma iteración** (voz en vivo, `analyzeConsultationTranscript` y `Prescription`). El PDF del manual de marca tiene los streams dañados; se usó la marca ya aplicada (rebrand 10-nov: vino `#8e183e`, gris `#58595b`, Montserrat). **Avance (3-dic)**: el micrófono de la consulta transcribe en vivo (`useConsultationRecorder` sobre `speechInput.ts`, reabre la sesión tras silencios; Chrome/Edge) y cada frase entra al chat. "Armar historia clínica" → `analyzeConsultationTranscript` (IA propone las 5 secciones + medicamentos; `consultationExtraction.ts` descarta medicamentos que no aparecen literalmente en la transcripción; NO guarda nada) → `ConsultationReview` (el médico edita/quita/añade) → `saveConsultationRecord` crea en una transacción la nota (`originalText` = transcripción, estado `REVIEWED`; la confirmación con CIE-11 sigue en la pantalla de la nota) y los medicamentos. Si la IA falla, el médico puede completar a mano. Modelo nuevo `Prescription` (migración `add_prescriptions`), query `getPatientPrescriptions` (`PrescriptionList` en la vista Medicamentos y en la ficha del paciente). Auditoría `ANALYZE_CONSULTATION`/`SAVE_CONSULTATION` sin contenido clínico. Cada cita debe quedar en la historia clínica: `ClinicalNote.citaId` (migración `link_note_to_cita`) y `getConsultationSession.savedNoteCount`; "Finalizar" no completa la cita con conversación sin guardar ni sin nota en la cita: abre la revisión ("Guardar y finalizar cita"); sin conversación, nota a mano (el `originalText` se arma con las secciones escritas). La conversación se guarda en `sessionStorage` por cita (`conversationDraft.ts`: sobrevive a recargar o salir a la agenda, se borra al cerrar la pestaña, al guardar o al finalizar). Ojo: el bloqueo es solo de la pantalla de consulta; `updateCitaStatus(COMPLETED)` desde la agenda no lo exige. Pendiente: separar quién habla (médico/paciente), editar/suspender medicamentos ya guardados. |
| Agenda en tiempo real (RT-01) | ✅ **IMPLEMENTADO Y COMMITEADO** (`5aa73a1`, 5-dic) — WebSocket integrado de Wasp (`main.wasp.ts` → `webSocket`, `src/server/webSocket.ts`). Las 10 mutaciones de `Cita` (`clinical/actions.ts`: `createEmergencyAssignment`, `manageCita` create/update/delete, `updateCitaStatus`, `manageCitaByMedico` create/update/cancel, `confirmPatientAppointment`; `patient/actions.ts`: `requestPatientAppointment`) llaman a `notifyAgendaChanged(medicoId)`, que emite `agendaChanged` **sin payload** (P5) a la sala `medico:<id>` y a `staff` (secretaría/admin). El cliente (`client/hooks/useAgendaLiveUpdates.ts`, montado en `App.tsx`) invalida `getAgenda`, `getAvailableSlots` y `getDoctorsAgenda`: sin polling, una petición por query activa solo cuando hay un cambio. No cubre inserciones directas en la BD. Si se escala a varias instancias del server, hace falta un adapter de Socket.IO (p. ej. Redis/Postgres). `tsc` limpio; Vitest 415/415 (suite completa en verde). |
| Acceso a la ficha al pedir cita (CITA-01) | 🟠 **PENDIENTE, pedido por el usuario** (2-dic) — `requestPatientAppointment` (`patient/actions.ts:115`, líneas 206-238) crea `MedicoPatientAccess` en cuanto el paciente pide la cita y elige médico, **antes** de que secretaría/admin la apruebe con `confirmPatientAppointment` (`clinical/actions.ts:3424`, que también concede el acceso). Efecto: cualquier paciente abre su ficha completa a cualquier médico activo sin revisión, y el acceso no se revoca si la cita se cancela o rechaza. Fix recomendado (a): conceder el acceso solo en `confirmPatientAppointment`. Alternativa (b): mantenerlo y revocar al cancelar si no quedan otras citas con ese médico. |
| Voz: dictado dependiente del navegador (VOZ-01) | 🟠 **PENDIENTE, a futuro** (2-dic) — todo el dictado usa la Web Speech API del navegador (`webkitSpeechRecognition` en `FloatingVoiceAssistant.tsx:255`, `ClinicalNotePage.tsx:180,355`, `ClinicalVoicePage.tsx:367`, `PatientQuickActions.tsx:35`). **Chrome/Edge**: funciona (envía el audio a Google/Microsoft). **Brave**: expone la API pero no tiene el servicio de Google, falla con `error="network"` y la UI muestra el genérico "No se pudo escuchar" (el `onerror` no distingue `network`). **Firefox**: no expone la API → "Tu navegador no soporta entrada de voz". **Safari** (macOS / iOS 14.5+): la soporta vía Apple, pero en macOS exige Dictado/Siri activado y es menos estable. Decisión del usuario (2-dic): no todos los médicos usarán Chrome, así que hará falta transcripción propia. Fix: (1) corto plazo, detectar `network`/`navigator.brave` y mostrar "usa Chrome o Edge"; (2) definitivo, grabar con `MediaRecorder` y transcribir en el servidor (p. ej. Whisper) con `ensureMedico` + auditoría y sin persistir el audio (P5); definir proveedor, coste y DPA. **Avance (2-dic)**: los 5 micrófonos se unificaron en `client/voice/speechInput.ts` (`startSpeechSession`, `speechErrorMessage`; tests en `tests/unit/speechInput.test.ts`); el mensaje "usa Chrome o Edge" (incl. Brave/`network`) ya está, y el cambio de proveedor se hará solo en ese archivo. Se eliminó el dictado demo inventado de `PatientQuickActions` (ahora avisa "usa Chrome o Edge"). **Tareas de IA separadas (2-dic)**: `aiService.ts` define `AITask` = `NOTES` (bitácora/nota, epicrisis, adendas; `AI_MODEL_NOTES` → `OPENROUTER_MODEL`, 25 s, 1 reintento, modelos de respaldo) y `VOICE` (interpretar órdenes; `AI_MODEL_VOICE`, 6 s, sin reintentos), con el mismo transporte OpenJarvis → OpenRouter. `VOICE` es opt-in: sin `AI_MODEL_VOICE` todo sigue con reglas. `createNoteFromVoice` usa `interpretVoiceCommand` y, si falla, `parseVoiceCommand`; `validateAIVoiceCommand` exige que paciente y dictado estén literalmente en la orden (la IA no redacta contenido clínico); auditoría con `interpretedBy`. Activarlo implica enviar la orden (con nombre del paciente) al proveedor: decidir junto con el DPA. Los tests de `aiService.test.ts` pasan cuando `OPENROUTER_API_KEY` está disponible (en local/CI sin clave siguen fallando). |

---

## 8. Próximos pasos

0. 🟠 **BLOQUEANTE (decisión pendiente del usuario)**: AUD-01 quedó **resuelto** el 5-dic (quick-login eliminado, `/patient/dashboard` con `authRequired`). Falta cerrar **AUD-02** (`directVerifyUserEmail` y la autoverificación del registro) y rotar credenciales de staging. Después, Fase 1: endurecer `user/operations.ts` y extender el CHECK de roles a `isPaciente`. Solo se aplicará la fase que el usuario confirme explícitamente.

1. ✓ **Frente visual cerrado (17–18 ago)**: rediseño Clinical Intelligence + auth Ambient Voice Interface, validado 4/4 contra prod y en `main`.
2. **Estrategia comercial**: plan de adquisición de clientes + agenda de 5 contactos reales documentados en `specs/001-doctoria-mvp/week5-commercial-plan.md`.
3. Preparar demo de la aplicación (landing + flujo clínico con cuentas seed).
4. Iterar el MVP con feedback de pilotos (Semana 7).
5. ~~Fix pendiente (CRITICAL): revalidar `updatedAt` en `requestAIStructuring`~~ ✅ **RESUELTO** (`daba56e`, CAS `expectedUpdatedAt`); queda re-verificar en el próximo QA manual.
6. ~~Decisiones UI abiertas (8-nov): alcance de badges y label~~ ✅ **RESUELTO**: badges extendidos a calendario/lista/portal con `CitaBadge` compartido + label unificado **"Completada"** (T061).
7. **Captura guiada fase 2** (T066 diseñó el MVP sin rehacer): §5 signos vitales del Formulario 002 → campo `signosVitales` de la FSM enrutado a `createVitalSignAction` (PA, FC, FR, temperatura, SatO₂, peso, talla; `normalizeNumberWords` ya listo); fallback IA por turno → operation nueva Wasp (codegen solo en WSL) en lugar del parser local.
8. **Dominio verificado de Resend** (30-nov): configurar `defaultFrom` en `emailSender.wasp.ts` para desbloquear verificación de cuentas y recordatorios de citas a pacientes reales.
9. **Documentos en producción** (30-nov): mover `ClinicalDocument.content` de `Bytes` en BD a object storage cifrado con URL firmada de corta duración antes de cargar datos reales (P5).
10. ~~Corregir tests preexistentes (5-dic)~~ ✅ **RESUELTO** (6-dic): se actualizaron las 3 expectativas de `PublicPatientPortal.test.tsx` al directorio actual (fallback destacado, contador `N disponibles`, `href="/privacidad"`); suite 415/415. Los 13 de `aiService.test.ts` dependen de `OPENROUTER_API_KEY` en el entorno de test.

> **Nota de despliegue (15-ago)**: la integración de IA migró de Gemini (bloqueado 403) a **OpenRouter**. El deploy de Render requiere la variable `OPENROUTER_API_KEY` configurada en el dashboard. Desde dic-2026 el modelo por defecto es `meta-llama/llama-3.3-70b-instruct:free` con fallbacks; para producción usar clave paga/BYOK y un modelo superior.

## 9. Lineamientos que NO deben perderse (Constitución)

- **P1 Spec-Driven**: código siempre trazable a `spec.md` (RF/RNF).
- **P4 Seguridad clínica**: IA asistiva, nunca confirmatoria; registro CONFIRMED inmutable (adendas).
- **P5 Protección de datos**: datos reales en producción con cifrado; sintéticos en dev/demo; sin PII en logs; secrets fuera de git.
- **P3 Reutilización**: sin frameworks nuevos; usar Wasp/Prisma/Radix existentes.
- **P7 Calidad**: toda tarea con tests verdes (Vitest 415/415 en 38 archivos; Playwright 4 specs) y QA documentado; **sin gate automático de CI/lint (ver §10)**.
- **P10 Gobierno**: decisiones documentadas en `plan.md`/`research.md` (PD-01..03); tareas en `tasks.md` por Doer.
- **Idioma**: UI y documentos del equipo en español; código/comentarios en inglés.
- **No commitear** sin que el usuario lo pida explícitamente; commits/push directos desde la copia Windows en `main` (ver §6).

---

## 10. Auditoría arquitectónica 27-nov-2026 (estado previo a cambios)

**Alcance**: revisión de los 155 archivos `.ts/.tsx` de `app/src`, `main.wasp.ts`, los 4 `*.wasp.ts` de features, `schema.prisma`, 14 migraciones, 30 archivos de tests, `render.yaml`, `vite.config.ts`, `tsconfig*.json`, `package.json` y documentación de gobernanza. HEAD: `2b2e034`. **No se aplicó ningún cambio de código.**

### Inventario verificado

| Item | Valor |
|:--|:--|
| Lenguaje | TypeScript 6.0.3 (`strict: true`); Node local v24.19.0 / Render `NODE_VERSION=22` |
| Frontend | React 19.2.1, react-router 8.0.1, Vite 8.1.0 (`wasp()` + `@tailwindcss/vite`), Tailwind 4.1.18, Radix UI, lucide-react |
| Backend | Wasp 0.25 + Express, Prisma 5.19.1, PostgreSQL 18 (free) |
| Validación | Zod 4.3.6 vía `ensureArgsSchemaOrThrowHttpError` |
| Superficie | 20 rutas · 24 queries · 36 actions (clinical 8/18/33, patient 2/5/2, user 1/1/1, auth 5/0/0, main 4) |
| BD | 10 modelos, 3 enums, 14 migraciones; índices compuestos presentes; `status` de nota/epicrisis como `String` |
| Tests | Vitest 30 archivos (~350 `it(`; registro 359/359), Playwright 4 specs + ~12 scripts auxiliares |
| Deploy | Render blueprint; `db-migrate-prod` estricto; seeds condicionados a `RUN_SYNTHETIC_SEED=true`; dominio `doctoria.linkear.net` |

> **Nota de stack**: el usuario define el stack como "TypeScript + React + Vite", pero el repositorio es **Wasp 0.25 orquestando React + Vite**. Cualquier propuesta debe respetar Wasp (Constitución P3) y no introducir dependencias nuevas.

### Calificación

Arquitectura 5/10 · Escalabilidad 5/10 · Mantenibilidad 4/10 · Legibilidad 5/10 · Performance 5/10 · Seguridad 2/10.

**Lo que está bien y se preserva**: composición por feature en `*.wasp.ts`, validación Zod consistente, cobertura de `createAuditEntry` en las 33 actions clínicas, índices Prisma, CAS `expectedUpdatedAt`, contrato desacoplado de `aiService.ts`.

### Plan de remediación propuesto (pendiente de confirmación)

| Fase | Cambio | Estado |
|:--|:--|:--|
| 0 | Rotar credenciales; retirar quick-login público; eliminar `directVerifyUserEmail` del spec y código | ⏸ PARCIAL — AUD-01 resuelto (5-dic); falta AUD-02 |
| 1 | `user/operations.ts`: `ensureAdmin` + `isActive` + exclusividad de roles + auditoría; extender CHECK SQL a `isPaciente`; migrar `status` a enum | ⏸ PENDIENTE |
| 2 | `shared/security/clinicalRole.ts` como fuente única; eliminar duplicación y casts de `guards.ts` y `useRole.ts` | ⏸ PENDIENTE |
| 3 | Casos de uso con ports inyectados (`clinical/application/`), empezando por `createClinicalNote` o `requestAIStructuring` | ⏸ PENDIENTE |
| 4 | Mover `guards`/`audit`/`appointmentAvailability` a `shared/`; partir `ClinicalAdminPage.tsx` en tabs por feature | ⏸ PENDIENTE |
| 5 | `AppErrorBoundary`, mapeador central de errores, `scripts` npm y CI (typecheck + vitest + playwright) | ⏸ PENDIENTE |
| 6 | Búsqueda con `unaccent` + índice funcional; code splitting **solo tras validar la API de Wasp** | ⏸ PENDIENTE |

### Preguntas abiertas al usuario

1. El quick-login ya se retiró (AUD-01, 5-dic). ¿Autoriza cerrar AUD-02 eliminando `directVerifyUserEmail` y la autoverificación del registro, sabiendo que la verificación pasará a depender del correo (Resend) o de una acción de admin?
2. Si se necesita verificación directa para el piloto: ¿eliminarla y usar solo el link de Wasp, o reconstruirla como token de un solo uso tras flag `DEV_ONLY`?
3. ¿Secuencia posterior: arreglo de roles (Fase 1) antes que la capa de casos de uso (Fase 3)?
