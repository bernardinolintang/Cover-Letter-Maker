import type {
  CandidateProfile,
  ExperienceEntry,
  JobAnalysis,
  ProjectEntry,
} from "../types/application.js";

/**
 * Deterministic relevance ranking.
 *
 * Ordering entries is a scoring problem, not a language problem, so it runs
 * locally: the same profile and job always produce the same shortlist, and the
 * result is testable without calling a model.
 */

export interface RankedEntry {
  id: string;
  score: number;
  matchedKeywords: string[];
  reasons: string[];
}

export interface RankingResult {
  experiences: RankedEntry[];
  projects: RankedEntry[];
}

const STOP_WORDS = new Set([
  "and", "the", "for", "with", "you", "our", "are", "will", "have", "that",
  "this", "from", "your", "who", "any", "all", "using", "use", "work",
  "working", "team", "teams", "role", "roles", "job", "new", "such", "into",
  "across", "within", "able", "must", "should", "including", "experience",
  "years", "year", "strong", "good", "plus", "etc",
]);

const METRIC_PATTERN =
  /\d+(?:[.,]\d+)?\s*(?:%|percent|x|k\b|m\b|bn\b|million|billion|hours?|days?|weeks?|months?|users?|records?|customers?|teams?|points?)/i;

const OWNERSHIP_WORDS = [
  "led", "owned", "drove", "founded", "managed", "directed", "coordinated",
  "spearheaded", "architected", "designed",
];

export function tokenise(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+#./ ]+/g, " ")
    .split(/\s+/)
    .map((t) => t.replace(/^[./]+|[./]+$/g, ""))
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t));
}

/** Multi-word job keywords are matched as phrases; single words as tokens. */
function matchKeywords(haystack: string, keywords: string[]): string[] {
  const lower = ` ${haystack.toLowerCase()} `;
  const tokens = new Set(tokenise(haystack));
  const hits = new Set<string>();

  for (const keyword of keywords) {
    const kw = keyword.trim().toLowerCase();
    if (!kw) continue;
    if (kw.includes(" ")) {
      if (lower.includes(kw)) hits.add(keyword);
    } else if (tokens.has(kw) || lower.includes(` ${kw} `)) {
      hits.add(keyword);
    }
  }

  return [...hits];
}

/** Extract the latest 4-digit year mentioned, used as a recency proxy. */
function latestYear(...values: Array<string | undefined>): number | undefined {
  let best: number | undefined;
  for (const value of values) {
    if (!value) continue;
    if (/present|current|now|ongoing/i.test(value)) return new Date().getFullYear();
    for (const match of value.matchAll(/(19|20)\d{2}/g)) {
      const year = Number(match[0]);
      if (best === undefined || year > best) best = year;
    }
  }
  return best;
}

function recencyScore(year: number | undefined): number {
  if (year === undefined) return 4;
  const age = new Date().getFullYear() - year;
  if (age <= 0) return 12;
  if (age === 1) return 10;
  if (age === 2) return 7;
  if (age === 3) return 5;
  if (age <= 5) return 3;
  return 1;
}

interface ScoreInput {
  text: string;
  technologies: string[];
  skills: string[];
  domains: string[];
  evidenceStatements: string[];
  year: number | undefined;
}

