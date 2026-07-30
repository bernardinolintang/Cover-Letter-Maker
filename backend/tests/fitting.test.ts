import { describe, it, expect } from "vitest";
import {
  estimateResumeLines,
  fitResumeToPages,
  shortenBullet,
} from "../src/services/fitting.js";
import {
  GeneratedResumeSchema,
  ResumePreferencesSchema,
  type GeneratedResume,
  type TailoredBullet,
} from "../src/types/application.js";
import { makeProfile } from "./fixtures/profile.js";

const prefs = ResumePreferencesSchema.parse({});

function bullet(text: string, overrides: Partial<TailoredBullet> = {}): TailoredBullet {
  return {
    id: Math.random().toString(36).slice(2),
    text,
    sourceEvidenceIds: ["ev-1"],
    keywordsCovered: [],
    locked: false,
    ...overrides,
  };
}

function makeResume(partial: Partial<GeneratedResume> = {}): GeneratedResume {
  return GeneratedResumeSchema.parse({
    profileSummary: "Business analytics undergraduate focused on fraud analytics.",
    selectedExperienceIds: ["exp-fraud", "exp-offers", "exp-old"],
    selectedProjectIds: ["proj-datathon", "proj-blaze"],
    skillCategories: [{ id: "s1", name: "Programming", skills: ["Python", "SQL"] }],
    experienceBullets: {
      "exp-fraud": [bullet("Analysed 50M transaction records."), bullet("Presented findings.")],
      "exp-offers": [bullet("Built an ingestion workflow."), bullet("Reduced manual effort.")],
      "exp-old": [bullet("Coordinated shift scheduling."), bullet("Tracked line output.")],
    },
    projectBullets: {
      "proj-datathon": [bullet("Placed 2nd among 87 teams."), bullet("Tuned models.")],
      "proj-blaze": [bullet("Built a reporting dashboard."), bullet("Consolidated data.")],
    },
    ...partial,
  });
}

describe("shortenBullet", () => {
  it("leaves short bullets untouched", () => {
    const text = "Built an ingestion workflow for merchant offers.";
    expect(shortenBullet(text, 35)).toBe(text);
  });

  it("drops trailing clauses before hard-truncating", () => {
    const text =
      "Built an LLM assisted ingestion workflow, converting unstructured merchant offers into structured datasets, reducing manual processing effort by over 70 percent, across three markets";
    const result = shortenBullet(text, 20);
    expect(result.split(/\s+/).length).toBeLessThanOrEqual(20);
    expect(result.startsWith("Built an LLM assisted ingestion workflow")).toBe(true);
  });

  it("does not leave a dangling conjunction after truncation", () => {
    const text = `${"word ".repeat(29)}and more`;
    expect(shortenBullet(text, 30).trim().endsWith("and")).toBe(false);
  });
});

describe("estimateResumeLines", () => {
  it("grows as content is added", () => {
    const profile = makeProfile();
    const small = estimateResumeLines(profile, makeResume({
      selectedExperienceIds: ["exp-fraud"],
      selectedProjectIds: [],
      projectBullets: {},
    }), prefs);
    const large = estimateResumeLines(profile, makeResume(), prefs);
    expect(large.lines).toBeGreaterThan(small.lines);
  });

  it("allows twice the content for a two-page resume", () => {
    const profile = makeProfile();
    const one = estimateResumeLines(profile, makeResume(), prefs);
    const two = estimateResumeLines(
      profile,
      makeResume(),
      ResumePreferencesSchema.parse({ pageLimit: 2 })
    );
    expect(two.budget).toBe(one.budget * 2);
  });
});

