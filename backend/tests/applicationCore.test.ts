import { describe, it, expect } from "vitest";
import {
  buildDocumentFilename,
  sanitiseFilenamePart,
  withExtension,
} from "../src/services/filenames.js";
import { extractJsonObject } from "../src/services/structuredLlm.js";
import { checkResumeCoverLetterConsistency } from "../src/services/consistency.js";
import { rankCandidateEvidence } from "../src/services/evidenceRanker.js";
import {
  GeneratedResumeSchema,
  JobAnalysisAiSchema,
  ResumeContentAiSchema,
  TailoredBulletSchema,
} from "../src/types/application.js";
import { makeAnalysis, makeProfile } from "./fixtures/profile.js";

describe("filenames", () => {
  it("builds the documented filename pattern", () => {
    expect(
      buildDocumentFilename({
        fullName: "Bernardino Lintang",
        company: "Crayon Data",
        roleTitle: "Product Analyst Intern",
        kind: "Resume",
      })
    ).toBe("Bernardino_Lintang_Crayon_Data_Product_Analyst_Intern_Resume");
  });

  it("strips characters that are illegal or awkward in filenames", () => {
    expect(sanitiseFilenamePart("R&D / AI-ML (100%)")).toBe("R_And_D_AI_ML_100");
    expect(sanitiseFilenamePart("Renée Zöllner")).toBe("Renee_Zollner");
    expect(sanitiseFilenamePart("  ")).toBe("");
  });

  it("still produces a usable name when parts are missing", () => {
    expect(buildDocumentFilename({ kind: "CoverLetter" })).toBe("CoverLetter");
  });

  it("truncates absurdly long company names", () => {
    const name = buildDocumentFilename({
      fullName: "A B",
      company: "Company".repeat(40),
      roleTitle: "Analyst",
      kind: "Resume",
    });
    expect(name.length).toBeLessThanOrEqual(120);
    expect(name.endsWith("_")).toBe(false);
  });

  it("does not double up the extension", () => {
    expect(withExtension("Report", "pdf")).toBe("Report.pdf");
    expect(withExtension("Report.pdf", ".pdf")).toBe("Report.pdf");
  });
});

describe("extractJsonObject", () => {
  it("returns a bare object unchanged", () => {
    expect(extractJsonObject('{"a":1}')).toBe('{"a":1}');
  });

  it("unwraps markdown fences", () => {
    expect(extractJsonObject('```json\n{"a":1}\n```')).toBe('{"a":1}');
  });

  it("ignores prose before and after the object", () => {
    expect(extractJsonObject('Here you go:\n{"a":1}\nHope that helps.')).toBe('{"a":1}');
  });

  it("does not stop at a brace inside a string", () => {
    const json = '{"a":"}{","b":2}';
    expect(extractJsonObject(json)).toBe(json);
    expect(JSON.parse(extractJsonObject(json)).b).toBe(2);
  });

  it("handles escaped quotes", () => {
    const json = '{"a":"say \\"hi\\"","b":{"c":1}}';
    expect(JSON.parse(extractJsonObject(json)).b.c).toBe(1);
  });
});

describe("schema validation", () => {
  it("rejects a bullet with no source evidence", () => {
    const result = TailoredBulletSchema.safeParse({
      id: "b1",
      text: "Did a thing.",
      sourceEvidenceIds: [],
    });
    expect(result.success).toBe(false);
  });

  it("rejects job analysis output that is missing required arrays", () => {
    expect(JobAnalysisAiSchema.safeParse({ roleCategory: "Data" }).success).toBe(false);
  });

  it("coerces an unexpected enum value rather than failing the whole analysis", () => {
    const parsed = JobAnalysisAiSchema.parse({
      roleCategory: "Data",
      seniority: "Intern",
      responsibilities: [],
      mandatoryRequirements: [],
      preferredRequirements: [],
      technicalSkills: [],
      domainSkills: [],
      collaborationRequirements: [],
      keywords: [],
      expectedOutcomes: [],
      eligibilityConditions: [],
      availabilityConditions: [],
      requirements: [
        {
          requirement: "Python",
          category: "wizardry",
          importance: "essential",
          matchLevel: "great",
          evidenceIds: ["ev-1"],
          explanation: "",
        },
      ],
      concerns: [],
    });

    expect(parsed.requirements[0].category).toBe("technical");
    expect(parsed.requirements[0].importance).toBe("preferred");
    expect(parsed.requirements[0].matchLevel).toBe("missing");
  });

  it("accepts an empty project list", () => {
    const parsed = ResumeContentAiSchema.parse({
      profileSummary: "A summary.",
      skillCategories: [],
      experiences: [],
      projects: [],
    });
    expect(parsed.projects).toEqual([]);
    expect(parsed.warnings).toEqual([]);
  });
});

