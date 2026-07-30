import { Router, type Request, type Response } from "express";
import type { TypeOf, ZodTypeAny } from "zod";
import {
  AnalyseJobRequestSchema,
  CheckConsistencyRequestSchema,
  GenerateCoverLetterRequestSchema,
  GenerateResumeRequestSchema,
  ParseProfileRequestSchema,
  RegenerateBulletRequestSchema,
  RenderLatexRequestSchema,
  ResumePreferencesSchema,
} from "../types/application.js";
import { analyseJobDescription } from "../services/jobAnalyzer.js";
import { generateResume, regenerateBullet } from "../services/resumeGenerator.js";
import { generateEvidenceCoverLetter } from "../services/coverLetterPack.js";
import { checkResumeCoverLetterConsistency } from "../services/consistency.js";
import { parseProfileDocument } from "../services/profileParser.js";
import { renderResumeLatex } from "../latex/resumeTemplate.js";
import { StructuredGenerationError } from "../services/structuredLlm.js";
import { asConfigurationError, asRateLimitError } from "../services/apiErrors.js";
import { RESUME_SYSTEM_PROMPT } from "../prompts/resumeSystem.js";
import { EVIDENCE_COVER_LETTER_SYSTEM_PROMPT } from "../prompts/coverLetterEvidence.js";

const router = Router();

/** Parse a request body against a schema, replying with field errors on failure. */
function parseBody<S extends ZodTypeAny>(
  schema: S,
  req: Request,
  res: Response
): TypeOf<S> | undefined {
  const result = schema.safeParse(req.body);
  if (result.success) return result.data;

  res.status(400).json({
    error: "Invalid request body",
    details: result.error.flatten().fieldErrors,
  });
  return undefined;
}

/** Map thrown errors onto status codes; schema failures are the client's problem to retry. */
function handleError(res: Response, err: unknown, fallback: string): void {
  const friendly = asRateLimitError(err) ?? asConfigurationError(err);
  if (friendly) {
    console.warn(`${fallback}: ${friendly.code}`);
    res.status(friendly.status).json({
      error: friendly.message,
      code: friendly.code,
    });
    return;
  }

  if (err instanceof StructuredGenerationError) {
    console.error(`${fallback}:`, err.message, err.issues);
    res.status(502).json({
      error:
        "The AI returned output that failed validation. Please try again; if it keeps failing, simplify the input.",
      details: err.issues.slice(0, 8),
    });
    return;
  }

  console.error(`${fallback}:`, err);
  res.status(500).json({
    error: err instanceof Error ? err.message : fallback,
  });
}

// POST /api/application/analyse-job
router.post("/analyse-job", async (req: Request, res: Response): Promise<void> => {
  const body = parseBody(AnalyseJobRequestSchema, req, res);
  if (!body) return;

  try {
    res.json(await analyseJobDescription(body));
  } catch (err) {
    handleError(res, err, "Job analysis failed");
  }
});

// POST /api/application/generate-resume
router.post(
  "/generate-resume",
  async (req: Request, res: Response): Promise<void> => {
    const body = parseBody(GenerateResumeRequestSchema, req, res);
    if (!body) return;

    try {
      res.json(await generateResume(body));
    } catch (err) {
      handleError(res, err, "Resume generation failed");
    }
  }
);

// POST /api/application/regenerate-bullet
router.post(
  "/regenerate-bullet",
  async (req: Request, res: Response): Promise<void> => {
    const body = parseBody(RegenerateBulletRequestSchema, req, res);
    if (!body) return;

    try {
      res.json(await regenerateBullet(body));
    } catch (err) {
      handleError(res, err, "Bullet regeneration failed");
    }
  }
);

// POST /api/application/generate-cover-letter
router.post(
  "/generate-cover-letter",
  async (req: Request, res: Response): Promise<void> => {
    const body = parseBody(GenerateCoverLetterRequestSchema, req, res);
    if (!body) return;

    try {
      res.json(await generateEvidenceCoverLetter(body));
    } catch (err) {
      handleError(res, err, "Cover letter generation failed");
    }
  }
);

// POST /api/application/check-consistency — deterministic, no AI call.
router.post(
  "/check-consistency",
  (req: Request, res: Response): void => {
    const body = parseBody(CheckConsistencyRequestSchema, req, res);
    if (!body) return;

    try {
      res.json(
        checkResumeCoverLetterConsistency(
          body.profile,
          body.resume,
          body.coverLetterText
        )
      );
    } catch (err) {
      handleError(res, err, "Consistency check failed");
    }
  }
);

// POST /api/application/render-latex — re-render after manual edits, no AI call.
router.post("/render-latex", (req: Request, res: Response): void => {
  const body = parseBody(RenderLatexRequestSchema, req, res);
  if (!body) return;

  try {
    const preferences = ResumePreferencesSchema.parse({
      ...body.profile.preferences,
      ...(body.preferences ?? {}),
    });

    res.json({
      latex: renderResumeLatex({
        profile: body.profile,
        resume: body.resume,
        preferences,
      }),
    });
  } catch (err) {
    handleError(res, err, "LaTeX rendering failed");
  }
});

// POST /api/application/parse-profile
router.post(
  "/parse-profile",
  async (req: Request, res: Response): Promise<void> => {
    const body = parseBody(ParseProfileRequestSchema, req, res);
    if (!body) return;

    try {
      res.json(await parseProfileDocument(body.text));
    } catch (err) {
      handleError(res, err, "Profile parsing failed");
    }
  }
);

// GET /api/application/prompts — lets the Settings page show and override the defaults.
router.get("/prompts", (_req: Request, res: Response): void => {
  res.json({
    resume_system_prompt: RESUME_SYSTEM_PROMPT,
    cover_letter_system_prompt: EVIDENCE_COVER_LETTER_SYSTEM_PROMPT,
  });
});

export default router;
