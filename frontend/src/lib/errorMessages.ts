/**
 * Turn any thrown value into a sentence worth showing a user.
 *
 * The backend already maps known provider failures (see apiErrors.ts) and, when it
 * recognises one, tags the error with a `code` and a final, human-written message.
 * That message is trusted verbatim rather than re-parsed: the heuristics below are
 * tuned to match the *raw* upstream provider text ("tokens per day", "try again
 * in ..."), and the backend's own rewritten wording does not contain those same
 * substrings — re-running them here previously downgraded a specific, useful
 * message like "resets in about 1h21m" into a generic "try again shortly".
 *
 * The heuristics still matter for what a `code` cannot cover: an older or
 * unmapped server forwarding a raw upstream payload, a proxy error, or a plain
 * network failure.
 */
import { ApiError } from "./applicationApi";

const RATE_LIMIT = /rate.?limit|quota|too many requests|429/i;
const DAILY_QUOTA = /tokens per day|TPD|per day/i;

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

export function humaniseError(err: unknown, fallback = "Something went wrong"): string {
  if (err instanceof ApiError && err.code && err.message.trim()) {
    return err.message;
  }

  const raw =
    err instanceof Error ? err.message : typeof err === "string" ? err : "";

  if (!raw.trim()) return fallback;

  if (RATE_LIMIT.test(raw)) {
    const retry = retryHint(raw);
    if (DAILY_QUOTA.test(raw)) {
      return `The daily AI quota for this API key has been used up.${
        retry ? ` It resets in about ${retry}.` : ""
      } Generation will work again after the reset, or you can raise the limit in your Groq console.`;
    }
    return `The AI provider is rate limiting requests.${
      retry ? ` Try again in about ${retry}.` : " Please try again shortly."
    }`;
  }

  if (/API_KEY is not configured|not_configured/i.test(raw)) {
    return "The server has no AI API key configured. Set GROQ_API_KEY and restart the backend.";
  }

  if (/failed to fetch|networkerror|load failed/i.test(raw)) {
    return "Could not reach the server. Check that the backend is running.";
  }

  // A raw JSON payload is never a usable message; fall back rather than dump it.
  if (raw.trimStart().startsWith("{") || raw.includes('{"error"')) {
    return fallback;
  }

  return raw;
}
