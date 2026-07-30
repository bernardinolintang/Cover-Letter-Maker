import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  Link2,
  Loader2,
  Printer,
  Save,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RequirementMatchTable } from "@/components/application/RequirementMatchTable";
import { EvidenceSelector, type Selection } from "@/components/application/EvidenceSelector";
import { ResumeEditor } from "@/components/application/ResumeEditor";
import { ResumePreview } from "@/components/application/ResumePreview";
import { WarningsPanel } from "@/components/application/WarningsPanel";
import { StepSamplePreview } from "@/components/application/StepSamplePreview";
import { useCandidateProfile } from "@/hooks/useCandidateProfile";
import { applicationRepository } from "@/lib/repository";
import { assessProfile } from "@/lib/profileModel";
import { humaniseError } from "@/lib/errorMessages";
import { trackEvent } from "@/lib/analytics";
import * as api from "@/lib/applicationApi";
import {
  copyToClipboard,
  downloadLatex,
  downloadResumePdf,
  downloadTextFile,
  printResume,
} from "@/lib/resumeExport";
import { downloadCoverLetterPDF } from "@/lib/pdf";
import type {
  Compactness,
  CoverLetterPackResponse,
  GeneratedResume,
  JobAnalysisResponse,
  JobApplication,
  OverriddenWarning,
  ResumeGenerationResponse,
  ValidationWarning,
} from "@/types/application";

/**
 * Steps are addressed by key rather than index because the flow is variable: a
 * resume-only or cover-letter-only run hides whole steps, and index arithmetic
 * across a changing list is how off-by-one navigation bugs get in.
 */
type StepKey =
  | "profile"
  | "job"
  | "match"
  | "evidence"
  | "resume"
  | "letter"
  | "export";

const STEP_LABELS: Record<StepKey, string> = {
  profile: "Profile",
  job: "Job",
  match: "Match",
  evidence: "Select Evidence",
  resume: "Resume",
  letter: "Cover Letter",
  export: "Export",
};

type DocumentTarget = "resume" | "cover-letter" | "both";

