import { track } from "@vercel/analytics";

/**
 * Privacy-conscious product analytics.
 *
 * Only event names and coarse counts leave the browser. Resume content, job
 * descriptions, personal details and generated documents never do, which is why
 * this module accepts a fixed set of numeric/boolean properties rather than a
 * free-form payload a caller could accidentally fill with user text.
 */
export type AnalyticsEvent =
  | "profile_completed"
  | "profile_imported"
  | "job_analysed"
  | "resume_generated"
  | "cover_letter_generated"
  | "latex_copied"
  | "latex_downloaded"
  | "pdf_downloaded"
  | "bullet_regenerated"
  | "warning_overridden"
  | "application_saved"
  | "application_duplicated";

/** Numbers and flags only — never strings that could carry user content. */
export type AnalyticsProperties = Record<string, number | boolean>;

const SAFE_VALUE = /^(number|boolean)$/;

export function trackEvent(
  event: AnalyticsEvent,
  properties: AnalyticsProperties = {}
): void {
  const safe: AnalyticsProperties = {};
  for (const [key, value] of Object.entries(properties)) {
    if (SAFE_VALUE.test(typeof value)) safe[key] = value;
  }

  try {
    track(event, safe);
  } catch {
    // Analytics must never break the user's workflow.
  }
}
