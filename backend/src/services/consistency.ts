import type {
  CandidateProfile,
  GeneratedResume,
  ValidationWarning,
} from "../types/application.js";
import { buildEvidenceIndex, type EvidenceIndex } from "./claimValidator.js";

/**
 * Cross-document consistency.
 *
 * A resume and a cover letter that disagree are worse than either alone, so both
 * are checked against the same evidence bank and against each other before export.
 */

const NUMBER_PATTERN = /\d[\d.,]*/g;
const ORDINAL_PATTERN = /\b(\d+)(?:st|nd|rd|th)\b/gi;
const GRADUATION_PATTERN =
  /\b(?:graduat\w*|expected|completion|degree)\b[^.]{0,60}?((?:19|20)\d{2})/gi;

function normaliseNumber(raw: string): string {
  return raw.replace(/[.,](?=\d{3}\b)/g, "").replace(/[.,]$/, "");
}

function collectNumbers(text: string): Set<string> {
  const out = new Set<string>();
  for (const match of text.matchAll(NUMBER_PATTERN)) {
    const value = normaliseNumber(match[0]);
    if (value) out.add(value);
  }
  return out;
}

function resumeText(resume: GeneratedResume): string {
  const bullets = [
    ...Object.values(resume.experienceBullets).flat(),
    ...Object.values(resume.projectBullets).flat(),
  ].map((b) => b.text);

  return [
    resume.profileSummary ?? "",
    ...resume.skillCategories.map((c) => `${c.name}: ${c.skills.join(", ")}`),
    ...bullets,
  ].join("\n");
}

function checkUnsupportedFigures(
  letter: string,
  index: EvidenceIndex,
  documentLabel: string
): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];
  // Years and small counts appear naturally in prose; only flag substantive figures.
  for (const value of collectNumbers(letter)) {
    if (value.length <= 1) continue;
    if (/^(19|20)\d{2}$/.test(value) && index.corpus.includes(value)) continue;
    if (index.numbers.has(value)) continue;
    warnings.push({
      code: "unsupported-metric",
      severity: "warning",
      message: `${documentLabel} states the figure "${value}", which does not appear in your saved evidence.`,
    });
  }
  return warnings;
}

function checkRankings(
  resumeBody: string,
  letter: string
): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];
  const resumeRanks = new Set(
    [...resumeBody.matchAll(ORDINAL_PATTERN)].map((m) => m[1])
  );
  const letterRanks = new Set(
    [...letter.matchAll(ORDINAL_PATTERN)].map((m) => m[1])
  );

  if (resumeRanks.size === 0 || letterRanks.size === 0) return warnings;

  for (const rank of letterRanks) {
    if (!resumeRanks.has(rank)) {
      warnings.push({
        code: "ranking-mismatch",
        severity: "warning",
        message: `The cover letter claims a ${rank} place finish that the resume does not state.`,
      });
    }
  }
  return warnings;
}

function checkGraduationDates(
  profile: CandidateProfile,
  letter: string
): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];

  const profileYears = new Set<string>();
  for (const edu of profile.education) {
    for (const value of [edu.expectedGraduation, edu.endDate]) {
      if (!value) continue;
      for (const match of value.matchAll(/(?:19|20)\d{2}/g)) {
        profileYears.add(match[0]);
      }
    }
  }
  if (profileYears.size === 0) return warnings;

  for (const match of letter.matchAll(GRADUATION_PATTERN)) {
    const year = match[1];
    if (!profileYears.has(year)) {
      warnings.push({
        code: "date-contradiction",
        severity: "warning",
        message: `The cover letter mentions graduating in ${year}, but your profile records ${[
          ...profileYears,
        ].join(" / ")}.`,
      });
    }
  }

  return warnings;
}

function checkJobTitles(
  profile: CandidateProfile,
  letter: string
): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];
  const lower = letter.toLowerCase();

  for (const exp of profile.experiences) {
    const company = exp.company?.trim();
    const role = exp.role?.trim();
    if (!company || !role) continue;
    if (!lower.includes(company.toLowerCase())) continue;

    // "<title> at <Company>" is the phrasing that most often drifts from the profile.
    const pattern = new RegExp(
      `([A-Za-z][A-Za-z /&'-]{2,40}?)\\s+at\\s+${escapeRegExp(company)}`,
      "gi"
    );
    for (const match of letter.matchAll(pattern)) {
      const claimed = match[1].trim().replace(/^(a|an|the|my|as)\s+/i, "");
      if (!claimed) continue;
      if (claimed.toLowerCase() === role.toLowerCase()) continue;
      if (role.toLowerCase().includes(claimed.toLowerCase())) continue;
      if (claimed.toLowerCase().includes(role.toLowerCase())) continue;
      warnings.push({
        code: "title-mismatch",
        severity: "warning",
        message: `The cover letter describes "${claimed}" at ${company}, but your profile records the title "${role}".`,
      });
    }
  }

  return warnings;
}

function checkAvailability(
  profile: CandidateProfile,
  letter: string
): ValidationWarning[] {
  const stated = profile.personal.availability?.trim();
  if (!stated) return [];

  const mentionsAvailability = /\bavailab\w*|start(?:ing)? (?:from|on|in)\b/i.test(
    letter
  );
  if (!mentionsAvailability) return [];

  const statedYears = [...stated.matchAll(/(?:19|20)\d{2}/g)].map((m) => m[0]);
  if (statedYears.length === 0) return [];

  const letterHasMatchingYear = statedYears.some((year) => letter.includes(year));
  if (letterHasMatchingYear) return [];

  return [
    {
      code: "availability-contradiction",
      severity: "warning",
      message: `The cover letter discusses availability without matching your saved availability ("${stated}").`,
    },
  ];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface ConsistencyReport {
  warnings: ValidationWarning[];
  consistent: boolean;
}

/**
 * Compare a generated resume and cover letter for contradictions and for claims
 * neither document can support.
 */
export function checkResumeCoverLetterConsistency(
  profile: CandidateProfile,
  resume: GeneratedResume,
  coverLetterText: string
): ConsistencyReport {
  const index = buildEvidenceIndex(profile);
  const body = resumeText(resume);
  const letter = coverLetterText ?? "";

  const warnings: ValidationWarning[] = [
    ...checkUnsupportedFigures(letter, index, "The cover letter"),
    ...checkRankings(body, letter),
    ...checkGraduationDates(profile, letter),
    ...checkJobTitles(profile, letter),
    ...checkAvailability(profile, letter),
  ];

  // Deduplicate: the same figure often trips more than one rule.
  const seen = new Set<string>();
  const unique = warnings.filter((w) => {
    const key = `${w.code}:${w.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return {
    warnings: unique,
    consistent: unique.every((w) => w.severity === "info"),
  };
}
