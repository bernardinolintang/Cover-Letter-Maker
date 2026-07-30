/**
 * Translation of upstream provider failures into messages a user can act on.
 *
 * The AI provider reports quota exhaustion as a 429 whose message is a nested JSON
 * blob. Forwarding that verbatim shows a wall of JSON and implies the app is broken,
 * when the real situation is "wait, or raise your limit".
 */

export interface FriendlyError {
  status: number;
  code: string;
  message: string;
}

/** Pull the retry hint out of a provider message, e.g. "1h13m30.72s" -> "1h13m30s". */
function retryHint(raw: string): string | null {
  const match = raw.match(/try again in ([0-9hms.]+)/i);
  if (!match) return null;

  return (
    match[1]
      // The greedy class also swallows the sentence's full stop.
      .replace(/[^0-9a-z]+$/i, "")
      // Sub-second precision is noise in a "come back later" message.
      .replace(/\.\d+(?=s?$)/, "")
      .trim() || null
  );
}

/** Detect an upstream rate limit / quota error and describe it in plain language. */
export function asRateLimitError(err: unknown): FriendlyError | null {
  const status = (err as { status?: number })?.status;
  const raw = err instanceof Error ? err.message : String(err ?? "");

  if (status !== 429 && !/rate.?limit|quota|too many requests/i.test(raw)) {
    return null;
  }

  const retry = retryHint(raw);
  const isDailyQuota = /tokens per day|TPD|per day/i.test(raw);

  const message = isDailyQuota
    ? `The daily AI quota for this API key has been used up.${
        retry ? ` It resets in about ${retry}.` : ""
      } Generation will work again after the reset, or you can raise the limit in your provider console.`
    : `The AI provider is rate limiting requests.${
        retry ? ` Try again in about ${retry}.` : " Please try again shortly."
      }`;

  return { status: 429, code: "rate_limited", message };
}

/** Detect a missing API key, which is a deployment problem rather than a user error. */
export function asConfigurationError(err: unknown): FriendlyError | null {
  const raw = err instanceof Error ? err.message : String(err ?? "");
  if (!/API_KEY is not configured/i.test(raw)) return null;

  return {
    status: 503,
    code: "not_configured",
    message:
      "The server has no AI API key configured. Set GROQ_API_KEY and restart the backend.",
  };
}
