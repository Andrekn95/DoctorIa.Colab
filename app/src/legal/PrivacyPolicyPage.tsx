import {
  ShieldCheck,
  Database,
  Bot,
  Lock,
  Clock,
  UserCheck,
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

export function PrivacyPolicyPage() {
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
                Política de Protección de Datos Personales
              </h1>
              <p className="text-xs text-muted-foreground">
                DoctorIA — Versión 1.0 · Vigente desde noviembre 2026
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 space-y-5">
        {/* Intro */}
        <div className="rounded-xl border border-primary/20 bg-primary/5 px-5 py-4 text-sm text-foreground leading-relaxed">
          <strong>DoctorIA</strong> es una plataforma de asistencia clínica con
          inteligencia artificial. Esta política describe cómo tratamos los datos
          personales en cumplimiento de la{" "}
          <strong>
            Ley Orgánica de Protección de Datos Personales del Ecuador (LOPDP)
          </strong>{" "}
          y el{" "}
          <strong>
            Reglamento General de Protección de Datos (RGPD/GDPR UE 2016/679)
          </strong>
          .
        </div>

        {/* 1 */}
        <Section
          icon={<ShieldCheck className="size-5" />}
          title="1. Alcance y Marco Normativo"
        >
          <p>
            Esta política aplica a todos los usuarios de DoctorIA: médicos,
            secretarias, administradores e instancias de pacientes sintéticos en
            entornos de demostración.
          </p>
          <p>
            El responsable del tratamiento es la institución médica contratante.
            DoctorIA actúa como <strong>encargado del tratamiento</strong>{" "}
            (Art. 28 RGPD / Art. 26 LOPDP), procesando datos exclusivamente bajo
            instrucción documentada del responsable.
          </p>
          <p>Marco normativo aplicable:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>LOPDP Ecuador (R.O. 459, 26-may-2021) y su Reglamento.</li>
            <li>RGPD UE 2016/679 (referencia de buenas prácticas).</li>
            <li>Normativa sanitaria ecuatoriana (MSP) para datos de salud.</li>
            <li>ISO/IEC 27001 e ISO/IEC 27701 como marco de seguridad.</li>
          </ul>
        </Section>

        {/* 2 */}
        <Section
          icon={<Database className="size-5" />}
          title="2. Categorías de Datos Tratados"
        >
          <p>DoctorIA trata las siguientes categorías de datos:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong className="text-foreground">Datos de identidad:</strong>{" "}
              nombre completo, documento de identidad, fecha de nacimiento, sexo.
            </li>
            <li>
              <strong className="text-foreground">Datos de contacto:</strong>{" "}
              correo electrónico institucional, teléfono.
            </li>
            <li>
              <strong className="text-foreground">
                Datos de salud (categoría especial, Art. 9 RGPD):
              </strong>{" "}
              notas clínicas, epicrisis, diagnósticos, evoluciones, resúmenes
              asistidos por IA.
            </li>
            <li>
              <strong className="text-foreground">Datos técnicos:</strong>{" "}
              registros de acceso (audit log), dirección IP de sesión, agente de
              usuario. El audit log <em>nunca</em> contiene texto clínico.
            </li>
          </ul>
          <p>
            En entornos de desarrollo y demostración{" "}
            <strong className="text-foreground">solo se usan pacientes sintéticos</strong>{" "}
            (identificados con prefijo PAC-NNN). Ningún dato real de paciente se
            almacena en entornos no productivos.
          </p>
        </Section>

        {/* 3 */}
        <Section
          icon={<Bot className="size-5" />}
          title="3. Uso de Inteligencia Artificial Asistiva"
        >
          <p>
            La IA de DoctorIA tiene carácter{" "}
            <strong className="text-foreground">exclusivamente asistivo</strong>:
            organiza y estructura el texto clínico dictado o escrito por el
            médico. Nunca adopta decisiones diagnósticas ni terapéuticas de forma
            autónoma.
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong className="text-foreground">Human-in-the-loop siempre:</strong>{" "}
              toda sugerencia de la IA requiere revisión y confirmación expresa
              del profesional médico antes de quedar registrada.
            </li>
            <li>
              No se realizan perfiles automatizados con efectos jurídicos sobre
              los pacientes (Art. 22 RGPD).
            </li>
            <li>
              Los modelos de IA no se entrenan con datos clínicos reales de los
              pacientes de la institución contratante sin consentimiento explícito
              adicional.
            </li>
          </ul>
        </Section>

        {/* 4 */}
        <Section
          icon={<Lock className="size-5" />}
          title="4. Medidas Técnicas y Organizativas de Seguridad"
        >
          <p>DoctorIA implementa medidas de seguridad en múltiples capas:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong className="text-foreground">Cifrado en tránsito:</strong>{" "}
              TLS 1.2+ en todas las comunicaciones.
            </li>
            <li>
              <strong className="text-foreground">Cifrado en reposo:</strong>{" "}
              base de datos cifrada (producción).
            </li>
            <li>
              <strong className="text-foreground">Control de acceso:</strong>{" "}
              autenticación basada en sesión segura; roles excluyentes (médico /
              admin / secretaria / paciente); autorización por paciente verificada
              en servidor (<code>assertMedicoPatientAccess</code>).
            </li>
            <li>
              <strong className="text-foreground">Inmutabilidad de registros:</strong>{" "}
              las notas clínicas confirmadas son inmutables; las correcciones se
              realizan únicamente mediante adenda documentada.
            </li>
            <li>
              <strong className="text-foreground">Auditoría:</strong> log de
              acciones sin contenido clínico; trazabilidad completa de quién
              accedió, cuándo y qué operación realizó.
            </li>
          </ul>
          <p className="text-[11px] italic border-t border-outline-variant pt-2 mt-1">
            Nota: algunas medidas avanzadas de seguridad (MFA, WAF, SIEM) están
            en hoja de ruta y se implementarán progresivamente.
          </p>
        </Section>

        {/* 5 */}
        <Section
          icon={<Clock className="size-5" />}
          title="5. Conservación y Cookies Técnicas"
        >
          <p>
            <strong className="text-foreground">Datos clínicos:</strong>{" "}
            conservados conforme a la normativa sanitaria ecuatoriana (mínimo 10
            años desde la última atención).
          </p>
          <p>
            <strong className="text-foreground">Datos de auditoría:</strong>{" "}
            24 meses.
          </p>
          <p>
            <strong className="text-foreground">Cookies y almacenamiento local:</strong>{" "}
            DoctorIA usa exclusivamente cookies de sesión estrictamente
            necesarias y{" "}
            <code className="text-primary">localStorage</code> para preferencias
            de UI (ej. aceptación del aviso de privacidad). No se usan cookies de
            seguimiento ni publicidad.
          </p>
        </Section>

        {/* 6 */}
        <Section
          icon={<UserCheck className="size-5" />}
          title="6. Derechos ARSO+ y Contacto"
        >
          <p>
            En virtud de la LOPDP y el RGPD, usted tiene derecho a:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong className="text-foreground">Acceso:</strong> conocer qué
              datos suyos tratamos y con qué finalidad.
            </li>
            <li>
              <strong className="text-foreground">Rectificación:</strong>{" "}
              corregir datos inexactos o incompletos.
            </li>
            <li>
              <strong className="text-foreground">Supresión:</strong> solicitar
              la eliminación de sus datos cuando no sean necesarios para la
              finalidad médica.
            </li>
            <li>
              <strong className="text-foreground">Oposición:</strong> oponerse
              al tratamiento en determinadas circunstancias.
            </li>
            <li>
              <strong className="text-foreground">Portabilidad:</strong> recibir
              sus datos en formato estructurado y legible por máquina.
            </li>
            <li>
              <strong className="text-foreground">Limitación:</strong> solicitar
              la suspensión del tratamiento mientras se resuelve una reclamación.
            </li>
          </ul>
          <p className="pt-1">
            Para ejercer sus derechos, contacte a:{" "}
            <a
              href="mailto:privacidad@doctoria.ec"
              className="text-primary underline underline-offset-2"
            >
              privacidad@doctoria.ec
            </a>
          </p>
          <p>
            Tiene derecho a presentar reclamación ante la{" "}
            <strong className="text-foreground">
              Autoridad de Protección de Datos Personales del Ecuador
            </strong>
            .
          </p>
        </Section>

        {/* Footer de la página */}
        <div className="text-center text-xs text-muted-foreground pt-4 pb-6 border-t border-outline-variant">
          <p>
            Última actualización: noviembre 2026 ·{" "}
            <a
              href="/terminos"
              className="text-primary hover:underline"
            >
              Términos y Condiciones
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
