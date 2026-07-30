import { randomUUID } from "node:crypto";
import {
  BulletRewriteAiSchema,
  ResumeContentAiSchema,
  ResumePreferencesSchema,
  type GenerateResumeRequest,
  type GeneratedResume,
  type RegenerateBulletRequest,
  type ResumePreferences,
  type TailoredBullet,
  type ValidationWarning,
} from "../types/application.js";
import { generateStructured } from "./structuredLlm.js";
import {
  RESUME_SYSTEM_PROMPT,
  BULLET_REWRITE_SYSTEM_PROMPT,
  buildBulletRewritePrompt,
  buildResumeUserPrompt,
} from "../prompts/resumeSystem.js";
import {
  buildEvidenceIndex,
  findDuplicateBullets,
  validateBullet,
  validateContactDetails,
  validateProfileSummary,
  validateSkillCategories,
} from "./claimValidator.js";
import { rankCandidateEvidence, selectTopIds } from "./evidenceRanker.js";
import { fitResumeToPages, type FitEstimate } from "./fitting.js";
import { renderResumeLatex } from "../latex/resumeTemplate.js";
import { buildDocumentFilename } from "./filenames.js";

export interface ResumeGenerationResult {
  resume: GeneratedResume;
  warnings: ValidationWarning[];
  estimate: FitEstimate;
  matchSummary: unknown;
  ranking: ReturnType<typeof rankCandidateEvidence>;
}

function mergePreferences(
  base: ResumePreferences,
  overrides?: Partial<ResumePreferences>
): ResumePreferences {
  return ResumePreferencesSchema.parse({ ...base, ...(overrides ?? {}) });
}

/**
 * Generate a tailored resume.
 *
 * Order matters: rank locally, ask the model only for wording and selection, then
 * validate every claim, then fit the page, then render LaTeX. Layout and honesty
 * are decided by code; only the prose comes from the model.
 */
export async function generateResume(
  req: GenerateResumeRequest
): Promise<ResumeGenerationResult> {
  const { profile, analysis, jobDescription, company, roleTitle, selection } = req;
  const prefs = mergePreferences(profile.preferences, req.preferences);

  const ranking = rankCandidateEvidence(profile, analysis);
  const selectedExperienceIds = selectTopIds(
    ranking.experiences,
    prefs.experienceLimit,
    selection?.experienceIds
  ).filter((id) => profile.experiences.some((e) => e.id === id));
  const selectedProjectIds = selectTopIds(
    ranking.projects,
    prefs.projectLimit,
    selection?.projectIds
  ).filter((id) => profile.projects.some((p) => p.id === id));

  const content = await generateStructured({
    label: "generateResumeContent",
    system: RESUME_SYSTEM_PROMPT,
    user: buildResumeUserPrompt({
      profile,
      analysis,
      jobDescription,
      company,
      roleTitle,
      selectedExperienceIds,
      selectedProjectIds,
      ranking,
      preferences: prefs,
    }),
    schema: ResumeContentAiSchema,
    temperature: 0.25,
    maxTokens: 5000,
  });

  const index = buildEvidenceIndex(profile);
  const warnings: ValidationWarning[] = [
    ...validateContactDetails(profile),
    ...validateProfileSummary(content.profileSummary),
  ];

  const excluded = new Set(selection?.excludedEvidenceIds ?? []);

  const buildBullets = (
    entries: Array<{ id: string; bullets: Array<{ text: string; sourceEvidenceIds: string[]; keywordsCovered: string[] }> }>,
    selectedIds: string[],
    labelFor: (id: string) => string
  ): Record<string, TailoredBullet[]> => {
    const map: Record<string, TailoredBullet[]> = {};

    for (const id of selectedIds) {
      const entry = entries.find((e) => e.id === id);
      const accepted: TailoredBullet[] = [];

      for (const bullet of entry?.bullets ?? []) {
        const bulletId = randomUUID();
        const sourceIds = bullet.sourceEvidenceIds.filter((eid) => !excluded.has(eid));
        const verdict = validateBullet(bullet.text, sourceIds, {
          index,
          analysis,
          targetId: bulletId,
          label: labelFor(id),
        });
        warnings.push(...verdict.warnings);
        if (!verdict.accepted) continue;

        accepted.push({
          id: bulletId,
          text: bullet.text.trim(),
          sourceEvidenceIds: sourceIds.filter((eid) => index.byId.has(eid)),
          keywordsCovered: bullet.keywordsCovered,
          locked: false,
        });
        if (accepted.length >= prefs.bulletsPerEntry) break;
      }

      if (accepted.length === 0) {
        warnings.push({
          code: "entry-without-bullets",
          severity: "warning",
          targetId: id,
          message: `${labelFor(id)}: no bullet survived claim validation, so the entry has no content.`,
        });
      }

      map[id] = accepted;
    }

    return map;
  };

  const experienceLabel = (id: string) => {
    const exp = profile.experiences.find((e) => e.id === id);
    return exp ? `${exp.role} at ${exp.company}` : `Experience ${id}`;
  };
  const projectLabel = (id: string) => {
    const proj = profile.projects.find((p) => p.id === id);
    return proj ? proj.name : `Project ${id}`;
  };

  const experienceBullets = buildBullets(
    content.experiences.map((e) => ({ id: e.experienceId, bullets: e.bullets })),
    selectedExperienceIds,
    experienceLabel
  );
  const projectBullets = buildBullets(
    content.projects.map((p) => ({ id: p.projectId, bullets: p.bullets })),
    selectedProjectIds,
    projectLabel
  );

  const { categories, warnings: skillWarnings } = validateSkillCategories(
    content.skillCategories,
    index
  );
  warnings.push(...skillWarnings);

  warnings.push(
    ...findDuplicateBullets(
      [
        ...Object.values(experienceBullets).flat(),
        ...Object.values(projectBullets).flat(),
      ].map((b) => ({ id: b.id, text: b.text }))
    )
  );

  // Entries that ended up empty are dropped rather than rendered as a bare heading.
  const keptExperienceIds = selectedExperienceIds.filter(
    (id) => (experienceBullets[id] ?? []).length > 0
  );
  const keptProjectIds = selectedProjectIds.filter(
    (id) => (projectBullets[id] ?? []).length > 0
  );

  const suggestedFilename = buildDocumentFilename({
    fullName: profile.personal.fullName,
    company,
    roleTitle,
    kind: "Resume",
  });

  const draft: GeneratedResume = {
    profileSummary: prefs.includeProfile ? content.profileSummary : undefined,
    selectedExperienceIds: keptExperienceIds,
    selectedProjectIds: keptProjectIds,
    skillCategories: categories.map((c) => ({ id: randomUUID(), ...c })),
    experienceBullets,
    projectBullets,
    latex: "",
    suggestedFilename,
    warnings: content.warnings,
  };

  const fitted = fitResumeToPages(profile, draft, prefs, {
    experienceRanking: ranking.experiences.map((r) => r.id),
    projectRanking: ranking.projects.map((r) => r.id),
  });
  warnings.push(...fitted.warnings);

  const resume: GeneratedResume = {
    ...fitted.resume,
    latex: renderResumeLatex({
      profile,
      resume: fitted.resume,
      preferences: prefs,
    }),
    warnings: [
      ...content.warnings,
      ...warnings.filter((w) => w.severity !== "info").map((w) => w.message),
    ],
  };

  return {
    resume,
    warnings,
    estimate: fitted.estimate,
    matchSummary: content.matchSummary,
    ranking,
  };
}

