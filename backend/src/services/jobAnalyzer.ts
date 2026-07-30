import {
  JobAnalysisAiSchema,
  JobAnalysisSchema,
  type AnalyseJobRequest,
  type JobAnalysis,
  type ValidationWarning,
} from "../types/application.js";
import { generateStructured } from "./structuredLlm.js";
import {
  JOB_ANALYSIS_SYSTEM_PROMPT,
  buildJobAnalysisUserPrompt,
} from "../prompts/jobAnalysis.js";
import {
  buildEvidenceIndex,
  computeMatchScore,
  enforceRequirementEvidence,
  validateContactDetails,
} from "./claimValidator.js";
import { rankCandidateEvidence, type RankingResult } from "./evidenceRanker.js";

export interface JobAnalysisResult {
  analysis: JobAnalysis;
  /** Directional coverage percentage, not a hiring probability. */
  matchScore: number;
  ranking: RankingResult;
  warnings: ValidationWarning[];
}

/**
 * Analyse a job description against the candidate's evidence bank.
 *
 * The model's requirement matches are treated as proposals: any match claiming
 * evidence that does not exist is downgraded before the result reaches the user.
 */
export async function analyseJobDescription(
  req: AnalyseJobRequest
): Promise<JobAnalysisResult> {
  const { profile, jobDescription, company, roleTitle, location, employmentType } =
    req;

  const raw = await generateStructured({
    label: "analyseJobDescription",
    system: JOB_ANALYSIS_SYSTEM_PROMPT,
    user: buildJobAnalysisUserPrompt({
      profile,
      jobDescription,
      company,
      roleTitle,
      location,
      employmentType,
    }),
    schema: JobAnalysisAiSchema,
    temperature: 0.15,
    maxTokens: 4096,
  });

  const parsed = JobAnalysisSchema.parse(raw);
  const index = buildEvidenceIndex(profile);
  const { analysis, warnings } = enforceRequirementEvidence(parsed, index);

  const contactWarnings = validateContactDetails(profile).filter(
    (w) => w.severity !== "info"
  );

  return {
    analysis,
    matchScore: computeMatchScore(analysis),
    ranking: rankCandidateEvidence(profile, analysis),
    warnings: [...warnings, ...contactWarnings],
  };
}
