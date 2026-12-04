import { Users } from "lucide-react";

interface ProfileReadOnlyProps {
  user?: {
    id: string;
    email: string;
    username: string;
    fullName: string | null;
    photoUrl?: string | null;
  };
}

/**
 * Componente de solo lectura para mostrar perfil de usuario.
 * Usado como placeholder mientras se resuelve la edición de perfil.
 */
export function ProfileReadOnly({ user }: ProfileReadOnlyProps) {
  if (!user) {
    return (
      <div className="px-6 py-4">
        <div className="text-center text-muted-foreground py-8">
          <Users className="h-12 w-12 mx-auto mb-4 opacity-50" />
          <p>Cargando información de usuario...</p>
        </div>
      </div>
    );
  }

  const displayName = user.fullName || user.username || user.email;

  return (
    <div className="px-6 py-4">
      <div className="rounded-xl border shadow hover:shadow-lg transition-all duration-300 bg-card text-card-foreground mb-4">
        <div className="flex flex-col items-center space-y-3 p-6">
          <div className="relative">
            {user.photoUrl ? (
              <img
                src={user.photoUrl}
                alt="Foto de perfil"
                className="h-24 w-24 rounded-full object-cover border border-white/20"
              />
            ) : (
              <Users className="h-24 w-24 text-gray-300" />
            )}
          </div>
          <div className="text-center">
            <h3 className="text-lg font-semibold text-foreground">
              {displayName}
            </h3>
            <p className="text-sm text-muted-foreground">{user.email}</p>
          </div>
        </div>
      </div>
      <div className="border-t border-border/60 pt-4 px-6">
        <p className="text-xs text-muted-foreground">
          Estado: Solo lectura - Edición de perfil en desarrollo
        </p>
      </div>
    </div>
  );
}