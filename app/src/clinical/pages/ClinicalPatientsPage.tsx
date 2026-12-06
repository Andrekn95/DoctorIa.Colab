import { useState, useEffect } from "react";
import { useSearchParams } from "react-router";
import { Link as WaspRouterLink, routes } from "wasp/client/router";
import { useQuery, useAction } from "wasp/client/operations";
import { getPatients, manageSyntheticPatients } from "wasp/client/operations";
import { useAuth } from "wasp/client/auth";
import {
  Activity,
  ChevronRight,
  Plus,
  Search,
  SearchX,
  ShieldCheck,
  Siren,
  Users,
} from "lucide-react";
import { Input } from "../../client/components/ui/input";
import { Button } from "../../client/components/ui/button";
import { Card, CardContent } from "../../client/components/ui/card";
import { Badge } from "../../client/components/ui/badge";
import {
  patientAge,
  sexLabel,
} from "../services/clinicalFormat";
import { PatientFormModal } from "../components/PatientFormModal";
import { EmergencyAppointmentModal } from "../components/EmergencyAppointmentModal";
import { RoleGuard } from "../../client/components/RoleGuard";

export function ClinicalPatientsPage() {
  return (
    <RoleGuard allowedRoles={["medico", "secretaria", "admin"]}>
      <ClinicalPatientsPageContent />
    </RoleGuard>
  );
}

