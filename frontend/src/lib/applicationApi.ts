import type {
  CandidateProfile,
  ConsistencyResponse,
  CoverLetterPackResponse,
  GeneratedResume,
  JobAnalysis,
  JobAnalysisResponse,
  ProfileDraft,
  ResumeGenerationResponse,
  ResumePreferences,
  TailoredBullet,
  ValidationWarning,
} from "@/types/application";

const API_URL = import.meta.env.VITE_API_URL || "";

interface ApiErrorBody {
  error?: string;
  details?: unknown;
  code?: string;
}

export class ApiError extends Error {
  readonly details?: unknown;
  readonly status: number;
  /**
   * Set when the backend recognised this failure and already wrote a final,
   * human-readable message for it (see backend/src/services/apiErrors.ts). When
   * present, that message should be shown as-is — see errorMessages.ts, which
   * would otherwise re-guess at the message using patterns tuned for raw
   * upstream text and silently produce a worse, less specific one.
   */
  readonly code?: string;

  constructor(message: string, status: number, details?: unknown, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
    this.code = code;
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as ApiErrorBody;
    throw new ApiError(
      payload.error || `Request failed (${response.status})`,
      response.status,
      payload.details,
      payload.code
    );
  }

  return (await response.json()) as T;
}

export function analyseJob(params: {
  profile: CandidateProfile;
  jobDescription: string;
  company?: string;
  roleTitle?: string;
  location?: string;
  employmentType?: string;
}): Promise<JobAnalysisResponse> {
  return post("/api/application/analyse-job", params);
}

export function generateResume(params: {
  profile: CandidateProfile;
  analysis: JobAnalysis;
  jobDescription: string;
  company: string;
  roleTitle: string;
  selection?: {
    experienceIds: string[];
    projectIds: string[];
    excludedEvidenceIds?: string[];
  };
  preferences?: Partial<ResumePreferences>;
}): Promise<ResumeGenerationResponse> {
  return post("/api/application/generate-resume", params);
}

export function regenerateBullet(params: {
  profile: CandidateProfile;
  analysis: JobAnalysis;
  entryKind: "experience" | "project";
  entryId: string;
  currentText: string;
  style: "shorter" | "technical" | "product" | "analytical" | "regenerate" | "restore";
}): Promise<{ bullet: TailoredBullet; warnings: ValidationWarning[] }> {
  return post("/api/application/regenerate-bullet", params);
}

export function generateCoverLetter(params: {
  profile: CandidateProfile;
  analysis: JobAnalysis;
  resume?: GeneratedResume;
  jobDescription: string;
  company: string;
  roleTitle: string;
  recipientName?: string;
  recipientTitle?: string;
  recipientLocation?: string;
  date?: string;
  tone?: "professional" | "confident" | "concise" | "story-driven" | "technical";
  mentionAvailability?: boolean;
  mentionWorkAuthorisation?: boolean;
  mentionRelocation?: boolean;
  avoidTopics?: string[];
}): Promise<CoverLetterPackResponse> {
  return post("/api/application/generate-cover-letter", params);
}

export function checkConsistency(params: {
  profile: CandidateProfile;
  resume: GeneratedResume;
  coverLetterText: string;
}): Promise<ConsistencyResponse> {
  return post("/api/application/check-consistency", params);
}

export function renderLatex(params: {
  profile: CandidateProfile;
  resume: GeneratedResume;
  company?: string;
  roleTitle?: string;
  preferences?: Partial<ResumePreferences>;
}): Promise<{ latex: string }> {
  return post("/api/application/render-latex", params);
}

export function parseProfileDocument(text: string): Promise<ProfileDraft> {
  return post("/api/application/parse-profile", { text });
}

/**
 * Pull the readable text out of a job posting URL.
 *
 * Static HTML only — postings rendered by JavaScript come back empty, which the
 * caller surfaces as "paste the text instead" rather than silently analysing a
 * navigation menu.
 */
export function fetchJobFromUrl(
  url: string
): Promise<{ url: string; title: string; text: string; preview: string }> {
  return post("/api/job/fetch", { url });
}

/** A job description field holding nothing but a link is a paste mistake, not input. */
export function looksLikeBareUrl(value: string): boolean {
  const trimmed = value.trim();
  return /^https?:\/\/\S+$/i.test(trimmed) && !/\s/.test(trimmed);
}
