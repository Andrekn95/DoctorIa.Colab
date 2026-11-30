import { useState } from "react";
import { useAction, useQuery } from "wasp/client/operations";
import {
  listMisDependientes,
  manageFamiliarDependiente,
} from "wasp/client/operations";
import { Button } from "../../client/components/ui/button";
import { Card, CardContent } from "../../client/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../client/components/ui/dialog";
import { Input } from "../../client/components/ui/input";
import { Label } from "../../client/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../client/components/ui/select";
import { toast } from "../../client/hooks/use-toast";
import { Loader2, Plus, Trash2, Users } from "lucide-react";

const PARENTESCOS = [
  "HIJO",
  "HIJA",
  "CONYUGE",
  "PADRE",
  "MADRE",
  "TUTELADO",
  "OTRO",
] as const;

interface FormState {
  firstName: string;
  lastName: string;
  parentesco: (typeof PARENTESCOS)[number];
  documento: string;
  phone: string;
}

const EMPTY_FORM: FormState = {
  firstName: "",
  lastName: "",
  parentesco: "HIJO",
  documento: "",
  phone: "",
};

export function FamiliarDependientesPanel() {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const { data, isLoading, refetch } = useQuery(listMisDependientes, {}, {
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const manageFn = useAction(manageFamiliarDependiente);
  const dependientes: any[] = Array.isArray(data) ? data : [];

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEdit = (dep: any) => {
    setEditingId(dep.id);
    setForm({
      firstName: dep.firstName,
      lastName: dep.lastName,
      parentesco: dep.parentesco,
      documento: dep.documento ?? "",
      phone: dep.phone ?? "",
    });
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim()) {
      toast({
        title: "Campos requeridos",
        description: "Ingresa el nombre y apellido del dependiente.",
        variant: "destructive",
      });
      return;
    }
    setSubmitting(true);
    try {
      await manageFn({
        mode: editingId ? "update" : "create",
        ...(editingId ? { id: editingId } : {}),
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        parentesco: form.parentesco,
        documento: form.documento.trim() || null,
        phone: form.phone.trim() || null,
      });
      toast({
        title: editingId
          ? "Dependiente actualizado"
          : "Dependiente registrado",
        description: "Ya puedes agendar citas a su nombre desde el portal.",
      });
      setShowForm(false);
      await refetch();
    } catch (err: any) {
      toast({
        title: "No se pudo guardar",
        description: err?.message ?? "Intenta nuevamente.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeactivate = async (dep: any) => {
    if (
      !window.confirm(
        `¿Desactivar a ${dep.firstName} ${dep.lastName}? No se eliminarán sus citas previas.`,
      )
    ) {
      return;
    }
    try {
      await manageFn({ mode: "deactivate", id: dep.id });
      toast({ title: "Dependiente desactivado" });
      await refetch();
    } catch (err: any) {
      toast({
        title: "No se pudo desactivar",
        description: err?.message ?? "Intenta nuevamente.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <Users className="size-4 text-primary" />
            Mis dependientes ({dependientes.length})
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Registra familiares o tutelados para agendar citas a su nombre. La historia clínica continúa asociada a tu ficha.
          </p>
        </div>
        <Button size="sm" onClick={openCreate} className="gap-1.5 text-xs">
          <Plus className="size-3.5" />
          Nuevo dependiente
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 p-8 justify-center text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Cargando dependientes…
        </div>
      ) : dependientes.length === 0 ? (
        <Card className="border-outline-variant bg-surface/50">
          <CardContent className="p-8 text-center text-xs text-muted-foreground">
            Aún no has registrado dependientes.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {dependientes.map((dep: any) => (
            <Card key={dep.id} className="border-outline-variant bg-surface/70">
              <CardContent className="p-4 flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1 text-xs">
                  <p className="font-semibold text-foreground">
                    {dep.firstName} {dep.lastName}
                  </p>
                  <p className="text-muted-foreground">
                    Parentesco: {dep.parentesco}
                    {dep.documento ? ` · ${dep.tipoDocumento}: ${dep.documento}` : ""}
                  </p>
                  <p className="text-muted-foreground">
                    Teléfono: {dep.phone || "No registrado"}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-[11px] h-7 px-2"
                    onClick={() => openEdit(dep)}
                  >
                    Editar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-[11px] h-7 px-2 text-destructive"
                    onClick={() => handleDeactivate(dep)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-md border-outline-variant bg-surface">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              {editingId ? "Editar dependiente" : "Nuevo dependiente"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="dep-first" className="text-xs">Nombre *</Label>
                <Input
                  id="dep-first"
                  value={form.firstName}
                  onChange={(e) =>
                    setForm({ ...form, firstName: e.target.value })
                  }
                  maxLength={60}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="dep-last" className="text-xs">Apellido *</Label>
                <Input
                  id="dep-last"
                  value={form.lastName}
                  onChange={(e) =>
                    setForm({ ...form, lastName: e.target.value })
                  }
                  maxLength={60}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Parentesco *</Label>
              <Select
                value={form.parentesco}
                onValueChange={(val) =>
                  setForm({
                    ...form,
                    parentesco: val as FormState["parentesco"],
                  })
                }
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="text-xs">
                  {PARENTESCOS.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="dep-doc" className="text-xs">Documento</Label>
                <Input
                  id="dep-doc"
                  value={form.documento}
                  onChange={(e) =>
                    setForm({ ...form, documento: e.target.value })
                  }
                  maxLength={30}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="dep-phone" className="text-xs">Teléfono</Label>
                <Input
                  id="dep-phone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  maxLength={30}
                />
              </div>
            </div>
            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setShowForm(false)}
                disabled={submitting}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="size-3.5 animate-spin" />}
                Guardar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