export interface BulletRegenerationResult {
  bullet: TailoredBullet;
  warnings: ValidationWarning[];
}

/**
 * Regenerate or restyle a single bullet without touching the rest of the resume.
 * A style action can change tone; it can never introduce a new fact, because the
 * rewrite is validated against the same evidence index.
 */
export async function regenerateBullet(
  req: RegenerateBulletRequest
): Promise<BulletRegenerationResult> {
  const { profile, analysis, entryKind, entryId, currentText, style } = req;

  const entry =
    entryKind === "experience"
      ? profile.experiences.find((e) => e.id === entryId)
      : profile.projects.find((p) => p.id === entryId);

  if (!entry) {
    throw new Error(`Unknown ${entryKind} id: ${entryId}`);
  }

  const label =
    "role" in entry && "company" in entry
      ? `${entry.role} at ${entry.company}`
      : (entry as { name: string }).name;

  const entryContext =
    "company" in entry
      ? `Company: ${entry.company}\nRole: ${entry.role}\nDates: ${entry.startDate} to ${entry.endDate || "Present"}\nTechnologies: ${entry.technologies.join(", ")}`
      : `Project: ${(entry as { name: string }).name}\nTechnologies: ${entry.technologies.join(", ")}`;

  const result = await generateStructured({
    label: "regenerateBullet",
    system: BULLET_REWRITE_SYSTEM_PROMPT,
    user: buildBulletRewritePrompt({
      entryLabel: label,
      entryContext,
      evidence: entry.evidence,
      currentText,
      style,
      analysis,
    }),
    schema: BulletRewriteAiSchema,
    temperature: style === "restore" ? 0.05 : 0.4,
    maxTokens: 700,
  });

  const index = buildEvidenceIndex(profile);
  const bulletId = randomUUID();
  const verdict = validateBullet(result.text, result.sourceEvidenceIds, {
    index,
    analysis,
    targetId: bulletId,
    label,
  });

  if (!verdict.accepted) {
    throw new Error(
      "The rewritten bullet cited no evidence from your profile and was rejected. Try again or add evidence to this entry."
    );
  }

  return {
    bullet: {
      id: bulletId,
      text: result.text.trim(),
      sourceEvidenceIds: result.sourceEvidenceIds.filter((id) => index.byId.has(id)),
      keywordsCovered: result.keywordsCovered,
      locked: false,
    },
    warnings: verdict.warnings,
  };
}
