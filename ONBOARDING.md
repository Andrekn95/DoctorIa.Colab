# Bienvenida a DoctorIA — Guía de onboarding

Esta guía es para ponerte al día rápido. Para el detalle, cada sección enlaza a los documentos del repo.

---

## 1. Qué es DoctorIA

Una aplicación web en español que **asiste al médico al escribir la historia clínica**. El médico dicta o escribe texto libre y la IA lo organiza en las secciones formales (Formulario 002 del MSP, notas clínicas, epicrisis). Además incluye agenda de citas, un portal del paciente y un asistente de voz.

Lo más importante que debes saber:

> **La IA solo asiste, nunca decide.** Organiza texto y el médico revisa y confirma. DoctorIA no es un EHR ni un sistema que diagnostique o prescriba.

### Las reglas que no se negocian

Estas reglas aparecen en todo el código. Si un cambio rompe una de ellas, está mal aunque funcione:

1. **Human-in-the-loop.** Nada se guarda como definitivo sin la confirmación expresa de una persona (médico, secretaría o admin).
2. **El texto original no se toca.** `ClinicalNote.originalText` nunca se modifica; las secciones estructuradas se derivan de él.
3. **Las notas confirmadas son inmutables.** Los estados avanzan así: `DRAFT_MANUAL → DRAFT_AI_ASSISTED → REVIEWED → CONFIRMED`. Una nota confirmada solo se corrige con una **adenda** (`parentNoteId` + `addendumReason`).
4. **Los roles son excluyentes.** Un usuario no puede ser admin y médico a la vez (los guards lo bloquean).
5. **Acceso por paciente.** Toda operación sobre un paciente verifica en el servidor que el médico tenga acceso (`MedicoPatientAccess` → `assertMedicoPatientAccess`). Si no lo tiene, responde un 404 genérico, para no revelar si el expediente existe.
6. **Sin datos clínicos en logs.** `AuditLog` registra acciones y estados, nunca texto clínico. En desarrollo solo se usan pacientes sintéticos (`PAC-NNN`).
7. **Sin pagos ni integraciones externas** en el MVP.

---

## 2. Stack

| Capa | Tecnología |
|---|---|
| Lenguaje | **TypeScript** (strict) en todo el proyecto |
| Framework | **Wasp 0.25** (template Open SaaS): una sola app full-stack |
| Frontend | React 19, Vite, Tailwind CSS 4, Radix UI, lucide-react |
| Backend | Node.js + Express (generado por Wasp) |
| Base de datos | PostgreSQL + Prisma 5 |
| Validación | Zod (`ensureArgsSchemaOrThrowHttpError`) |
| IA | OpenRouter (modelo configurable; `gpt-oss-20b:free` en demo) |
| Email | Resend |
| Jobs | PgBoss (vía Wasp), p. ej. recordatorios de citas |
| Tests | Vitest (unitarios/integración) + Playwright (E2E) |
| Deploy | Render (`render.yaml`), despliega la rama `main` |

> **Wasp no es Next.js ni un backend Express escrito a mano.** Antes de usar una API de Wasp, revisa la doc: https://wasp.sh/llms.txt. No inventes APIs.

---

## 3. Arquitectura

Es un **monolito modular organizado por funcionalidad**. El frontend no llama a endpoints REST, sino a **operations** de Wasp (queries y actions) que se ejecutan en el servidor.

```
React (páginas)  ──useQuery / useAction──►  Operations (queries.ts / actions.ts)
                                                 │  valida args (zod) + rol + acceso al paciente
                                                 ▼
                                           services/  (lógica de negocio, guards, auditoría, IA)
                                                 │
                                                 ▼
                                           Prisma ──► PostgreSQL
```

- **Páginas** (`pages/`): muestran datos y llaman a operations.
- **Operations**: validan, autorizan y delegan.
- **Services**: aquí van las reglas de negocio. Si vas a añadir lógica, va aquí, no en la página.
- **Estado en el frontend**: los datos del servidor se manejan con `useQuery`/`useAction` (React Query por debajo, se invalida solo) y el estado local con `useState`. No hay store global (ni Redux ni Zustand) y no se usan signals.

### Estructura de carpetas

