import type {
  CandidateProfile,
  EvidenceItem,
  JobAnalysis,
  ValidationWarning,
} from "../types/application.js";

/**
 * Claim validation: the guard rail that makes generated documents trustworthy.
 *
 * Nothing here asks a model whether the output is honest. Every check compares
 * generated text against the evidence bank the user saved and confirmed, so a
 * bullet can only survive if its facts already existed before generation.
 */

export const MAX_BULLET_WORDS = 45;
export const PREFERRED_BULLET_WORDS = 35;
export const MIN_BULLET_WORDS = 8;

/** Claims that are routinely invented by resume models; each needs real evidence. */
const HIGH_RISK_CLAIMS: Array<{ pattern: RegExp; label: string; needs: RegExp }> = [
  { pattern: /\ba\/b test(ing|s)?\b/i, label: "A/B testing", needs: /a\/b test/i },
  { pattern: /\bproduct roadmap\b/i, label: "product roadmap ownership", needs: /roadmap/i },
  { pattern: /\bPRD\b/, label: "PRD ownership", needs: /\bPRD\b|product requirements document/i },
  { pattern: /\bforecast(ing|ed|s)?\b/i, label: "forecasting", needs: /forecast/i },
  { pattern: /\bstakeholder management\b/i, label: "stakeholder management", needs: /stakeholder/i },
  { pattern: /\bmarket research\b/i, label: "market research", needs: /market research/i },
  { pattern: /\b(deployed|shipped) to production\b/i, label: "production deployment", needs: /production/i },
  { pattern: /\bled (a |the )?(team|organi[sz]ation|function)\b/i, label: "team leadership", needs: /\bled\b|\bmanaged\b|\blead\b/i },
  { pattern: /\bmentored\b/i, label: "mentoring", needs: /mentor/i },
  { pattern: /\bpatent(ed|s)?\b/i, label: "patent", needs: /patent/i },
];

const FILLER_PHRASES = [
  "hard working", "hard-working", "results driven", "results-driven",
  "team player", "passionate professional", "proven track record",
  "highly motivated", "dynamic professional", "detail oriented",
  "detail-oriented", "think outside the box", "go-getter", "self-starter",
];

