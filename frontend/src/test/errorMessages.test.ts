import { describe, it, expect } from "vitest";
import { humaniseError } from "@/lib/errorMessages";
import { ApiError, looksLikeBareUrl } from "@/lib/applicationApi";

/** The exact payload an unmapped server forwards when the daily quota is spent. */
const RAW_GROQ_429 =
  '429 {"error":{"message":"Rate limit reached for model `llama-3.3-70b-versatile` in organization `org_01kjqj3jqheq5vqpts0tpb4ddc` service tier `on_demand` on tokens per day (TPD): Limit 100000, Used 97606, Requested 7645. Please try again in 1h15m36.864s. Need more tokens? Upgrade to Dev Tier today at https://console.groq.com/settings/billing","type":"tokens","code":"rate_limit_exceeded"}}';

/** What backend/src/services/apiErrors.ts actually sends once it has already mapped the error. */
const BACKEND_MAPPED_MESSAGE =
  "The daily AI quota for this API key has been used up. It resets in about 1h21m45s. Generation will work again after the reset, or you can raise the limit in your provider console.";

describe("humaniseError", () => {
  it("trusts an already-mapped backend error verbatim, without re-parsing it", () => {
    // Regression: the backend's own wording ("resets in about", "daily AI quota")
    // does not contain the substrings ("try again in", "tokens per day") the raw-
    // text heuristics below look for. Re-running them on an already-final message
    // silently downgraded it to a generic "try again shortly" with the specific
    // reset time discarded.
    const err = new ApiError(BACKEND_MAPPED_MESSAGE, 429, undefined, "rate_limited");
    expect(humaniseError(err)).toBe(BACKEND_MAPPED_MESSAGE);
  });

  it("still falls back to heuristics for an ApiError with no code", () => {
    // A generic/unmapped 500 the backend did not specifically classify.
    const err = new ApiError(RAW_GROQ_429, 500);
    expect(humaniseError(err)).toMatch(/daily AI quota/i);
  });

  it("replaces a raw provider quota payload with a readable sentence", () => {
    const message = humaniseError(new Error(RAW_GROQ_429));

    expect(message).toMatch(/daily AI quota/i);
    expect(message).toMatch(/resets in about 1h15m36s/);
    // None of the provider internals may reach the user.
    expect(message).not.toMatch(/org_01kjqj|llama-3\.3|\{"error"|Requested 7645/);
  });

  it("handles a rate limit with no retry hint", () => {
    expect(humaniseError(new Error("Too Many Requests: rate limit"))).toMatch(
      /try again shortly/i
    );
  });

  it("explains a missing API key", () => {
    expect(humaniseError(new Error("GROQ_API_KEY is not configured"))).toMatch(
      /no AI API key configured/i
    );
  });

  it("explains an unreachable backend", () => {
    expect(humaniseError(new TypeError("Failed to fetch"))).toMatch(
      /could not reach the server/i
    );
  });

  it("falls back rather than showing a bare JSON blob", () => {
    expect(humaniseError(new Error('{"detail":"nope"}'), "Resume generation failed")).toBe(
      "Resume generation failed"
    );
  });

  it("passes through an ordinary message unchanged", () => {
    expect(humaniseError(new Error("Select at least one experience."))).toBe(
      "Select at least one experience."
    );
  });

  it("uses the fallback for empty or non-error values", () => {
    expect(humaniseError(undefined, "Job analysis failed")).toBe("Job analysis failed");
    expect(humaniseError(new Error("   "), "Job analysis failed")).toBe(
      "Job analysis failed"
    );
  });
});

describe("looksLikeBareUrl", () => {
  it("detects a job link pasted into the description box", () => {
    expect(
      looksLikeBareUrl("https://lifeattiktok.com/search/7535313551314618632?spread=5MWH5CQ")
    ).toBe(true);
    expect(looksLikeBareUrl("  http://example.com/jobs/1  ")).toBe(true);
  });

  it("does not flag a real description that happens to contain a link", () => {
    expect(
      looksLikeBareUrl("Data Science Intern at TikTok. Apply at https://example.com")
    ).toBe(false);
    expect(looksLikeBareUrl("We are hiring a data scientist.")).toBe(false);
    expect(looksLikeBareUrl("")).toBe(false);
  });
});
