import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Loader2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TagInput } from "@/components/profile/TagInput";
import { EvidenceList } from "@/components/profile/EvidenceList";
import { ResumeImportCard } from "@/components/profile/ResumeImportCard";
import { useCandidateProfile } from "@/hooks/useCandidateProfile";
import { extractTextFromFile } from "@/lib/fileTextExtractor";
import { parseProfileDocument } from "@/lib/applicationApi";
import { loadProfile as loadLegacyProfile } from "@/lib/profile";
import { trackEvent } from "@/lib/analytics";
import { humaniseError } from "@/lib/errorMessages";
import {
  assessProfile,
  buildProfileBrief,
  countVerified,
  exportProfileJson,
  fromLegacyProfile,
  importProfileJson,
  mergeDraft,
  newEducation,
  newExperience,
  newProject,
  newSkillCategory,
  verifyAll,
} from "@/lib/profileModel";
import type {
  CandidateProfile,
  Compactness,
  EducationEntry,
  ExperienceEntry,
  ProjectEntry,
} from "@/types/application";

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  // Every Field renders a visible <Label>, but with no `htmlFor` it was never
  // programmatically associated with the control it describes — invisible in the
  // UI, but it means a screen reader announces the input with no name at all.
  // Cloning an id onto the single child (Input/Textarea/etc.) fixes every call
  // site at once; controls that do not forward `id` to a real DOM node just
  // ignore the extra prop.
  const id = useId();
  const control =
    isValidElement<{ id?: string }>(children) && typeof children.type !== "string"
      ? cloneElement(children, { id })
      : children;

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </Label>
      {control}
      {hint && <p className="text-[11px] text-muted-foreground/80">{hint}</p>}
    </div>
  );
}