const FIRST_PERSON = /\b(I|I'm|I've|my|me|we|we're|our|us)\b/i;

const NUMBER_PATTERN = /\d[\d.,]*/g;

/** Numbers that are safe to appear without matching evidence (ordinals, small counts). */
const AMBIENT_NUMBERS = new Set(["1", "2", "3"]);

export interface EvidenceIndex {
  byId: Map<string, EvidenceItem>;
  /** Every evidence statement plus structural fields, lowercased. */
  corpus: string;
  /** Digit sequences that appear anywhere in the profile. */
  numbers: Set<string>;
  /** Technologies and skills the candidate has actually claimed. */
  capabilities: Set<string>;
}

function normaliseNumber(raw: string): string {
  return raw.replace(/[.,](?=\d{3}\b)/g, "").replace(/[.,]$/, "");
}

/** Build the lookup structures every claim check runs against. */
export function buildEvidenceIndex(profile: CandidateProfile): EvidenceIndex {
  const byId = new Map<string, EvidenceItem>();
  const parts: string[] = [];
  const capabilities = new Set<string>();

  const addCapability = (value: string) => {
    const v = value.trim().toLowerCase();
    if (v) capabilities.add(v);
  };

  for (const edu of profile.education) {
    parts.push(
      [
        edu.institution, edu.degree, edu.field, edu.location, edu.gpa,
        edu.startDate, edu.endDate, edu.expectedGraduation,
        ...edu.coursework,
      ]
        .filter(Boolean)
        .join(" ")
    );
    edu.coursework.forEach(addCapability);
  }

  for (const exp of profile.experiences) {
    parts.push(
      [exp.company, exp.role, exp.location, exp.startDate, exp.endDate, exp.rawDescription]
        .filter(Boolean)
        .join(" ")
    );
    for (const item of exp.evidence) {
      byId.set(item.id, item);
      parts.push(item.statement);
    }
    exp.technologies.forEach(addCapability);
    exp.skills.forEach(addCapability);
    exp.domains.forEach(addCapability);
  }

  for (const proj of profile.projects) {
    parts.push(
      [proj.name, proj.role, proj.date, proj.problem, proj.award, ...proj.actions, ...proj.results]
        .filter(Boolean)
        .join(" ")
    );
    for (const item of proj.evidence) {
      byId.set(item.id, item);
      parts.push(item.statement);
    }
    proj.technologies.forEach(addCapability);
    proj.skills.forEach(addCapability);
  }

  for (const category of profile.skills) {
    parts.push(category.skills.join(" "));
    category.skills.forEach(addCapability);
  }

  const corpus = parts.join(" \n ").toLowerCase();

  const numbers = new Set<string>();
  for (const match of corpus.matchAll(NUMBER_PATTERN)) {
    numbers.add(normaliseNumber(match[0]));
  }

  return { byId, corpus, numbers, capabilities };
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export interface BulletVerdict {
  /** False means the bullet must be excluded from the resume entirely. */
  accepted: boolean;
  warnings: ValidationWarning[];
}

export interface BulletCheckContext {
  index: EvidenceIndex;
  analysis?: JobAnalysis;
  /** Identifier used to attach warnings to the right bullet in the UI. */
  targetId: string;
  label: string;
}

/**
 * Validate a single generated bullet.
 *
 * A missing or unknown evidence ID is fatal — an unsourced bullet is exactly the
 * kind of confident fabrication this product exists to prevent. Everything else
 * downgrades to a warning the user can review and override.
 */
export function validateBullet(
  text: string,
  sourceEvidenceIds: string[],
  context: BulletCheckContext
): BulletVerdict {
  const { index, analysis, targetId, label } = context;
  const warnings: ValidationWarning[] = [];
  let accepted = true;

  const knownIds = sourceEvidenceIds.filter((id) => index.byId.has(id));
  const unknownIds = sourceEvidenceIds.filter((id) => !index.byId.has(id));

  if (knownIds.length === 0) {
    accepted = false;
    warnings.push({
      code: "missing-evidence",
      severity: "error",
      targetId,
      message: `${label}: dropped because it cited no evidence from your profile.`,
    });
  } else if (unknownIds.length > 0) {
    warnings.push({
      code: "unknown-evidence-id",
      severity: "warning",
      targetId,
      message: `${label}: cited unknown evidence id(s) ${unknownIds.join(", ")}; they were ignored.`,
    });
  }

  const words = wordCount(text);
  if (words > MAX_BULLET_WORDS) {
    warnings.push({
      code: "bullet-too-long",
      severity: "warning",
      targetId,
      message: `${label}: ${words} words exceeds the ${MAX_BULLET_WORDS}-word maximum.`,
    });
  } else if (words > PREFERRED_BULLET_WORDS) {
    warnings.push({
      code: "bullet-long",
      severity: "info",
      targetId,
      message: `${label}: ${words} words is above the preferred ${PREFERRED_BULLET_WORDS}-word length.`,
    });
  } else if (words > 0 && words < MIN_BULLET_WORDS) {
    warnings.push({
      code: "bullet-too-short",
      severity: "info",
      targetId,
      message: `${label}: only ${words} words; consider adding method or result context.`,
    });
  }

  if (FIRST_PERSON.test(text)) {
    warnings.push({
      code: "first-person",
      severity: "warning",
      targetId,
      message: `${label}: uses first-person language, which does not belong in a resume bullet.`,
    });
  }

  const lower = text.toLowerCase();
  for (const phrase of FILLER_PHRASES) {
    if (lower.includes(phrase)) {
      warnings.push({
        code: "filler-language",
        severity: "warning",
        targetId,
        message: `${label}: contains generic filler ("${phrase}").`,
      });
    }
  }

  for (const claim of HIGH_RISK_CLAIMS) {
    if (claim.pattern.test(text) && !claim.needs.test(index.corpus)) {
      warnings.push({
        code: "unsupported-responsibility",
        severity: "warning",
        targetId,
        message: `${label}: claims ${claim.label}, which is not supported by any saved evidence.`,
      });
    }
  }

  for (const match of text.matchAll(NUMBER_PATTERN)) {
    const value = normaliseNumber(match[0]);
    if (!value || AMBIENT_NUMBERS.has(value)) continue;
    if (!index.numbers.has(value)) {
      warnings.push({
        code: "unsupported-metric",
        severity: "warning",
        targetId,
        message: `${label}: the figure "${match[0]}" does not appear in your saved evidence.`,
      });
    }
  }

  if (analysis) {
    for (const skill of analysis.technicalSkills) {
      const needle = skill.trim().toLowerCase();
      if (!needle || needle.length < 2) continue;
      if (!lower.includes(needle)) continue;
      if (index.capabilities.has(needle)) continue;
      if (index.corpus.includes(needle)) continue;
      warnings.push({
        code: "unsupported-technology",
        severity: "warning",
        targetId,
        message: `${label}: mentions "${skill}" from the job description, but your profile has no evidence of it.`,
      });
    }
  }

  return { accepted, warnings };
}

/** Flag bullets whose normalised text repeats elsewhere in the resume. */
export function findDuplicateBullets(
  bullets: Array<{ id: string; text: string }>
): ValidationWarning[] {
  const seen = new Map<string, string>();
  const warnings: ValidationWarning[] = [];

  for (const bullet of bullets) {
    const key = bullet.text.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
    if (!key) continue;
    const first = seen.get(key);
    if (first) {
      warnings.push({
        code: "duplicate-bullet",
        severity: "warning",
        targetId: bullet.id,
        message: "Duplicate bullet text appears more than once in the resume.",
      });
    } else {
      seen.set(key, bullet.id);
    }
  }

  return warnings;
}

/** Skills may only be listed if the profile can back them up. */
export function validateSkillCategories(
  categories: Array<{ name: string; skills: string[] }>,
  index: EvidenceIndex
): { categories: Array<{ name: string; skills: string[] }>; warnings: ValidationWarning[] } {
  const warnings: ValidationWarning[] = [];
  const seen = new Set<string>();

  const cleaned = categories.map((category) => {
    const kept: string[] = [];
    for (const skill of category.skills) {
      const key = skill.trim().toLowerCase();
      if (!key) continue;

      if (seen.has(key)) {
        warnings.push({
          code: "duplicate-skill",
          severity: "info",
          message: `Skill "${skill}" was listed in more than one category; kept the first.`,
        });
        continue;
      }

      if (!index.capabilities.has(key) && !index.corpus.includes(key)) {
        warnings.push({
          code: "unsupported-skill",
          severity: "warning",
          message: `Skill "${skill}" is not backed by your profile and was removed.`,
        });
        continue;
      }

      seen.add(key);
      kept.push(skill);
    }
    return { name: category.name, skills: kept };
  });

  return { categories: cleaned.filter((c) => c.skills.length > 0), warnings };
}

/** Profile summary checks: length band, first person, filler. */
export function validateProfileSummary(summary: string): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];
  if (!summary.trim()) return warnings;

  const words = wordCount(summary);
  if (words < 30 || words > 60) {
    warnings.push({
      code: "profile-length",
      severity: "info",
      message: `Profile summary is ${words} words; the target band is 35 to 55.`,
    });
  }
  if (FIRST_PERSON.test(summary)) {
    warnings.push({
      code: "first-person",
      severity: "warning",
      message: "Profile summary uses first-person language.",
    });
  }
  const lower = summary.toLowerCase();
  for (const phrase of FILLER_PHRASES) {
    if (lower.includes(phrase)) {
      warnings.push({
        code: "filler-language",
        severity: "warning",
        message: `Profile summary contains generic filler ("${phrase}").`,
      });
    }
  }
  return warnings;
}