describe("rankCandidateEvidence", () => {
  const ranked = rankCandidateEvidence(makeProfile(), makeAnalysis());

  it("ranks the most relevant, most recent experience first", () => {
    expect(ranked.experiences[0].id).toBe("exp-fraud");
  });

  it("ranks the stale unrelated experience last", () => {
    expect(ranked.experiences.at(-1)?.id).toBe("exp-old");
  });

  it("explains why an entry scored well", () => {
    expect(ranked.experiences[0].reasons.join(" ")).toMatch(/mandatory|quantified/i);
    expect(ranked.experiences[0].matchedKeywords).toContain("Python");
  });

  it("is stable across runs", () => {
    const again = rankCandidateEvidence(makeProfile(), makeAnalysis());
    expect(again.experiences.map((e) => e.id)).toEqual(
      ranked.experiences.map((e) => e.id)
    );
  });

  it("handles a profile with no projects", () => {
    const empty = rankCandidateEvidence(
      makeProfile({ projects: [] }),
      makeAnalysis()
    );
    expect(empty.projects).toEqual([]);
  });
});

describe("checkResumeCoverLetterConsistency", () => {
  const profile = makeProfile();
  const resume = GeneratedResumeSchema.parse({
    selectedExperienceIds: ["exp-fraud"],
    selectedProjectIds: ["proj-datathon"],
    experienceBullets: {
      "exp-fraud": [
        {
          id: "b1",
          text: "Analysed 50M transaction records and engineered 200 fraud features.",
          sourceEvidenceIds: ["ev-1"],
        },
      ],
    },
    projectBullets: {
      "proj-datathon": [
        {
          id: "b2",
          text: "Placed 2nd among 87 teams at the NUS Datathon.",
          sourceEvidenceIds: ["ev-5"],
        },
      ],
    },
  });

  it("passes a letter that repeats the same verified facts", () => {
    const letter =
      "During my internship I analysed 50M transaction records and engineered 200 fraud features. My team placed 2nd among 87 teams at the NUS Datathon.";
    const report = checkResumeCoverLetterConsistency(profile, resume, letter);
    expect(report.warnings).toHaveLength(0);
    expect(report.consistent).toBe(true);
  });

  it("catches a figure the evidence bank does not contain", () => {
    const letter = "I engineered 640 fraud features during the internship.";
    const report = checkResumeCoverLetterConsistency(profile, resume, letter);
    expect(report.warnings.map((w) => w.code)).toContain("unsupported-metric");
  });

  it("catches a ranking the resume does not claim", () => {
    const letter = "My team placed 1st among 87 teams at the NUS Datathon.";
    const report = checkResumeCoverLetterConsistency(profile, resume, letter);
    expect(report.warnings.map((w) => w.code)).toContain("ranking-mismatch");
  });

  it("catches a graduation date that contradicts the profile", () => {
    const letter = "I am graduating in 2026 and would join immediately after.";
    const report = checkResumeCoverLetterConsistency(profile, resume, letter);
    expect(report.warnings.map((w) => w.code)).toContain("date-contradiction");
  });

  it("catches a job title that does not match the profile", () => {
    const letter =
      "As a Machine Learning Engineer at Superbank I built fraud detection systems.";
    const report = checkResumeCoverLetterConsistency(profile, resume, letter);
    expect(report.warnings.map((w) => w.code)).toContain("title-mismatch");
  });

  it("does not flag the correct job title", () => {
    const letter =
      "As a Data Science Intern at Superbank I analysed 50M transaction records.";
    const report = checkResumeCoverLetterConsistency(profile, resume, letter);
    expect(report.warnings.map((w) => w.code)).not.toContain("title-mismatch");
  });

  it("handles an empty cover letter without throwing", () => {
    expect(() =>
      checkResumeCoverLetterConsistency(profile, resume, "")
    ).not.toThrow();
  });
});
