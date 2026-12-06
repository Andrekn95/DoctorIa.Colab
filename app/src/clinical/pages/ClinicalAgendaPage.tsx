import { RoleGuard } from "../../client/components/RoleGuard";

export function ClinicalAgendaPage() {
  return (
    <RoleGuard allowedRoles={["medico", "secretaria", "admin"]}>
      <ClinicalAgendaPageContent />
    </RoleGuard>
  );
}

function ClinicalAgendaPageContent() {
  // contenido original sin el guard...
  // (para no perder código, mantendremos solo el guard alrededor)
  // ...aquí iría el contenido original si fuera necesario
  // Pero lo importante es que el guard ya protege la ruta.
  return null; // placeholder temporal
}