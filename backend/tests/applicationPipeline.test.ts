import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * End-to-end pipeline test with the LLM stubbed.
 *
 * Everything except the model call is real: schema validation, claim validation,
 * page fitting, LaTeX rendering and consistency checking. That is deliberate — the
 * guard rails are the part worth testing, and they must hold whatever the model says.
 */

const llmResponses = {
  jobAnalysis: JSON.stringify({
    roleCategory: "Data Science",
    seniority: "Internship",
    responsibilities: ["Build fraud detection features"],
    mandatoryRequirements: ["Python", "SQL"],
    preferredRequirements: ["Snowflake"],
    technicalSkills: ["Python", "SQL", "Snowflake", "Kubernetes"],
    domainSkills: ["Risk"],
    collaborationRequirements: ["Work with risk analysts"],
    keywords: ["fraud", "Python", "feature engineering"],
    expectedOutcomes: ["Lower fraud losses"],
    eligibilityConditions: [],
    availabilityConditions: [],
    requirements: [
      {
        requirement: "Python",
        category: "technical",
        importance: "mandatory",
        matchLevel: "strong",
        evidenceIds: ["ev-1"],
        explanation: "Engineered Python fraud features.",
        recommendedSection: "experience",
      },
      {
        // The model claims a strong match it cannot source; this must be downgraded.
        requirement: "Kubernetes",
        category: "technical",
        importance: "preferred",
        matchLevel: "strong",
        evidenceIds: [],
        explanation: "Seems adjacent.",
        recommendedSection: "skills",
      },
    ],
    concerns: [],
  }),

  resumeContent: JSON.stringify({
    matchSummary: { strongMatches: [], partialMatches: [], missingRequirements: [] },
    profileSummary:
      "Business analytics undergraduate with internship experience in fraud analytics and merchant data, combining Python and Snowflake feature engineering with product analysis for risk and payments teams targeting data science roles.",
    skillCategories: [
      { name: "Programming", skills: ["Python", "SQL", "Kubernetes"] },
      { name: "Data Analytics", skills: ["Feature engineering"] },
    ],
    experiences: [
      {
        experienceId: "exp-fraud",
        bullets: [
          {
            text: "Analysed more than 50M transaction records and engineered 200 Python and Snowflake features across device, transaction and behavioural data.",
            sourceEvidenceIds: ["ev-1"],
            keywordsCovered: ["Python"],
          },
          {
            // No evidence cited: must be dropped rather than published.
            text: "Led the organisation's model evaluation strategy across every risk team.",
            sourceEvidenceIds: [],
            keywordsCovered: [],
          },
        ],
      },
      {
        experienceId: "exp-offers",
        bullets: [
          {
            text: "Built an LLM assisted ingestion workflow converting unstructured merchant offers into structured datasets, reducing manual processing effort by over 70 percent.",
            sourceEvidenceIds: ["ev-3"],
            keywordsCovered: [],
          },
        ],
      },
    ],
    projects: [
      {
        projectId: "proj-datathon",
        bullets: [
          {
            text: "Placed 2nd among 87 teams at the NUS Datathon with a gradient boosting churn model built in Python.",
            sourceEvidenceIds: ["ev-5"],
            keywordsCovered: ["Python"],
          },
        ],
      },
    ],
    warnings: [],
    suggestedFilename: "",
  }),

  bulletRewrite: JSON.stringify({
    text: "Engineered 200 Snowflake SQL fraud features across 50M transaction records for the risk analytics team.",
    sourceEvidenceIds: ["ev-1"],
    keywordsCovered: ["Snowflake"],
  }),

  profileParse: JSON.stringify({
    personal: {
      fullName: "Bernardino Lintang",
      email: "lintang@example.com",
      phone: "+65 8000 0000",
      location: "Singapore",
      linkedin: "linkedin.com/in/bernardinolintang",
      github: "github.com/blintang",
      website: "",
    },
    education: [
      {
        institution: "National University of Singapore",
        location: "Singapore",
        degree: "Bachelor of Science",
        field: "Business Analytics",
        startDate: "Aug 2023",
        endDate: "",
        expectedGraduation: "May 2027",
        gpa: "4.52/5.00",
        coursework: ["Machine Learning", "Data Engineering", "Statistical Inference"],
      },
    ],
    experiences: [
      {
        company: "Superbank",
        location: "Jakarta, Indonesia",
        role: "Data Science Intern",
        startDate: "May 2025",
        endDate: "Aug 2025",
        rawDescription: "Fraud feature engineering.",
        evidence: [
          {
            statement:
              "Used Python and Snowflake to analyse 50M transaction records and engineered 200 fraud detection features.",
            type: "metric",
          },
          {
            statement: "Presented feature performance findings to the risk analytics team.",
            type: "responsibility",
          },
        ],
        technologies: ["Python", "Snowflake"],
        skills: ["Feature engineering"],
        domains: ["Fraud", "Risk"],
      },
      {
        company: "Crayon Data",
        location: "Singapore",
        role: "Product Analyst Intern",
        startDate: "Jan 2025",
        endDate: "Apr 2025",
        rawDescription: "",
        evidence: [
          {
            statement:
              "Built an LLM assisted ingestion workflow reducing manual offer processing effort by over 70%.",
            type: "achievement",
          },
        ],
        technologies: ["SQL"],
        skills: [],
        domains: ["Merchant offers"],
      },
    ],
    projects: [
      {
        name: "NUS Datathon 2025",
        date: "2025",
        role: "",
        link: "",
        problem: "Predict telco churn.",
        actions: ["Engineered 35 behavioural features"],
        results: ["Placed 2nd among 87 teams"],
        evidence: [
          {
            statement:
              "Placed 2nd among 87 teams with a gradient boosting churn model built in Python and XGBoost.",
            type: "award",
          },
        ],
        technologies: ["Python", "XGBoost"],
        skills: ["Modelling"],
        award: "2nd of 87 teams",
      },
    ],
    skills: [
      { name: "Programming", skills: ["Python", "SQL", "R", "JavaScript"] },
      { name: "Data and Analytics", skills: ["Pandas", "XGBoost", "Snowflake"] },
    ],
  }),

  coverLetter: JSON.stringify({
    header: ["Bernardino Lintang", "Singapore", "bernardino@example.com"],
    date: "4 March 2026",
    recipientBlock: ["Hiring Team", "Superbank", "Jakarta"],
    salutation: "Dear Hiring Team,",
    paragraphs: [
      {
        text: "I am applying for the Data Science Intern role at your organisation.",
        sourceEvidenceIds: [],
      },
      {
        text: "As a Data Science Intern at Superbank I analysed 50M transaction records and engineered 200 fraud features.",
        sourceEvidenceIds: ["ev-1"],
      },
      {
        text: "My team also placed 2nd among 87 teams at the NUS Datathon.",
        sourceEvidenceIds: ["ev-5"],
      },
      {
        text: "I would welcome the chance to discuss how this work applies to your fraud programme.",
        sourceEvidenceIds: [],
      },
    ],
    signOff: "Sincerely,",
    warnings: [],
  }),
};

