import { AlertTriangle } from "lucide-react";

export function FidelityAlerts({ alerts }: { alerts?: string[] | null }) {
  if (!alerts || alerts.length === 0) return null;
  return (
    <div
      role="note"
      className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <div>
        <strong className="font-semibold">Puntos a verificar (sugeridos por la IA):</strong>
        <ul className="mt-1 list-disc space-y-0.5 pl-4">
          {alerts.map((a, i) => (
            <li key={i}>{a}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