function Stepper({
  steps,
  current,
  unlocked,
  completed,
  onSelect,
}: {
  steps: StepKey[];
  current: StepKey;
  unlocked: Set<StepKey>;
  /** Steps whose work has actually been done — not merely walked past. */
  completed: Set<StepKey>;
  onSelect: (step: StepKey) => void;
}) {
  return (
    <ol aria-label="Application steps" className="flex flex-wrap items-center gap-1.5">
      {steps.map((key, index) => {
        // A tick has to mean "this produced something", never "you clicked past
        // it". Deriving it from position marked steps complete that had not run.
        const state =
          key === current ? "current" : completed.has(key) ? "done" : "upcoming";
        const enabled = unlocked.has(key);

        return (
          <li key={key}>
            {/*
              Every step stays clickable even before its data exists. Blocking
              navigation hides what the tool actually produces; the step itself
              explains what is missing and links back to the step that supplies it.
            */}
            <button
              type="button"
              onClick={() => onSelect(key)}
              title={
                enabled ? undefined : `${STEP_LABELS[key]} — nothing to show yet`
              }
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                state === "current"
                  ? "bg-accent text-accent-foreground"
                  : state === "done"
                  ? "bg-muted text-foreground"
                  : enabled
                  ? "text-muted-foreground hover:bg-muted"
                  : "text-muted-foreground/50 hover:bg-muted hover:text-muted-foreground"
              }`}
            >
              <span
                className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] ${
                  state === "done" ? "bg-green-600 text-white" : "bg-background/60"
                }`}
              >
                {state === "done" ? <Check className="h-2.5 w-2.5" /> : index + 1}
              </span>
              {STEP_LABELS[key]}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

const NewApplication = () => {
  const { profile, loading } = useCandidateProfile();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [step, setStep] = useState<StepKey>("profile");
  const [applicationId, setApplicationId] = useState<string | null>(
    searchParams.get("id")
  );

  const [company, setCompany] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [location, setLocation] = useState("");
  const [employmentType, setEmploymentType] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [jobUrl, setJobUrl] = useState("");
  const [deadline, setDeadline] = useState("");
  const [notes, setNotes] = useState("");
  const [targetDocuments, setTargetDocuments] = useState<DocumentTarget>("both");

  const [analysis, setAnalysis] = useState<JobAnalysisResponse | null>(null);
  const [selection, setSelection] = useState<Selection>({
    experienceIds: [],
    projectIds: [],
    lockedIds: [],
  });
  const [resumeResult, setResumeResult] = useState<ResumeGenerationResponse | null>(null);
  const [resume, setResume] = useState<GeneratedResume | null>(null);
  const [letterResult, setLetterResult] = useState<CoverLetterPackResponse | null>(null);
  const [letterText, setLetterText] = useState("");
  const [consistencyWarnings, setConsistencyWarnings] = useState<ValidationWarning[]>([]);
  const [overridden, setOverridden] = useState<OverriddenWarning[]>([]);
  const [compactness, setCompactness] = useState<Compactness>("compact");

  const [mentionAvailability, setMentionAvailability] = useState(false);
  const [mentionWorkAuth, setMentionWorkAuth] = useState(false);
  const [mentionRelocation, setMentionRelocation] = useState(false);
  const [avoidTopics, setAvoidTopics] = useState("");
  const [recipientName, setRecipientName] = useState("");

  const [busy, setBusy] = useState<string | null>(null);

  const includeResume = targetDocuments !== "cover-letter";
  const includeLetter = targetDocuments !== "resume";

  // Resume the saved draft when arriving from the applications list.
  useEffect(() => {
    const id = searchParams.get("id");
    if (!id) return;
    void applicationRepository.get(id).then((saved) => {
      if (!saved) return;
      setApplicationId(saved.id);
      setCompany(saved.company);
      setRoleTitle(saved.roleTitle);
      setLocation(saved.location ?? "");
      setEmploymentType(saved.employmentType ?? "");
      setJobDescription(saved.jobDescription);
      setJobUrl(saved.jobUrl ?? "");
      setDeadline(saved.deadline ?? "");
      setNotes(saved.notes ?? "");
      setOverridden(saved.overriddenWarnings);
      if (saved.analysis && saved.ranking) {
        setAnalysis({
          analysis: saved.analysis,
          matchScore: saved.matchScore ?? 0,
          ranking: saved.ranking,
          warnings: saved.warnings,
        });
      }
      if (saved.resumeVersion) {
        setResume(saved.resumeVersion);
        setSelection({
          experienceIds: saved.resumeVersion.selectedExperienceIds,
          projectIds: saved.resumeVersion.selectedProjectIds,
          lockedIds: [],
        });
      }
      if (saved.coverLetterVersion) {
        setLetterText(saved.coverLetterVersion.text);
      }
      setTargetDocuments(
        saved.resumeVersion && !saved.coverLetterVersion
          ? "resume"
          : !saved.resumeVersion && saved.coverLetterVersion
          ? "cover-letter"
          : "both"
      );
      setStep(saved.resumeVersion ? "resume" : saved.analysis ? "match" : "job");
    });
  }, [searchParams]);

  const status = useMemo(
    () => (profile ? assessProfile(profile) : null),
    [profile]
  );

  const steps = useMemo<StepKey[]>(
    () => [
      "profile",
      "job",
      "match",
      ...(includeResume ? (["evidence", "resume"] as StepKey[]) : []),
      ...(includeLetter ? (["letter"] as StepKey[]) : []),
      "export",
    ],
    [includeResume, includeLetter]
  );

  const unlocked = useMemo(() => {
    const set = new Set<StepKey>(["profile"]);
    if (status?.ready) set.add("job");
    if (analysis) {
      set.add("match");
      set.add("evidence");
    }
    if (includeResume && resume) set.add("resume");
    if (includeLetter && analysis) set.add("letter");
    if (resume || letterText) set.add("export");
    return set;
  }, [status, analysis, resume, letterText, includeResume, includeLetter]);

  const completed = useMemo(() => {
    const set = new Set<StepKey>();
    if (status?.ready) set.add("profile");
    if (jobDescription.trim().length >= 40) set.add("job");
    if (analysis) set.add("match");
    // Selecting evidence is only finished once it has been used to generate.
    if (resume) {
      set.add("evidence");
      set.add("resume");
    }
    if (letterText.trim()) set.add("letter");
    return set;
  }, [status, jobDescription, analysis, resume, letterText]);

  const keywordCoverage = useMemo(() => {
    if (!analysis || !resume) return { covered: [] as string[], missing: [] as string[] };
    const body = [
      resume.profileSummary ?? "",
      ...resume.skillCategories.flatMap((c) => c.skills),
      ...Object.values(resume.experienceBullets).flat().map((b) => b.text),
      ...Object.values(resume.projectBullets).flat().map((b) => b.text),
    ]
      .join(" ")
      .toLowerCase();

    const covered: string[] = [];
    const missing: string[] = [];
    for (const keyword of analysis.analysis.keywords) {
      (body.includes(keyword.toLowerCase()) ? covered : missing).push(keyword);
    }
    return { covered, missing };
  }, [analysis, resume]);

  // Changing the document target can hide the step you are standing on.
  useEffect(() => {
    if (!steps.includes(step)) setStep(steps[0]);
  }, [steps, step]);

  const goNextFrom = useCallback(
    (from: StepKey) => {
      const index = steps.indexOf(from);
      const next = steps[index + 1];
      if (next) setStep(next);
    },
    [steps]
  );

  if (loading || !profile) {
    return (
      <div className="flex h-64 items-center justify-center text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading profile...
      </div>
    );
  }

  const handleFetchUrl = async () => {
    const url = jobUrl.trim();
    if (!url) return;
    setBusy("fetch");
    try {
      const result = await api.fetchJobFromUrl(url);
      setJobDescription(result.text);

      // Page titles are conventionally "Role | Company", so the first segment is
      // the role and the last is the employer. With only one segment we cannot
      // tell which it is, so it goes to the role and the user fills in the rest.
      const segments = (result.title ?? "")
        .split(/\s*[|–—·]\s*|\s+-\s+/)
        .map((s) => s.trim())
        .filter(Boolean);

      if (segments.length && !roleTitle) setRoleTitle(segments[0]);
      if (segments.length > 1 && !company) setCompany(segments[segments.length - 1]);

      toast.success(
        "Imported the posting text. Check the company and role read correctly, then analyse."
      );
    } catch (err) {
      toast.error(
        humaniseError(
          err,
          "Could not read that page. Many job sites render with JavaScript; copy the posting text and paste it instead."
        )
      );
    } finally {
      setBusy(null);
    }
  };

  const handleAnalyse = async () => {
    // A bare link is a paste mistake: analysing it would produce a confident
    // description of a URL rather than of the job.
    if (api.looksLikeBareUrl(jobDescription)) {
      toast.error(
        "That is a link, not a job description. Put it in the Job URL field and press Fetch, or paste the posting text."
      );
      return;
    }
    if (jobDescription.trim().length < 40) {
      toast.error("Paste the full job description first.");
      return;
    }
    setBusy("analyse");
    try {
      const result = await api.analyseJob({
        profile,
        jobDescription,
        company,
        roleTitle,
        location,
        employmentType,
      });
      setAnalysis(result);
      setSelection({
        experienceIds: result.ranking.experiences
          .slice(0, profile.preferences.experienceLimit)
          .map((r) => r.id),
        projectIds: result.ranking.projects
          .slice(0, profile.preferences.projectLimit)
          .map((r) => r.id),
        lockedIds: [],
      });
      trackEvent("job_analysed", {
        match_score: result.matchScore,
        requirements: result.analysis.requirements.length,
      });
      setStep("match");
    } catch (err) {
      toast.error(humaniseError(err, "Job analysis failed"));
    } finally {
      setBusy(null);
    }
  };

  const handleGenerateResume = async () => {
    if (!analysis) return;
    if (selection.experienceIds.length + selection.projectIds.length === 0) {
      toast.error("Select at least one experience or project.");
      return;
    }
    setBusy("resume");
    try {
      const result = await api.generateResume({
        profile,
        analysis: analysis.analysis,
        jobDescription,
        company,
        roleTitle,
        selection: {
          experienceIds: selection.experienceIds,
          projectIds: selection.projectIds,
        },
        preferences: { compactness },
      });
      setResumeResult(result);
      setResume(result.resume);
      trackEvent("resume_generated", {
        experiences: result.resume.selectedExperienceIds.length,
        projects: result.resume.selectedProjectIds.length,
        fits: result.estimate.fits,
      });
      setStep("resume");
    } catch (err) {
      toast.error(humaniseError(err, "Resume generation failed"));
    } finally {
      setBusy(null);
    }
  };

  const handleGenerateLetter = async () => {
    if (!analysis) return;
    setBusy("letter");
    try {
      const result = await api.generateCoverLetter({
        profile,
        analysis: analysis.analysis,
        resume: resume ?? undefined,
        jobDescription,
        company,
        roleTitle,
        recipientName: recipientName || undefined,
        mentionAvailability,
        mentionWorkAuthorisation: mentionWorkAuth,
        mentionRelocation,
        avoidTopics: avoidTopics
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      });
      setLetterResult(result);
      setLetterText(result.coverLetter.text);
      trackEvent("cover_letter_generated", { warnings: result.warnings.length });
      setStep("letter");
    } catch (err) {
      toast.error(humaniseError(err, "Cover letter generation failed"));
    } finally {
      setBusy(null);
    }
  };

  const handleCheckConsistency = async () => {
    if (!resume || !letterText) return;
    setBusy("consistency");
    try {
      const result = await api.checkConsistency({
        profile,
        resume,
        coverLetterText: letterText,
      });
      setConsistencyWarnings(result.warnings);
      toast[result.consistent ? "success" : "warning"](
        result.consistent
          ? "The resume and cover letter agree."
          : `${result.warnings.length} possible contradiction(s) found.`
      );
    } catch (err) {
      toast.error(humaniseError(err, "Consistency check failed"));
    } finally {
      setBusy(null);
    }
  };

  const handleSave = async () => {
    setBusy("save");
    try {
      const payload: Omit<JobApplication, "id" | "createdAt" | "updatedAt"> = {
        profileId: profile.id,
        company,
        roleTitle,
        location,
        employmentType,
        jobDescription,
        jobUrl,
        deadline,
        notes,
        status: resume || letterText ? "drafting" : "interested",
        archived: false,
        analysis: analysis?.analysis,
        matchScore: analysis?.matchScore,
        ranking: analysis?.ranking,
        resumeVersion: resume ?? undefined,
        coverLetterVersion: letterResult
          ? { ...letterResult.coverLetter, text: letterText }
          : undefined,
        warnings: [...(resumeResult?.warnings ?? []), ...consistencyWarnings],
        overriddenWarnings: overridden,
      };

      const saved = applicationId
        ? await applicationRepository.update(applicationId, payload)
        : await applicationRepository.create(payload);

      setApplicationId(saved.id);
      trackEvent("application_saved", { has_resume: Boolean(resume) });
      toast.success("Application saved");
    } catch (err) {
      toast.error(humaniseError(err, "Could not save application"));
    } finally {
      setBusy(null);
    }
  };

  const handleOverride = (warning: ValidationWarning) => {
    setOverridden((prev) => [
      ...prev,
      {
        code: warning.code,
        message: warning.message,
        overriddenAt: new Date().toISOString(),
      },
    ]);
    trackEvent("warning_overridden");
  };

  const exportWarnings: ValidationWarning[] = [
    ...(resumeResult?.warnings ?? []),
    ...(letterResult?.warnings ?? []),
    ...consistencyWarnings,
  ];

  const resumeFilename =
    resume?.suggestedFilename ??
    `${profile.personal.fullName || "Candidate"}_Resume`.replace(/\s+/g, "_");

  const documentPicker = (
    <Select
      value={targetDocuments}
      onValueChange={(value) => setTargetDocuments(value as DocumentTarget)}
    >
      <SelectTrigger className="h-9 w-[16rem]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="both">Resume and cover letter</SelectItem>
        <SelectItem value="resume">Resume only</SelectItem>
        <SelectItem value="cover-letter">Cover letter only</SelectItem>
      </SelectContent>
    </Select>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            Resume and Cover Letter Builder
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Paste one job description and get a requirement match plus whichever
            documents you want, drawn from the same evidence so they cannot disagree.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">
              What do you want to build?
            </Label>
            {documentPicker}
          </div>
          <Button
            variant="outline"
            className="mt-5 gap-1.5"
            onClick={() => void handleSave()}
            disabled={busy === "save" || !company}
          >
            {busy === "save" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save
          </Button>
        </div>
      </div>

      <Stepper
        steps={steps}
        current={step}
        unlocked={unlocked}
        completed={completed}
        onSelect={setStep}
      />

      {step === "profile" && (
        <div className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-lg font-semibold">Profile check</h2>
          {status?.ready ? (
            <>
              <p className="mt-2 flex items-center gap-2 text-sm text-green-700 dark:text-green-400">
                <Check className="h-4 w-4" />
                Your evidence bank is ready ({profile.experiences.length} experiences,{" "}
                {profile.projects.length} projects).
              </p>
              <Button
                className="mt-4 gap-1.5 bg-accent text-accent-foreground hover:bg-accent/90"
                onClick={() => setStep("job")}
              >
                Continue to job details
              </Button>
            </>
          ) : (
            <>
              <p className="mt-2 flex items-start gap-2 text-sm text-amber-700 dark:text-amber-400">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                Your profile is {status?.percent ?? 0}% complete. Still needed:{" "}
                {status?.missing.join(", ")}.
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                Both documents are built only from evidence you have saved, so the
                profile has to come first.
              </p>
              <Button className="mt-4" onClick={() => navigate("/profile")}>
                Go to Candidate Profile
              </Button>
            </>
          )}
        </div>
      )}

      {step === "job" && (
        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Company</Label>
              <Input value={company} onChange={(e) => setCompany(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Exact role title</Label>
              <Input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Location</Label>
              <Input value={location} onChange={(e) => setLocation(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Employment type</Label>
              <Input
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value)}
                placeholder="Internship, Full-time"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs text-muted-foreground">
                Job URL (optional)
              </Label>
              <div className="flex gap-2">
                <Input
                  value={jobUrl}
                  onChange={(e) => setJobUrl(e.target.value)}
                  placeholder="https://careers.company.com/role"
                />
                <Button
                  variant="outline"
                  className="shrink-0 gap-1.5"
                  disabled={busy === "fetch" || !jobUrl.trim()}
                  onClick={() => void handleFetchUrl()}
                >
                  {busy === "fetch" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Link2 className="h-4 w-4" />
                  )}
                  Fetch
                </Button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Deadline (optional)</Label>
              <Input value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs text-muted-foreground">Notes (optional)</Label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">
              Job description (pasted text is the authoritative input)
            </Label>
            <Textarea
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the full posting here..."
              className="min-h-[240px] resize-y text-sm"
            />
          </div>

          <Button
            onClick={() => void handleAnalyse()}
            disabled={busy === "analyse"}
            className="gap-2 bg-accent text-accent-foreground hover:bg-accent/90"
          >
            {busy === "analyse" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Analyse job
          </Button>
        </div>
      )}

      {step === "match" && !analysis && (
        <StepSamplePreview
          step="match"
          title="Match"
          blockedBy="No job has been analysed yet, so there is nothing to compare your evidence against."
          actionLabel="Go to Job and analyse"
          onAction={() => setStep("job")}
        />
      )}

      {step === "match" && analysis && (
        <div className="space-y-4">
          <RequirementMatchTable
            requirements={analysis.analysis.requirements}
            profile={profile}
            matchScore={analysis.matchScore}
          />

          {analysis.analysis.concerns.length > 0 && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
              <h3 className="text-sm font-semibold text-amber-700 dark:text-amber-400">
                Things to be aware of
              </h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-amber-700 dark:text-amber-400">
                {analysis.analysis.concerns.map((concern) => (
                  <li key={concern}>{concern}</li>
                ))}
              </ul>
            </div>
          )}

          <WarningsPanel warnings={analysis.warnings} title="Analysis checks" />

          <Button
            onClick={() => goNextFrom("match")}
            className="gap-1.5 bg-accent text-accent-foreground hover:bg-accent/90"
          >
            {includeResume ? "Choose what to include" : "Continue to cover letter"}
          </Button>
        </div>
      )}

      {step === "evidence" && !analysis && (
        <StepSamplePreview
          step="evidence"
          title="Select Evidence"
          blockedBy="Ranking needs an analysed job to score your experiences against."
          actionLabel="Go to Job and analyse"
          onAction={() => setStep("job")}
        />
      )}

      {step === "evidence" && analysis && (
        <div className="space-y-4">
          <EvidenceSelector
            profile={profile}
            ranking={analysis.ranking}
            selection={selection}
            onChange={setSelection}
          />
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Compactness</Label>
              <Select
                value={compactness}
                onValueChange={(v) => setCompactness(v as Compactness)}
              >
                <SelectTrigger className="w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="comfortable">Comfortable</SelectItem>
                  <SelectItem value="compact">Compact</SelectItem>
                  <SelectItem value="maximum">Maximum one-page fit</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={() => void handleGenerateResume()}
              disabled={busy === "resume"}
              className="mt-5 gap-2 bg-accent text-accent-foreground hover:bg-accent/90"
            >
              {busy === "resume" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Generate resume
            </Button>
          </div>
        </div>
      )}

      {step === "resume" && !(analysis && resume) && (
        <StepSamplePreview
          step="resume"
          title="Resume"
          blockedBy={
            analysis
              ? "No resume has been generated yet."
              : "A resume needs an analysed job first, then a generation pass."
          }
          actionLabel={
            analysis ? "Go to Select Evidence" : "Go to Job and analyse"
          }
          onAction={() => setStep(analysis ? "evidence" : "job")}
        />
      )}

      {step === "resume" && analysis && resume && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,340px)_minmax(0,1fr)_minmax(0,300px)]">
          <div className="max-h-[calc(100vh-220px)] space-y-3 overflow-y-auto pr-1">
            <ResumeEditor
              profile={profile}
              analysis={analysis.analysis}
              resume={resume}
              onChange={setResume}
            />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={resumeResult?.estimate.fits ? "secondary" : "destructive"}>
                {resumeResult?.estimate.fits
                  ? "Fits one page"
                  : "May exceed the page limit"}
              </Badge>
              <span className="text-xs text-muted-foreground">
                estimated {resumeResult?.estimate.lines ?? 0} of{" "}
                {resumeResult?.estimate.budget ?? 0} lines
              </span>
              <Button
                variant="outline"
                size="sm"
                className="ml-auto h-7 gap-1.5 text-xs"
                onClick={() =>
                  printResume({ profile, resume, preferences: { compactness } })
                }
              >
                <Printer className="h-3 w-3" />
                Print preview
              </Button>
            </div>
            <ResumePreview
              profile={profile}
              resume={resume}
              preferences={{ compactness }}
            />
          </div>

          <div className="max-h-[calc(100vh-220px)] space-y-4 overflow-y-auto pr-1">
            <div className="rounded-xl border border-border bg-card p-3">
              <h3 className="mb-2 text-sm font-semibold">Keyword coverage</h3>
              <div className="flex flex-wrap gap-1">
                {keywordCoverage.covered.map((kw) => (
                  <Badge key={kw} variant="secondary" className="text-[10px]">
                    {kw}
                  </Badge>
                ))}
                {keywordCoverage.missing.map((kw) => (
                  <Badge key={kw} variant="outline" className="text-[10px] opacity-60">
                    {kw}
                  </Badge>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Faded keywords are absent. Only add one if you have evidence for it.
              </p>
            </div>

            <WarningsPanel
              warnings={resumeResult?.warnings ?? []}
              overridden={overridden}
              onOverride={handleOverride}
              title="Resume checks"
            />

            <Button
              className="w-full gap-1.5 bg-accent text-accent-foreground hover:bg-accent/90"
              onClick={() => goNextFrom("resume")}
            >
              {includeLetter ? "Continue to cover letter" : "Continue to export"}
            </Button>
          </div>
        </div>
      )}

      {step === "letter" && !analysis && (
        <StepSamplePreview
          step="letter"
          title="Cover Letter"
          blockedBy="The letter is written against an analysed job, so that step has to run first."
          actionLabel="Go to Job and analyse"
          onAction={() => setStep("job")}
        />
      )}

      {step === "letter" && analysis && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
          <div className="space-y-3 rounded-xl border border-border bg-card p-4">
            <h3 className="text-sm font-semibold">Cover letter settings</h3>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Recipient name</Label>
              <Input
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Hiring Team"
              />
            </div>

            <MentionToggle
              label="Mention availability"
              recorded={profile.personal.availability}
              checked={mentionAvailability}
              onChange={setMentionAvailability}
            />
            <MentionToggle
              label="Mention work authorisation"
              recorded={profile.personal.workAuthorisation}
              checked={mentionWorkAuth}
              onChange={setMentionWorkAuth}
            />
            <MentionToggle
              label="Mention relocation"
              checked={mentionRelocation}
              onChange={setMentionRelocation}
            />

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                Do not mention these topics
              </Label>
              <Input
                value={avoidTopics}
                onChange={(e) => setAvoidTopics(e.target.value)}
                placeholder="salary, current employer"
              />
            </div>

            <Button
              className="w-full gap-2 bg-accent text-accent-foreground hover:bg-accent/90"
              disabled={busy === "letter"}
              onClick={() => void handleGenerateLetter()}
            >
              {busy === "letter" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {resume ? "Generate from resume evidence" : "Generate cover letter"}
            </Button>

            {resume && letterText && (
              <Button
                variant="outline"
                className="w-full gap-1.5"
                disabled={busy === "consistency"}
                onClick={() => void handleCheckConsistency()}
              >
                {busy === "consistency" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                Check against resume
              </Button>
            )}

            <WarningsPanel
              warnings={[...(letterResult?.warnings ?? []), ...consistencyWarnings]}
              overridden={overridden}
              onOverride={handleOverride}
              title="Cover letter checks"
            />
          </div>

          <div className="space-y-3">
            <Textarea
              value={letterText}
              onChange={(e) => setLetterText(e.target.value)}
              placeholder="Your generated cover letter will appear here."
              className="min-h-[560px] resize-y whitespace-pre-wrap font-body text-sm leading-relaxed"
            />
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              disabled={!letterText}
              onClick={() => setStep("export")}
            >
              Continue to export
            </Button>
          </div>
        </div>
      )}

      {step === "export" && !resume && !letterText && (
        <StepSamplePreview
          step="export"
          title="Export"
          blockedBy="Nothing has been generated yet, so there is nothing to export."
          actionLabel={analysis ? "Go to Select Evidence" : "Go to Job and analyse"}
          onAction={() => setStep(analysis ? "evidence" : "job")}
        />
      )}

      {step === "export" && (resume || letterText) && (
        <div
          className={`grid gap-4 ${
            includeResume && includeLetter ? "lg:grid-cols-2" : ""
          }`}
        >
          {includeResume && (
            <div className="space-y-3 rounded-xl border border-border bg-card p-5">
              <h3 className="text-sm font-semibold">Resume</h3>
              {!resume ? (
                <p className="text-xs text-muted-foreground">
                  No resume generated yet. Go back to the Select Evidence step.
                </p>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground">
                    Suggested filename:{" "}
                    <span className="font-mono">{resumeFilename}</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      className="gap-1.5 bg-accent text-accent-foreground hover:bg-accent/90"
                      onClick={async () => {
                        await downloadResumePdf({
                          profile,
                          resume,
                          preferences: { compactness },
                          basename: resumeFilename,
                        });
                        trackEvent("pdf_downloaded", { document: 1 });
                        toast.success("Resume PDF downloaded");
                      }}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Resume PDF
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => {
                        downloadLatex(resume.latex, resumeFilename);
                        trackEvent("latex_downloaded");
                        toast.success("LaTeX source downloaded");
                      }}
                    >
                      <FileCode2 className="h-3.5 w-3.5" />
                      Download .tex
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={async () => {
                        await copyToClipboard(resume.latex);
                        trackEvent("latex_copied");
                        toast.success("LaTeX copied to clipboard");
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy LaTeX
                    </Button>
                  </div>
                  <p className="rounded-lg border border-border bg-muted/40 p-2 text-[11px] text-muted-foreground">
                    The PDF is rendered from the on-screen preview, not compiled from
                    LaTeX. For a typeset PDF, compile the downloaded{" "}
                    <span className="font-mono">.tex</span> with pdfLaTeX or Overleaf.
                  </p>

                  <Tabs defaultValue="preview" className="pt-1">
                    <TabsList>
                      <TabsTrigger value="preview">Preview</TabsTrigger>
                      <TabsTrigger value="latex">LaTeX source</TabsTrigger>
                    </TabsList>
                    <TabsContent value="preview" className="mt-3">
                      <div className="max-h-[420px] overflow-auto">
                        <ResumePreview
                          profile={profile}
                          resume={resume}
                          preferences={{ compactness }}
                        />
                      </div>
                    </TabsContent>
                    <TabsContent value="latex" className="mt-3">
                      <pre className="max-h-[420px] overflow-auto rounded-lg border border-border bg-muted/40 p-3 text-[11px] leading-relaxed">
                        {resume.latex}
                      </pre>
                    </TabsContent>
                  </Tabs>
                </>
              )}
            </div>
          )}

          <div className="space-y-3">
            {includeLetter && (
              <div className="space-y-3 rounded-xl border border-border bg-card p-5">
                <h3 className="text-sm font-semibold">Cover letter</h3>
                {!letterText ? (
                  <p className="text-xs text-muted-foreground">
                    No cover letter generated yet. Go back to the Cover Letter step.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        className="gap-1.5 bg-accent text-accent-foreground hover:bg-accent/90"
                        onClick={() => {
                          downloadCoverLetterPDF(
                            letterText,
                            `${
                              letterResult?.coverLetter.suggestedFilename ??
                              "CoverLetter"
                            }.pdf`
                          );
                          trackEvent("pdf_downloaded", { document: 2 });
                        }}
                      >
                        <Download className="h-3.5 w-3.5" />
                        Cover letter PDF
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5"
                        onClick={() =>
                          downloadTextFile(
                            letterText,
                            `${
                              letterResult?.coverLetter.suggestedFilename ??
                              "CoverLetter"
                            }.txt`
                          )
                        }
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Download .txt
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5"
                        onClick={async () => {
                          await copyToClipboard(letterText);
                          toast.success("Cover letter copied");
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </Button>
                    </div>
                    <div className="max-h-[300px] overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-muted/30 p-3 text-xs leading-relaxed">
                      {letterText}
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="rounded-xl border border-border bg-card p-5">
              <WarningsPanel
                warnings={exportWarnings}
                overridden={overridden}
                onOverride={handleOverride}
                title="Before you export"
              />
              <Button
                className="mt-4 w-full gap-1.5"
                variant="outline"
                onClick={() => void handleSave()}
                disabled={busy === "save"}
              >
                {busy === "save" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save this application
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/** Toggle that shows the exact recorded wording, or warns that none exists. */
function MentionToggle({
  label,
  recorded,
  checked,
  onChange,
}: {
  label: string;
  recorded?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <Label className="text-xs">{label}</Label>
        {recorded?.trim() ? (
          <p className="text-[10px] text-muted-foreground">"{recorded}"</p>
        ) : (
          <p className="text-[10px] text-amber-600 dark:text-amber-400">
            Nothing recorded in your profile
          </p>
        )}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

export default NewApplication;
