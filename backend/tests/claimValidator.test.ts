import { describe, it, expect } from "vitest";
import {
  buildEvidenceIndex,
  computeMatchScore,
  enforceRequirementEvidence,
  findDuplicateBullets,
  validateBullet,
  validateContactDetails,
  validateProfileSummary,
  validateSkillCategories,
} from "../src/services/claimValidator.js";
import { makeAnalysis, makeProfile } from "./fixtures/profile.js";

const profile = makeProfile();
const analysis = makeAnalysis();
const index = buildEvidenceIndex(profile);

function check(text: string, ids: string[]) {
  return validateBullet(text, ids, {
    index,
    analysis,
    targetId: "b1",
    label: "Test bullet",
  });
}

describe("buildEvidenceIndex", () => {
  it("indexes every evidence item by id", () => {
    expect(index.byId.get("ev-1")?.type).toBe("metric");
    expect(index.byId.size).toBe(6);
  });

  it("collects the figures that appear anywhere in the profile", () => {
    expect(index.numbers.has("50")).toBe(true);
    expect(index.numbers.has("200")).toBe(true);
    expect(index.numbers.has("87")).toBe(true);
    expect(index.numbers.has("999")).toBe(false);
  });
});

describe("validateBullet", () => {
  it("accepts a bullet grounded in real evidence", () => {
    const verdict = check(
      "Analysed more than 50M transaction records and engineered 200 Python features for fraud detection.",
      ["ev-1"]
    );
    expect(verdict.accepted).toBe(true);
    expect(verdict.warnings).toHaveLength(0);
  });

  it("rejects a bullet with no evidence ids", () => {
    const verdict = check("Led the organisation's data strategy.", []);
    expect(verdict.accepted).toBe(false);
    expect(verdict.warnings[0].code).toBe("missing-evidence");
  });

  it("rejects a bullet whose evidence ids do not exist", () => {
    const verdict = check("Built a thing.", ["ev-does-not-exist"]);
    expect(verdict.accepted).toBe(false);
  });

  it("keeps the bullet but warns when only some ids are unknown", () => {
    const verdict = check(
      "Analysed transaction records and engineered features for fraud detection work.",
      ["ev-1", "ev-nope"]
    );
    expect(verdict.accepted).toBe(true);
    expect(verdict.warnings.map((w) => w.code)).toContain("unknown-evidence-id");
  });

  it("flags a figure that does not appear in the evidence bank", () => {
    const verdict = check(
      "Analysed transaction records and engineered 640 fraud features across behavioural data sources.",
      ["ev-1"]
    );
    expect(verdict.warnings.map((w) => w.code)).toContain("unsupported-metric");
  });

  it("flags a job-description technology the candidate has no evidence for", () => {
    const verdict = check(
      "Deployed feature pipelines on Kubernetes to serve fraud scores for transaction records.",
      ["ev-1"]
    );
    expect(verdict.warnings.map((w) => w.code)).toContain("unsupported-technology");
  });

  it("does not flag a technology the candidate actually has", () => {
    const verdict = check(
      "Engineered Snowflake SQL features across transaction and behavioural data for fraud detection.",
      ["ev-1"]
    );
    expect(verdict.warnings.map((w) => w.code)).not.toContain("unsupported-technology");
  });

  it("flags high-risk responsibility claims with no supporting evidence", () => {
    const verdict = check(
      "Ran A/B testing across the checkout funnel to evaluate fraud rule changes for the risk team.",
      ["ev-2"]
    );
    expect(verdict.warnings.map((w) => w.code)).toContain("unsupported-responsibility");
  });

  it("flags first-person language", () => {
    const verdict = check(
      "I analysed transaction records and engineered features for the fraud detection programme.",
      ["ev-1"]
    );
    expect(verdict.warnings.map((w) => w.code)).toContain("first-person");
  });

  it("flags generic filler", () => {
    const verdict = check(
      "Results-driven analysis of transaction records and features for the fraud detection programme.",
      ["ev-1"]
    );
    expect(verdict.warnings.map((w) => w.code)).toContain("filler-language");
  });

  it("flags bullets above the hard word limit", () => {
    const long = `Analysed transaction records ${"and engineered fraud detection features ".repeat(
      10
    )}`;
    const verdict = check(long, ["ev-1"]);
    expect(verdict.warnings.map((w) => w.code)).toContain("bullet-too-long");
  });
});