```
DoctorIA/
├── AGENTS.md            # reglas del proyecto (léelo)
├── CONTEXT.md           # estado actual, decisiones y deudas (léelo)
├── README.md
├── render.yaml          # deploy en Render
├── docker-compose.yml   # arranque local con Docker
├── e2e-tests/           # Playwright
├── specs/001-doctoria-mvp/   # especificación (fuente de verdad)
└── app/
    ├── main.wasp.ts     # composición de la app (une los *.wasp.ts)
    ├── schema.prisma    # modelos de datos
    ├── migrations/      # migraciones Prisma
    ├── tests/           # Vitest
    └── src/
        ├── auth/        # login/registro email+contraseña        (auth.wasp.ts)
        ├── clinical/    # MÓDULO CORE: notas, epicrisis, agenda,  (clinical.wasp.ts)
        │   │              auditoría, admin, voz, documentos
        │   ├── queries.ts · actions.ts · documents.ts
        │   ├── pages/ · components/
        │   └── services/   # guards, patientAccess, audit, noteValidation,
        │                   # aiService, aiQueue, voiceAssistant, citaLifecycle…
        ├── patient/     # portal del paciente, dependientes      (patient.wasp.ts)
        ├── user/        # gestión de usuarios (admin)            (user.wasp.ts)
        ├── landing-page/
        ├── legal/
        ├── client/      # layout, componentes UI, hooks, voz     (head.wasp.ts)
        ├── server/      # env, seeds, email, jobs, middleware, logger
        └── shared/      # código común cliente/servidor
```

**Patrón para una feature nueva:** declara la ruta o la operation en el `*.wasp.ts` del módulo (se importan con `with { type: "ref" }`), implementa la operation en `queries.ts`/`actions.ts`, pon la lógica en `services/` y valida los argumentos con zod.

### Roles

| Rol | Flag | Qué hace |
|---|---|---|
| Admin | `isAdmin` | Gestión de usuarios, roles, pacientes, aprobaciones |
| Médico | `isMedico` | Notas, IA, confirmación, agenda propia |
| Secretaría | `isSecretaria` | Agenda y citas |
| Paciente | `isPaciente` | Portal: citas, historial, dependientes |
| Sin rol | — | Recién registrado; espera activación |

---

## 4. Levantar el proyecto en local

### Opción A: Docker (la más simple)

Solo necesitas Docker Desktop; no hace falta instalar Wasp, Node ni Postgres.

```bash
# desde la raíz del repo
docker compose up --build   # primera vez (o tras cambiar código)
docker compose up           # siguientes veces
docker compose down -v      # parar y borrar la BD

# equivalente desde app/
npm run docker
```

- Un solo comando levanta todo (BD + servidor + cliente). No hace falta `npm run dev` ni entrar a `app/`.
- Cliente: http://localhost:3000 · Servidor: http://localhost:3001
- Al arrancar aplica las migraciones y carga el seed sintético.
- Variables opcionales (API keys de IA y email): copia `.env.docker.example` a `.env` en la raíz (`copy` en CMD, `Copy-Item` en PowerShell, `cp` en Bash). Sin ellas arranca igual, pero sin IA ni emails.

### Opción B: Wasp nativo

Wasp **no funciona en Windows nativo**: usa WSL o Linux/macOS. Necesitas Node ≥ 24 y Wasp 0.25.

**Antes de empezar (Windows + WSL):**

- Clona el repo **dentro de WSL** (`~/...`), no en `/mnt/c/...`: desde el disco de Windows todo va muy lento.
- Abre el proyecto con `code .` desde la terminal de WSL (extensión *WSL* de VS Code). Ejecuta todos los comandos en esa terminal, no en CMD/PowerShell.
- Docker Desktop → *Settings → Resources → WSL Integration* → activa tu distro → *Apply & Restart*. Comprueba con `docker ps` dentro de WSL (`wasp db start` usa Docker).

**Todos los comandos `wasp` se ejecutan dentro de `app/`** (en la raíz da *"Couldn't find wasp project root"*).

```bash
cd app
cp .env.server.example .env.server   # funciona tal cual en local; añade OPENROUTER_API_KEY para usar la IA
cp .env.client.example .env.client
wasp install         # dependencias internas de Wasp + npm install (no basta con npm install)
wasp db start        # Postgres de desarrollo; deja esta terminal abierta
```

En otra terminal:

```bash
cd app
wasp db migrate-dev
wasp db seed
wasp start           # cliente en http://localhost:3000, servidor en :3001
```

**Errores frecuentes:**

| Error | Solución |
|---|---|
| `Missing or stale dependencies` | `wasp install` |
| `You are using custom database already` | Comenta la línea `DATABASE_URL=` en `.env.server`, aunque esté vacía |
| `Couldn't find wasp project root` | Ejecuta el comando dentro de `app/` |
| `RESEND_API_KEY is required` (en el seed o al arrancar) | Añade `RESEND_API_KEY=re_local_placeholder` a `.env.server` |
| `docker` no encontrado en WSL | Activa la integración WSL en Docker Desktop |

