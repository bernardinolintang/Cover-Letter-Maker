import type {
  CandidateProfile,
  EducationEntry,
  EvidenceItem,
  EvidenceType,
  ExperienceEntry,
  ProfileDraft,
  ProjectEntry,
  ResumePreferences,
  SkillCategory,
} from "@/types/application";
import type { CandidateProfile as LegacyProfile } from "@/types/profile";

export const DEFAULT_PREFERENCES: ResumePreferences = {
  pageLimit: 1,
  includeProfile: true,
  experienceLimit: 4,
  projectLimit: 4,
  bulletsPerEntry: 2,
  template: "technical-compact",
  outputFormat: "latex",
  compactness: "compact",
  dateFormat: "short",
};

const uid = () => crypto.randomUUID();

export function emptyProfile(): CandidateProfile {
  const now = new Date().toISOString();
  return {
    id: uid(),
    personal: { fullName: "", email: "" },
    education: [],
    experiences: [],
    projects: [],
    skills: [],
    preferences: { ...DEFAULT_PREFERENCES },
    createdAt: now,
    updatedAt: now,
  };
}

export function newEvidence(
  statement = "",
  type: EvidenceType = "responsibility"
): EvidenceItem {
  return { id: uid(), statement, type, verified: false };
}

export function newEducation(): EducationEntry {
  return {
    id: uid(),
    institution: "",
    degree: "",
    coursework: [],
    verified: false,
  };
}

export function newExperience(): ExperienceEntry {
  return {
    id: uid(),
    company: "",
    role: "",
    startDate: "",
    endDate: "",
    evidence: [],
    technologies: [],
    skills: [],
    domains: [],
    verified: false,
  };
}

export function newProject(): ProjectEntry {
  return {
    id: uid(),
    name: "",
    actions: [],
    results: [],
    evidence: [],
    technologies: [],
    skills: [],
    verified: false,
  };
}

export function newSkillCategory(name = ""): SkillCategory {
  return { id: uid(), name, skills: [] };
}

/** Every evidence item across the profile, used for id lookups in the editor. */
export function allEvidence(profile: CandidateProfile): EvidenceItem[] {
  return [
    ...profile.experiences.flatMap((e) => e.evidence),
    ...profile.projects.flatMap((p) => p.evidence),
  ];
}

export function findEvidence(
  profile: CandidateProfile,
  id: string
): EvidenceItem | undefined {
  return allEvidence(profile).find((e) => e.id === id);
}

export interface ProfileCompleteness {
  ready: boolean;
  percent: number;
  missing: string[];
}

/**
 * Readiness for generation. A profile with contact details but no evidence can
 * technically generate, but the result would be empty, so evidence is required too.
 */
export function assessProfile(profile: CandidateProfile): ProfileCompleteness {
  const checks: Array<[string, boolean]> = [
    ["Full name", Boolean(profile.personal.fullName?.trim())],
    ["Email address", Boolean(profile.personal.email?.trim())],
    ["Location", Boolean(profile.personal.location?.trim())],
    ["At least one education entry", profile.education.length > 0],
    [
      "At least one experience or project",
      profile.experiences.length + profile.projects.length > 0,
    ],
    [
      "At least one saved evidence statement",
      allEvidence(profile).length > 0,
    ],
    ["At least one skill category", profile.skills.length > 0],
  ];

  const missing = checks.filter(([, ok]) => !ok).map(([label]) => label);
  const percent = Math.round(((checks.length - missing.length) / checks.length) * 100);

  return {
    ready: missing.length === 0,
    percent,
    missing,
  };
}

export function countVerified(profile: CandidateProfile): {
  verified: number;
  total: number;
} {
  const evidence = allEvidence(profile);
  return {
    verified: evidence.filter((e) => e.verified).length,
    total: evidence.length,
  };
}

