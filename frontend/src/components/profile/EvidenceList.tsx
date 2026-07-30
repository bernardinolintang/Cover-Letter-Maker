import { Check, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { EvidenceItem, EvidenceType } from "@/types/application";
import { newEvidence } from "@/lib/profileModel";

const TYPES: EvidenceType[] = [
  "responsibility",
  "achievement",
  "metric",
  "technology",
  "award",
  "skill",
];

interface EvidenceListProps {
  evidence: EvidenceItem[];
  onChange: (evidence: EvidenceItem[]) => void;
}

/**
 * The evidence bank editor for one entry.
 *
 * Verification is the load-bearing control here: only confirmed statements are
 * trustworthy source material, so the toggle is prominent and every unconfirmed
 * item is visibly marked.
 */
export function EvidenceList({ evidence, onChange }: EvidenceListProps) {
  const update = (id: string, patch: Partial<EvidenceItem>) =>
    onChange(evidence.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  const unverified = evidence.filter((e) => !e.verified).length;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Evidence ({evidence.length})
          </span>
          {unverified > 0 && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge variant="outline" className="cursor-help border-amber-400 text-[10px] text-amber-600 dark:text-amber-400">
                  {unverified} unconfirmed
                </Badge>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs text-xs">
                Unconfirmed statements can still be used, but confirming them records
                that you have checked the wording and any figures are accurate.
              </TooltipContent>
            </Tooltip>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 gap-1 text-xs"
          onClick={() => onChange([...evidence, newEvidence()])}
        >
          <Plus className="h-3 w-3" />
          Add statement
        </Button>
      </div>

      {evidence.length === 0 && (
        <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
          No evidence yet. Add one statement per fact, keeping any figures exactly as
          they really are. Only these statements can appear on a generated document.
        </p>
      )}

      {evidence.map((item) => (
        <div
          key={item.id}
          className={`rounded-lg border p-2.5 ${
            item.verified ? "border-border bg-card" : "border-amber-300/60 bg-amber-50/40 dark:border-amber-800/60 dark:bg-amber-950/20"
          }`}
        >
          <Textarea
            value={item.statement}
            onChange={(e) => update(item.id, { statement: e.target.value })}
            placeholder="e.g. Used Python and Snowflake to work with 50M transaction records and created 200 fraud features."
            className="min-h-[54px] resize-none border-0 bg-transparent p-0 text-sm shadow-none focus-visible:ring-0"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Select
              value={item.type}
              onValueChange={(value) => update(item.id, { type: value as EvidenceType })}
            >
              <SelectTrigger className="h-7 w-[9.5rem] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TYPES.map((type) => (
                  <SelectItem key={type} value={type} className="text-xs">
                    {type}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              type="button"
              variant={item.verified ? "secondary" : "outline"}
              size="sm"
              className="h-7 gap-1 text-xs"
              onClick={() => update(item.id, { verified: !item.verified })}
            >
              <Check className="h-3 w-3" />
              {item.verified ? "Confirmed" : "Confirm"}
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="ml-auto h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
              onClick={() => onChange(evidence.filter((e) => e.id !== item.id))}
              aria-label="Delete statement"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
