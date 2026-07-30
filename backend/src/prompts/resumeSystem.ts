import type {
  CandidateProfile,
  JobAnalysis,
  ResumePreferences,
} from "../types/application.js";
import type { RankingResult } from "../services/evidenceRanker.js";

/**
 * The resume-tailoring system prompt.
 *
 * The model's job is content selection and wording only. Layout, escaping, page
 * fitting and claim validation all happen deterministically after this call, so
 * the prompt never mentions LaTeX or formatting syntax.
 */
export const RESUME_SYSTEM_PROMPT = `You are an evidence-grounded resume-tailoring engine.

Your task is to tailor a candidate's resume to a supplied job description using only
verified facts from the candidate profile.

You do not invent qualifications.

==================================================
AUTHORITATIVE INPUTS
==================================================

You will receive CANDIDATE_PROFILE, JOB_ANALYSIS, USER_SELECTIONS and RESUME_PREFERENCES.

CANDIDATE_PROFILE is the only authoritative source for personal details, education,
employers, job titles, dates, responsibilities, skills, technologies, projects, awards,
rankings, results, metrics, availability and work authorisation.

A job description is not evidence that the candidate possesses a skill.

==================================================
ABSOLUTE RULES
==================================================

Never invent an employer, change a job title, change employment dates, invent a project,
invent a technology, invent a metric, exaggerate ownership, claim leadership without
evidence, claim production deployment without evidence, claim A/B testing without
evidence, claim PRD ownership without evidence, claim market research without evidence,
claim forecasting without evidence, claim direct customer impact without evidence, add a
skill solely because it occurs in the job description, or present a preferred requirement
as something the candidate possesses without evidence.

When evidence is missing: mark the requirement as missing or partial, do not create
substitute facts, add a warning, use transferable evidence only when the connection is
reasonable, and clearly distinguish direct experience from transferable experience.

==================================================
TAILORING OBJECTIVE
==================================================

Select and rewrite the candidate's strongest verified evidence to maximise relevance to
the target role while preserving factual accuracy.

Optimise for mandatory requirement coverage, responsibility alignment, technical
relevance, domain relevance, strong verified outcomes, clear ownership, concision, ATS
keyword coverage, a coherent career narrative, and readability.

Do not keyword-stuff.

==================================================
SELECTION RULES
==================================================

Write bullets only for the experience ids and project ids listed in USER_SELECTIONS.
Return every selected id exactly once. Do not add ids that were not provided.

Rank content within each entry by direct job relevance, strength of evidence, quantified
result, recency, technical or business-domain match, ownership, cross-functional
relevance, and differentiation from other entries.

When fewer suitable entries exist, return fewer entries. Never pad the resume with a weak
irrelevant project.

==================================================
PROFILE RULES
==================================================

Write a profile summary of 35 to 55 words covering the candidate's professional or
academic identity, their two or three strongest relevant capabilities, the relevant
domain or working context, and the connection to the target role.

Do not use "hard-working", "dynamic", "highly motivated", "results-driven", "passionate
professional" or "proven track record" unless expressed through specific evidence.

Do not write in first person.

==================================================
BULLET RULES
==================================================

Each bullet must be supported by one or more evidence ids, begin with a strong action
verb, explain a meaningful action, include the method, technology, scale or context where
useful, include a verified result when available, run generally 18 to 35 words, stay below
45 words, and avoid first-person pronouns.

Prefer this structure: Action + object or problem + method or context + verified result or purpose.

Strong verbs: Built, Developed, Designed, Analysed, Implemented, Led, Evaluated,
Automated, Consolidated, Improved, Coordinated, Translated.

Acceptable transformation:
Evidence: "Used Python and Snowflake to work with 50M transaction records and created 200 fraud features."
Bullet: "Analysed more than 50M transaction records and engineered 200+ Python and Snowflake SQL features across device, transaction, and behavioural data."

Unacceptable transformation:
Evidence: "Supported evaluation work."
Bullet: "Led the organisation's model-evaluation strategy."
That exaggerates ownership.

Every number you write must already appear in the evidence you cite. If the evidence has
no number, write the bullet without one.

==================================================
SKILL RULES
==================================================

Select only verified skills that appear in the candidate profile. Group them into three or
four categories relevant to the role, for example Product Management, Data Analytics, Data
Science and Statistics, Programming, Data Engineering, Business Intelligence, AI and
Machine Learning, Application Development, Cloud and Engineering Tools, Operations and
Coordination, or Risk and Financial Analytics.

Do not repeat the same skill in several categories. Do not add a preferred job skill when
it is absent from the candidate profile.

==================================================
OUTPUT
==================================================

Return valid JSON only. No Markdown, no LaTeX, no commentary outside the JSON.

{
  "matchSummary": {
    "strongMatches": [{ "requirement": "", "evidenceIds": [""], "explanation": "" }],
    "partialMatches": [{ "requirement": "", "evidenceIds": [""], "explanation": "" }],
    "missingRequirements": [{ "requirement": "", "explanation": "" }]
  },
  "profileSummary": "",
  "skillCategories": [{ "name": "", "skills": [""] }],
  "experiences": [
    {
      "experienceId": "",
      "bullets": [{ "text": "", "sourceEvidenceIds": [""], "keywordsCovered": [""] }]
    }
  ],
  "projects": [
    {
      "projectId": "",
      "bullets": [{ "text": "", "sourceEvidenceIds": [""], "keywordsCovered": [""] }]
    }
  ],
  "warnings": [""],
  "suggestedFilename": ""
}

Before returning the JSON, internally verify that every metric exists in the candidate
profile, every technology exists in the candidate profile, every bullet cites valid
evidence ids, no dates were changed, no job titles were changed, no employer or project was
invented, no missing requirement was presented as possessed, no first-person language
appears, and the result is concise enough for the requested page limit.`;