describe("findDuplicateBullets", () => {
  it("detects repeated text regardless of punctuation and case", () => {
    const warnings = findDuplicateBullets([
      { id: "a", text: "Built an ingestion workflow." },
      { id: "b", text: "built an ingestion workflow" },
      { id: "c", text: "Something else entirely." },
    ]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0].targetId).toBe("b");
  });
});

describe("validateSkillCategories", () => {
  it("removes skills the profile cannot support", () => {
    const { categories, warnings } = validateSkillCategories(
      [{ name: "Programming", skills: ["Python", "Kubernetes"] }],
      index
    );
    expect(categories[0].skills).toEqual(["Python"]);
    expect(warnings.map((w) => w.code)).toContain("unsupported-skill");
  });

  it("keeps a skill in only one category", () => {
    const { categories, warnings } = validateSkillCategories(
      [
        { name: "Programming", skills: ["Python"] },
        { name: "Data", skills: ["Python", "SQL"] },
      ],
      index
    );
    expect(categories[1].skills).toEqual(["SQL"]);
    expect(warnings.map((w) => w.code)).toContain("duplicate-skill");
  });

  it("drops categories left empty after filtering", () => {
    const { categories } = validateSkillCategories(
      [{ name: "Infra", skills: ["Kubernetes"] }],
      index
    );
    expect(categories).toHaveLength(0);
  });
});

describe("validateProfileSummary", () => {
  it("accepts a summary in the target band", () => {
    const summary = Array(45).fill("analytics").join(" ");
    expect(validateProfileSummary(summary)).toHaveLength(0);
  });

  it("warns about length and first person", () => {
    const codes = validateProfileSummary("I am a data person.").map((w) => w.code);
    expect(codes).toContain("profile-length");
    expect(codes).toContain("first-person");
  });
});

describe("validateContactDetails", () => {
  it("passes a complete profile", () => {
    expect(validateContactDetails(profile).filter((w) => w.severity === "error")).toHaveLength(0);
  });

  it("reports missing name and email as errors", () => {
    const broken = makeProfile({
      personal: { fullName: "", email: "", phone: "", location: "Singapore" },
    });
    const codes = validateContactDetails(broken).map((w) => w.code);
    expect(codes.filter((c) => c === "missing-contact")).toHaveLength(3);
  });

  it("flags a malformed email and a broken link", () => {
    const broken = makeProfile({
      personal: {
        fullName: "A B",
        email: "not-an-email",
        phone: "123",
        linkedin: "linked in profile",
      },
    });
    const codes = validateContactDetails(broken).map((w) => w.code);
    expect(codes).toContain("invalid-email");
    expect(codes).toContain("broken-url");
  });
});

describe("enforceRequirementEvidence", () => {
  it("downgrades a strong match that cites no evidence", () => {
    const inflated = makeAnalysis({
      requirements: [
        {
          requirement: "Kubernetes",
          category: "technical",
          importance: "mandatory",
          matchLevel: "strong",
          evidenceIds: [],
          explanation: "",
          recommendedSection: "skills",
        },
      ],
    });

    const { analysis: fixed, warnings } = enforceRequirementEvidence(inflated, index);
    expect(fixed.requirements[0].matchLevel).toBe("missing");
    expect(warnings[0].code).toBe("unsupported-match");
  });

  it("strips evidence ids that do not exist", () => {
    const bogus = makeAnalysis({
      requirements: [
        {
          requirement: "Python",
          category: "technical",
          importance: "mandatory",
          matchLevel: "strong",
          evidenceIds: ["ev-1", "ev-fake"],
          explanation: "",
          recommendedSection: "experience",
        },
      ],
    });

    const { analysis: fixed } = enforceRequirementEvidence(bogus, index);
    expect(fixed.requirements[0].evidenceIds).toEqual(["ev-1"]);
  });
});

describe("computeMatchScore", () => {
  it("weights mandatory requirements twice as heavily as preferred ones", () => {
    // Mandatory strong (2/2) + preferred missing (0/1) = 2/3
    expect(computeMatchScore(analysis)).toBe(67);
  });

  it("returns zero when there are no requirements", () => {
    expect(computeMatchScore(makeAnalysis({ requirements: [] }))).toBe(0);
  });
});