/** Contact block completeness and obviously malformed links. */
export function validateContactDetails(
  profile: CandidateProfile
): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];
  const p = profile.personal;

  if (!p.fullName?.trim()) {
    warnings.push({ code: "missing-contact", severity: "error", message: "Profile has no full name." });
  }
  if (!p.email?.trim()) {
    warnings.push({ code: "missing-contact", severity: "error", message: "Profile has no email address." });
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim())) {
    warnings.push({ code: "invalid-email", severity: "warning", message: `"${p.email}" does not look like a valid email address.` });
  }
  if (!p.phone?.trim()) {
    warnings.push({ code: "missing-contact", severity: "info", message: "Profile has no phone number." });
  }

  for (const [label, value] of [
    ["LinkedIn", p.linkedin],
    ["GitHub", p.github],
    ["Website", p.website],
  ] as const) {
    if (!value?.trim()) continue;
    const trimmed = value.trim();
    if (/\s/.test(trimmed)) {
      warnings.push({ code: "broken-url", severity: "warning", message: `${label} link contains spaces and may not resolve.` });
      continue;
    }
    if (!/^https?:\/\//i.test(trimmed) && !/^[\w.-]+\.[a-z]{2,}/i.test(trimmed)) {
      warnings.push({ code: "broken-url", severity: "info", message: `${label} value "${trimmed}" is not a full URL.` });
    }
  }

  return warnings;
}

/**
 * A requirement can only be reported as a strong match when evidence backs it.
 * Unsupported "strong" verdicts are downgraded rather than dropped, so the user
 * still sees the requirement and understands why it is not a clean match.
 */
export function enforceRequirementEvidence(
  analysis: JobAnalysis,
  index: EvidenceIndex
): { analysis: JobAnalysis; warnings: ValidationWarning[] } {
  const warnings: ValidationWarning[] = [];

  const requirements = analysis.requirements.map((req) => {
    const validIds = req.evidenceIds.filter((id) => index.byId.has(id));

    if (req.matchLevel !== "missing" && validIds.length === 0) {
      warnings.push({
        code: "unsupported-match",
        severity: "warning",
        message: `Requirement "${req.requirement}" was reported as a ${req.matchLevel} match with no supporting evidence; downgraded to missing.`,
      });
      return { ...req, evidenceIds: [], matchLevel: "missing" as const };
    }

    return { ...req, evidenceIds: validIds };
  });

  return { analysis: { ...analysis, requirements }, warnings };
}

/** Directional coverage score. Not a hiring probability, and labelled as such in the UI. */
export function computeMatchScore(analysis: JobAnalysis): number {
  const weights = { strong: 1, partial: 0.5, missing: 0 } as const;
  let total = 0;
  let earned = 0;

  for (const req of analysis.requirements) {
    const weight = req.importance === "mandatory" ? 2 : 1;
    total += weight;
    earned += weight * weights[req.matchLevel];
  }

  if (total === 0) return 0;
  return Math.round((earned / total) * 100);
}
