import type { CandidateProfile } from "../types/application.js";

/**
 * Job analysis prompt.
 *
 * The model reads the job description and the candidate's evidence bank together so
 * requirement matches can cite concrete evidence ids rather than vague impressions.
 */
export const JOB_ANALYSIS_SYSTEM_PROMPT = `You analyse a job description and compare it against a candidate's verified evidence bank.

You never assume the candidate has a skill. Evidence must come from the supplied evidence
list, and every match you report must cite the evidence ids that support it.

MATCH LEVELS
- "strong": direct verified experience doing this exact thing.
- "partial": transferable or adjacent verified experience.
- "missing": no reasonable supporting evidence exists.

Do not inflate partial matches into strong matches. If you cannot cite an evidence id, the
match level is "missing" and evidenceIds must be an empty array.

RULES
1. Extract requirements from the job description only; do not invent requirements.
2. Separate mandatory requirements from preferred ones. When the posting is ambiguous,
   treat requirements phrased with "must", "required", "essential" or a hard qualification
   as mandatory and everything else as preferred.
3. Keep each requirement string under 20 words.
4. Keywords are concrete tools, skills, methods or domain terms an ATS would look for.
5. "concerns" lists genuine gaps or eligibility risks for this candidate, phrased neutrally.
6. recommendedSection is where the evidence should surface on the resume: one of
   "profile", "education", "skills", "experience", "projects" or "none".
7. Return valid JSON only. No markdown, no commentary.

Return this exact shape:
{
  "roleCategory": "",
  "seniority": "",
  "responsibilities": [""],
  "mandatoryRequirements": [""],
  "preferredRequirements": [""],
  "technicalSkills": [""],
  "domainSkills": [""],
  "collaborationRequirements": [""],
  "keywords": [""],
  "expectedOutcomes": [""],
  "eligibilityConditions": [""],
  "availabilityConditions": [""],
  "requirements": [
    {
      "requirement": "",
      "category": "education|technical|experience|domain|communication|availability|eligibility",
      "importance": "mandatory|preferred",
      "matchLevel": "strong|partial|missing",
      "evidenceIds": [""],
      "explanation": "",
      "recommendedSection": "profile|education|skills|experience|projects|none"
    }
  ],
  "concerns": [""]
}`;

/** Render the candidate's evidence bank as an id-addressable list for the model. */
export function buildEvidenceCatalogue(profile: CandidateProfile): string {
  const lines: string[] = [];

  for (const exp of profile.experiences) {
    lines.push(
      `EXPERIENCE ${exp.id}: ${exp.role} at ${exp.company} (${exp.startDate} to ${
        exp.endDate || "Present"
      })`
    );
    lines.push(
      `  technologies: ${exp.technologies.join(", ") || "(none)"} | skills: ${
        exp.skills.join(", ") || "(none)"
      } | domains: ${exp.domains.join(", ") || "(none)"}`
    );
    for (const item of exp.evidence) {
      lines.push(`  [${item.id}] (${item.type}) ${item.statement}`);
    }
  }

  for (const proj of profile.projects) {
    lines.push(
      `PROJECT ${proj.id}: ${proj.name}${proj.date ? ` (${proj.date})` : ""}${
        proj.award ? ` — ${proj.award}` : ""
      }`
    );
    lines.push(
      `  technologies: ${proj.technologies.join(", ") || "(none)"} | skills: ${
        proj.skills.join(", ") || "(none)"
      }`
    );
    for (const item of proj.evidence) {
      lines.push(`  [${item.id}] (${item.type}) ${item.statement}`);
    }
  }

  for (const edu of profile.education) {
    lines.push(
      `EDUCATION ${edu.id}: ${edu.degree}${edu.field ? `, ${edu.field}` : ""} at ${
        edu.institution
      } (${edu.startDate ?? ""} to ${edu.endDate || edu.expectedGraduation || ""})${
        edu.gpa ? `, GPA ${edu.gpa}` : ""
      }`
    );
    if (edu.coursework.length) {
      lines.push(`  coursework: ${edu.coursework.join(", ")}`);
    }
  }

  for (const category of profile.skills) {
    lines.push(`SKILLS ${category.name}: ${category.skills.join(", ")}`);
  }

  return lines.join("\n") || "(the candidate has not saved any evidence yet)";
}

export function buildJobAnalysisUserPrompt(params: {
  profile: CandidateProfile;
  jobDescription: string;
  company?: string;
  roleTitle?: string;
  location?: string;
  employmentType?: string;
}): string {
  const { profile, jobDescription, company, roleTitle, location, employmentType } =
    params;

  return `CANDIDATE EVIDENCE BANK (the only source of truth about this candidate)

${buildEvidenceCatalogue(profile)}

Candidate availability: ${profile.personal.availability || "(not stated)"}
Candidate work authorisation: ${profile.personal.workAuthorisation || "(not stated)"}
Candidate location: ${profile.personal.location || "(not stated)"}

JOB CONTEXT
Company: ${company || "(not stated)"}
Role title: ${roleTitle || "(not stated)"}
Location: ${location || "(not stated)"}
Employment type: ${employmentType || "(not stated)"}

JOB DESCRIPTION
${jobDescription.slice(0, 16000)}

Analyse the job and return the JSON object now.`;
}