function scoreEntry(
  input: ScoreInput,
  analysis: JobAnalysis
): { score: number; matchedKeywords: string[]; reasons: string[] } {
  const reasons: string[] = [];
  const corpus = [
    input.text,
    input.technologies.join(" "),
    input.skills.join(" "),
    input.domains.join(" "),
    input.evidenceStatements.join(" "),
  ].join(" ");

  const responsibilityHits = matchKeywords(corpus, analysis.responsibilities);
  const mandatoryHits = matchKeywords(corpus, analysis.mandatoryRequirements);
  const preferredHits = matchKeywords(corpus, analysis.preferredRequirements);
  const technicalHits = matchKeywords(
    [input.technologies.join(" "), input.skills.join(" "), corpus].join(" "),
    analysis.technicalSkills
  );
  const domainHits = matchKeywords(
    [input.domains.join(" "), corpus].join(" "),
    analysis.domainSkills
  );
  const keywordHits = matchKeywords(corpus, analysis.keywords);

  let score = 0;
  score += mandatoryHits.length * 9;
  score += responsibilityHits.length * 6;
  score += technicalHits.length * 5;
  score += domainHits.length * 4;
  score += preferredHits.length * 3;
  score += keywordHits.length * 2;

  if (mandatoryHits.length)
    reasons.push(`Covers ${mandatoryHits.length} mandatory requirement(s)`);
  if (technicalHits.length)
    reasons.push(`Technical overlap: ${technicalHits.slice(0, 4).join(", ")}`);
  if (domainHits.length)
    reasons.push(`Domain overlap: ${domainHits.slice(0, 3).join(", ")}`);

  const quantified = input.evidenceStatements.filter((s) =>
    METRIC_PATTERN.test(s)
  ).length;
  if (quantified > 0) {
    score += Math.min(quantified, 3) * 4;
    reasons.push(`${quantified} verified quantified result(s)`);
  }

  const ownership = OWNERSHIP_WORDS.some((w) =>
    new RegExp(`\\b${w}\\b`, "i").test(corpus)
  );
  if (ownership) {
    score += 3;
    reasons.push("Demonstrates ownership");
  }

  const recency = recencyScore(input.year);
  score += recency;
  if (input.year) reasons.push(`Recency: ${input.year}`);

  // Depth of the evidence bank itself — thin entries are weaker material.
  score += Math.min(input.evidenceStatements.length, 5);

  const matchedKeywords = [
    ...new Set([
      ...mandatoryHits,
      ...technicalHits,
      ...domainHits,
      ...keywordHits,
    ]),
  ];

  return { score, matchedKeywords, reasons };
}

function experienceInput(entry: ExperienceEntry): ScoreInput {
  return {
    text: [entry.role, entry.company, entry.rawDescription ?? ""].join(" "),
    technologies: entry.technologies,
    skills: entry.skills,
    domains: entry.domains,
    evidenceStatements: entry.evidence.map((e) => e.statement),
    year: latestYear(entry.endDate, entry.startDate),
  };
}

function projectInput(entry: ProjectEntry): ScoreInput {
  return {
    text: [
      entry.name,
      entry.role ?? "",
      entry.problem ?? "",
      entry.award ?? "",
      entry.actions.join(" "),
      entry.results.join(" "),
    ].join(" "),
    technologies: entry.technologies,
    skills: entry.skills,
    domains: [],
    evidenceStatements: entry.evidence.map((e) => e.statement),
    year: latestYear(entry.date),
  };
}

/**
 * Rank every experience and project against the analysed job, highest first.
 * Ties break on entry order so results stay stable between runs.
 */
export function rankCandidateEvidence(
  profile: CandidateProfile,
  analysis: JobAnalysis
): RankingResult {
  const rank = <T extends { id: string }>(
    entries: T[],
    toInput: (entry: T) => ScoreInput
  ): RankedEntry[] =>
    entries
      .map((entry, index) => {
        const { score, matchedKeywords, reasons } = scoreEntry(
          toInput(entry),
          analysis
        );
        return { id: entry.id, score, matchedKeywords, reasons, index };
      })
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .map(({ index: _index, ...rest }) => rest);

  return {
    experiences: rank(profile.experiences, experienceInput),
    projects: rank(profile.projects, projectInput),
  };
}

/**
 * Pick the top N ids, honouring an explicit user selection when one is supplied.
 * A user selection always wins: the ranker informs the default, it does not
 * override a choice the user has already made.
 */
export function selectTopIds(
  ranked: RankedEntry[],
  limit: number,
  explicitIds?: string[]
): string[] {
  if (explicitIds?.length) return explicitIds.slice(0, Math.max(limit, explicitIds.length));
  return ranked.slice(0, limit).map((r) => r.id);
}
