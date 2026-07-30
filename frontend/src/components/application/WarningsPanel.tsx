import { AlertTriangle, Info, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { OverriddenWarning, ValidationWarning } from "@/types/application";

const ICONS = {
  error: ShieldAlert,
  warning: AlertTriangle,
  info: Info,
} as const;

const STYLES = {
  error: "border-red-500/40 bg-red-500/5 text-red-700 dark:text-red-400",
  warning: "border-amber-500/40 bg-amber-500/5 text-amber-700 dark:text-amber-400",
  info: "border-border bg-muted/40 text-muted-foreground",
} as const;

interface Props {
  warnings: ValidationWarning[];
  overridden?: OverriddenWarning[];
  onOverride?: (warning: ValidationWarning) => void;
  title?: string;
}

/**
 * Pre-export warning list.
 *
 * Overriding is allowed — the user knows their own history better than any checker
 * does — but an override is recorded rather than making the warning disappear.
 */
export function WarningsPanel({
  warnings,
  overridden = [],
  onOverride,
  title = "Checks",
}: Props) {
  const overriddenKeys = new Set(overridden.map((o) => `${o.code}:${o.message}`));
  const active = warnings.filter(
    (w) => !overriddenKeys.has(`${w.code}:${w.message}`)
  );

  const order = { error: 0, warning: 1, info: 2 };
  const sorted = [...active].sort((a, b) => order[a.severity] - order[b.severity]);

  if (sorted.length === 0 && overridden.length === 0) {
    return (
      <div className="rounded-xl border border-green-500/30 bg-green-500/5 p-3 text-xs text-green-700 dark:text-green-400">
        All checks passed. Nothing on the resume or letter contradicts your evidence bank.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        <Badge variant="secondary" className="text-[10px]">
          {sorted.length} open
        </Badge>
      </div>

      {sorted.map((warning, index) => {
        const Icon = ICONS[warning.severity];
        return (
          <div
            key={`${warning.code}-${index}`}
            className={`rounded-lg border p-2.5 text-xs ${STYLES[warning.severity]}`}
          >
            <div className="flex items-start gap-2">
              <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div className="flex-1">
                <p>{warning.message}</p>
                <p className="mt-0.5 font-mono text-[10px] opacity-60">{warning.code}</p>
              </div>
              {onOverride && warning.severity !== "info" && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 shrink-0 text-[10px]"
                  onClick={() => onOverride(warning)}
                >
                  Accept anyway
                </Button>
              )}
            </div>
          </div>
        );
      })}

      {overridden.length > 0 && (
        <details className="rounded-lg border border-border bg-muted/30 p-2.5 text-xs">
          <summary className="cursor-pointer text-muted-foreground">
            {overridden.length} warning(s) accepted by you
          </summary>
          <ul className="mt-2 space-y-1 text-muted-foreground">
            {overridden.map((item, index) => (
              <li key={`${item.code}-${index}`}>
                {item.message}{" "}
                <span className="opacity-60">
                  ({new Date(item.overriddenAt).toLocaleDateString()})
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
