import { api } from "wasp/client/api";

interface ClientErrorReport {
  errorId: string;
  name?: string;
  area?: string;
  component?: string;
}

// Reporte de errores de cliente sin mensajes ni estado de la aplicación:
// solo identificador de referencia, tipo de error, área y componente.
export async function reportClientError(report: ClientErrorReport): Promise<void> {
  try {
    await api.post("/api/client-errors", {
      json: {
        errorId: report.errorId.slice(0, 16),
        name: report.name?.slice(0, 60),
        area: report.area?.slice(0, 40),
        component: report.component?.slice(0, 120),
      },
      timeout: 3000,
      retry: 0,
    });
  } catch {
    // Observabilidad nunca debe interrumpir la experiencia del usuario.
  }
}
