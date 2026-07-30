import { useState } from "react";
import {
  Loader2,
  Lock,
  RefreshCw,
  Trash2,
  Undo2,
  Unlock,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TagInput } from "@/components/profile/TagInput";
import { regenerateBullet } from "@/lib/applicationApi";
import { humaniseError } from "@/lib/errorMessages";
import { trackEvent } from "@/lib/analytics";
import { findEvidence } from "@/lib/profileModel";
import type {
  CandidateProfile,
  GeneratedResume,
  JobAnalysis,
  TailoredBullet,
} from "@/types/application";

type Style = "shorter" | "technical" | "product" | "analytical" | "regenerate" | "restore";

const STYLE_ACTIONS: Array<{ style: Style; label: string }> = [
  { style: "shorter", label: "Shorter" },
  { style: "technical", label: "More technical" },
  { style: "product", label: "More product" },
  { style: "analytical", label: "More analytical" },
  { style: "regenerate", label: "Regenerate" },
  { style: "restore", label: "Restore verified wording" },
];

interface Props {
  profile: CandidateProfile;
  analysis: JobAnalysis;
  resume: GeneratedResume;
  onChange: (resume: GeneratedResume) => void;
}

/**
 * Left panel of the resume workspace: per-entry bullet controls.
 *
 * Style actions round-trip through the backend so a reworded bullet is re-validated
 * against the evidence bank; a rewrite can change tone but never introduce a fact.
 */
