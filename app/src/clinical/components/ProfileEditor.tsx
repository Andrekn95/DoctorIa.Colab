import { useState } from "react";
import { useAction } from "wasp/client/operations";
import { updateProfile } from "wasp/client/operations";
import { Users, Save, X, Loader2 } from "lucide-react";
import { Button } from "../../client/components/ui/button";
import { Input } from "../../client/components/ui/input";
import { toast } from "../../client/hooks/use-toast";

interface ProfileEditorProps {
  user: {
    id: string;
    email: string;
    username: string;
    fullName: string | null;
    photoUrl?: string | null;
    isAdmin?: boolean;
    isMedico?: boolean;
    isSecretaria?: boolean;
  };
}

export function ProfileEditor({ user }: ProfileEditorProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [emailValue, setEmailValue] = useState(user.email);
  const [fullNameValue, setFullNameValue] = useState(user.fullName || "");
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(user.photoUrl || undefined);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const updateProfileFn = useAction(updateProfile);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith("image/")) {
      const url = URL.createObjectURL(file);
      setSelectedPhoto(url);
      setPhotoUrl(url);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateProfileFn({
        email: emailValue,
        fullName: fullNameValue,
        photoUrl: photoUrl || undefined,
      });
      
      toast({
        title: "Perfil actualizado",
        description: "Los cambios se han guardado correctamente.",
      });
      setIsEditing(false);
    } catch (error: any) {
      console.error("Error al guardar perfil:", error);
      toast({
        title: "Error",
        description: error?.message || "No se pudo actualizar el perfil. Intenta de nuevo.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setEmailValue(user.email);
    setFullNameValue(user.fullName || "");
    setPhotoUrl(user.photoUrl || undefined);
    setSelectedPhoto(null);
    setIsEditing(false);
  };

  return (
    <div className="px-6 py-4">
      {/* Sección: Foto de Perfil */}
      <div className="flex items-center justify-center mb-6">
        <div className="relative">
          {isEditing && (
            <input
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
            />
          )}
          
          {photoUrl ? (
            <img
              src={photoUrl}
              alt="Foto de perfil"
              className="h-24 w-24 rounded-full object-cover border border-white/20"
            />
          ) : (
            <Users className="h-24 w-24 text-gray-300" aria-hidden="true" />
          )}
          
          {isEditing && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-2 bottom-2 size-5 p-1 rounded-md transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Cambiar foto de perfil"
            >
              <label htmlFor="photo-upload" className="cursor-pointer">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </label>
            </Button>
          )}
        </div>
      </div>

      {/* Sección: Información de la Cuenta */}
      <div className="rounded-xl border shadow hover:shadow-lg transition-all duration-300 bg-card text-card-foreground mb-4">
        <div className="flex flex-col space-y-1.5 p-6 border-b">
          <h3 className="tracking-tight text-foreground text-base font-semibold leading-6">
            Información de la cuenta
          </h3>
        </div>
        <div className="p-0">
          <div className="space-y-0">
            {/* Email - EDITABLE */}
            <div className="px-6 py-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 sm:gap-4">
                <label className="text-muted-foreground text-sm font-medium">Correo electrónico</label>
                <div className="text-foreground mt-1 text-sm sm:col-span-2 sm:mt-0">
                  {isEditing ? (
                    <Input
                      type="email"
                      value={emailValue}
                      onChange={(e) => setEmailValue(e.target.value)}
                      className="w-full rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-ring/20 transition-colors"
                      placeholder="ejemplo@doctoria.com"
                      disabled={saving}
                    />
                  ) : (
                    <span>{emailValue}</span>
                  )}
                </div>
              </div>
            </div>

            <div className="border-t border-border/60"></div>

            {/* Nombre Completo - EDITABLE */}
            <div className="px-6 py-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 sm:gap-4">
                <label className="text-muted-foreground text-sm font-medium">Nombre completo</label>
                <div className="text-foreground mt-1 text-sm sm:col-span-2 sm:mt-0">
                  {isEditing ? (
                    <Input
                      type="text"
                      value={fullNameValue}
                      onChange={(e) => setFullNameValue(e.target.value)}
                      className="w-full rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-ring/20 transition-colors"
                      placeholder="Nombre completo"
                      disabled={saving}
                    />
                  ) : (
                    <span>{fullNameValue || "Sin nombre configurado"}</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Botones de acción */}
      {isEditing ? (
        <div className="flex flex-col sm:flex-row gap-3 justify-end px-6 pt-4">
          <Button
            variant="outline"
            onClick={handleCancel}
            disabled={saving}
            className="w-full sm:w-auto"
          >
            <X className="w-4 h-4 mr-2" />
            Cancelar
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving || !emailValue.trim() || !fullNameValue.trim()}
            className="w-full sm:w-auto gap-1.5"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Guardando...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                Guardar cambios
              </>
            )}
          </Button>
        </div>
      ) : (
        <div className="flex justify-end px-6 pt-4">
          <Button
            variant="outline"
            onClick={() => setIsEditing(true)}
            className="gap-1.5"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
            Editar perfil
          </Button>
        </div>
      )}

      {/* Info de rol (solo lectura) */}
      <div className="border-t border-border/60 pt-4 px-6">
        <p className="text-xs text-muted-foreground">
          Rol: {user.isAdmin ? "Administrador" : user.isMedico ? "Médico" : user.isSecretaria ? "Secretaría" : "Paciente"}
        </p>
      </div>
    </div>
  );
}