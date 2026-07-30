import { describe, it, expect } from "vitest";
import {
  escapeLatex,
  escapeLatexUrl,
  latexLink,
  prettyUrl,
} from "../src/latex/escape.js";
import { renderResumeLatex } from "../src/latex/resumeTemplate.js";
import { GeneratedResumeSchema } from "../src/types/application.js";
import { makeProfile } from "./fixtures/profile.js";

describe("escapeLatex", () => {
  it("escapes every LaTeX special character", () => {
    expect(escapeLatex("\\")).toBe("\\textbackslash{}");
    expect(escapeLatex("{}")).toBe("\\{\\}");
    expect(escapeLatex("$100")).toBe("\\$100");
    expect(escapeLatex("&")).toBe("\\&");
    expect(escapeLatex("#1")).toBe("\\#1");
    expect(escapeLatex("a^b")).toBe("a\\textasciicircum{}b");
    expect(escapeLatex("a_b")).toBe("a\\_b");
    expect(escapeLatex("50%")).toBe("50\\%");
    expect(escapeLatex("~")).toBe("\\textasciitilde{}");
  });

  it("escapes the backslash before the characters it introduces", () => {
    // A naive implementation double-escapes here and produces \textbackslash\{\}
    expect(escapeLatex("\\%")).toBe("\\textbackslash{}\\%");
  });

  it("handles the real-world strings that appear on resumes", () => {
    expect(escapeLatex("R&D")).toBe("R\\&D");
    expect(escapeLatex("C++")).toBe("C++");
    expect(escapeLatex("40%")).toBe("40\\%");
    expect(escapeLatex("AI/ML")).toBe("AI/ML");
    expect(escapeLatex("Company_name")).toBe("Company\\_name");
    expect(escapeLatex("Procter & Gamble R&D (100% owned)")).toBe(
      "Procter \\& Gamble R\\&D (100\\% owned)"
    );
  });

  it("normalises smart punctuation and collapses newlines", () => {
    expect(escapeLatex("it\u2019s \u201cfine\u201d")).toBe(`it's "fine"`);
    expect(escapeLatex("one\ntwo")).toBe("one two");
    expect(escapeLatex("a \u2014 b")).toBe("a -- b");
  });

  it("returns an empty string for null and undefined", () => {
    expect(escapeLatex(null)).toBe("");
    expect(escapeLatex(undefined)).toBe("");
  });
});

describe("escapeLatexUrl and latexLink", () => {
  it("escapes characters that break the href argument", () => {
    expect(escapeLatexUrl("https://x.com/a?b=1&c=2#top")).toBe(
      "https://x.com/a?b=1\\&c=2\\#top"
    );
  });

  it("renders a hyperlink for real URLs", () => {
    expect(latexLink("https://github.com/example")).toBe(
      "\\href{https://github.com/example}{github.com/example}"
    );
  });

  it("falls back to plain text for bare handles", () => {
    expect(latexLink("@example")).toBe("@example");
  });

  it("strips scheme and trailing slash for display", () => {
    expect(prettyUrl("https://www.example.dev/")).toBe("example.dev");
  });
});

function makeResume(overrides = {}) {
  return GeneratedResumeSchema.parse({
    profileSummary: "Business analytics undergraduate focused on fraud analytics.",
    selectedExperienceIds: ["exp-fraud"],
    selectedProjectIds: ["proj-datathon"],
    skillCategories: [
      { id: "sk-1", name: "Programming", skills: ["Python", "SQL"] },
    ],
    experienceBullets: {
      "exp-fraud": [
        {
          id: "b1",
          text: "Analysed 50M transaction records & engineered 200 features (100% Python).",
          sourceEvidenceIds: ["ev-1"],
          keywordsCovered: ["Python"],
        },
      ],
    },
    projectBullets: {
      "proj-datathon": [
        {
          id: "b2",
          text: "Placed 2nd among 87 teams with a gradient boosting churn model.",
          sourceEvidenceIds: ["ev-5"],
          keywordsCovered: [],
        },
      ],
    },
    ...overrides,
  });
}

describe("renderResumeLatex", () => {
  it("produces a complete document with the fixed section order", () => {
    const latex = renderResumeLatex({
      profile: makeProfile(),
      resume: makeResume(),
    });

    expect(latex).toContain("\\documentclass[a4paper,10pt]{article}");
    expect(latex).toContain("\\begin{document}");
    expect(latex.trimEnd().endsWith("\\end{document}")).toBe(true);

    const order = ["Profile", "Education", "Skills", "Experience", "Projects and Competitions"]
      .map((name) => latex.indexOf(`\\section{${name}}`));
    expect(order.every((i) => i > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("escapes content injected into bullets", () => {
    const latex = renderResumeLatex({
      profile: makeProfile(),
      resume: makeResume(),
    });

    expect(latex).toContain("50M transaction records \\& engineered 200 features (100\\% Python)");
    expect(latex).not.toMatch(/[^\\]&\s*engineered/);
  });

  it("balances every brace in the rendered document", () => {
    const latex = renderResumeLatex({
      profile: makeProfile(),
      resume: makeResume(),
    });

    let depth = 0;
    for (let i = 0; i < latex.length; i++) {
      if (latex[i] === "\\") {
        i++;
        continue;
      }
      if (latex[i] === "{") depth++;
      if (latex[i] === "}") depth--;
      expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(depth).toBe(0);
  });

  it("omits sections that have no content", () => {
    const latex = renderResumeLatex({
      profile: makeProfile(),
      resume: makeResume({ selectedProjectIds: [], projectBullets: {} }),
    });

    expect(latex).not.toContain("\\section{Projects and Competitions}");
    expect(latex).toContain("\\section{Experience}");
  });

  it("honours the selection order rather than profile order", () => {
    const resume = makeResume({
      selectedExperienceIds: ["exp-offers", "exp-fraud"],
      experienceBullets: {
        "exp-offers": [
          { id: "b3", text: "Built an ingestion workflow.", sourceEvidenceIds: ["ev-3"], keywordsCovered: [] },
        ],
        "exp-fraud": [
          { id: "b4", text: "Analysed transaction records.", sourceEvidenceIds: ["ev-1"], keywordsCovered: [] },
        ],
      },
    });

    const latex = renderResumeLatex({ profile: makeProfile(), resume });
    expect(latex.indexOf("Crayon Data")).toBeLessThan(latex.indexOf("Superbank"));
  });

  it("skips the profile section when the preference is disabled", () => {
    const latex = renderResumeLatex({
      profile: makeProfile(),
      resume: makeResume(),
      preferences: { includeProfile: false },
    });

    expect(latex).not.toContain("\\section{Profile}");
  });
});