export function ResumeEditor({ profile, analysis, resume, onChange }: Props) {
  const [busy, setBusy] = useState<string | null>(null);

  const bulletsFor = (kind: "experience" | "project", id: string) =>
    kind === "experience"
      ? resume.experienceBullets[id] ?? []
      : resume.projectBullets[id] ?? [];

  const setBullets = (
    kind: "experience" | "project",
    id: string,
    bullets: TailoredBullet[]
  ) => {
    if (kind === "experience") {
      onChange({
        ...resume,
        experienceBullets: { ...resume.experienceBullets, [id]: bullets },
      });
    } else {
      onChange({
        ...resume,
        projectBullets: { ...resume.projectBullets, [id]: bullets },
      });
    }
  };

  const handleStyle = async (
    kind: "experience" | "project",
    entryId: string,
    bullet: TailoredBullet,
    style: Style
  ) => {
    setBusy(bullet.id);
    try {
      const { bullet: next } = await regenerateBullet({
        profile,
        analysis,
        entryKind: kind,
        entryId,
        currentText: bullet.text,
        style,
      });
      setBullets(
        kind,
        entryId,
        bulletsFor(kind, entryId).map((b) =>
          b.id === bullet.id ? { ...next, id: b.id, locked: b.locked } : b
        )
      );
      trackEvent("bullet_regenerated");
    } catch (err) {
      toast.error(humaniseError(err, "Could not rewrite that bullet"));
    } finally {
      setBusy(null);
    }
  };

  const renderEntry = (
    kind: "experience" | "project",
    id: string,
    title: string,
    subtitle: string
  ) => {
    const bullets = bulletsFor(kind, id);

    return (
      <div key={id} className="rounded-xl border border-border bg-card p-3">
        <div className="mb-2">
          <p className="text-sm font-semibold">{title}</p>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>

        {bullets.length === 0 && (
          <p className="rounded-lg border border-dashed border-amber-400/60 p-2 text-xs text-amber-700 dark:text-amber-400">
            No bullet survived claim validation for this entry. Add evidence to it in your
            profile, then regenerate.
          </p>
        )}

        <div className="space-y-2">
          {bullets.map((bullet) => (
            <div key={bullet.id} className="rounded-lg border border-border/70 p-2">
              <Textarea
                value={bullet.text}
                onChange={(e) =>
                  setBullets(
                    kind,
                    id,
                    bullets.map((b) =>
                      b.id === bullet.id ? { ...b, text: e.target.value } : b
                    )
                  )
                }
                className="min-h-[58px] resize-none border-0 bg-transparent p-0 text-sm shadow-none focus-visible:ring-0"
              />

              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Badge variant="outline" className="cursor-help text-[10px] font-normal">
                      {bullet.sourceEvidenceIds.length} source
                      {bullet.sourceEvidenceIds.length === 1 ? "" : "s"}
                    </Badge>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-sm text-xs">
                    <ul className="list-disc space-y-1 pl-4">
                      {bullet.sourceEvidenceIds.map((eid) => (
                        <li key={eid}>{findEvidence(profile, eid)?.statement ?? eid}</li>
                      ))}
                    </ul>
                  </TooltipContent>
                </Tooltip>

                <span className="text-[10px] text-muted-foreground">
                  {bullet.text.trim().split(/\s+/).filter(Boolean).length} words
                </span>

                <div className="ml-auto flex items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0"
                    onClick={() =>
                      setBullets(
                        kind,
                        id,
                        bullets.map((b) =>
                          b.id === bullet.id ? { ...b, locked: !b.locked } : b
                        )
                      )
                    }
                    aria-label={bullet.locked ? "Unlock bullet" : "Lock bullet"}
                  >
                    {bullet.locked ? (
                      <Lock className="h-3 w-3" />
                    ) : (
                      <Unlock className="h-3 w-3" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                    onClick={() =>
                      setBullets(kind, id, bullets.filter((b) => b.id !== bullet.id))
                    }
                    aria-label="Remove bullet"
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>

              <div className="mt-1.5 flex flex-wrap gap-1">
                {STYLE_ACTIONS.map(({ style, label }) => (
                  <Button
                    key={style}
                    variant="outline"
                    size="sm"
                    disabled={busy === bullet.id || bullet.locked}
                    className="h-6 px-2 text-[10px]"
                    onClick={() => void handleStyle(kind, id, bullet, style)}
                  >
                    {busy === bullet.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : style === "restore" ? (
                      <Undo2 className="mr-1 h-3 w-3" />
                    ) : style === "regenerate" ? (
                      <RefreshCw className="mr-1 h-3 w-3" />
                    ) : null}
                    {label}
                  </Button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-border bg-card p-3">
        <h3 className="mb-2 text-sm font-semibold">Profile summary</h3>
        <Textarea
          value={resume.profileSummary ?? ""}
          onChange={(e) => onChange({ ...resume, profileSummary: e.target.value })}
          className="min-h-[76px] resize-none text-sm"
          placeholder="35 to 55 words describing who you are and why you fit this role."
        />
        <p className="mt-1 text-[10px] text-muted-foreground">
          {(resume.profileSummary ?? "").trim().split(/\s+/).filter(Boolean).length} words
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card p-3">
        <h3 className="mb-2 text-sm font-semibold">Skills</h3>
        <div className="space-y-3">
          {resume.skillCategories.map((category) => (
            <div key={category.id}>
              <p className="mb-1 text-xs font-medium">{category.name}</p>
              <TagInput
                values={category.skills}
                onChange={(skills) =>
                  onChange({
                    ...resume,
                    skillCategories: resume.skillCategories.map((c) =>
                      c.id === category.id ? { ...c, skills } : c
                    ),
                  })
                }
              />
            </div>
          ))}
        </div>
      </div>

      <h3 className="pt-1 text-sm font-semibold">Experience</h3>
      {resume.selectedExperienceIds.map((id) => {
        const entry = profile.experiences.find((e) => e.id === id);
        if (!entry) return null;
        return renderEntry(
          "experience",
          id,
          entry.role,
          `${entry.company} · ${entry.startDate} to ${entry.endDate || "Present"}`
        );
      })}

      <h3 className="pt-1 text-sm font-semibold">Projects and competitions</h3>
      {resume.selectedProjectIds.map((id) => {
        const entry = profile.projects.find((p) => p.id === id);
        if (!entry) return null;
        return renderEntry(
          "project",
          id,
          entry.name,
          [entry.date, entry.award].filter(Boolean).join(" · ")
        );
      })}
    </div>
  );
}
