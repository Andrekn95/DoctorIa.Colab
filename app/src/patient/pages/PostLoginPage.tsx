import { Navigate } from "react-router";
import { useRole } from "../../client/hooks/useRole";
import { getRoleHomePath } from "../../client/roleHome";
import { AppFooterBar } from "../../client/components/AppFooterBar";
import { Stethoscope } from "lucide-react";

/**
 * Destino único tras autenticarse (login, registro, verificación o reset).
 * Resuelve el panel por rol; nunca renderiza contenido clínico propio.
 */
export function PostLoginPage() {
  const { role, isLoading, isAuthenticated } = useRole();

  if (isLoading) {
    return (
      <div
        className="min-h-[80vh] flex flex-col justify-between p-4 sm:p-6 lg:p-8 animate-in fade-in duration-200"
        aria-busy="true"
        aria-label="Resolviendo panel de usuario"
      >
        <div className="mx-auto max-w-lg w-full my-auto text-center space-y-4">
          <div className="size-14 rounded-2xl bg-primary/10 text-primary border border-primary/20 mx-auto flex items-center justify-center">
            <Stethoscope className="size-7 animate-pulse" />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-semibold text-foreground">DoctorIA</p>
            <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <span className="size-2 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <span>Redirigiendo a tu panel...</span>
            </div>
          </div>
        </div>
        <AppFooterBar className="mt-8" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={getRoleHomePath(role, true)} replace />;
}
