import { randomUUID } from "node:crypto";
import {
  ProfileParseAiSchema,
  type EducationEntry,
  type EvidenceItem,
  type ExperienceEntry,
  type ProjectEntry,
  type SkillCategory,
} from "../types/application.js";
import { generateStructured } from "./structuredLlm.js";
import {
  PROFILE_PARSE_SYSTEM_PROMPT,
  buildProfileParsePrompt,
} from "../prompts/profileParse.js";

/**
 * Parsed profile draft.
 *
 * Everything here is unverified by construction. The UI shows this for field-by-field
 * confirmation, and only what the user confirms becomes usable evidence.
 */
export interface ProfileDraft {
  personal: {
    fullName: string;
    email: string;
    phone: string;
    location: string;
    linkedin: string;
    github: string;
    website: string;
  };
  education: EducationEntry[];
  experiences: ExperienceEntry[];
  projects: ProjectEntry[];
  skills: SkillCategory[];
}

function toEvidence(
  items: Array<{ statement: string; type: EvidenceItem["type"] }>,
  source: string
): EvidenceItem[] {
  return items
    .filter((item) => item.statement.trim())
    .map((item) => ({
      id: randomUUID(),
      statement: item.statement.trim(),
      type: item.type,
      source,
      verified: false,
    }));
}

/** Extract a structured, unverified profile draft from resume/CV text. */
export async function parseProfileDocument(text: string): Promise<ProfileDraft> {
  const parsed = await generateStructured({
    label: "parseCandidateProfile",
    system: PROFILE_PARSE_SYSTEM_PROMPT,
    user: buildProfileParsePrompt(text),
    schema: ProfileParseAiSchema,
    temperature: 0.1,
    maxTokens: 6000,
  });

  return {
    personal: parsed.personal,
    education: parsed.education.map((e) => ({
      id: randomUUID(),
      institution: e.institution,
      location: e.location,
      degree: e.degree,
      field: e.field,
      startDate: e.startDate,
      endDate: e.endDate,
      expectedGraduation: e.expectedGraduation,
      gpa: e.gpa,
      coursework: e.coursework,
      verified: false,
    })),
    experiences: parsed.experiences.map((e) => ({
      id: randomUUID(),
      company: e.company,
      location: e.location,
      role: e.role,
      startDate: e.startDate,
      endDate: e.endDate,
      rawDescription: e.rawDescription,
      evidence: toEvidence(e.evidence, `${e.role} at ${e.company}`),
      technologies: e.technologies,
      skills: e.skills,
      domains: e.domains,
      verified: false,
    })),
    projects: parsed.projects.map((p) => ({
      id: randomUUID(),
      name: p.name,
      date: p.date,
      role: p.role,
      link: p.link,
      problem: p.problem,
      actions: p.actions,
      results: p.results,
      evidence: toEvidence(p.evidence, p.name),
      technologies: p.technologies,
      skills: p.skills,
      award: p.award,
      verified: false,
    })),
    skills: parsed.skills
      .filter((c) => c.name.trim() && c.skills.length > 0)
      .map((c) => ({ id: randomUUID(), name: c.name, skills: c.skills })),
  };
}
