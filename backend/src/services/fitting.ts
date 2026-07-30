import type {
  CandidateProfile,
  GeneratedResume,
  ResumePreferences,
  TailoredBullet,
  ValidationWarning,
} from "../types/application.js";
import { PREFERRED_BULLET_WORDS, wordCount } from "./claimValidator.js";

/**
 * Deterministic one-page fitting.
 *
 * Asking a model to "make it shorter" until it fits is slow, non-reproducible and
 * tends to delete the strongest evidence first. Instead the layout cost is
 * estimated locally and reductions are applied in a fixed, defensible order.
 */

interface LineBudget {
  perPage: number;
  /** Approximate words that fit on one full-width \small line. */
  wordsPerLine: number;
  /** Approximate words per line inside an indented bullet list. */
  bulletWordsPerLine: number;
}

const BUDGETS: Record<ResumePreferences["compactness"], LineBudget> = {
  comfortable: { perPage: 48, wordsPerLine: 16, bulletWordsPerLine: 14 },
  compact: { perPage: 53, wordsPerLine: 17, bulletWordsPerLine: 15 },
  maximum: { perPage: 58, wordsPerLine: 18, bulletWordsPerLine: 16 },
};

const HEADER_LINES = 4;
const SECTION_HEADER_LINES = 2;
const ENTRY_HEADER_LINES = 2;

export interface FitEstimate {
  lines: number;
  budget: number;
  fits: boolean;
}

/** Estimate how many rendered lines the resume occupies. */
export function estimateResumeLines(
  profile: CandidateProfile,
  resume: GeneratedResume,
  prefs: ResumePreferences
): FitEstimate {
  const budget = BUDGETS[prefs.compactness] ?? BUDGETS.compact;
  let lines = HEADER_LINES;

  if (prefs.includeProfile && resume.profileSummary?.trim()) {
    lines +=
      SECTION_HEADER_LINES +
      Math.ceil(wordCount(resume.profileSummary) / budget.wordsPerLine);
  }

  const educationEntries = profile.education.filter(
    (e) => e.institution.trim() || e.degree.trim()
  );
  if (educationEntries.length > 0) {
    lines += SECTION_HEADER_LINES;
    for (const entry of educationEntries) {
      lines += ENTRY_HEADER_LINES;
      if (entry.gpa?.trim()) lines += 1;
      if (entry.coursework.length > 0) {
        lines += Math.ceil(
          wordCount(entry.coursework.join(" ")) / budget.bulletWordsPerLine
        );
      }
    }
  }

  const skillCategories = resume.skillCategories.filter((c) => c.skills.length);
  if (skillCategories.length > 0) {
    lines += SECTION_HEADER_LINES;
    for (const category of skillCategories) {
      lines += Math.ceil(
        wordCount(`${category.name}: ${category.skills.join(", ")}`) /
          budget.bulletWordsPerLine
      );
    }
  }

  const countEntries = (
    ids: string[],
    bullets: Record<string, TailoredBullet[]>
  ) => {
    if (ids.length === 0) return 0;
    let total = SECTION_HEADER_LINES;
    for (const id of ids) {
      total += ENTRY_HEADER_LINES;
      for (const bullet of bullets[id] ?? []) {
        total += Math.ceil(wordCount(bullet.text) / budget.bulletWordsPerLine);
      }
    }
    return total;
  };

  lines += countEntries(resume.selectedExperienceIds, resume.experienceBullets);
  lines += countEntries(resume.selectedProjectIds, resume.projectBullets);

  const allowed = budget.perPage * prefs.pageLimit;
  return { lines, budget: allowed, fits: lines <= allowed };
}

/**
 * Trim a bullet toward a word target by dropping trailing clauses first.
 * Returns the original text when no safe reduction exists.
 */
export function shortenBullet(text: string, maxWords: number): string {
  if (wordCount(text) <= maxWords) return text;

  const segments = text.split(/,\s+/);
  while (segments.length > 1 && wordCount(segments.join(", ")) > maxWords) {
    segments.pop();
  }

  let result = segments.join(", ").trim();
  if (wordCount(result) > maxWords) {
    result = result.split(/\s+/).slice(0, maxWords).join(" ");
  }

  return result.replace(/[\s,;:]+$/, "").replace(/\s+(and|or|with|to|for|of|in)$/i, "");
}

/** Bullets carrying a verified figure are protected from removal for as long as possible. */
function hasMetric(bullet: TailoredBullet): boolean {
  return /\d/.test(bullet.text);
}

function keepStrongestBullet(bullets: TailoredBullet[]): TailoredBullet[] {
  if (bullets.length <= 1) return bullets;
  const locked = bullets.filter((b) => b.locked);
  if (locked.length) return locked.slice(0, 1);
  const quantified = bullets.find(hasMetric);
  return [quantified ?? bullets[0]];
}

export interface FitResult {
  resume: GeneratedResume;
  warnings: ValidationWarning[];
  estimate: FitEstimate;
}

export interface FitOptions {
  /** Entry ids ordered strongest first; the tail is cut before the head. */
  experienceRanking: string[];
  projectRanking: string[];
}

/**
 * Reduce the resume until it fits the page limit, applying steps in the order
 * that costs the least evidence: wording first, then low-priority bullets, then
 * whole projects, and only as a last resort an experience.
 */