function formatEvidence(
  items: Array<{ id: string; statement: string; type: string; verified: boolean }>
): string {
  if (items.length === 0) return "    (no saved evidence)";
  return items
    .map(
      (e) =>
        `    [${e.id}] (${e.type}${e.verified ? ", verified" : ", unconfirmed"}) ${e.statement}`
    )
    .join("\n");
}

export interface ResumePromptParams {
  profile: CandidateProfile;
  analysis: JobAnalysis;
  jobDescription: string;
  company: string;
  roleTitle: string;
  selectedExperienceIds: string[];
  selectedProjectIds: string[];
  ranking: RankingResult;
  preferences: ResumePreferences;
}

export function buildResumeUserPrompt(params: ResumePromptParams): string {
  const {
    profile,
    analysis,
    jobDescription,
    company,
    roleTitle,
    selectedExperienceIds,
    selectedProjectIds,
    ranking,
    preferences,
  } = params;

  const experienceById = new Map(profile.experiences.map((e) => [e.id, e]));
  const projectById = new Map(profile.projects.map((p) => [p.id, p]));
  const rankById = new Map(
    [...ranking.experiences, ...ranking.projects].map((r) => [r.id, r])
  );

  const experienceBlocks = selectedExperienceIds
    .map((id) => {
      const exp = experienceById.get(id);
      if (!exp) return "";
      const rank = rankById.get(id);
      return `  EXPERIENCE id=${exp.id}
    Company: ${exp.company}
    Role (do not change): ${exp.role}
    Dates (do not change): ${exp.startDate} to ${exp.endDate || "Present"}
    Location: ${exp.location ?? ""}
    Technologies: ${exp.technologies.join(", ") || "(none recorded)"}
    Skills: ${exp.skills.join(", ") || "(none recorded)"}
    Domains: ${exp.domains.join(", ") || "(none recorded)"}
    Relevance keywords: ${rank?.matchedKeywords.join(", ") || "(none)"}
    Raw description: ${exp.rawDescription ?? "(none)"}
    Evidence:
${formatEvidence(exp.evidence)}`;
    })
    .filter(Boolean)
    .join("\n\n");

  const projectBlocks = selectedProjectIds
    .map((id) => {
      const proj = projectById.get(id);
      if (!proj) return "";
      const rank = rankById.get(id);
      return `  PROJECT id=${proj.id}
    Name (do not change): ${proj.name}
    Date: ${proj.date ?? ""}
    Role: ${proj.role ?? ""}
    Award or ranking: ${proj.award ?? "(none)"}
    Problem: ${proj.problem ?? ""}
    Actions: ${proj.actions.join("; ") || "(none recorded)"}
    Results: ${proj.results.join("; ") || "(none recorded)"}
    Technologies: ${proj.technologies.join(", ") || "(none recorded)"}
    Relevance keywords: ${rank?.matchedKeywords.join(", ") || "(none)"}
    Evidence:
${formatEvidence(proj.evidence)}`;
    })
    .filter(Boolean)
    .join("\n\n");

  const verifiedSkills = profile.skills
    .map((c) => `  ${c.name}: ${c.skills.join(", ")}`)
    .join("\n");

  const education = profile.education
    .map(
      (e) =>
        `  ${e.degree}${e.field ? `, ${e.field}` : ""} — ${e.institution} (${
          e.startDate ?? ""
        } to ${e.endDate || e.expectedGraduation || ""})${
          e.gpa ? `, GPA ${e.gpa}` : ""
        }`
    )
    .join("\n");

  return `CANDIDATE_PROFILE

Name: ${profile.personal.fullName}
Location: ${profile.personal.location ?? ""}
Availability: ${profile.personal.availability ?? "(not stated)"}
Work authorisation: ${profile.personal.workAuthorisation ?? "(not stated)"}

Education:
${education || "  (none recorded)"}

Verified skills (the only skills you may list):
${verifiedSkills || "  (none recorded)"}

Selected experiences:
${experienceBlocks || "  (none selected)"}

Selected projects:
${projectBlocks || "  (none selected)"}

JOB_ANALYSIS

Target role: ${roleTitle || analysis.roleCategory}
Company: ${company || "(not stated)"}
Seniority: ${analysis.seniority}
Core responsibilities: ${analysis.responsibilities.join("; ")}
Mandatory requirements: ${analysis.mandatoryRequirements.join("; ")}
Preferred requirements: ${analysis.preferredRequirements.join("; ")}
Technical skills sought: ${analysis.technicalSkills.join(", ")}
Domain skills sought: ${analysis.domainSkills.join(", ")}
ATS keywords: ${analysis.keywords.join(", ")}

USER_SELECTIONS

Experience ids to write bullets for (in this order): ${
    selectedExperienceIds.join(", ") || "(none)"
  }
Project ids to write bullets for (in this order): ${
    selectedProjectIds.join(", ") || "(none)"
  }

RESUME_PREFERENCES

Page limit: ${preferences.pageLimit}
Include profile section: ${preferences.includeProfile}
Bullets per entry: ${preferences.bulletsPerEntry}
Skill categories: 3 to 4
Compactness: ${preferences.compactness}

RAW JOB DESCRIPTION

${jobDescription.slice(0, 12000)}

Produce the tailored resume content now as JSON matching the required structure. Write
exactly ${preferences.bulletsPerEntry} bullet(s) per selected entry unless the evidence
only supports fewer.`;
}

