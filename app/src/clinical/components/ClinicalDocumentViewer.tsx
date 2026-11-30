import { useEffect, useState } from "react";
import { useAction, useQuery } from "wasp/client/operations";
import {
  deleteClinicalDocument,
  getClinicalDocument,
  listClinicalDocuments,
  uploadClinicalDocument,
} from "wasp/client/operations";
import { Button } from "../../client/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../client/components/ui/card";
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
import {
  Download,
  Eye,
  FileImage,
  FileText,
  Loader2,
  Trash2,
  Upload,
} from "lucide-react";
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  CLINICAL_DOCUMENT_TYPES,
  MAX_DOCUMENT_SIZE_BYTES,
} from "../../shared/clinicalDocuments";

interface ClinicalDocumentViewerProps {
  documentId: string | null;
  onClose: () => void;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.readAsDataURL(file);
  });
}

export function ClinicalDocumentViewer({
  documentId,
  onClose,
}: ClinicalDocumentViewerProps) {
  const { data, isLoading } = useQuery(getClinicalDocument, documentId ? { documentId } : ({} as any), {
    enabled: Boolean(documentId),
    refetchOnWindowFocus: false,
  });
  const doc: any = data;
  const isImage = doc?.mimeType?.startsWith("image/");
  const [dataUrl, setDataUrl] = useState("");

  // Chromium rechaza URLs data: de más de 2 MB; un Blob URL no tiene ese límite.
  useEffect(() => {
    if (!doc?.contentBase64) {
      setDataUrl("");
      return;
    }
    const bytes = Uint8Array.from(atob(doc.contentBase64), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: doc.mimeType }));
    setDataUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [doc?.contentBase64, doc?.mimeType]);

  return (
    <Dialog open={Boolean(documentId)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto border-outline-variant bg-surface">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            {isImage ? (
              <FileImage className="size-4 text-primary" />
            ) : (
              <FileText className="size-4 text-primary" />
            )}
            {doc?.title ?? "Documento clínico"}
          </DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 p-12 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Cargando documento…
          </div>
        ) : doc ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-outline-variant/60 bg-surface-container/40 p-2">
              {isImage ? (
                <img
                  src={dataUrl}
                  alt={doc.title}
                  className="mx-auto max-h-[65vh] max-w-full object-contain"
                />
              ) : (
                <iframe
                  src={dataUrl}
                  title={doc.title}
                  className="h-[65vh] w-full rounded"
                />
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {doc.tipo} · {doc.fileName} · {new Date(doc.createdAt).toLocaleString("es-ES")}
            </p>
          </div>
        ) : (
          <p className="p-8 text-center text-xs text-muted-foreground">
            No se pudo cargar el documento.
          </p>
        )}

        <DialogFooter>
          {doc && (
            <a
              href={dataUrl}
              download={doc.fileName}
              className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant px-3 py-2 text-xs font-medium text-foreground hover:bg-surface-container"
            >
              <Download className="size-3.5" />
              Descargar
            </a>
          )}
          <Button onClick={onClose}>Cerrar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface ClinicalDocumentsPanelProps {
  patientId: string;
  canUpload: boolean;
}

export function ClinicalDocumentsPanel({
  patientId,
  canUpload,
}: ClinicalDocumentsPanelProps) {
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [tipo, setTipo] = useState<string>("OTRO");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const { data, isLoading, refetch } = useQuery(
    listClinicalDocuments,
    { patientId },
    { staleTime: 30_000, refetchOnWindowFocus: false },
  );
  const uploadFn = useAction(uploadClinicalDocument);
  const deleteFn = useAction(deleteClinicalDocument);
  const documents: any[] = Array.isArray(data) ? data : [];

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !title.trim()) {
      toast({
        title: "Datos incompletos",
        description: "Selecciona un archivo y un título para el documento.",
        variant: "destructive",
      });
      return;
    }
    if (!(ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(file.type)) {
      toast({
        title: "Formato no permitido",
        description: "Solo se admiten PDF, PNG, JPEG y WEBP.",
        variant: "destructive",
      });
      return;
    }
    if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
      toast({
        title: "Archivo demasiado grande",
        description: "El tamaño máximo es 5 MB.",
        variant: "destructive",
      });
      return;
    }
    setUploading(true);
    try {
      const contentBase64 = await readFileAsBase64(file);
      await uploadFn({
        patientId,
        title: title.trim(),
        tipo,
        fileName: file.name,
        mimeType: file.type,
        contentBase64,
      });
      toast({ title: "Documento clínico guardado" });
      setTitle("");
      setFile(null);
      await refetch();
    } catch (err: any) {
      toast({
        title: "No se pudo guardar el documento",
        description: err?.message ?? "Intenta nuevamente.",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (documentId: string) => {
    if (!window.confirm("¿Desactivar este documento clínico?")) return;
    try {
      await deleteFn({ documentId });
      toast({ title: "Documento desactivado" });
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
    <Card className="overflow-hidden border-outline-variant bg-surface">
      <CardHeader className="border-b border-outline-variant/50 bg-surface-container/60">
        <CardTitle className="flex items-center gap-2 text-base font-semibold">
          <FileText className="size-4 text-primary" />
          Documentos clínicos ({documents.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 p-5">
        {canUpload && (
          <form
            onSubmit={handleUpload}
            className="grid grid-cols-1 gap-3 rounded-xl border border-outline-variant/60 bg-surface-container/30 p-4 md:grid-cols-4"
          >
            <div className="space-y-1 md:col-span-2">
              <Label htmlFor="doc-title" className="text-xs">Título *</Label>
              <Input
                id="doc-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Tipo</Label>
              <Select value={tipo} onValueChange={setTipo}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="text-xs">
                  {CLINICAL_DOCUMENT_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="doc-file" className="text-xs">Archivo (PDF/imagen, máx. 5 MB)</Label>
              <Input
                id="doc-file"
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="h-9 text-xs"
              />
            </div>
            <div className="md:col-span-4 flex justify-end">
              <Button type="submit" size="sm" disabled={uploading} className="gap-1.5 text-xs">
                {uploading ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Upload className="size-3.5" />
                )}
                Subir documento
              </Button>
            </div>
          </form>
        )}

        {isLoading ? (
          <p className="py-4 text-center text-xs text-muted-foreground">
            Cargando documentos…
          </p>
        ) : documents.length === 0 ? (
          <p className="py-4 text-center text-xs text-muted-foreground">
            No hay documentos clínicos registrados para este paciente.
          </p>
        ) : (
          <div className="divide-y divide-outline-variant/40">
            {documents.map((doc: any) => (
              <div
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {doc.mimeType?.startsWith("image/") ? (
                    <FileImage className="size-4 shrink-0 text-primary" />
                  ) : (
                    <FileText className="size-4 shrink-0 text-primary" />
                  )}
                  <div className="min-w-0 text-xs">
                    <p className="truncate font-semibold text-foreground">
                      {doc.title}
                    </p>
                    <p className="text-muted-foreground">
                      {doc.tipo} · {new Date(doc.createdAt).toLocaleDateString("es-ES")} · {Math.ceil(doc.sizeBytes / 1024)} KB
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 px-2 text-[11px]"
                    onClick={() => setViewerId(doc.id)}
                  >
                    <Eye className="size-3.5" />
                    Ver
                  </Button>
                  {canUpload && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-[11px] text-destructive"
                      onClick={() => handleDelete(doc.id)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <ClinicalDocumentViewer
          documentId={viewerId}
          onClose={() => setViewerId(null)}
        />
      </CardContent>
    </Card>
  );
}