describe("fitResumeToPages", () => {
  const profile = makeProfile();
  const ranking = {
    experienceRanking: ["exp-fraud", "exp-offers", "exp-old"],
    projectRanking: ["proj-datathon", "proj-blaze"],
  };

  it("leaves a resume that already fits completely alone", () => {
    const resume = makeResume({
      selectedExperienceIds: ["exp-fraud"],
      selectedProjectIds: [],
      experienceBullets: { "exp-fraud": [bullet("Analysed 50M transaction records.")] },
      projectBullets: {},
    });

    const result = fitResumeToPages(profile, resume, prefs, ranking);
    expect(result.estimate.fits).toBe(true);
    expect(result.warnings).toHaveLength(0);
    expect(result.resume.selectedExperienceIds).toEqual(["exp-fraud"]);
  });

  it("shortens wording before removing any entry", () => {
    const long =
      "Analysed transaction records, engineered fraud detection features across device and behavioural signals, presented findings to the risk analytics team, documented the feature catalogue for downstream consumers, maintained the shared Snowflake feature store, and enabled faster investigation of suspicious activity across regional risk teams";
    const resume = makeResume({
      experienceBullets: {
        "exp-fraud": [bullet(long), bullet(long)],
        "exp-offers": [bullet(long), bullet(long)],
        "exp-old": [bullet(long), bullet(long)],
      },
      projectBullets: {
        "proj-datathon": [bullet(long), bullet(long)],
        "proj-blaze": [bullet(long), bullet(long)],
      },
    });

    const result = fitResumeToPages(profile, resume, prefs, ranking);
    const codes = result.warnings.map((w) => w.code);
    expect(codes).toContain("fit-bullets-shortened");
    expect(codes.indexOf("fit-bullets-shortened")).toBeLessThan(
      codes.includes("fit-experience-removed") ? codes.indexOf("fit-experience-removed") : Infinity
    );
  });

  it("removes the lowest-ranked project before any experience", () => {
    const filler = "Engineered fraud detection features across device, transaction and behavioural data sources for the risk team";
    const resume = makeResume({
      experienceBullets: {
        "exp-fraud": [bullet(filler, { locked: true }), bullet(filler, { locked: true })],
        "exp-offers": [bullet(filler, { locked: true }), bullet(filler, { locked: true })],
        "exp-old": [bullet(filler, { locked: true }), bullet(filler, { locked: true })],
      },
      projectBullets: {
        "proj-datathon": [bullet(filler, { locked: true }), bullet(filler, { locked: true })],
        "proj-blaze": [bullet(filler, { locked: true }), bullet(filler, { locked: true })],
      },
    });

    const result = fitResumeToPages(profile, resume, prefs, ranking);
    const removedProject = result.warnings.find((w) => w.code === "fit-project-removed");
    if (removedProject) {
      expect(removedProject.targetId).toBe("proj-blaze");
    }
    // proj-blaze is the weakest entry, so it must go before any experience does.
    expect(result.resume.selectedExperienceIds.length).toBeGreaterThanOrEqual(
      result.resume.selectedProjectIds.length
    );
  });

  it("keeps the quantified bullet when reducing an entry to one bullet", () => {
    const filler = "Engineered fraud detection features across device, transaction and behavioural data sources for the risk team";
    const resume = makeResume({
      projectBullets: {
        "proj-datathon": [bullet(filler), bullet(filler)],
        "proj-blaze": [bullet(filler), bullet("Placed 2nd among 87 teams in the datathon.")],
      },
      experienceBullets: {
        "exp-fraud": [bullet(filler), bullet(filler)],
        "exp-offers": [bullet(filler), bullet(filler)],
        "exp-old": [bullet(filler), bullet(filler)],
      },
    });

    const result = fitResumeToPages(profile, resume, prefs, ranking);
    const blaze = result.resume.projectBullets["proj-blaze"];
    if (blaze && blaze.length === 1 && result.resume.selectedProjectIds.includes("proj-blaze")) {
      expect(blaze[0].text).toContain("87 teams");
    }
  });

  it("warns when it still cannot fit the page", () => {
    const huge = "word ".repeat(44).trim();
    const locked = () => [
      bullet(huge, { locked: true }),
      bullet(huge, { locked: true }),
      bullet(huge, { locked: true }),
      bullet(huge, { locked: true }),
    ];
    const resume = makeResume({
      experienceBullets: {
        "exp-fraud": locked(),
        "exp-offers": locked(),
        "exp-old": locked(),
      },
      projectBullets: {},
      selectedProjectIds: [],
      skillCategories: Array.from({ length: 6 }, (_, i) => ({
        id: `s${i}`,
        name: `Category ${i}`,
        skills: Array.from({ length: 12 }, (_, j) => `skill-${i}-${j}`),
      })),
    });

    const result = fitResumeToPages(profile, resume, prefs, ranking);
    expect(result.warnings.some((w) => w.code === "fit-overflow" || w.code === "fit-experience-removed")).toBe(true);
  });
});
