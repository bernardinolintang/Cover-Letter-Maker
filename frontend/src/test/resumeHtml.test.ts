import { describe, it, expect } from "vitest";
import { buildResumeHtml, escapeHtml } from "@/lib/resumeHtml";
import { emptyProfile, DEFAULT_PREFERENCES } from "@/lib/profileModel";
import type { CandidateProfile, GeneratedResume } from "@/types/application";

function makeProfile(): CandidateProfile {
  return {
    ...emptyProfile(),
    personal: {
      fullName: "Bernardino Lintang",
      email: "b@example.com",
      phone: "+65 8000 0000",
      location: "Singapore",
      linkedin: "https://linkedin.com/in/example",
      github: "https://github.com/example",
    },
    education: [
      {
        id: "edu-1",
        institution: "NUS",
        degree: "BSc",
        field: "Business Analytics",
        startDate: "Aug 2023",
        expectedGraduation: "May 2027",
        gpa: "4.5/5.0",
        coursework: ["Machine Learning"],
        verified: true,
      },
    ],
    experiences: [
      {
        id: "exp-1",
        company: "R&D Labs <Pte>",
        role: "Data Science Intern",
        startDate: "May 2025",
        endDate: "Aug 2025",
        evidence: [],
        technologies: ["Python"],
        skills: [],
        domains: [],
        verified: true,
      },
    ],
    projects: [
      {
        id: "proj-1",
        name: "NUS Datathon",
        date: "Jan 2025",
        award: "2nd place among 87 teams",
        actions: [],
        results: [],
        evidence: [],
        technologies: ["XGBoost"],
        skills: [],
        verified: true,
      },
    ],
    skills: [],
    preferences: DEFAULT_PREFERENCES,
  };
}

function makeResume(overrides: Partial<GeneratedResume> = {}): GeneratedResume {
  return {
    profileSummary: "Business analytics undergraduate focused on fraud analytics.",
    selectedExperienceIds: ["exp-1"],
    selectedProjectIds: ["proj-1"],
    skillCategories: [{ id: "s1", name: "Programming", skills: ["Python", "SQL"] }],
    experienceBullets: {
      "exp-1": [
        {
          id: "b1",
          text: "Analysed 50M records & engineered 200 features (100% Python).",
          sourceEvidenceIds: ["ev-1"],
          keywordsCovered: [],
          locked: false,
        },
      ],
    },
    projectBullets: {
      "proj-1": [
        {
          id: "b2",
          text: "Placed 2nd among 87 teams.",
          sourceEvidenceIds: ["ev-2"],
          keywordsCovered: [],
          locked: false,
        },
      ],
    },
    latex: "",
    suggestedFilename: "Resume",
    warnings: [],
    ...overrides,
  };
}

describe("escapeHtml", () => {
  it("escapes the characters that can break out of markup", () => {
    expect(escapeHtml(`<script>alert("x" & 'y')</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;"
    );
  });

  it("returns an empty string for missing values", () => {
    expect(escapeHtml(undefined)).toBe("");
    expect(escapeHtml(null)).toBe("");
  });
});

describe("buildResumeHtml", () => {
  it("renders sections in the template order", () => {
    const html = buildResumeHtml({ profile: makeProfile(), resume: makeResume() });
    const order = ["Profile", "Education", "Skills", "Experience", "Projects and Competitions"]
      .map((name) => html.indexOf(name));
    expect(order.every((i) => i > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("escapes content injected from the profile", () => {
    const html = buildResumeHtml({ profile: makeProfile(), resume: makeResume() });
    expect(html).toContain("R&amp;D Labs &lt;Pte&gt;");
    expect(html).not.toContain("<Pte>");
  });

  it("omits empty sections", () => {
    const html = buildResumeHtml({
      profile: makeProfile(),
      resume: makeResume({ selectedProjectIds: [], projectBullets: {} }),
    });
    expect(html).not.toContain("Projects and Competitions");
  });

  it("respects the includeProfile preference", () => {
    const html = buildResumeHtml({
      profile: makeProfile(),
      resume: makeResume(),
      preferences: { includeProfile: false },
    });
    expect(html).not.toContain("Business analytics undergraduate");
  });

  it("uses a smaller type scale at maximum compactness", () => {
    const compact = buildResumeHtml({
      profile: makeProfile(),
      resume: makeResume(),
      preferences: { compactness: "compact" },
    });
    const maximum = buildResumeHtml({
      profile: makeProfile(),
      resume: makeResume(),
      preferences: { compactness: "maximum" },
    });
    expect(compact).toContain("font-size:10pt");
    expect(maximum).toContain("font-size:9.5pt");
  });
});
