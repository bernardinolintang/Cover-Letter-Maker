import { ArrowDown, ArrowUp, Lock, Unlock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { CandidateProfile, RankingResult } from "@/types/application";

export interface Selection {
  experienceIds: string[];
  projectIds: string[];
  lockedIds: string[];
}

interface Props {
  profile: CandidateProfile;
  ranking: RankingResult;
  selection: Selection;
  onChange: (selection: Selection) => void;
}

interface RowProps {
  title: string;
  subtitle: string;
  score: number;
  reasons: string[];
  keywords: string[];
  included: boolean;
  locked: boolean;
  position: number;
  total: number;
  onToggle: () => void;
  onLock: () => void;
  onMove: (direction: -1 | 1) => void;
}

function Row({
  title,
  subtitle,
  score,
  reasons,
  keywords,
  included,
  locked,
  position,
  total,
  onToggle,
  onLock,
  onMove,
}: RowProps) {
  return (
    <div
      className={`rounded-lg border p-3 transition-colors ${
        included ? "border-border bg-card" : "border-dashed border-border bg-muted/30 opacity-70"
      }`}
    >
      <div className="flex items-start gap-3">
        <Checkbox checked={included} onCheckedChange={onToggle} className="mt-1" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">{title}</span>
            <Badge variant="secondary" className="text-[10px]">
              relevance {score}
            </Badge>
            {locked && (
              <Badge variant="outline" className="gap-1 text-[10px]">
                <Lock className="h-2.5 w-2.5" />
                locked
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
          {reasons.length > 0 && (
            <p className="mt-1 text-[11px] text-muted-foreground/90">
              {reasons.slice(0, 3).join(" · ")}
            </p>
          )}
          {keywords.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {keywords.slice(0, 6).map((kw) => (
                <Badge key={kw} variant="outline" className="text-[10px] font-normal">
                  {kw}
                </Badge>
              ))}
            </div>
          )}
        </div>
        {included && (
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              disabled={position === 0}
              onClick={() => onMove(-1)}
              aria-label="Move up"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              disabled={position === total - 1}
              onClick={() => onMove(1)}
              aria-label="Move down"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={onLock}
              aria-label={locked ? "Unlock" : "Lock"}
            >
              {locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function reorder(ids: string[], id: string, direction: -1 | 1): string[] {
  const index = ids.indexOf(id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= ids.length) return ids;
  const next = [...ids];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/**
 * Evidence shortlist.
 *
 * Entries are pre-sorted by the deterministic ranker, but the ranking is only a
 * default: whatever the user includes and orders here is what generation uses.
 */
export function EvidenceSelector({ profile, ranking, selection, onChange }: Props) {
  const renderGroup = (
    kind: "experienceIds" | "projectIds",
    heading: string,
    ranked: RankingResult["experiences"],
    lookup: (id: string) => { title: string; subtitle: string } | null
  ) => {
    const selected = selection[kind];
    // Selected entries first (in user order), then the rest by relevance.
    const ordered = [
      ...selected,
      ...ranked.map((r) => r.id).filter((id) => !selected.includes(id)),
    ];

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">{heading}</h3>
          <span className="text-xs text-muted-foreground">
            {selected.length} of {ranked.length} selected
          </span>
        </div>
        {ordered.map((id) => {
          const entry = lookup(id);
          const rank = ranked.find((r) => r.id === id);
          if (!entry || !rank) return null;
          const included = selected.includes(id);

          return (
            <Row
              key={id}
              title={entry.title}
              subtitle={entry.subtitle}
              score={rank.score}
              reasons={rank.reasons}
              keywords={rank.matchedKeywords}
              included={included}
              locked={selection.lockedIds.includes(id)}
              position={selected.indexOf(id)}
              total={selected.length}
              onToggle={() =>
                onChange({
                  ...selection,
                  [kind]: included
                    ? selected.filter((x) => x !== id)
                    : [...selected, id],
                })
              }
              onLock={() =>
                onChange({
                  ...selection,
                  lockedIds: selection.lockedIds.includes(id)
                    ? selection.lockedIds.filter((x) => x !== id)
                    : [...selection.lockedIds, id],
                })
              }
              onMove={(direction) =>
                onChange({ ...selection, [kind]: reorder(selected, id, direction) })
              }
            />
          );
        })}
      </div>
    );
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {renderGroup("experienceIds", "Experience", ranking.experiences, (id) => {
        const e = profile.experiences.find((x) => x.id === id);
        return e
          ? {
              title: e.role || "Untitled role",
              subtitle: `${e.company} · ${e.startDate} to ${e.endDate || "Present"} · ${e.evidence.length} evidence`,
            }
          : null;
      })}
      {renderGroup("projectIds", "Projects and competitions", ranking.projects, (id) => {
        const p = profile.projects.find((x) => x.id === id);
        return p
          ? {
              title: p.name || "Untitled project",
              subtitle: [p.date, p.award, `${p.evidence.length} evidence`]
                .filter(Boolean)
                .join(" · "),
            }
          : null;
      })}
    </div>
  );
}