function EntryCard({
  title,
  subtitle,
  verified,
  onVerifiedChange,
  onDelete,
  children,
}: {
  title: string;
  subtitle?: string;
  verified: boolean;
  onVerifiedChange: (value: boolean) => void;
  onDelete: () => void;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">{title || "Untitled entry"}</p>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Switch checked={verified} onCheckedChange={onVerifiedChange} />
            Confirmed
          </label>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
            onClick={onDelete}
            aria-label="Delete entry"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

interface ImportSummary {
  education: number;
  experiences: number;
  projects: number;
  skills: number;
  evidence: number;
}

const CandidateProfilePage = () => {
  const { profile, setProfile, save, loading } = useCandidateProfile();
  const [saving, setSaving] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [tab, setTab] = useState("personal");
  const [lastImport, setLastImport] = useState<ImportSummary | null>(null);

  // Autosave state. `dirty` is the only thing that can make data loss possible:
  // every edit sets it, and the debounced effect below clears it once persisted.
  // Explicit clicks on "Save profile" exist for reassurance, not as the only path
  // to persistence — this page is the one place a lost field costs real rework.
  type SaveState = "saved" | "unsaved" | "saving" | "error";
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const dirtyRef = useRef(false);

  useEffect(() => {
    if (!profile || !dirtyRef.current) return;

    setSaveState("unsaved");
    const timer = setTimeout(async () => {
      setSaveState("saving");
      try {
        await save(profile);
        dirtyRef.current = false;
        setSaveState("saved");
      } catch {
        // Left dirty on purpose: the next edit or the manual button will retry,
        // and the status text keeps saying "unsaved" instead of falsely "saved".
        setSaveState("error");
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, 900);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  // Covers the gap the debounce leaves open: closing the tab or navigating away
  // inside that 900ms window, or while a save is still in flight.
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  if (loading || !profile) {
    return (
      <div className="flex h-64 items-center justify-center text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading profile...
      </div>
    );
  }

  const patch = (updates: Partial<CandidateProfile>) => {
    dirtyRef.current = true;
    setProfile({ ...profile, ...updates });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await save(profile);
      dirtyRef.current = false;
      setSaveState("saved");
      const status = assessProfile(profile);
      if (status.ready) trackEvent("profile_completed", { percent: status.percent });
      toast.success("Profile saved");
    } catch (err) {
      toast.error(humaniseError(err, "Could not save profile"));
    } finally {
      setSaving(false);
    }
  };

  const runParse = async (text: string) => {
    if (text.trim().length < 20) {
      toast.error("Provide at least 20 characters of resume text.");
      return;
    }
    setParsing(true);
    try {
      const draft = await parseProfileDocument(text);
      const merged = mergeDraft(profile, draft, "append");

      const evidence =
        draft.experiences.reduce((n, e) => n + e.evidence.length, 0) +
        draft.projects.reduce((n, p) => n + p.evidence.length, 0);

      // Persist immediately — losing a parse to an accidental navigation is the
      // most annoying way to lose work on this page.
      await save(merged);
      setLastImport({
        education: draft.education.length,
        experiences: draft.experiences.length,
        projects: draft.projects.length,
        skills: draft.skills.length,
        evidence,
      });
      // Land on the section with the most to review.
      setTab(
        draft.experiences.length
          ? "experience"
          : draft.projects.length
          ? "projects"
          : "personal"
      );

      trackEvent("profile_imported", {
        experiences: draft.experiences.length,
        projects: draft.projects.length,
        evidence,
      });
      toast.success(
        `Imported ${draft.experiences.length} experience(s), ${draft.projects.length} project(s) and ${evidence} evidence statement(s).`
      );
    } catch (err) {
      toast.error(humaniseError(err, "Could not parse that document"));
    } finally {
      setParsing(false);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await extractTextFromFile(file);
      if (text.trim().length < 40) {
        toast.error(
          "Almost no text came out of that file. Scanned or image-only PDFs cannot be read; try a text-based export or paste the text instead."
        );
        return;
      }
      await runParse(text);
    } catch (err) {
      toast.error(humaniseError(err, "Could not read that file"));
    }
  };

  const handleImportLegacy = async () => {
    const legacy = loadLegacyProfile();
    if (!legacy.name && !legacy.experiences.length) {
      toast.error("No previous CoverCraft profile was found in this browser.");
      return;
    }
    // Persisted immediately, like the resume-parse import: a bulk import is easy
    // to mistake for already being saved, since the screen visibly changes.
    await save(fromLegacyProfile(legacy));
    dirtyRef.current = false;
    setSaveState("saved");
    toast.success(
      "Imported your previous profile. Descriptions became evidence statements — split them up and confirm each one."
    );
  };

  const handleImportJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      await save(importProfileJson(await file.text()));
      dirtyRef.current = false;
      setSaveState("saved");
      toast.success("Profile imported from JSON");
    } catch (err) {
      toast.error(humaniseError(err, "Invalid profile file"));
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([exportProfileJson(profile)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "covercraft-profile.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const status = assessProfile(profile);
  const evidenceCount = countVerified(profile);

  const updateEducation = (id: string, updates: Partial<EducationEntry>) =>
    patch({
      education: profile.education.map((e) => (e.id === id ? { ...e, ...updates } : e)),
    });
  const updateExperience = (id: string, updates: Partial<ExperienceEntry>) =>
    patch({
      experiences: profile.experiences.map((e) =>
        e.id === id ? { ...e, ...updates } : e
      ),
    });
  const updateProject = (id: string, updates: Partial<ProjectEntry>) =>
    patch({
      projects: profile.projects.map((p) => (p.id === id ? { ...p, ...updates } : p)),
    });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            Candidate Profile
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Your verified evidence bank. Every claim a generated resume or cover letter
            makes has to trace back to something saved here, so this is the one place
            you describe your experience.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={async () => {
              await navigator.clipboard.writeText(buildProfileBrief(profile));
              toast.success(
                "Profile copied as a brief. Paste it into ChatGPT or Claude as context."
              );
            }}
          >
            <ClipboardCopy className="h-3.5 w-3.5" />
            Copy for ChatGPT / Claude
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportJson} className="gap-1.5">
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </Button>
          <Button onClick={handleSave} disabled={saving} className="gap-1.5 bg-accent text-accent-foreground hover:bg-accent/90">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save profile
          </Button>
        </div>
      </div>

      {/*
        Edits autosave ~900ms after you stop typing, but that is invisible unless
        something says so — this is the actual fix for "did my data save": you can
        see it happen instead of having to trust it.
      */}
      <div
        className="flex items-center gap-1.5 text-xs text-muted-foreground"
        role="status"
      >
        {saveState === "saved" && (
          <>
            <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
            All changes saved
          </>
        )}
        {saveState === "unsaved" && (
          <>
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Unsaved changes — saving shortly
          </>
        )}
        {saveState === "saving" && (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Saving...
          </>
        )}
        {saveState === "error" && (
          <>
            <AlertCircle className="h-3.5 w-3.5 text-destructive" />
            Could not save automatically. Click "Save profile" above.
          </>
        )}
      </div>

      <div className="rounded-xl border border-border bg-card p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-medium">
            {status.ready ? (
              <CheckCircle2 className="h-4 w-4 text-green-600" />
            ) : (
              <AlertCircle className="h-4 w-4 text-amber-500" />
            )}
            Profile readiness: {status.percent}%
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="secondary" className="text-xs">
              {evidenceCount.verified} of {evidenceCount.total} statements confirmed
            </Badge>
            {evidenceCount.total > evidenceCount.verified && (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 text-xs"
                onClick={() => patch(verifyAll(profile))}
              >
                Confirm all
              </Button>
            )}
          </div>
        </div>
        <Progress value={status.percent} className="h-1.5" />
        {status.missing.length > 0 && (
          <p className="mt-2 text-xs text-muted-foreground">
            Still needed: {status.missing.join(", ")}
          </p>
        )}
      </div>

      <ResumeImportCard
        parsing={parsing}
        emptyProfile={
          profile.experiences.length + profile.projects.length + profile.education.length === 0
        }
        onFile={(file) => void handleFile(file)}
        onText={(text) => void runParse(text)}
        onImportLegacy={handleImportLegacy}
        onImportJson={(file) => void handleImportJson(file)}
      />

      {lastImport && (
        <div className="rounded-xl border border-green-500/40 bg-green-500/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-green-700 dark:text-green-400">
              Imported {lastImport.education} education,{" "}
              {lastImport.experiences} experience, {lastImport.projects} project and{" "}
              {lastImport.skills} skill entries ({lastImport.evidence} evidence
              statements).
            </p>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() => setLastImport(null)}
            >
              Dismiss
            </Button>
          </div>
          <p className="mt-1 text-xs text-green-700/80 dark:text-green-400/80">
            All of it is unconfirmed. Check the wording and any figures in each tab
            below, then confirm — only confirmed facts are safe to build documents from.
          </p>
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex h-auto flex-wrap justify-start">
          <TabsTrigger value="personal">Personal</TabsTrigger>
          <TabsTrigger value="education">Education ({profile.education.length})</TabsTrigger>
          <TabsTrigger value="experience">Experience ({profile.experiences.length})</TabsTrigger>
          <TabsTrigger value="projects">Projects ({profile.projects.length})</TabsTrigger>
          <TabsTrigger value="skills">Skills ({profile.skills.length})</TabsTrigger>
          <TabsTrigger value="preferences">Preferences</TabsTrigger>
        </TabsList>

        <TabsContent value="personal" className="mt-4">
          <div className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Full name">
              <Input
                value={profile.personal.fullName}
                onChange={(e) =>
                  patch({ personal: { ...profile.personal, fullName: e.target.value } })
                }
              />
            </Field>
            <Field label="Email">
              <Input
                type="email"
                value={profile.personal.email}
                onChange={(e) =>
                  patch({ personal: { ...profile.personal, email: e.target.value } })
                }
              />
            </Field>
            <Field label="Phone">
              <Input
                value={profile.personal.phone ?? ""}
                onChange={(e) =>
                  patch({ personal: { ...profile.personal, phone: e.target.value } })
                }
              />
            </Field>
            <Field label="Location">
              <Input
                value={profile.personal.location ?? ""}
                onChange={(e) =>
                  patch({ personal: { ...profile.personal, location: e.target.value } })
                }
              />
            </Field>
            <Field label="LinkedIn">
              <Input
                value={profile.personal.linkedin ?? ""}
                placeholder="https://linkedin.com/in/you"
                onChange={(e) =>
                  patch({ personal: { ...profile.personal, linkedin: e.target.value } })
                }
              />
            </Field>
            <Field label="GitHub">
              <Input
                value={profile.personal.github ?? ""}
                placeholder="https://github.com/you"
                onChange={(e) =>
                  patch({ personal: { ...profile.personal, github: e.target.value } })
                }
              />
            </Field>
            <Field label="Portfolio website">
              <Input
                value={profile.personal.website ?? ""}
                onChange={(e) =>
                  patch({ personal: { ...profile.personal, website: e.target.value } })
                }
              />
            </Field>
            <Field
              label="Availability"
              hint="Used verbatim when a cover letter mentions availability."
            >
              <Input
                value={profile.personal.availability ?? ""}
                placeholder="Available from 5 January 2027"
                onChange={(e) =>
                  patch({
                    personal: { ...profile.personal, availability: e.target.value },
                  })
                }
              />
            </Field>
            <Field
              label="Work authorisation"
              hint="Never inferred. Only mentioned if you record it here and ask for it."
            >
              <Input
                value={profile.personal.workAuthorisation ?? ""}
                placeholder="Singapore Student Pass"
                onChange={(e) =>
                  patch({
                    personal: {
                      ...profile.personal,
                      workAuthorisation: e.target.value,
                    },
                  })
                }
              />
            </Field>
          </div>
        </TabsContent>

        <TabsContent value="education" className="mt-4 space-y-3">
          {profile.education.map((entry) => (
            <EntryCard
              key={entry.id}
              title={entry.institution}
              subtitle={[entry.degree, entry.field].filter(Boolean).join(", ")}
              verified={entry.verified}
              onVerifiedChange={(verified) => updateEducation(entry.id, { verified })}
              onDelete={() =>
                patch({ education: profile.education.filter((e) => e.id !== entry.id) })
              }
            >
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Institution">
                  <Input
                    value={entry.institution}
                    onChange={(e) => updateEducation(entry.id, { institution: e.target.value })}
                  />
                </Field>
                <Field label="Location">
                  <Input
                    value={entry.location ?? ""}
                    onChange={(e) => updateEducation(entry.id, { location: e.target.value })}
                  />
                </Field>
                <Field label="Degree">
                  <Input
                    value={entry.degree}
                    onChange={(e) => updateEducation(entry.id, { degree: e.target.value })}
                  />
                </Field>
                <Field label="Major / field">
                  <Input
                    value={entry.field ?? ""}
                    onChange={(e) => updateEducation(entry.id, { field: e.target.value })}
                  />
                </Field>
                <Field label="Start date">
                  <Input
                    value={entry.startDate ?? ""}
                    placeholder="Aug 2023"
                    onChange={(e) => updateEducation(entry.id, { startDate: e.target.value })}
                  />
                </Field>
                <Field label="Expected graduation">
                  <Input
                    value={entry.expectedGraduation ?? ""}
                    placeholder="May 2027"
                    onChange={(e) =>
                      updateEducation(entry.id, { expectedGraduation: e.target.value })
                    }
                  />
                </Field>
                <Field label="GPA (optional)">
                  <Input
                    value={entry.gpa ?? ""}
                    onChange={(e) => updateEducation(entry.id, { gpa: e.target.value })}
                  />
                </Field>
              </div>
              <TagInput
                label="Relevant coursework (optional)"
                values={entry.coursework}
                onChange={(coursework) => updateEducation(entry.id, { coursework })}
                placeholder="Machine Learning, Data Engineering"
              />
            </EntryCard>
          ))}
          <Button
            variant="outline"
            className="gap-1.5"
            onClick={() => patch({ education: [...profile.education, newEducation()] })}
          >
            <Plus className="h-4 w-4" />
            Add education
          </Button>
        </TabsContent>

        <TabsContent value="experience" className="mt-4 space-y-3">
          {profile.experiences.map((entry) => (
            <EntryCard
              key={entry.id}
              title={entry.role}
              subtitle={[entry.company, entry.startDate && `${entry.startDate} to ${entry.endDate || "Present"}`]
                .filter(Boolean)
                .join(" · ")}
              verified={entry.verified}
              onVerifiedChange={(verified) => updateExperience(entry.id, { verified })}
              onDelete={() =>
                patch({ experiences: profile.experiences.filter((e) => e.id !== entry.id) })
              }
            >
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Company">
                  <Input
                    value={entry.company}
                    onChange={(e) => updateExperience(entry.id, { company: e.target.value })}
                  />
                </Field>
                <Field label="Exact role title" hint="Never rewritten by the AI.">
                  <Input
                    value={entry.role}
                    onChange={(e) => updateExperience(entry.id, { role: e.target.value })}
                  />
                </Field>
                <Field label="Location">
                  <Input
                    value={entry.location ?? ""}
                    onChange={(e) => updateExperience(entry.id, { location: e.target.value })}
                  />
                </Field>
                <Field label="Start date">
                  <Input
                    value={entry.startDate}
                    placeholder="May 2025"
                    onChange={(e) => updateExperience(entry.id, { startDate: e.target.value })}
                  />
                </Field>
                <Field label="End date" hint="Leave blank for a current role.">
                  <Input
                    value={entry.endDate}
                    placeholder="Aug 2025"
                    onChange={(e) => updateExperience(entry.id, { endDate: e.target.value })}
                  />
                </Field>
              </div>
              <Field label="Raw description (optional)">
                <Textarea
                  value={entry.rawDescription ?? ""}
                  onChange={(e) =>
                    updateExperience(entry.id, { rawDescription: e.target.value })
                  }
                  className="min-h-[60px] resize-none text-sm"
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-3">
                <TagInput
                  label="Technologies"
                  values={entry.technologies}
                  onChange={(technologies) => updateExperience(entry.id, { technologies })}
                  placeholder="Python, Snowflake"
                />
                <TagInput
                  label="Skills demonstrated"
                  values={entry.skills}
                  onChange={(skills) => updateExperience(entry.id, { skills })}
                  placeholder="Feature engineering"
                />
                <TagInput
                  label="Product or business domain"
                  values={entry.domains}
                  onChange={(domains) => updateExperience(entry.id, { domains })}
                  placeholder="Risk, Payments"
                />
              </div>
              <EvidenceList
                evidence={entry.evidence}
                onChange={(evidence) => updateExperience(entry.id, { evidence })}
              />
            </EntryCard>
          ))}
          <Button
            variant="outline"
            className="gap-1.5"
            onClick={() => patch({ experiences: [...profile.experiences, newExperience()] })}
          >
            <Plus className="h-4 w-4" />
            Add experience
          </Button>
        </TabsContent>

        <TabsContent value="projects" className="mt-4 space-y-3">
          {profile.projects.map((entry) => (
            <EntryCard
              key={entry.id}
              title={entry.name}
              subtitle={[entry.role, entry.award].filter(Boolean).join(" · ")}
              verified={entry.verified}
              onVerifiedChange={(verified) => updateProject(entry.id, { verified })}
              onDelete={() =>
                patch({ projects: profile.projects.filter((p) => p.id !== entry.id) })
              }
            >
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Project name">
                  <Input
                    value={entry.name}
                    onChange={(e) => updateProject(entry.id, { name: e.target.value })}
                  />
                </Field>
                <Field label="Date">
                  <Input
                    value={entry.date ?? ""}
                    placeholder="Jan 2025"
                    onChange={(e) => updateProject(entry.id, { date: e.target.value })}
                  />
                </Field>
                <Field label="Your role">
                  <Input
                    value={entry.role ?? ""}
                    onChange={(e) => updateProject(entry.id, { role: e.target.value })}
                  />
                </Field>
                <Field label="Award or ranking" hint="Recorded exactly; never invented.">
                  <Input
                    value={entry.award ?? ""}
                    placeholder="2nd place among 87 teams"
                    onChange={(e) => updateProject(entry.id, { award: e.target.value })}
                  />
                </Field>
                <Field label="Link">
                  <Input
                    value={entry.link ?? ""}
                    onChange={(e) => updateProject(entry.id, { link: e.target.value })}
                  />
                </Field>
              </div>
              <Field label="Problem">
                <Textarea
                  value={entry.problem ?? ""}
                  onChange={(e) => updateProject(entry.id, { problem: e.target.value })}
                  className="min-h-[54px] resize-none text-sm"
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <TagInput
                  label="Actions"
                  values={entry.actions}
                  onChange={(actions) => updateProject(entry.id, { actions })}
                  placeholder="Engineered features"
                />
                <TagInput
                  label="Results"
                  values={entry.results}
                  onChange={(results) => updateProject(entry.id, { results })}
                  placeholder="Placed 2nd among 87 teams"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <TagInput
                  label="Technologies"
                  values={entry.technologies}
                  onChange={(technologies) => updateProject(entry.id, { technologies })}
                />
                <TagInput
                  label="Skills demonstrated"
                  values={entry.skills}
                  onChange={(skills) => updateProject(entry.id, { skills })}
                />
              </div>
              <EvidenceList
                evidence={entry.evidence}
                onChange={(evidence) => updateProject(entry.id, { evidence })}
              />
            </EntryCard>
          ))}
          <Button
            variant="outline"
            className="gap-1.5"
            onClick={() => patch({ projects: [...profile.projects, newProject()] })}
          >
            <Plus className="h-4 w-4" />
            Add project
          </Button>
        </TabsContent>

        <TabsContent value="skills" className="mt-4 space-y-3">
          <p className="text-xs text-muted-foreground">
            Only skills listed here can appear on a resume. A skill in a job description
            is not evidence that you have it.
          </p>
          {profile.skills.map((category) => (
            <div key={category.id} className="rounded-xl border border-border bg-card p-4">
              <div className="mb-3 flex items-center gap-2">
                <Input
                  value={category.name}
                  placeholder="Category name, e.g. Data Analytics"
                  onChange={(e) =>
                    patch({
                      skills: profile.skills.map((c) =>
                        c.id === category.id ? { ...c, name: e.target.value } : c
                      ),
                    })
                  }
                  className="h-8 max-w-sm text-sm font-medium"
                />
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-auto h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                  onClick={() =>
                    patch({ skills: profile.skills.filter((c) => c.id !== category.id) })
                  }
                  aria-label="Delete category"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
              <TagInput
                values={category.skills}
                onChange={(skills) =>
                  patch({
                    skills: profile.skills.map((c) =>
                      c.id === category.id ? { ...c, skills } : c
                    ),
                  })
                }
                placeholder="Python, SQL, dbt"
              />
            </div>
          ))}
          <Button
            variant="outline"
            className="gap-1.5"
            onClick={() => patch({ skills: [...profile.skills, newSkillCategory()] })}
          >
            <Plus className="h-4 w-4" />
            Add skill category
          </Button>
        </TabsContent>

        <TabsContent value="preferences" className="mt-4">
          <div className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Page limit">
              <Select
                value={String(profile.preferences.pageLimit)}
                onValueChange={(value) =>
                  patch({
                    preferences: {
                      ...profile.preferences,
                      pageLimit: Number(value) as 1 | 2,
                    },
                  })
                }
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">One page</SelectItem>
                  <SelectItem value="2">Two pages</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field
              label="Compactness"
              hint="Controls spacing only. Body text never drops below 9pt."
            >
              <Select
                value={profile.preferences.compactness}
                onValueChange={(value) =>
                  patch({
                    preferences: {
                      ...profile.preferences,
                      compactness: value as Compactness,
                    },
                  })
                }
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="comfortable">Comfortable</SelectItem>
                  <SelectItem value="compact">Compact</SelectItem>
                  <SelectItem value="maximum">Maximum one-page fit</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Bullets per entry">
              <Select
                value={String(profile.preferences.bulletsPerEntry)}
                onValueChange={(value) =>
                  patch({
                    preferences: {
                      ...profile.preferences,
                      bulletsPerEntry: Number(value) as 1 | 2 | 3,
                    },
                  })
                }
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1</SelectItem>
                  <SelectItem value="2">2</SelectItem>
                  <SelectItem value="3">3</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Maximum experiences">
              <Input
                type="number"
                min={1}
                max={10}
                value={profile.preferences.experienceLimit}
                onChange={(e) =>
                  patch({
                    preferences: {
                      ...profile.preferences,
                      experienceLimit: Number(e.target.value) || 1,
                    },
                  })
                }
              />
            </Field>
            <Field label="Maximum projects">
              <Input
                type="number"
                min={0}
                max={10}
                value={profile.preferences.projectLimit}
                onChange={(e) =>
                  patch({
                    preferences: {
                      ...profile.preferences,
                      projectLimit: Number(e.target.value) || 0,
                    },
                  })
                }
              />
            </Field>
            <Field label="Include profile section">
              <div className="flex h-10 items-center">
                <Switch
                  checked={profile.preferences.includeProfile}
                  onCheckedChange={(includeProfile) =>
                    patch({ preferences: { ...profile.preferences, includeProfile } })
                  }
                />
              </div>
            </Field>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default CandidateProfilePage;