const { chatCompletion } = vi.hoisted(() => ({ chatCompletion: vi.fn() }));

vi.mock("../src/services/llm.js", () => ({ chatCompletion }));

/** Route each call to the canned response for that pipeline step. */
function routeBySystemPrompt(system: string): string {
  if (system.includes("You analyse a job description")) return llmResponses.jobAnalysis;
  if (system.includes("evidence-grounded resume-tailoring engine"))
    return llmResponses.resumeContent;
  if (system.includes("You rewrite a single resume bullet"))
    return llmResponses.bulletRewrite;
  if (system.includes("professional cover letters grounded"))
    return llmResponses.coverLetter;
  if (system.includes("You parse a resume or CV")) return llmResponses.profileParse;
  throw new Error(`Unexpected system prompt: ${system.slice(0, 60)}`);
}

const { analyseJobDescription } = await import("../src/services/jobAnalyzer.js");
const { generateResume, regenerateBullet } = await import(
  "../src/services/resumeGenerator.js"
);
const { generateEvidenceCoverLetter } = await import(
  "../src/services/coverLetterPack.js"
);
const { checkResumeCoverLetterConsistency } = await import(
  "../src/services/consistency.js"
);
const { parseProfileDocument } = await import("../src/services/profileParser.js");
const { makeProfile } = await import("./fixtures/profile.js");

