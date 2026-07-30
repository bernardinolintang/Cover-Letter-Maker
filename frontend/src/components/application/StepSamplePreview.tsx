import { AlertCircle, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { RequirementMatchTable } from "./RequirementMatchTable";
import { EvidenceSelector } from "./EvidenceSelector";
import { ResumePreview } from "./ResumePreview";
import { WarningsPanel } from "./WarningsPanel";
import {
  SAMPLE_ANALYSIS,
  SAMPLE_COVER_LETTER,
  SAMPLE_MATCH_SCORE,
  SAMPLE_PROFILE,
  SAMPLE_RANKING,
  SAMPLE_RESUME,
  SAMPLE_SELECTION,
} from "@/lib/sampleApplication";

export type PreviewStep = "match" | "evidence" | "resume" | "letter" | "export";

interface Props {
  step: PreviewStep;
  title: string;
  blockedBy: string;
  actionLabel: string;
  onAction: () => void;
}

const noop = () => {};

/**
 * Shows a step's real layout, rendered on fictional data, before the user has run
 * anything.
 *
 * The components are the production ones — a mock-up would drift from the real
 * thing — but the whole preview is inert (`pointer-events-none`) and banner-wrapped,
 * because this is a tool about not fabricating claims and invented content must
 * never be mistakable for the user's own evidence.
 */
export function StepSamplePreview({
  step,
  title,
  blockedBy,
  actionLabel,
  onAction,
}: Props) {
  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-1 flex items-start gap-2 text-sm text-amber-700 dark:text-amber-400">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {blockedBy}
        </p>
        <Button className="mt-3 gap-1.5" onClick={onAction}>
          {actionLabel}
        </Button>
      </div>

      <div className="relative overflow-hidden rounded-xl border-2 border-dashed border-border">
        <div className="flex items-center gap-2 border-b border-border bg-muted/60 px-4 py-2">
          <Eye className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-xs font-medium text-muted-foreground">
            Example layout below
          </span>
          <Badge variant="outline" className="text-[10px] uppercase tracking-wide">
            Sample data, not yours
          </Badge>
        </div>

        {/*
          Inert by construction: the sample buttons carry no handlers, the textarea
          is read-only and the selector's onChange is a no-op, so nothing here can
          be edited or fire a request. It stays in the accessibility tree on
          purpose — a screen reader user needs this explanation as much as anyone.
        */}
        <div
          className="pointer-events-none select-none p-4"
          data-testid="sample-preview"
        >
          <SampleBody step={step} />
        </div>
      </div>
    </div>
  );
}

function SampleBody({ step }: { step: PreviewStep }) {
  if (step === "match") {
    return (
      <RequirementMatchTable
        requirements={SAMPLE_ANALYSIS.requirements}
        profile={SAMPLE_PROFILE}
        matchScore={SAMPLE_MATCH_SCORE}
      />
    );
  }

  if (step === "evidence") {
    return (
      <EvidenceSelector
        profile={SAMPLE_PROFILE}
        ranking={SAMPLE_RANKING}
        selection={SAMPLE_SELECTION}
        onChange={noop}
      />
    );
  }

  if (step === "resume") {
    return (
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,280px)]">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge variant="secondary">Fits one page</Badge>
            <span className="text-xs text-muted-foreground">
              estimated 41 of 53 lines
            </span>
          </div>
          <div className="max-h-[560px] overflow-hidden">
            <ResumePreview profile={SAMPLE_PROFILE} resume={SAMPLE_RESUME} />
          </div>
        </div>
        <div className="space-y-3">
          <div className="rounded-xl border border-border bg-card p-3">
            <h3 className="mb-2 text-sm font-semibold">Keyword coverage</h3>
            <div className="flex flex-wrap gap-1">
              {["Python", "SQL", "fraud", "feature engineering"].map((kw) => (
                <Badge key={kw} variant="secondary" className="text-[10px]">
                  {kw}
                </Badge>
              ))}
              <Badge variant="outline" className="text-[10px] opacity-60">
                Kubernetes
              </Badge>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">
              Faded keywords are absent. Only add one if you have evidence for it.
            </p>
          </div>
          <WarningsPanel
            title="Resume checks"
            warnings={[
              {
                code: "unsupported-technology",
                severity: "warning",
                message:
                  'Data Science Intern at Acme Analytics: mentions "Kubernetes" from the job description, but your profile has no evidence of it.',
              },
              {
                code: "bullet-long",
                severity: "info",
                message:
                  "Product Analyst Intern at Brightpath Labs: 36 words is above the preferred 35-word length.",
              },
            ]}
          />
        </div>
      </div>
    );
  }

  if (step === "letter") {
    return (
      <div className="grid gap-4 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        <div className="space-y-3 rounded-xl border border-border bg-card p-4">
          <h3 className="text-sm font-semibold">Cover letter settings</h3>
          <p className="text-xs text-muted-foreground">
            Recipient name, plus toggles for availability, work authorisation and
            relocation. Each toggle shows the exact wording recorded in your profile,
            or warns that nothing is recorded.
          </p>
          <WarningsPanel
            title="Cover letter checks"
            warnings={[
              {
                code: "unsupported-metric",
                severity: "warning",
                message:
                  'Paragraph 3 states "60", which does not appear in your saved evidence.',
              },
            ]}
          />
        </div>
        <Textarea
          readOnly
          value={SAMPLE_COVER_LETTER}
          className="min-h-[420px] resize-none whitespace-pre-wrap font-body text-sm leading-relaxed"
        />
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3 rounded-xl border border-border bg-card p-5">
        <h3 className="text-sm font-semibold">Resume</h3>
        <p className="text-xs text-muted-foreground">
          Suggested filename:{" "}
          <span className="font-mono">{SAMPLE_RESUME.suggestedFilename}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" className="bg-accent text-accent-foreground">
            Resume PDF
          </Button>
          <Button variant="outline" size="sm">
            Download .tex
          </Button>
          <Button variant="outline" size="sm">
            Copy LaTeX
          </Button>
        </div>
        <p className="rounded-lg border border-border bg-muted/40 p-2 text-[11px] text-muted-foreground">
          The PDF is rendered from the on-screen preview, not compiled from LaTeX. For
          a typeset PDF, compile the downloaded .tex with pdfLaTeX or Overleaf.
        </p>
      </div>
      <div className="space-y-3 rounded-xl border border-border bg-card p-5">
        <h3 className="text-sm font-semibold">Cover letter</h3>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" className="bg-accent text-accent-foreground">
            Cover letter PDF
          </Button>
          <Button variant="outline" size="sm">
            Download .txt
          </Button>
          <Button variant="outline" size="sm">
            Copy
          </Button>
        </div>
        <div className="max-h-[200px] overflow-hidden whitespace-pre-wrap rounded-lg border border-border bg-muted/30 p-3 text-xs leading-relaxed">
          {SAMPLE_COVER_LETTER}
        </div>
      </div>
    </div>
  );
}