Desde una terminal de Windows (CMD/PowerShell) en `app/`, con Wasp instalado en WSL: `npm run dev:win`.

### Cuentas de prueba

Las crea el seed (`app/src/server/scripts/dbSeeds.ts`) y aparecen listadas en el README: `admin@`, `medico1@`, `medico2@`, `secretaria@` y `paciente1@doctoria.com`. Pide la contraseña al equipo.

### Verificación

```bash
cd app
npx tsc --noEmit     # tipos
npx vitest run       # tests
```

> `package.json` **no tiene scripts** npm y **no hay CI ni linter**, así que la verificación es manual antes de cada push. Hoy hay unos 16 tests que ya fallaban antes: 13 de `aiService.test.ts`, que necesitan `OPENROUTER_API_KEY`, y 3 de `PublicPatientPortal.test.tsx`. No son culpa de tu cambio.

---

## 5. Flujo de trabajo

- **Repo:** GitHub. **Render despliega `main` automáticamente** (~2 min), así que cualquier push a `main` llega a staging. Acuerda con el equipo si trabajas en una rama propia y abres PR.
- **Staging:** cliente en https://doctoria.linkear.net · API en https://doctoria-server.onrender.com. Es el plan gratuito: el servidor se duerme tras unos 15 minutos sin uso y la primera petición tarda entre 30 y 50 segundos.
- **Migraciones:** en producción solo se usa `prisma migrate deploy`. **Nunca `db push`**.
- **Idioma:** la UI y los documentos van en español; el código y los nombres técnicos, en inglés.
- **Comentarios:** solo si aportan algo. Sigue el estilo del archivo que estés tocando.
- **Secretos:** nunca subas `.env*` reales; solo las plantillas `.example`.
- **Spec-driven:** todo cambio debe poder rastrearse a un requisito (RF/RNF) de `specs/001-doctoria-mvp/spec.md`.

---

## 6. Estado actual y deudas conocidas

El detalle está en `CONTEXT.md` §7, §8 y §10. Lo que más te conviene saber:

| Prioridad | Tema |
|---|---|
| 🔴 Crítico | **AUD-01:** `/patient/dashboard` (ruta pública) tiene botones de quick-login con la contraseña demo embebida. Pendiente retirarlos y rotar las credenciales. |
| 🔴 Crítico | **AUD-02:** `directVerifyUserEmail` permite verificar correos ajenos. Diferido mientras dure la fase de pruebas. |
| 🟠 Alto | `actions.ts` (~3.400 líneas) y `queries.ts` (~1.400) son muy grandes; hay páginas gigantes (`ClinicalAdminPage.tsx` ~3.000 líneas); la lógica de roles está duplicada entre `guards.ts` y `useRole.ts`. |
| 🟠 Alto | El CHECK de exclusividad de roles en la BD no incluye `isPaciente`. |
| 🟡 Medio | La búsqueda de pacientes carga 5.000 registros y filtra en JS; falta migrar a `unaccent` con índice. |
| Pendiente | Dominio verificado en Resend (hoy los emails solo llegan a la cuenta registrada). |
| Pendiente | Los documentos clínicos se guardan como `Bytes` en la BD; deben ir a object storage cifrado antes de manejar datos reales. |
| Plan | Migrar la BD a Supabase (solo como Postgres administrado). La lógica sigue en el servidor de Wasp. |

---

## 7. Qué leer, en orden

1. `AGENTS.md`: reglas de comportamiento (10 min).
2. `CONTEXT.md`: estado actual, decisiones y deudas (30 min).
3. `specs/001-doctoria-mvp/spec.md`: requisitos funcionales y no funcionales, y las historias de usuario.
4. `specs/001-doctoria-mvp/data-model.md`: modelos y máquina de estados de la nota.
5. `specs/001-doctoria-mvp/contracts/clinical-operations.md`: contrato de las operaciones clínicas.
6. `.specify/memory/constitution.md`: los 10 principios del proyecto.
7. En el código, empieza por `app/main.wasp.ts`, sigue con `app/src/clinical/clinical.wasp.ts` y después con `app/src/clinical/services/guards.ts`.

### Primer ejercicio sugerido

Levanta el proyecto con Docker, entra como `medico1`, crea una nota clínica, pide la estructuración con IA, edítala y confírmala. Después intenta editarla: verás que solo admite una adenda. Luego entra como `admin` y revisa la auditoría. Con ese recorrido tocas casi todas las reglas del proyecto.
