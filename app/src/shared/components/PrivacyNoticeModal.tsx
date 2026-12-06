import { useEffect, useRef, useState } from "react";
import { ShieldCheck, ExternalLink } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../../client/components/ui/dialog";
import { Button } from "../../client/components/ui/button";
import { Checkbox } from "../../client/components/ui/checkbox";
import { toast } from "../../client/hooks/use-toast";

export interface PrivacyNoticeModalProps {
  open: boolean;
  onAccept: () => void;
  onDismiss?: () => void;
  policyHref?: string;
  mandatory?: boolean;
  onClose?: () => void;
}

export function PrivacyNoticeModal({
  open,
  onAccept,
  onDismiss,
  policyHref = "/privacidad",
  mandatory = true,
  onClose,
}: PrivacyNoticeModalProps) {
  const acceptBtnRef = useRef<HTMLButtonElement>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedDataTreatment, setAcceptedDataTreatment] = useState(false);
  const canContinue = acceptedTerms && acceptedDataTreatment;

  // Reset del consentimiento cada vez que se abre el aviso.
  useEffect(() => {
    if (open) {
      setAcceptedTerms(false);
      setAcceptedDataTreatment(false);
      const id = setTimeout(() => acceptBtnRef.current?.focus(), 80);
      return () => clearTimeout(id);
    }
  }, [open]);

  if (!open) return null;

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) return;
    // El botón X de DialogContent pasa por aquí incluso en modo mandatory.
    if (onDismiss) onDismiss();
    else if (!mandatory && onClose) onClose();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      // Radix Dialog: modal=true bloquea el backdrop click/Escape natively cuando no proveemos onClose
    >
      <DialogContent
        className="max-w-lg w-full border-outline-variant bg-surface"
        hideClose={mandatory}
        // Suprimir cierre por Escape cuando mandatory
        onEscapeKeyDown={(e) => {
          if (mandatory) e.preventDefault();
        }}
        onInteractOutside={(e) => {
          if (mandatory) e.preventDefault();
        }}
        // Ocultar el botón X que genera DialogContent por defecto se hace
        // con la clase de override — el X de Radix está dentro del componente;
        // lo sobreescribimos con aria-hidden para mandatory
        aria-labelledby="privacy-notice-title"
        aria-modal="true"
        role="dialog"
      >
        <DialogHeader className="flex-row items-start gap-3 pb-1">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ShieldCheck className="size-5" />
          </div>
          <div className="flex-1 min-w-0">
            <DialogTitle
              id="privacy-notice-title"
              className="text-base font-semibold text-foreground leading-snug"
            >
              Aviso de Privacidad
            </DialogTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              DoctorIA — Plataforma de Asistencia Clínica con IA
            </p>
          </div>
        </DialogHeader>

        {/* Contenido con scroll */}
        <div className="max-h-[65vh] overflow-y-auto rounded-lg border border-outline-variant bg-background px-4 py-3 text-xs text-muted-foreground leading-relaxed space-y-3">
          <p>
            En cumplimiento de la{" "}
            <strong className="text-foreground">
              Ley Orgánica de Protección de Datos Personales del Ecuador (LOPDP)
            </strong>{" "}
            y el Reglamento General de Protección de Datos (RGPD/GDPR), le
            informamos sobre el tratamiento de sus datos en DoctorIA.
          </p>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-foreground">
              1. Responsable del Tratamiento
            </h3>
            <p>
              DoctorIA opera como plataforma de asistencia clínica informativa.
              El responsable del tratamiento es la institución médica que
              contrata el servicio, actuando DoctorIA como encargado del
              tratamiento según el Art. 28 RGPD.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-foreground">
              2. Datos que Tratamos
            </h3>
            <ul className="list-disc pl-4 space-y-1">
              <li>
                <strong className="text-foreground">Datos de identidad:</strong>{" "}
                nombre, documento de identificación, fecha de nacimiento.
              </li>
              <li>
                <strong className="text-foreground">
                  Datos de contacto:
                </strong>{" "}
                correo electrónico, teléfono.
              </li>
              <li>
                <strong className="text-foreground">Datos de salud:</strong>{" "}
                notas clínicas, diagnósticos, evoluciones (categoría especial —
                Art. 9 RGPD).
              </li>
              <li>
                <strong className="text-foreground">Datos técnicos:</strong>{" "}
                registros de acceso, actividad de sesión (audit log).
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-foreground">
              3. Finalidad y Base Legal
            </h3>
            <p>
              Los datos se tratan exclusivamente para facilitar la{" "}
              <strong className="text-foreground">
                gestión asistida de historiales clínicos
              </strong>
              . La base legal es el consentimiento explícito del titular (Art. 6
              y 9 RGPD) y la ejecución del contrato de prestación de servicios
              médicos.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-foreground">
              4. Uso de Inteligencia Artificial
            </h3>
            <p>
              DoctorIA emplea IA de carácter{" "}
              <strong className="text-foreground">
                exclusivamente asistivo
              </strong>
              : organiza y estructura el texto clínico. Ninguna decisión
              diagnóstica o terapéutica es adoptada de forma automatizada. El
              médico siempre revisa y confirma. No se realizan perfiles
              automatizados con efectos jurídicos (Art. 22 RGPD).
            </p>
            <p>
              Para el dictado por voz se utiliza el servicio de reconocimiento
              del navegador (por ejemplo, Google en Chrome), que puede procesar
              el audio fuera del dispositivo. La transcripción se envía a
              OpenRouter para estructurar el texto clínico. DoctorIA no sube ni
              almacena el audio en sus servidores; la transcripción íntegra se
              conserva como parte del registro clínico.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-foreground">
              5. Conservación de Datos
            </h3>
            <p>
              Los datos clínicos se conservan conforme a la normativa sanitaria
              aplicable (mínimo 10 años). Los datos de sesión y audit log se
              retienen 24 meses. Puede solicitar la supresión de sus datos no
              clínicos en cualquier momento.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-foreground">
              6. Sus Derechos (ARSO+)
            </h3>
            <p>
              Tiene derecho de acceso, rectificación, supresión, oposición,
              portabilidad y limitación del tratamiento. Puede ejercerlos
              contactando a{" "}
              <strong className="text-foreground">
                privacidad@doctoria.ec
              </strong>
              . Tiene derecho a presentar reclamación ante la Autoridad de
              Protección de Datos del Ecuador.
            </p>
          </div>

          <p className="pt-1 border-t border-outline-variant text-[10px] italic">
            Para el detalle completo consulte la{" "}
            <a
              href={policyHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={mandatory ? undefined : onDismiss}
              className="text-primary underline underline-offset-2"
            >
              Política de Protección de Datos Personales
            </a>
            .
          </p>
        </div>

        {/* Consentimiento obligatorio: ambos checkboxes requeridos */}
        <div className="space-y-3 rounded-lg border border-outline-variant bg-background px-4 py-3">
          <div className="flex items-start gap-2.5">
            <Checkbox
              id="consent-terms"
              checked={acceptedTerms}
              onCheckedChange={(value) => setAcceptedTerms(value === true)}
              className="mt-0.5"
            />
            <label
              htmlFor="consent-terms"
              className="text-xs leading-relaxed text-foreground cursor-pointer select-none"
            >
              He leído y acepto los{" "}
              <a
                href="/terminos"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-2"
              >
                Términos y Condiciones
              </a>{" "}
              y la{" "}
              <a
                href={policyHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-2"
              >
                Política de Privacidad
              </a>{" "}
              de DoctorIA.
            </label>
          </div>

          <div className="flex items-start gap-2.5">
            <Checkbox
              id="consent-data"
              checked={acceptedDataTreatment}
              onCheckedChange={(value) => setAcceptedDataTreatment(value === true)}
              className="mt-0.5"
            />
            <label
              htmlFor="consent-data"
              className="text-xs leading-relaxed text-foreground cursor-pointer select-none"
            >
              Acepto el tratamiento de mis datos personales conforme a lo
              indicado.{" "}
              <a
                href={policyHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-2"
              >
                Consentimiento para el tratamiento de datos personales
              </a>
            </label>
          </div>
        </div>

        {/* Acciones */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
          <a
            href={policyHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={mandatory ? undefined : onDismiss}
            className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
          >
            <ExternalLink className="size-3" />
            Ver política completa
          </a>
          <Button
            ref={acceptBtnRef}
            onClick={() => {
              if (!canContinue) return;
              toast({
                title: "Consentimiento registrado",
                description:
                  "Acepto los Términos y Condiciones y la Política de Privacidad de DoctorIA. Acepto el tratamiento de sus datos personales conforme a lo indicado (Consentimiento para el tratamiento de datos personales).",
              });
              onAccept();
              onDismiss?.();
            }}
            disabled={!canContinue}
            className="w-full sm:w-auto text-sm"
          >
            Acepto
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
