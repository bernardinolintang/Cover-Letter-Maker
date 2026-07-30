import {
  CoverLetterAiSchema,
  type GenerateCoverLetterRequest,
  type GeneratedCoverLetter,
  type ValidationWarning,
} from "../types/application.js";
import { generateStructured } from "./structuredLlm.js";
import {
  EVIDENCE_COVER_LETTER_SYSTEM_PROMPT,
  assembleCoverLetterText,
  buildEvidenceCoverLetterPrompt,
} from "../prompts/coverLetterEvidence.js";
import { buildEvidenceIndex, wordCount } from "./claimValidator.js";
import { checkResumeCoverLetterConsistency } from "./consistency.js";
import { postProcessLetter, formatDateBlock } from "./letterFormatting.js";
import { runQualityChecks } from "../validators/coverLetter.js";
import { buildDocumentFilename } from "./filenames.js";

export interface CoverLetterPackResult {
  coverLetter: GeneratedCoverLetter;
  warnings: ValidationWarning[];
  qualityChecks: ReturnType<typeof runQualityChecks>;
}

const NUMBER_PATTERN = /\d[\d.,]*/g;

/**
 * Generate a cover letter from the same evidence bank the resume uses.
 *
 * Paragraphs that cite no evidence are kept (a closing paragraph legitimately makes
 * no factual claim) but any paragraph asserting an unsupported figure is flagged.
 */
export async function generateEvidenceCoverLetter(
  req: GenerateCoverLetterRequest
): Promise<CoverLetterPackResult> {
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
    tone,
    mentionAvailability,
    mentionWorkAuthorisation,
    mentionRelocation,
    avoidTopics,
    systemPrompt,
  } = req;

  const date = req.date?.trim() || formatDateBlock(new Date());

  const letter = await generateStructured({
    label: "generateCoverLetter",
    system: systemPrompt?.trim() || EVIDENCE_COVER_LETTER_SYSTEM_PROMPT,
    user: buildEvidenceCoverLetterPrompt({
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
    }),
    schema: CoverLetterAiSchema,
    temperature: 0.5,
    maxTokens: 3000,
  });

  const index = buildEvidenceIndex(profile);
  const warnings: ValidationWarning[] = letter.warnings.map((message) => ({
    code: "model-warning",
    severity: "info" as const,
    message,
  }));

  letter.paragraphs.forEach((paragraph, i) => {
    const unknown = paragraph.sourceEvidenceIds.filter((id) => !index.byId.has(id));
    if (unknown.length) {
      warnings.push({
        code: "unknown-evidence-id",
        severity: "warning",
        message: `Paragraph ${i + 1} cited unknown evidence id(s): ${unknown.join(", ")}.`,
      });
    }

    for (const match of paragraph.text.matchAll(NUMBER_PATTERN)) {
      const value = match[0].replace(/[.,](?=\d{3}\b)/g, "").replace(/[.,]$/, "");
      if (!value || value.length <= 1) continue;
      if (index.numbers.has(value)) continue;
      warnings.push({
        code: "unsupported-metric",
        severity: "warning",
        message: `Paragraph ${i + 1} states "${match[0]}", which does not appear in your saved evidence.`,
      });
    }
  });

  const text = postProcessLetter(
    assembleCoverLetterText(letter, profile.personal.fullName)
  );

  const bodyWords = wordCount(letter.paragraphs.map((p) => p.text).join(" "));
  if (bodyWords < 260 || bodyWords > 400) {
    warnings.push({
      code: "letter-length",
      severity: "info",
      message: `Letter body is ${bodyWords} words; the target band is 280 to 380.`,
    });
  }

  if (resume) {
    warnings.push(
      ...checkResumeCoverLetterConsistency(profile, resume, text).warnings
    );
  }

  const qualityChecks = runQualityChecks(
    text,
    mentionAvailability ? profile.personal.availability ?? "" : ""
  );

  const coverLetter: GeneratedCoverLetter = {
    text,
    paragraphs: letter.paragraphs.map((p) => ({
      text: p.text,
      sourceEvidenceIds: p.sourceEvidenceIds.filter((id) => index.byId.has(id)),
    })),
    suggestedFilename: buildDocumentFilename({
      fullName: profile.personal.fullName,
      company,
      roleTitle,
      kind: "CoverLetter",
    }),
    warnings: warnings
      .filter((w) => w.severity !== "info")
      .map((w) => w.message),
  };

  return { coverLetter, warnings, qualityChecks };
}