/** Mark every entry and evidence item as user-confirmed. */
export function verifyAll(profile: CandidateProfile): CandidateProfile {
  return {
    ...profile,
    education: profile.education.map((e) => ({ ...e, verified: true })),
    experiences: profile.experiences.map((e) => ({
      ...e,
      verified: true,
      evidence: e.evidence.map((item) => ({ ...item, verified: true })),
    })),
    projects: profile.projects.map((p) => ({
      ...p,
      verified: true,
      evidence: p.evidence.map((item) => ({ ...item, verified: true })),
    })),
  };
}

/**
 * Fold an AI-parsed draft into the profile.
 *
 * Everything arrives unverified: parsing is a convenience, not a source of truth,
 * so the user still confirms each entry before it can appear on a document.
 */
export function mergeDraft(
  profile: CandidateProfile,
  draft: ProfileDraft,
  mode: "replace" | "append"
): CandidateProfile {
  const personal = {
    ...profile.personal,
    fullName: draft.personal.fullName || profile.personal.fullName,
    email: draft.personal.email || profile.personal.email,
    phone: draft.personal.phone || profile.personal.phone,
    location: draft.personal.location || profile.personal.location,
    linkedin: draft.personal.linkedin || profile.personal.linkedin,
    github: draft.personal.github || profile.personal.github,
    website: draft.personal.website || profile.personal.website,
  };

  if (mode === "replace") {
    return {
      ...profile,
      personal,
      education: draft.education,
      experiences: draft.experiences,
      projects: draft.projects,
      skills: draft.skills,
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    ...profile,
    personal,
    education: [...profile.education, ...draft.education],
    experiences: [...profile.experiences, ...draft.experiences],
    projects: [...profile.projects, ...draft.projects],
    skills: [...profile.skills, ...draft.skills],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Import the pre-Application-Pack profile so returning users keep their data.
 *
 * The old model stored a free-text description per entry rather than discrete
 * evidence, so each description and outcome becomes one unverified evidence item
 * for the user to review and split up.
 */
export function fromLegacyProfile(legacy: LegacyProfile): CandidateProfile {
  const base = emptyProfile();

  return {
    ...base,
    personal: {
      fullName: legacy.name ?? "",
      email: legacy.email ?? "",
      phone: legacy.phone,
      location: legacy.location,
      linkedin: legacy.linkedin_url,
      website: legacy.website_url,
      availability: legacy.availability_default,
    },
    education: (legacy.education ?? []).map((e) => ({
      id: uid(),
      institution: e.university ?? "",
      degree: e.programme ?? "",
      expectedGraduation: e.degree_year,
      coursework: [],
      verified: false,
    })),
    experiences: (legacy.experiences ?? []).map((e) => ({
      id: uid(),
      company: e.company ?? "",
      role: e.title ?? "",
      startDate: e.start_date ?? "",
      endDate: e.end_date ?? "",
      rawDescription: e.description,
      evidence: [
        ...(e.description ? [newEvidence(e.description, "responsibility")] : []),
        ...(e.outcomes ?? []).map((o) => newEvidence(o, "achievement")),
      ],
      technologies: [],
      skills: [],
      domains: [],
      verified: false,
    })),
    projects: (legacy.projects ?? []).map((p) => ({
      id: uid(),
      name: p.name ?? "",
      problem: p.description,
      actions: [],
      results: p.outcomes ?? [],
      evidence: [
        ...(p.description ? [newEvidence(p.description, "responsibility")] : []),
        ...(p.outcomes ?? []).map((o) => newEvidence(o, "achievement")),
      ],
      technologies: p.technologies ?? [],
      skills: [],
      verified: false,
    })),
    skills: legacy.skills?.length
      ? [{ id: uid(), name: "Skills", skills: legacy.skills }]
      : [],
  };
}

export function exportProfileJson(profile: CandidateProfile): string {
  return JSON.stringify(profile, null, 2);
}

/**
 * Render the evidence bank as a plain-text brief.
 *
 * There is no API that writes into ChatGPT's or Claude's memory, so the practical
 * substitute is a portable summary the user can paste into any chat as context —
 * which also means the profile stays theirs rather than being copied into a vendor.
 */
export function buildProfileBrief(profile: CandidateProfile): string {
  const lines: string[] = [];
  const p = profile.personal;

  lines.push("# Candidate brief");
  lines.push("");
  lines.push(
    "Use only the facts below. Do not invent employers, titles, dates, metrics, technologies or awards."
  );
  lines.push("");

  lines.push("## Personal");
  for (const [label, value] of [
    ["Name", p.fullName],
    ["Email", p.email],
    ["Phone", p.phone],
    ["Location", p.location],
    ["LinkedIn", p.linkedin],
    ["GitHub", p.github],
    ["Website", p.website],
    ["Availability", p.availability],
    ["Work authorisation", p.workAuthorisation],
  ] as const) {
    if (value?.trim()) lines.push(`- ${label}: ${value}`);
  }

  if (profile.education.length) {
    lines.push("", "## Education");
    for (const e of profile.education) {
      const dates = [e.startDate, e.endDate || e.expectedGraduation]
        .filter(Boolean)
        .join(" to ");
      lines.push(
        `- ${[e.degree, e.field].filter(Boolean).join(", ")} — ${e.institution}${
          dates ? ` (${dates})` : ""
        }${e.gpa ? `, GPA ${e.gpa}` : ""}`
      );
      if (e.coursework.length) {
        lines.push(`  - Coursework: ${e.coursework.join(", ")}`);
      }
    }
  }

  if (profile.experiences.length) {
    lines.push("", "## Experience");
    for (const exp of profile.experiences) {
      lines.push(
        `### ${exp.role} — ${exp.company}${exp.location ? `, ${exp.location}` : ""} (${
          exp.startDate
        } to ${exp.endDate || "Present"})`
      );
      if (exp.technologies.length) {
        lines.push(`- Technologies: ${exp.technologies.join(", ")}`);
      }
      if (exp.domains.length) lines.push(`- Domains: ${exp.domains.join(", ")}`);
      for (const item of exp.evidence) {
        lines.push(`- ${item.statement}${item.verified ? "" : " (unconfirmed)"}`);
      }
    }
  }

  if (profile.projects.length) {
    lines.push("", "## Projects and competitions");
    for (const proj of profile.projects) {
      lines.push(
        `### ${proj.name}${proj.date ? ` (${proj.date})` : ""}${
          proj.award ? ` — ${proj.award}` : ""
        }`
      );
      if (proj.technologies.length) {
        lines.push(`- Technologies: ${proj.technologies.join(", ")}`);
      }
      for (const item of proj.evidence) {
        lines.push(`- ${item.statement}${item.verified ? "" : " (unconfirmed)"}`);
      }
    }
  }

  if (profile.skills.length) {
    lines.push("", "## Skills");
    for (const category of profile.skills) {
      lines.push(`- ${category.name}: ${category.skills.join(", ")}`);
    }
  }

  return lines.join("\n");
}

/** Parse a JSON export back into a profile, regenerating ids that are missing. */
export function importProfileJson(json: string): CandidateProfile {
  const parsed = JSON.parse(json) as Partial<CandidateProfile>;
  if (!parsed || typeof parsed !== "object" || !parsed.personal) {
    throw new Error("That file is not a CoverCraft profile export.");
  }

  const base = emptyProfile();
  return {
    ...base,
    ...parsed,
    id: parsed.id ?? base.id,
    personal: { ...base.personal, ...parsed.personal },
    education: (parsed.education ?? []).map((e) => ({ ...e, id: e.id || uid() })),
    experiences: (parsed.experiences ?? []).map((e) => ({
      ...e,
      id: e.id || uid(),
      evidence: (e.evidence ?? []).map((item) => ({ ...item, id: item.id || uid() })),
    })),
    projects: (parsed.projects ?? []).map((p) => ({
      ...p,
      id: p.id || uid(),
      evidence: (p.evidence ?? []).map((item) => ({ ...item, id: item.id || uid() })),
    })),
    skills: (parsed.skills ?? []).map((s) => ({ ...s, id: s.id || uid() })),
    preferences: { ...DEFAULT_PREFERENCES, ...(parsed.preferences ?? {}) },
    updatedAt: new Date().toISOString(),
  };
}
