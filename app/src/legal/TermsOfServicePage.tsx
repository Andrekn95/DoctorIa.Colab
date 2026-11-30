import {
  FileText,
  AlertTriangle,
  Bot,
  UserCheck,
  Lock,
  Scale,
  ArrowLeft,
} from "lucide-react";

interface SectionProps {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}

function Section({ icon, title, children }: SectionProps) {
  return (
    <section className="rounded-xl border border-outline-variant bg-surface p-6 space-y-3">
      <div className="flex items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          {icon}
        </div>
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
      </div>
      <div className="text-sm text-muted-foreground leading-relaxed space-y-2 pl-12">
        {children}
      </div>
    </section>
  );
}

export function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-background">
      {/* Encabezado */}
      <header className="border-b border-outline-variant bg-surface/70 backdrop-blur-sm">
        <div className="mx-auto max-w-4xl px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <a
              href="/"
              aria-label="Volver al inicio"
              className="inline-flex items-center justify-center rounded-lg p-2 text-muted-foreground transition-colors hover:bg-surface-high hover:text-foreground"
            >
              <ArrowLeft className="size-4" />
            </a>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-foreground">
                Términos y Condiciones de Servicio
              </h1>
              <p className="text-xs text-muted-foreground">
                DoctorIA — Versión 1.0 · Vigente desde noviembre 2026
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 space-y-5">
        {/* Aviso crítico */}
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-5 py-4">
          <AlertTriangle className="size-5 shrink-0 text-amber-500 mt-0.5" />
          <p className="text-sm text-foreground leading-relaxed">
            <strong>DoctorIA NO es un sistema de emergencias médicas.</strong> En
            caso de emergencia llame a los servicios de urgencias locales (ECU-911
            en Ecuador). Esta plataforma no sustituye el criterio médico ni
            reemplaza la consulta presencial.
          </p>
        </div>

        {/* Intro */}
        <div className="rounded-xl border border-outline-variant bg-surface px-5 py-4 text-sm text-muted-foreground leading-relaxed">
          Estos Términos y Condiciones regulan el acceso y uso de{" "}
          <strong className="text-foreground">DoctorIA</strong>, plataforma de
          asistencia clínica con inteligencia artificial. Al acceder o usar la
          plataforma, el usuario acepta estos términos en su totalidad. Si no
          está de acuerdo, debe abstenerse de usar el servicio.
        </div>

        {/* 1 */}
        <Section icon={<FileText className="size-5" />} title="1. Objeto del Servicio">
          <p>
            DoctorIA proporciona una capa de asistencia con IA sobre historiales
            clínicos digitales. El servicio tiene carácter{" "}
            <strong className="text-foreground">informativo y asistivo</strong>:
            organiza y estructura información clínica para facilitar la labor del
            profesional médico. No constituye un sistema de historia clínica
            electrónica (EHR) autónomo ni un sistema de soporte a decisiones
            clínicas (CDSS) diagnóstico.
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              Acceso a notas clínicas estructuradas y epicrisis.
            </li>
            <li>Sugerencias asistidas por IA sujetas siempre a validación médica.</li>
            <li>Gestión de agenda y citas para profesionales autorizados.</li>
            <li>Auditoría de acceso y trazabilidad de operaciones.</li>
          </ul>
        </Section>

        {/* 2 */}
        <Section
          icon={<AlertTriangle className="size-5" />}
          title="2. Limitaciones Críticas del Servicio"
        >
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong className="text-foreground">No es un sistema de emergencias:</strong>{" "}
              DoctorIA no provee servicios de urgencias ni atención inmediata.
            </li>
            <li>
              <strong className="text-foreground">
                No sustituye el criterio médico:
              </strong>{" "}
              toda información generada por la IA debe ser revisada y validada por
              un profesional de la salud legalmente habilitado. La IA es
              exclusivamente asistiva.
            </li>
            <li>
              <strong className="text-foreground">Requiere validación médica:</strong>{" "}
              ninguna nota o epicrisis queda confirmada sin acción expresa del
              médico. Los documentos en estado DRAFT no tienen validez clínica.
            </li>
            <li>
              <strong className="text-foreground">No reemplaza la consulta:</strong>{" "}
              el uso de DoctorIA no exime al profesional ni al paciente de acudir
              a una consulta médica presencial cuando sea necesario.
            </li>
          </ul>
        </Section>

        {/* 3 */}
        <Section
          icon={<Bot className="size-5" />}
          title="3. Uso de Inteligencia Artificial"
        >
          <p>
            La inteligencia artificial integrada en DoctorIA opera bajo los
            siguientes principios no negociables:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong className="text-foreground">Human-in-the-loop:</strong> la
              IA estructura el texto; el médico revisa y confirma. Nada se
              consolida sin acción expresa del profesional.
            </li>
            <li>
              La IA no adopta decisiones diagnósticas ni terapéuticas de forma
              autónoma. Toda sugerencia es una propuesta sujeta a validación.
            </li>
            <li>
              Los resultados de la IA pueden contener errores. El profesional es
              responsable del contenido que confirme en el sistema.
            </li>
            <li>
              DoctorIA no garantiza la precisión clínica de las sugerencias
              automatizadas ni asume responsabilidad por decisiones tomadas
              exclusivamente con base en ellas.
            </li>
          </ul>
        </Section>

        {/* 4 */}
        <Section
          icon={<UserCheck className="size-5" />}
          title="4. Obligaciones del Usuario"
        >
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              Usar la plataforma exclusivamente para los fines clínicos
              autorizados por la institución contratante.
            </li>
            <li>
              Mantener la confidencialidad de las credenciales de acceso y
              notificar inmediatamente cualquier uso no autorizado.
            </li>
            <li>
              No compartir acceso a pacientes sin la autorización correspondiente
              (<code>MedicoPatientAccess</code>).
            </li>
            <li>
              No intentar acceder a datos de pacientes sin vinculación activa en
              la plataforma.
            </li>
            <li>
              Los usuarios médicos son responsables del contenido clínico que
              confirmen en el sistema.
            </li>
            <li>
              Queda expresamente prohibido el uso de la plataforma con datos
              reales de pacientes en entornos de desarrollo o demostración.
            </li>
          </ul>
        </Section>

        {/* 5 */}
        <Section
          icon={<Lock className="size-5" />}
          title="5. Propiedad Intelectual y Confidencialidad"
        >
          <p>
            Todos los derechos de propiedad intelectual sobre DoctorIA
            (software, diseño, algoritmos, documentación) son propiedad exclusiva
            de sus desarrolladores. Se concede al usuario una licencia limitada,
            no exclusiva e intransferible para usar la plataforma según estos
            términos.
          </p>
          <p>
            Los datos clínicos introducidos en la plataforma son propiedad de la
            institución médica y/o del paciente según la normativa aplicable.
            DoctorIA los trata únicamente como encargado del tratamiento.
          </p>
        </Section>

        {/* 6 */}
        <Section
          icon={<Scale className="size-5" />}
          title="6. Responsabilidad, Jurisdicción y Modificaciones"
        >
          <p>
            DoctorIA se proporciona "tal cual" para uso asistivo. La plataforma
            no garantiza disponibilidad ininterrumpida ni ausencia de errores.
          </p>
          <p>
            En ningún caso DoctorIA será responsable de daños derivados del uso
            de sugerencias de la IA sin validación médica, del acceso no
            autorizado causado por negligencia del usuario en la custodia de sus
            credenciales, o de decisiones clínicas adoptadas sin el debido
            juicio profesional.
          </p>
          <p>
            Estos términos se rigen por la legislación de la{" "}
            <strong className="text-foreground">República del Ecuador</strong>.
            Cualquier controversia será sometida a los tribunales competentes de
            Quito, Ecuador.
          </p>
          <p>
            DoctorIA se reserva el derecho de modificar estos términos. Los
            cambios serán notificados mediante aviso en la plataforma con al
            menos 15 días de anticipación.
          </p>
        </Section>

        {/* Footer */}
        <div className="text-center text-xs text-muted-foreground pt-4 pb-6 border-t border-outline-variant">
          <p>
            Última actualización: noviembre 2026 ·{" "}
            <a href="/privacidad" className="text-primary hover:underline">
              Política de Privacidad
            </a>{" "}
            ·{" "}
            <a href="/" className="text-primary hover:underline">
              Inicio
            </a>
          </p>
        </div>
      </main>
    </div>
  );
}
