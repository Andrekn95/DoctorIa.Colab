import { Input } from "../../client/components/ui/input";
import { Textarea } from "../../client/components/ui/textarea";
import { REQUIRED_SECTIONS, SECTION_LABELS, type SectionKey } from "../services/noteValidation";

export interface SectionDraft {
  sections: Partial<Record<SectionKey, string>>;
  sectionsNotApplicable: Record<string, string>;
  alertasFidelidad?: string[]; // Alertas de fidelidad detectadas por la IA (opcional)
}

interface SectionEditorProps {
  draft: SectionDraft;
  onChange: (draft: SectionDraft) => void;
  disabled?: boolean;
}

export function SectionEditor({ draft, onChange, disabled = false }: SectionEditorProps) {
  const { sections, sectionsNotApplicable } = draft;

  const update = (
    key: SectionKey,
    value: string,
    nextNotApplicable: Record<string, string> = sectionsNotApplicable,
  ) => {
    onChange({ sections: { ...sections, [key]: value }, sectionsNotApplicable: nextNotApplicable });
  };

  return (
    <div className="space-y-4">
      {REQUIRED_SECTIONS.map((key) => {
        const isNa = sectionsNotApplicable[key] !== undefined;
        return (
          <div key={key}>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-sm font-semibold">{SECTION_LABELS[key]}</label>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={isNa}
                  onChange={(e) => {
                    const next = { ...sectionsNotApplicable };
                    if (e.target.checked) {
                      next[key] = "";
                    } else {
                      delete next[key];
                    }
                    update(key, sections[key] ?? "", next);
                  }}
                />
                No aplica
              </label>
            </div>
            {isNa ? (
              <Input
                className="border-outline-variant bg-surface"
                placeholder="Justificación de por qué no aplica esta sección"
                value={sectionsNotApplicable[key] ?? ""}
                onChange={(e) => {
                  const next = { ...sectionsNotApplicable, [key]: e.target.value };
                  update(key, sections[key] ?? "", next);
                }}
              />
            ) : (
              <Textarea
                className="border-outline-variant bg-surface transition-colors"
                rows={3}
                disabled={disabled}
                value={sections[key] ?? ""}
                onChange={(e) => update(key, e.target.value)}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
