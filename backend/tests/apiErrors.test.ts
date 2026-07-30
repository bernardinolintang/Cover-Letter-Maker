import { describe, it, expect } from "vitest";
import {
  asConfigurationError,
  asRateLimitError,
} from "../src/services/apiErrors.js";

/** The exact shape the Groq SDK throws when the daily token budget is spent. */
function groqRateLimitError() {
  const err = new Error(
    '429 {"error":{"message":"Rate limit reached for model `llama-3.3-70b-versatile` in organization `org_abc` service tier `on_demand` on tokens per day (TPD): Limit 100000, Used 98100, Requested 7005. Please try again in 1h13m30.72s. Need more tokens? Upgrade to Dev Tier today at https://console.groq.com/settings/billing","type":"tokens","code":"rate_limit_exceeded"}}'
  );
  (err as Error & { status?: number }).status = 429;
  return err;
}

describe("asRateLimitError", () => {
  it("turns a daily quota error into an actionable message", () => {
    const result = asRateLimitError(groqRateLimitError());

    expect(result?.status).toBe(429);
    expect(result?.code).toBe("rate_limited");
    expect(result?.message).toMatch(/daily AI quota/i);
    // Sub-second precision is stripped; the trailing full stop is not captured.
    expect(result?.message).toMatch(/resets in about 1h13m30s\./);
    // The raw provider payload must not leak to the user.
    expect(result?.message).not.toMatch(/org_abc|llama-3\.3|\{"error"/);
  });

  it("handles a rate limit with no retry hint", () => {
    const err = new Error("Too Many Requests");
    (err as Error & { status?: number }).status = 429;

    const result = asRateLimitError(err);
    expect(result?.message).toMatch(/try again shortly/i);
  });

  it("detects a rate limit from the message when no status is attached", () => {
    expect(asRateLimitError(new Error("rate_limit_exceeded"))?.status).toBe(429);
  });

  it("ignores unrelated errors", () => {
    expect(asRateLimitError(new Error("Something else broke"))).toBeNull();
    expect(asRateLimitError(undefined)).toBeNull();
    expect(asRateLimitError({ status: 500 })).toBeNull();
  });
});

describe("asConfigurationError", () => {
  it("reports a missing key as a server configuration problem", () => {
    const result = asConfigurationError(
      new Error("GROQ_API_KEY is not configured")
    );
    expect(result?.status).toBe(503);
    expect(result?.code).toBe("not_configured");
    expect(result?.message).toMatch(/GROQ_API_KEY/);
  });

  it("ignores unrelated errors", () => {
    expect(asConfigurationError(new Error("network down"))).toBeNull();
  });
});
