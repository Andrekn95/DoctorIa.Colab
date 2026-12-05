import { useState } from "react";
import type { User } from "wasp/entities";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../client/components/ui/card";
import { Button } from "../client/components/ui/button";
import { Input } from "../client/components/ui/input";
import { Separator } from "../client/components/ui/separator";
import { Edit3, Save, X, Loader2 } from "lucide-react";
import { toast } from "../client/hooks/use-toast";

export function AccountPage({ user }: { user: User }) {
  const [isEditing, setIsEditing] = useState(false);
  const [email, setEmail] = useState(user.email || "");
  const [fullName, setFullName] = useState(user.fullName || "");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/updateProfile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, fullName }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || "Error al actualizar perfil");
      }
      await res.json();
      
      toast({
        title: "Perfil actualizado",
        description: "Los cambios se han guardado correctamente.",
      });
      setIsEditing(false);
      window.location.reload();
    } catch (error: any) {
      console.error("Error al guardar:", error);
      toast({
        title: "Error",
        description: error?.message || "No se pudo actualizar el perfil.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setEmail(user.email || "");
    setFullName(user.fullName || "");
    setIsEditing(false);
  };

  return (
    <div>
      <Card className="mb-4">
        <CardHeader>
          <CardTitle className="text-foreground text-base font-semibold leading-6">
            Información de la cuenta
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="space-y-0">
            <div className="px-6 py-4">
              <div className="flex items-center justify-between">
                <div className="text-muted-foreground text-sm font-medium">
                  Correo electrónico
                </div>
                {!isEditing && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsEditing(true)}
                    className="h-6 px-2 text-xs"
                  >
                    <Edit3 className="size-3.5 mr-1" />
                    Editar
                  </Button>
                )}
              </div>
              <div className="mt-1 text-sm sm:col-span-2 sm:mt-0">
                {isEditing ? (
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={saving}
                    className="w-full sm:w-60"
                  />
                ) : (
                  user.email
                )}
              </div>
            </div>
            <Separator />
            
            <div className="px-6 py-4">
              <div className="flex items-center justify-between">
                <div className="text-muted-foreground text-sm font-medium">
                  Nombre completo
                </div>
              </div>
              <div className="mt-1 text-sm sm:col-span-2 sm:mt-0">
                {isEditing ? (
                  <Input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    disabled={saving}
                    className="w-full sm:w-60"
                  />
                ) : (
                  user.fullName || "No configurado"
                )}
              </div>
            </div>
            
            {isEditing && (
              <Separator />
            )}
            
            {isEditing && (
              <div className="px-6 py-4">
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCancel}
                    disabled={saving}
                    className="gap-1.5"
                  >
                    <X className="size-4" />
                    Cancelar
                  </Button>
                  <Button
                    variant="default"
                    size="sm"
                    onClick={handleSave}
                    disabled={saving || !email.trim() || !fullName.trim()}
                    className="gap-1.5"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Guardando...
                      </>
                    ) : (
                      <>
                        <Save className="size-4" />
                        Guardar cambios
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}
            
            <Separator />
            
            {!!user.username && (
              <>
                <div className="px-6 py-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 sm:gap-4">
                    <div className="text-muted-foreground text-sm font-medium">
                      Usuario
                    </div>
                    <div className="text-foreground mt-1 text-sm sm:col-span-2 sm:mt-0">
                      {user.username}
                    </div>
                  </div>
                </div>
              </>
            )}
            {!!user.specialty && (
              <>
                <Separator />
                <div className="px-6 py-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 sm:gap-4">
                    <div className="text-muted-foreground text-sm font-medium">
                      Especialidad
                    </div>
                    <div className="text-foreground mt-1 text-sm sm:col-span-2 sm:mt-0">
                      {user.specialty}
                    </div>
                  </div>
                </div>
              </>
            )}
            <Separator />
            <div className="px-6 py-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 sm:gap-4">
                <div className="text-muted-foreground text-sm font-medium">
                  Roles
                </div>
                <div className="text-foreground mt-1 flex gap-2 text-sm sm:col-span-2 sm:mt-0">
                  {user.isMedico && (
                    <span className="bg-primary/10 text-primary rounded-full px-2.5 py-0.5 text-xs font-semibold">
                      Médico
                    </span>
                  )}
                  {user.isAdmin && (
                    <span className="bg-secondary text-secondary-foreground rounded-full px-2.5 py-0.5 text-xs font-semibold">
                      Administrador
                    </span>
                  )}
                  {!user.isMedico && !user.isAdmin && (
                    <span>Usuario autenticado sin acceso clínico</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
