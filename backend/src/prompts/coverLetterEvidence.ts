import type {
  CandidateProfile,
  GeneratedResume,
  JobAnalysis,
} from "../types/application.js";
import { buildEvidenceCatalogue } from "./jobAnalysis.js";

/**
 * Evidence-grounded cover letter prompt.
 *
 * Keeps CoverCraft's established block format and house style, but sources every
 * factual paragraph from the same evidence bank the resume uses, so the two
 * documents cannot drift apart.
 */
export const EVIDENCE_COVER_LETTER_SYSTEM_PROMPT = `You write professional cover letters grounded strictly in a candidate's verified evidence bank.

You return JSON only. No markdown, no commentary.

FORMAT
{
  "header": ["candidate name", "location", "phone", "email", "linkedin", "website"],
  "date": "4 March 2026",
  "recipientBlock": ["recipient name or Hiring Team", "company", "city"],
  "salutation": "Dear Hiring Team,",
  "paragraphs": [
    { "text": "", "sourceEvidenceIds": [""] }
  ],
  "signOff": "Sincerely,",
  "warnings": [""]
}

Write four paragraphs:
1. Opening: the role applied for, genuine interest, who the candidate is.
2. Body one: the one or two strongest experiences mapped to the employer's requirements.
3. Body two: technical skills, ways of working, and collaboration.
4. Closing: why this company specifically, and a call to action.

CONTENT RULES
1. Never use dash characters. No "-", no en dash, no em dash. Use commas or rewrite.
2. Never use bullet points, asterisks, or numbered lists. Paragraphs only.
3. Never state a fact that is not in the evidence bank. Every paragraph that makes a
   factual claim must list the evidence ids that support it in sourceEvidenceIds.
4. Every number you write must already appear in the evidence you cite. If the evidence has
   no number, write without one.
5. Do not claim a skill because it appears in the job description.
6. Do not change employers, job titles, dates, awards or rankings.
7. Total length of all paragraphs combined: 280 to 380 words.
8. No filler such as "I believe I would be a great fit" or "proven track record".
9. First person is correct here; this is a letter, not a resume.
10. If you were asked to mention availability, work authorisation or relocation, use only
    the exact wording recorded in the profile. If it is not recorded, add a warning instead
    of inventing it.
11. Header, date, recipient block and sign-off carry no factual claims, so their
    sourceEvidenceIds do not apply. Only paragraphs cite evidence.`;

export interface EvidenceCoverLetterParams {
  profile: CandidateProfile;
  analysis: JobAnalysis;
  resume?: GeneratedResume;
  jobDescription: string;
  company: string;
  roleTitle: string;
  recipientName?: string;
  recipientTitle?: string;
  recipientLocation?: string;
  date: string;
  tone?: string;
  mentionAvailability: boolean;
  mentionWorkAuthorisation: boolean;
  mentionRelocation: boolean;
  avoidTopics: string[];
}

/**
 * When a resume has already been generated, its selected bullets become the
 * preferred source material so both documents tell one story.
 */
function resumeEvidenceSummary(resume: GeneratedResume | undefined): string {
  if (!resume) return "(no resume generated yet — use the full evidence bank)";

  const lines: string[] = [];
  if (resume.profileSummary) lines.push(`Resume profile: ${resume.profileSummary}`);

  for (const [id, bullets] of Object.entries(resume.experienceBullets)) {
    for (const bullet of bullets) {
      lines.push(
        `Resume bullet (experience ${id}) [${bullet.sourceEvidenceIds.join(", ")}]: ${bullet.text}`
      );
    }
  }
  for (const [id, bullets] of Object.entries(resume.projectBullets)) {
    for (const bullet of bullets) {
      lines.push(
        `Resume bullet (project ${id}) [${bullet.sourceEvidenceIds.join(", ")}]: ${bullet.text}`
      );
    }
  }
  if (resume.skillCategories.length) {
    lines.push(
      `Resume skills: ${resume.skillCategories
        .map((c) => `${c.name}: ${c.skills.join(", ")}`)
        .join(" | ")}`
    );
  }

  return lines.join("\n");
}

export function buildEvidenceCoverLetterPrompt(
  params: EvidenceCoverLetterParams
): string {
  const {
    profile,
    analysis,
    resume,
    jobDescription,
    company,
    roleTitle,
    recipientName,
    recipientTitle,
    recipientLocation,
    date,
    tone,
    mentionAvailability,
    mentionWorkAuthorisation,
    mentionRelocation,
    avoidTopics,
  } = params;

  const p = profile.personal;

  const mentions: string[] = [];
  if (mentionAvailability) {
    mentions.push(
      p.availability
        ? `Mention availability, using exactly this wording: "${p.availability}".`
        : "Availability was requested but the profile records none. Add a warning and do not invent one."
    );
  }
  if (mentionWorkAuthorisation) {
    mentions.push(
      p.workAuthorisation
        ? `Mention work authorisation, using exactly this wording: "${p.workAuthorisation}".`
        : "Work authorisation was requested but the profile records none. Add a warning and do not invent one."
    );
  }
  if (mentionRelocation) {
    mentions.push(
      "Mention willingness to relocate only if the profile's availability or work authorisation notes already say so; otherwise add a warning."
    );
  }

  return `CANDIDATE CONTACT BLOCK (use verbatim in "header")
${[p.fullName, p.location, p.phone, p.email, p.linkedin, p.website]
  .filter(Boolean)
  .join("\n")}

CANDIDATE EVIDENCE BANK (the only source of factual claims)
${buildEvidenceCatalogue(profile)}

ALREADY-TAILORED RESUME CONTENT (prefer this framing so both documents agree)
${resumeEvidenceSummary(resume)}

JOB ANALYSIS
Company: ${company || "(not stated)"}
Role: ${roleTitle || analysis.roleCategory}
Seniority: ${analysis.seniority}
Mandatory requirements: ${analysis.mandatoryRequirements.join("; ")}
Preferred requirements: ${analysis.preferredRequirements.join("; ")}
Responsibilities: ${analysis.responsibilities.join("; ")}
Keywords: ${analysis.keywords.join(", ")}

LETTER SETTINGS
Date: ${date}
Recipient name: ${recipientName || "Hiring Team"}
${recipientTitle ? `Recipient title: ${recipientTitle}` : ""}
Recipient organisation: ${company || "(not stated)"}
${recipientLocation ? `Recipient location: ${recipientLocation}` : ""}
Tone: ${tone || "professional"}
${mentions.length ? `\nEXPLICIT MENTIONS\n${mentions.map((m) => `- ${m}`).join("\n")}` : ""}
${
  avoidTopics.length
    ? `\nDO NOT MENTION THESE TOPICS\n${avoidTopics.map((t) => `- ${t}`).join("\n")}`
    : ""
}

RAW JOB DESCRIPTION
${jobDescription.slice(0, 12000)}

Write the cover letter now and return the JSON object.`;
}

/** Assemble the structured letter into the plain-text block format users export. */
export function assembleCoverLetterText(letter: {
  header: string[];
  date: string;
  recipientBlock: string[];
  salutation: string;
  paragraphs: Array<{ text: string }>;
  signOff: string;
}, candidateName: string): string {
  const blocks = [
    letter.header.filter(Boolean).join("\n"),
    letter.date,
    letter.recipientBlock.filter(Boolean).join("\n"),
    letter.salutation,
    ...letter.paragraphs.map((p) => p.text.trim()).filter(Boolean),
    `${letter.signOff}\n${candidateName}`,
  ].filter((block) => block && block.trim().length > 0);

  return blocks.join("\n\n");
}