export function fitResumeToPages(
  profile: CandidateProfile,
  resume: GeneratedResume,
  prefs: ResumePreferences,
  options: FitOptions
): FitResult {
  const warnings: ValidationWarning[] = [];
  let working: GeneratedResume = {
    ...resume,
    experienceBullets: { ...resume.experienceBullets },
    projectBullets: { ...resume.projectBullets },
    skillCategories: resume.skillCategories.map((c) => ({ ...c })),
  };

  const check = () => estimateResumeLines(profile, working, prefs);
  let estimate = check();
  if (estimate.fits) return { resume: working, warnings, estimate };

  // Step 1 — tighten the profile summary.
  if (working.profileSummary && wordCount(working.profileSummary) > 45) {
    working = {
      ...working,
      profileSummary: shortenBullet(working.profileSummary, 45),
    };
    warnings.push({
      code: "fit-profile-trimmed",
      severity: "info",
      message: "Profile summary was tightened to help the resume fit one page.",
    });
    estimate = check();
    if (estimate.fits) return { resume: working, warnings, estimate };
  }

  // Step 2 — cap skills per category.
  const skillCap = prefs.compactness === "maximum" ? 6 : 8;
  if (working.skillCategories.some((c) => c.skills.length > skillCap)) {
    working = {
      ...working,
      skillCategories: working.skillCategories.map((c) => ({
        ...c,
        skills: c.skills.slice(0, skillCap),
      })),
    };
    warnings.push({
      code: "fit-skills-trimmed",
      severity: "info",
      message: `Skill lists were capped at ${skillCap} entries per category to fit the page.`,
    });
    estimate = check();
    if (estimate.fits) return { resume: working, warnings, estimate };
  }

  // Step 3 — shorten any bullet above the preferred length.
  let shortened = false;
  const shortenMap = (map: Record<string, TailoredBullet[]>) =>
    Object.fromEntries(
      Object.entries(map).map(([id, bullets]) => [
        id,
        bullets.map((bullet) => {
          if (bullet.locked || wordCount(bullet.text) <= PREFERRED_BULLET_WORDS) {
            return bullet;
          }
          const text = shortenBullet(bullet.text, PREFERRED_BULLET_WORDS);
          if (text !== bullet.text) shortened = true;
          return { ...bullet, text };
        }),
      ])
    );

  const experienceBullets = shortenMap(working.experienceBullets);
  const projectBullets = shortenMap(working.projectBullets);
  if (shortened) {
    working = { ...working, experienceBullets, projectBullets };
    warnings.push({
      code: "fit-bullets-shortened",
      severity: "info",
      message: "Long bullets were shortened to the preferred length.",
    });
    estimate = check();
    if (estimate.fits) return { resume: working, warnings, estimate };
  }

  // Step 4 — drop the second bullet from the lowest-ranked projects.
  const projectsWeakestFirst = [...working.selectedProjectIds].sort(
    (a, b) => options.projectRanking.indexOf(b) - options.projectRanking.indexOf(a)
  );
  for (const id of projectsWeakestFirst) {
    const bullets = working.projectBullets[id] ?? [];
    if (bullets.length <= 1) continue;
    working = {
      ...working,
      projectBullets: {
        ...working.projectBullets,
        [id]: keepStrongestBullet(bullets),
      },
    };
    warnings.push({
      code: "fit-project-bullet-removed",
      severity: "info",
      targetId: id,
      message: "A lower-priority project bullet was removed to fit one page.",
    });
    estimate = check();
    if (estimate.fits) return { resume: working, warnings, estimate };
  }

  // Step 5 — remove the lowest-ranked projects.
  while (working.selectedProjectIds.length > 1) {
    const removed = projectsWeakestFirst.find((id) =>
      working.selectedProjectIds.includes(id)
    );
    if (!removed) break;
    const { [removed]: _dropped, ...rest } = working.projectBullets;
    working = {
      ...working,
      selectedProjectIds: working.selectedProjectIds.filter((id) => id !== removed),
      projectBullets: rest,
    };
    warnings.push({
      code: "fit-project-removed",
      severity: "warning",
      targetId: removed,
      message: "A project was removed from the resume to meet the page limit.",
    });
    estimate = check();
    if (estimate.fits) return { resume: working, warnings, estimate };
  }

  // Step 6 — last resort: drop the weakest experience.
  const experiencesWeakestFirst = [...working.selectedExperienceIds].sort(
    (a, b) =>
      options.experienceRanking.indexOf(b) - options.experienceRanking.indexOf(a)
  );
  while (working.selectedExperienceIds.length > 1) {
    const removed = experiencesWeakestFirst.find((id) =>
      working.selectedExperienceIds.includes(id)
    );
    if (!removed) break;
    const { [removed]: _dropped, ...rest } = working.experienceBullets;
    working = {
      ...working,
      selectedExperienceIds: working.selectedExperienceIds.filter(
        (id) => id !== removed
      ),
      experienceBullets: rest,
    };
    warnings.push({
      code: "fit-experience-removed",
      severity: "warning",
      targetId: removed,
      message:
        "An experience was removed from the resume to meet the page limit. Review this before exporting.",
    });
    estimate = check();
    if (estimate.fits) return { resume: working, warnings, estimate };
  }

  warnings.push({
    code: "fit-overflow",
    severity: "warning",
    message:
      "The resume is still likely to exceed the page limit. Try the Maximum compactness setting or remove an entry manually.",
  });

  return { resume: working, warnings, estimate };
}