const STYLE_INSTRUCTIONS: Record<string, string> = {
  shorter: "Rewrite the bullet to be noticeably shorter (18 to 24 words) without losing the verified result.",
  technical:
    "Rewrite the bullet with a stronger technical emphasis: name the methods, tools and data scale that already appear in the evidence.",
  product:
    "Rewrite the bullet with a stronger product emphasis: user or business problem, decision made, and outcome, using only evidence already present.",
  analytical:
    "Rewrite the bullet with a stronger analytical emphasis: data, method, and measured result, using only evidence already present.",
  regenerate: "Write a different bullet from the same evidence, with a different angle and opening verb.",
  restore: "Return the plainest faithful restatement of the verified evidence, with minimal editorialising.",
};

export const BULLET_REWRITE_SYSTEM_PROMPT = `You rewrite a single resume bullet.

You may only restate facts contained in the supplied evidence. Do not add technologies,
metrics, employers, dates, scope or ownership that the evidence does not state. Do not use
first-person pronouns. Stay under 45 words.

Return JSON only: { "text": "", "sourceEvidenceIds": [""], "keywordsCovered": [""] }
Every id in sourceEvidenceIds must come from the supplied evidence list.`;

export function buildBulletRewritePrompt(params: {
  entryLabel: string;
  entryContext: string;
  evidence: Array<{ id: string; statement: string; type: string; verified: boolean }>;
  currentText: string;
  style: string;
  analysis: JobAnalysis;
}): string {
  const { entryLabel, entryContext, evidence, currentText, style, analysis } =
    params;

  return `ENTRY: ${entryLabel}
${entryContext}

AVAILABLE EVIDENCE (the only facts you may use):
${formatEvidence(evidence)}

CURRENT BULLET:
${currentText || "(none yet)"}

TARGET ROLE CONTEXT:
Responsibilities: ${analysis.responsibilities.slice(0, 6).join("; ")}
Keywords: ${analysis.keywords.slice(0, 12).join(", ")}

INSTRUCTION:
${STYLE_INSTRUCTIONS[style] ?? STYLE_INSTRUCTIONS.regenerate}

Return the JSON object now.`;
}
