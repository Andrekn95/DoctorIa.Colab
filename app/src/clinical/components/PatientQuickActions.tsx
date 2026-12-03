import { useState, useRef, useEffect } from "react";
import { FileText, Loader2, NotebookPen, Mic, Sparkles } from "lucide-react";
import { Button } from "../../client/components/ui/button";
import { Textarea } from "../../client/components/ui/textarea";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../client/components/ui/card";
import { VoiceOrb, type VoiceAssistantState } from "./VoiceOrb";
import { toast } from "../../client/hooks/use-toast";
import {
  isSpeechInputSupported,
  type SpeechSession,
  speechErrorMessage,
  startSpeechSession,
} from "../../client/voice/speechInput";

export function PatientQuickActions({
  noteCount,
  creating,
  generatingEpicrisis,
  newNoteText,
  onNewNoteTextChange,
  onCreateNote,
  onGenerateEpicrisis,
}: {
  noteCount: number;
  creating: boolean;
  generatingEpicrisis: boolean;
  newNoteText: string;
  onNewNoteTextChange: (value: string) => void;
  onCreateNote: () => void;
  onGenerateEpicrisis: () => void;
}) {
  const [orbState, setOrbState] = useState<VoiceAssistantState>("IDLE");
  const recognitionRef = useRef<SpeechSession | null>(null);
  const noteTextRef = useRef(newNoteText);
  const onTextChangeRef = useRef(onNewNoteTextChange);

  useEffect(() => {
    noteTextRef.current = newNoteText;
    onTextChangeRef.current = onNewNoteTextChange;
  }, [newNoteText, onNewNoteTextChange]);

  useEffect(() => () => recognitionRef.current?.stop(), []);

  const toggleVoiceDictation = () => {
    if (!isSpeechInputSupported()) {
      toast({
        title: "Dictado por voz no disponible",
        description: speechErrorMessage("unsupported"),
        variant: "destructive",
      });
      return;
    }

    if (orbState === "LISTENING") {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      setOrbState("IDLE");
      return;
    }

    const session = startSpeechSession({
      continuous: true,
      interimResults: true,
      onStart: () => setOrbState("LISTENING"),
      onResult: ({ latest, latestIsFinal }) => {
        if (!latestIsFinal) return;
        const current = noteTextRef.current;
        const next = current ? `${current} ${latest}` : latest;
        noteTextRef.current = next;
        onTextChangeRef.current(next);
      },
      onError: (code) => {
        recognitionRef.current = null;
        setOrbState("IDLE");
        if (code === "no-speech") return;
        toast({
          title: "Dictado detenido",
          description: speechErrorMessage(code),
          variant: "destructive",
        });
      },
      onEnd: () => {
        recognitionRef.current = null;
        setOrbState("IDLE");
      },
    });
    if (!session) return;
    recognitionRef.current = session;
    setOrbState("LISTENING");
    toast({
      title: "🎙️ Asistente de Voz Escuchando...",
      description: "Habla con claridad. Tu dictado se escribirá directamente en la nota.",
    });
  };

  return (
    <Card className="border-outline-variant shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-semibold">
          <FileText className="size-4 text-primary" />
          Nueva nota clínica (Lenguaje Natural / Dictado por Voz)
        </CardTitle>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-muted-foreground hidden sm:inline-block mono-label">
            {orbState === "LISTENING" ? "Escuchando dictado..." : "Dictado por Voz"}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggleVoiceDictation}
            disabled={creating}
            className={`size-8 p-0 rounded-full border transition-all ${
              orbState === "LISTENING"
                ? "border-red-500 bg-red-500/20 text-red-400 animate-pulse ring-2 ring-red-500/30"
                : "border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 hover:scale-105"
            }`}
            title={orbState === "LISTENING" ? "Detener dictado por voz" : "Iniciar dictado por voz"}
          >
            <Mic className="size-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="relative">
          <Textarea
            className="min-h-32 border-outline-variant bg-surface pr-12 text-sm leading-relaxed"
            placeholder="Escriba la nota en lenguaje natural o presione el Orbe de Voz para dictar. La IA estructurará automáticamente las 5 secciones SOAP al solicitarlo."
            rows={5}
            value={newNoteText}
            onChange={(e) => onNewNoteTextChange(e.target.value)}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={toggleVoiceDictation}
            className={`absolute bottom-2 right-2 size-8 p-0 rounded-full transition-colors ${
              orbState === "LISTENING" ? "bg-red-500/20 text-red-400 animate-pulse" : "text-muted-foreground hover:text-primary"
            }`}
            title={orbState === "LISTENING" ? "Detener dictado" : "Iniciar dictado por voz"}
          >
            <Mic className="size-4" />
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={onCreateNote}
              disabled={creating || !newNoteText.trim()}
              className="gap-1.5"
            >
              <FileText className="size-4" />
              Crear nota clínica
            </Button>
            <Button
              variant="outline"
              onClick={onGenerateEpicrisis}
              disabled={noteCount === 0 || creating || generatingEpicrisis}
              className="gap-1.5"
            >
              {generatingEpicrisis ? (
                <Loader2 className="size-4 animate-spin text-primary" />
              ) : (
                <NotebookPen className="size-4" />
              )}
              {generatingEpicrisis ? "Generando epicrisis…" : "Generar epicrisis"}
            </Button>
          </div>

          <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <Sparkles className="size-3.5 text-primary" />
            <span>Asistido por IA (SOAP)</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
