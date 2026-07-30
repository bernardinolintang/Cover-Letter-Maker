import { AlertTriangle, CheckCircle2, CircleDashed } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type {
  CandidateProfile,
  MatchLevel,
  RequirementMatch,
} from "@/types/application";
import { findEvidence } from "@/lib/profileModel";

const LEVEL_STYLE: Record<MatchLevel, { label: string; className: string; Icon: typeof CheckCircle2 }> = {
  strong: {
    label: "Strong",
    className: "border-green-500/40 bg-green-500/10 text-green-700 dark:text-green-400",
    Icon: CheckCircle2,
  },
  partial: {
    label: "Partial",
    className: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
    Icon: CircleDashed,
  },
  missing: {
    label: "Missing",
    className: "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400",
    Icon: AlertTriangle,
  },
};

interface Props {
  requirements: RequirementMatch[];
  profile: CandidateProfile;
  matchScore: number;
}

/**
 * Requirement-by-requirement comparison.
 *
 * The score is shown as directional coverage, never as a chance of being hired —
 * the wording matters because a number in a box invites exactly that reading.
 */
export function RequirementMatchTable({ requirements, profile, matchScore }: Props) {
  const counts = requirements.reduce(
    (acc, req) => ({ ...acc, [req.matchLevel]: (acc[req.matchLevel] ?? 0) + 1 }),
    {} as Record<MatchLevel, number>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4">
        <div>
          <div className="text-2xl font-semibold">{matchScore}%</div>
          <Tooltip>
            <TooltipTrigger asChild>
              <p className="cursor-help text-xs text-muted-foreground underline decoration-dotted">
                requirement coverage
              </p>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs text-xs">
              Weighted share of the posting's requirements your evidence covers, with
              mandatory requirements counting double. It is a directional aid for
              deciding what to emphasise, not an estimate of your chances.
            </TooltipContent>
          </Tooltip>
        </div>
        <div className="flex flex-wrap gap-2">
          {(["strong", "partial", "missing"] as MatchLevel[]).map((level) => (
            <Badge key={level} variant="outline" className={LEVEL_STYLE[level].className}>
              {counts[level] ?? 0} {LEVEL_STYLE[level].label.toLowerCase()}
            </Badge>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Requirement</th>
              <th className="px-3 py-2 text-left font-medium">Importance</th>
              <th className="px-3 py-2 text-left font-medium">Match</th>
              <th className="px-3 py-2 text-left font-medium">Evidence</th>
              <th className="px-3 py-2 text-left font-medium">Show in</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {requirements.map((req, index) => {
              const { className, Icon, label } = LEVEL_STYLE[req.matchLevel];
              return (
                <tr key={`${req.requirement}-${index}`} className="align-top">
                  <td className="px-3 py-2.5">
                    <div className="font-medium">{req.requirement}</div>
                    {req.explanation && (
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {req.explanation}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge
                      variant={req.importance === "mandatory" ? "default" : "secondary"}
                      className="text-[10px]"
                    >
                      {req.importance}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge variant="outline" className={`gap-1 text-[10px] ${className}`}>
                      <Icon className="h-3 w-3" />
                      {label}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5">
                    {req.evidenceIds.length === 0 ? (
                      <span className="text-xs text-muted-foreground">
                        No supporting evidence saved
                      </span>
                    ) : (
                      <ul className="space-y-1">
                        {req.evidenceIds.map((id) => (
                          <li key={id} className="text-xs text-muted-foreground">
                            {findEvidence(profile, id)?.statement ?? id}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-xs capitalize text-muted-foreground">
                    {req.recommendedSection === "none" ? "—" : req.recommendedSection}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
