import { type ReactNode, useEffect } from "react";
import { useNavigate } from "react-router";
import { useRole, type ClinicalRole } from "../hooks/useRole";

export function RoleGuard({
  allowedRoles,
  fallbackTo = "/post-login",
  allowUnassigned = false,
  children,
}: {
  allowedRoles: ClinicalRole[];
  fallbackTo?: string;
  allowUnassigned?: boolean;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const { role, isLoading, isAuthenticated } = useRole();

  const isAllowed =
    isAuthenticated && (role ? allowedRoles.includes(role) : allowUnassigned);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      navigate("/login", { replace: true });
      return;
    }
    if (!isAllowed) {
      navigate(fallbackTo, { replace: true });
    }
  }, [isLoading, isAuthenticated, isAllowed, fallbackTo, navigate]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className="size-2 animate-pulse rounded-full bg-primary" />
          Verificando autorización…
        </div>
      </div>
    );
  }

  if (!isAllowed) {
    return null;
  }

  return <>{children}</>;
}