function ClinicalPatientsPageContent() {
  const { data: user } = useAuth();
  const [searchParams] = useSearchParams();
  const qParam = searchParams.get("q") ?? "";
  const [search, setSearch] = useState(qParam);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [showEmergency, setShowEmergency] = useState(false);

  // Filtro desde la URL (?q=) — lo usa el asistente de voz flotante.
  useEffect(() => {
    setSearch((prev) => (prev === qParam ? prev : qParam));
  }, [qParam]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const { data, isLoading, error, refetch } = useQuery(
    getPatients,
    {
      search: debouncedSearch || undefined,
      page,
      pageSize: 20,
    },
    { enabled: Boolean(user), staleTime: 30_000, refetchOnWindowFocus: false },
  );

  const canCreatePatient = Boolean(user?.isSecretaria || user?.isAdmin);

  if (!(user?.isMedico || user?.isSecretaria || user?.isAdmin)) {
    return (
      <div className="mx-auto max-w-2xl">
        <Card className="border-outline-variant">
          <CardContent className="flex items-start gap-3 p-6 text-sm">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-destructive" />
      <span>
        No tienes acceso a este módulo clínico.
      </span>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-2">
      <div className="flex flex-col gap-4 rounded-2xl border border-white/70 bg-white/70 p-4 shadow-[0_10px_30px_-20px_rgba(142,24,62,0.45)] backdrop-blur-sm dark:border-white/10 dark:bg-slate-950/40">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mono-label mb-1 text-[11px] font-semibold uppercase tracking-widest text-[#8e183e] dark:text-[#e6a7bd]">
              Panel clínico
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Pacientes
            </h1>
            <p className="text-sm text-[#58595b] dark:text-slate-300">
              Historia clínica asistida por DoctorIA · datos 100% sintéticos
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {canCreatePatient && (
              <Button
                variant="outline"
                onClick={() => setShowCreate(true)}
                className="gap-1.5 border-[#8e183e] bg-[#8e183e] text-white shadow-sm hover:border-[#731231] hover:bg-[#731231] focus-visible:ring-2 focus-visible:ring-[#8e183e]/30 dark:border-[#8e183e] dark:bg-[#8e183e] dark:text-white dark:hover:bg-[#731231]"
              >
                <Plus className="size-4" />
                Nuevo paciente
              </Button>
            )}
            {user?.isSecretaria && (
              <Button
                variant="destructive"
                onClick={() => setShowEmergency(true)}
                className="gap-1.5 border-destructive/40 bg-destructive/15 text-destructive shadow-[0_0_15px_rgba(239,68,68,0.2)] hover:border-destructive/60 hover:bg-destructive/25 focus-visible:ring-2 focus-visible:ring-destructive/25"
              >
                <Siren className="size-4 animate-pulse" />
                🚨 Cita Emergente
              </Button>
            )}
          </div>
        </div>

        <div className="relative w-full sm:max-w-xl">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#58595b] dark:text-slate-400" />
          <Input
            className="clinical-glass-input pl-9 text-slate-900 placeholder:text-[#58595b] focus:border-[#8e183e] focus:ring-2 focus:ring-[#8e183e]/20 focus-visible:ring-[#8e183e]/20 dark:text-white dark:placeholder:text-slate-400 dark:focus:border-[#8e183e] dark:focus:ring-[#8e183e]/20"
            placeholder="Buscar por nombre, apellido o identificador sintético (PAC-…)"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="clinical-glass-card">
          <CardContent className="flex items-center gap-4 p-5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#8e183e]/20 bg-[#8e183e]/10 text-[#8e183e] dark:border-[#8e183e]/40 dark:bg-[#8e183e]/20 dark:text-[#e6a7bd]">
              <Users className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="mono-label text-[11px] font-medium uppercase tracking-wider text-[#58595b] dark:text-slate-300">
                Pacientes en vista
              </p>
              <p className="text-3xl font-bold text-slate-900 dark:text-white">
                {data ? data.patients.length : "—"}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="clinical-glass-card">
          <CardContent className="flex items-center gap-4 p-5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#8e183e]/20 bg-[#8e183e]/10 text-[#8e183e] dark:border-[#8e183e]/40 dark:bg-[#8e183e]/20 dark:text-[#e6a7bd]">
              <Activity className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="mono-label text-[11px] font-medium uppercase tracking-wider text-[#58595b] dark:text-slate-300">
                Paginación
              </p>
              <p className="text-3xl font-bold text-slate-900 dark:text-white">
                {data ? `${page} / ${data.totalPages}` : "—"}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {search ? `Búsqueda activa · ${data?.patients.length ?? 0} coincidencia(s)` : "Lista asignada por autorización"}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="clinical-glass-card">
          <CardContent className="flex items-center gap-4 p-5">
            <div className="relative size-12 shrink-0 overflow-hidden rounded-xl border border-[#8e183e]/30 shadow-[0_0_15px_rgba(142,24,62,0.22)] dark:border-[#8e183e]/50">
              <img
                src="/doctoria_robot_assistant.jpg"
                alt="DoctorIA"
                className="h-full w-full object-cover"
              />
              <span className="absolute bottom-0.5 right-0.5 flex size-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="mono-label text-[11px] font-medium uppercase tracking-wider text-[#58595b] dark:text-slate-300">
                Asistencia IA
              </p>
              <div className="mt-0.5 flex items-center gap-2">
                <Badge variant="success" className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">Operativa</Badge>
                <span className="text-[11px] text-slate-600 dark:text-slate-300">DoctorIA v1.0</span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Estructuración clínica disponible
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {error && (
        <Card className="border-destructive/50">
          <CardContent className="p-4 text-sm text-destructive">
            {error.message}
          </CardContent>
        </Card>
      )}

      <Card className="overflow-hidden clinical-glass-card">
        <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 bg-slate-50/60 dark:bg-slate-950/40 px-5 py-3 backdrop-blur-sm">
          <p className="mono-label text-[11px] font-semibold uppercase tracking-wider text-[#58595b] dark:text-slate-300">
            Lista de pacientes asignados
          </p>
          <Badge variant="outline" className="mono-label border-slate-300 dark:border-white/20 bg-white/80 dark:bg-white/5 text-slate-700 dark:text-slate-200">
            {data
              ? search
                ? `${data.patients.length} resultado(s)`
                : `${data.patients.length} asignados`
              : "—"}
          </Badge>
        </div>

        <div className="divide-y divide-slate-200/60 dark:divide-white/10">
          {isLoading && (
            <div className="space-y-4 px-5 py-5" aria-live="polite">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="flex items-center gap-4">
                  <div className="size-10 shrink-0 animate-pulse rounded-xl bg-slate-200/80 dark:bg-white/10" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="h-4 w-1/3 animate-pulse rounded bg-slate-200/80 dark:bg-white/10" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-slate-200/60 dark:bg-white/5" />
                  </div>
                  <div className="h-8 w-24 animate-pulse rounded-md bg-slate-200/80 dark:bg-white/10" />
                </div>
              ))}
            </div>
          )}
          {data && data.patients.length === 0 && (
            <div className="flex flex-col items-center justify-center px-5 py-12 text-center">
              <div className="mb-3 flex size-16 items-center justify-center rounded-2xl border border-[#8e183e]/20 bg-[#8e183e]/10 text-[#8e183e] dark:border-[#8e183e]/40 dark:bg-[#8e183e]/15 dark:text-[#e6a7bd]">
                <SearchX className="size-7" />
              </div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                {search
                  ? "Sin resultados para la búsqueda"
                  : "No hay pacientes asignados a su cuenta"}
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                {search
                  ? "Verifica el término ingresado o intenta con el código sintético (PAC-XXX)."
                  : "Un administrador o secretaria debe otorgarte autorización médica para visualizar historias clínicas."}
              </p>
            </div>
          )}
          {data &&
            data.patients.length > 0 &&
            data.patients.map((patient) => (
              <div
                key={patient.id}
                className="group flex items-center gap-4 px-5 py-4 transition-all duration-200 hover:bg-[#8e183e]/[0.04] hover:shadow-[inset_3px_0_0_rgba(142,24,62,0.65)] dark:hover:bg-[#8e183e]/15"
              >
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#8e183e]/25 bg-[#8e183e]/10 text-sm font-bold text-[#8e183e] dark:border-[#8e183e]/40 dark:bg-[#8e183e]/20 dark:text-[#e6a7bd]">
                  {patient.firstName[0]}
                  {patient.lastName[0]}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-base font-semibold text-slate-900 transition-colors group-hover:text-[#8e183e] dark:text-white dark:group-hover:text-[#f0b8ca]">
                      {patient.firstName} {patient.lastName}
                    </span>
                    <Badge variant="outline" className="mono-label border-[#8e183e]/20 bg-[#8e183e]/5 text-[#8e183e] dark:border-[#8e183e]/40 dark:bg-[#8e183e]/10 dark:text-[#e6a7bd]">
                      {patient.syntheticId}
                    </Badge>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#58595b] dark:text-slate-300">
                    <span>{sexLabel(patient.sex)}</span>
                    <span>·</span>
                    <span>{patientAge(patient.birthDate)} años</span>
                    <span>·</span>
                    <span>
                      nac.
                      {new Date(patient.birthDate).toLocaleDateString()}
                    </span>
                    {patient.allergies && patient.allergies.trim() !== "" && (
                      <>
                        <span>·</span>
                        <span className="text-amber-600 dark:text-amber-400 font-semibold">
                          Alergias: {patient.allergies}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <WaspRouterLink
                  to={routes.ClinicalPatientDetailRoute.to}
                  params={{ patientId: patient.id }}
                  className="shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8e183e]/30"
                  title={`Ver historia clínica de ${patient.firstName} ${patient.lastName}`}
                  aria-label={`Ver historia clínica de ${patient.firstName} ${patient.lastName}`}
                >
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 border-[#8e183e]/30 bg-white/80 text-[#8e183e] shadow-sm transition-all hover:border-[#8e183e] hover:bg-[#8e183e] hover:text-white dark:border-[#8e183e]/40 dark:bg-white/5 dark:text-[#e6a7bd] dark:hover:bg-[#8e183e] dark:hover:text-white"
                  >
                    Ver historia
                    <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </Button>
                </WaspRouterLink>
              </div>
            ))}
        </div>

        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 border-t border-slate-200/70 dark:border-white/10 bg-slate-50/60 dark:bg-slate-950/40 px-5 py-3 backdrop-blur-sm">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="border-slate-300 bg-white/80 text-slate-800 hover:border-[#8e183e]/40 hover:bg-[#8e183e]/5 focus-visible:ring-2 focus-visible:ring-[#8e183e]/25 dark:border-white/20 dark:bg-white/5 dark:text-white dark:hover:bg-[#8e183e]/20"
            >
              Anterior
            </Button>
            <span className="mono-label text-xs text-[#58595b] dark:text-slate-300">
              {page} / {data.totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="border-slate-300 bg-white/80 text-slate-800 hover:border-[#8e183e]/40 hover:bg-[#8e183e]/5 focus-visible:ring-2 focus-visible:ring-[#8e183e]/25 dark:border-white/20 dark:bg-white/5 dark:text-white dark:hover:bg-[#8e183e]/20"
            >
              Siguiente
            </Button>
          </div>
        )}
      </Card>

      {canCreatePatient && showCreate && (
        <PatientFormModal
          open={showCreate}
          onOpenChange={setShowCreate}
          onDone={() => refetch()}
        />
      )}

      {user?.isSecretaria && showEmergency && (
        <EmergencyAppointmentModal
          open={showEmergency}
          onOpenChange={setShowEmergency}
          onDone={() => refetch()}
        />
      )}
    </div>
  );
}