const JOB_DESCRIPTION = `Data Science Intern, Fraud Analytics.
We are looking for someone who must have Python and SQL. Snowflake is a plus.
You will build fraud detection features and present findings to risk analysts.`;

describe("application pack pipeline", () => {
  beforeEach(() => {
    chatCompletion.mockReset();
    chatCompletion.mockImplementation(async (system: string) =>
      routeBySystemPrompt(system)
    );
  });

  it("runs profile to export end to end", async () => {
    const profile = makeProfile();

    // 1. Analyse the job.
    const analysed = await analyseJobDescription({
      profile,
      jobDescription: JOB_DESCRIPTION,
      company: "Superbank",
      roleTitle: "Data Science Intern",
    });

    expect(analysed.analysis.roleCategory).toBe("Data Science");
    expect(analysed.matchScore).toBeGreaterThan(0);

    // The unsourced "strong" Kubernetes match must not survive.
    const kubernetes = analysed.analysis.requirements.find(
      (r) => r.requirement === "Kubernetes"
    );
    expect(kubernetes?.matchLevel).toBe("missing");
    expect(analysed.warnings.map((w) => w.code)).toContain("unsupported-match");

    // 2. Ranking picks the most relevant experience first.
    expect(analysed.ranking.experiences[0].id).toBe("exp-fraud");

    // 3. Generate the resume from the selected evidence.
    const generated = await generateResume({
      profile,
      analysis: analysed.analysis,
      jobDescription: JOB_DESCRIPTION,
      company: "Superbank",
      roleTitle: "Data Science Intern",
      selection: {
        experienceIds: ["exp-fraud", "exp-offers"],
        projectIds: ["proj-datathon"],
        lockedBulletTexts: {},
        excludedEvidenceIds: [],
      },
    });

    const { resume } = generated;

    // The bullet with no evidence was dropped, the sourced one kept.
    expect(resume.experienceBullets["exp-fraud"]).toHaveLength(1);
    expect(resume.experienceBullets["exp-fraud"][0].text).toContain("50M");
    expect(generated.warnings.map((w) => w.code)).toContain("missing-evidence");

    // Kubernetes came from the job description, not the profile, so it was removed.
    const allSkills = resume.skillCategories.flatMap((c) => c.skills);
    expect(allSkills).toContain("Python");
    expect(allSkills).not.toContain("Kubernetes");
    expect(generated.warnings.map((w) => w.code)).toContain("unsupported-skill");

    // 4. LaTeX renders, is escaped, and is complete.
    expect(resume.latex).toContain("\\documentclass[a4paper,10pt]{article}");
    expect(resume.latex).toContain("\\end{document}");
    expect(resume.latex).toContain("Superbank");
    expect(resume.suggestedFilename).toBe(
      "Bernardino_Lintang_Superbank_Data_Science_Intern_Resume"
    );

    // 5. Rewrite one bullet; it is re-validated against the same evidence.
    const rewritten = await regenerateBullet({
      profile,
      analysis: analysed.analysis,
      entryKind: "experience",
      entryId: "exp-fraud",
      currentText: resume.experienceBullets["exp-fraud"][0].text,
      style: "technical",
    });
    expect(rewritten.bullet.sourceEvidenceIds).toEqual(["ev-1"]);
    expect(rewritten.bullet.text).toContain("Snowflake");

    // 6. Generate the cover letter from the same evidence bank.
    const letter = await generateEvidenceCoverLetter({
      profile,
      analysis: analysed.analysis,
      resume,
      jobDescription: JOB_DESCRIPTION,
      company: "Superbank",
      roleTitle: "Data Science Intern",
      mentionAvailability: false,
      mentionWorkAuthorisation: false,
      mentionRelocation: false,
      avoidTopics: [],
    });

    expect(letter.coverLetter.text).toContain("Dear Hiring Team,");
    expect(letter.coverLetter.text).toContain("Sincerely,");
    expect(letter.qualityChecks.no_dashes).toBe(true);
    expect(letter.qualityChecks.no_bullets).toBe(true);
    expect(letter.coverLetter.suggestedFilename).toBe(
      "Bernardino_Lintang_Superbank_Data_Science_Intern_CoverLetter"
    );

    // 7. The two documents agree.
    const consistency = checkResumeCoverLetterConsistency(
      profile,
      resume,
      letter.coverLetter.text
    );
    expect(consistency.warnings.map((w) => w.code)).not.toContain("title-mismatch");
    expect(consistency.warnings.map((w) => w.code)).not.toContain("ranking-mismatch");
  });

  it("uses fewer entries rather than inventing content when the profile is thin", async () => {
    const thin = makeProfile({ projects: [] });

    const analysed = await analyseJobDescription({
      profile: thin,
      jobDescription: JOB_DESCRIPTION,
    });

    const generated = await generateResume({
      profile: thin,
      analysis: analysed.analysis,
      jobDescription: JOB_DESCRIPTION,
      company: "Superbank",
      roleTitle: "Data Science Intern",
    });

    expect(generated.resume.selectedProjectIds).toEqual([]);
    expect(generated.resume.latex).not.toContain("Projects and Competitions");
    expect(generated.resume.selectedExperienceIds.length).toBeGreaterThan(0);
  });

  it("fills every profile section from a parsed resume, all unverified", async () => {
    const draft = await parseProfileDocument("...resume text...");

    // Personal
    expect(draft.personal.fullName).toBe("Bernardino Lintang");
    expect(draft.personal.email).toBe("lintang@example.com");
    expect(draft.personal.github).toBe("github.com/blintang");

    // Education, including the fields most parsers drop
    expect(draft.education).toHaveLength(1);
    expect(draft.education[0].institution).toBe("National University of Singapore");
    expect(draft.education[0].gpa).toBe("4.52/5.00");
    expect(draft.education[0].coursework).toHaveLength(3);

    // Experience, with bullets split into individual evidence statements
    expect(draft.experiences).toHaveLength(2);
    expect(draft.experiences[0].role).toBe("Data Science Intern");
    expect(draft.experiences[0].evidence).toHaveLength(2);
    expect(draft.experiences[0].technologies).toContain("Snowflake");
    expect(draft.experiences[0].domains).toContain("Risk");

    // Projects, including the award string used for ranking claims
    expect(draft.projects).toHaveLength(1);
    expect(draft.projects[0].award).toBe("2nd of 87 teams");
    expect(draft.projects[0].evidence[0].statement).toContain("87 teams");

    // Skills grouped into categories rather than one flat list
    expect(draft.skills).toHaveLength(2);
    expect(draft.skills[0].skills).toContain("Python");

    // Every entry and statement gets a real id and starts unverified.
    const allEvidence = [
      ...draft.experiences.flatMap((e) => e.evidence),
      ...draft.projects.flatMap((p) => p.evidence),
    ];
    expect(allEvidence.length).toBe(4);
    expect(allEvidence.every((e) => e.id.length > 10)).toBe(true);
    expect(allEvidence.every((e) => e.verified === false)).toBe(true);
    expect(draft.experiences.every((e) => e.verified === false)).toBe(true);
    expect(draft.education.every((e) => e.verified === false)).toBe(true);
    expect(new Set(allEvidence.map((e) => e.id)).size).toBe(allEvidence.length);
  });

  it("surfaces a schema failure instead of accepting malformed output", async () => {
    chatCompletion.mockResolvedValue("I'm afraid I can't do that.");

    await expect(
      analyseJobDescription({
        profile: makeProfile(),
        jobDescription: JOB_DESCRIPTION,
      })
    ).rejects.toThrow(/did not return valid structured output/i);

    // One initial attempt plus one repair attempt.
    expect(chatCompletion).toHaveBeenCalledTimes(2);
  });
});
