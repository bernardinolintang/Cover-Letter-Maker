import type {
  CandidateProfile,
  GeneratedResume,
  JobAnalysis,
  RankingResult,
} from "@/types/application";
import { DEFAULT_PREFERENCES } from "@/lib/profileModel";

/**
 * Sample data for the "what this step looks like" previews.
 *
 * Deliberately fictional and signposted as such wherever it renders. The point is
 * to show layout before you have run anything — it must never be mistakable for
 * the user's own evidence, so the names are obviously invented and every surface
 * that uses it carries a sample banner.
 */

export const SAMPLE_PROFILE: CandidateProfile = {
  id: "sample-profile",
  personal: {
    fullName: "Sample Candidate",
    email: "sample@example.com",
    phone: "+65 0000 0000",
    location: "Singapore",
    linkedin: "https://linkedin.com/in/sample",
    github: "https://github.com/sample",
    website: "https://sample.example",
    availability: "Available from January 2027",
  },
  education: [
    {
      id: "s-edu-1",
      institution: "Northwind University",
      location: "Singapore",
      degree: "Bachelor of Science",
      field: "Business Analytics",
      startDate: "Aug 2023",
      expectedGraduation: "May 2027",
      gpa: "4.5/5.0",
      coursework: ["Machine Learning", "Data Engineering"],
      verified: true,
    },
  ],
  experiences: [
    {
      id: "s-exp-1",
      company: "Acme Analytics",
      location: "Singapore",
      role: "Data Science Intern",
      startDate: "May 2025",
      endDate: "Aug 2025",
      evidence: [
        {
          id: "s-ev-1",
          statement:
            "Used Python and Snowflake to analyse 40M transaction records and engineered 150 fraud detection features.",
          type: "metric",
          verified: true,
        },
        {
          id: "s-ev-2",
          statement: "Presented feature performance findings to the risk analytics team.",
          type: "responsibility",
          verified: true,
        },
      ],
      technologies: ["Python", "Snowflake", "SQL"],
      skills: ["Feature engineering"],
      domains: ["Risk"],
      verified: true,
    },
    {
      id: "s-exp-2",
      company: "Brightpath Labs",
      location: "Remote",
      role: "Product Analyst Intern",
      startDate: "Jan 2025",
      endDate: "Apr 2025",
      evidence: [
        {
          id: "s-ev-3",
          statement:
            "Built an automated ingestion workflow that reduced manual data preparation effort by 60 percent.",
          type: "achievement",
          verified: true,
        },
      ],
      technologies: ["Python", "dbt"],
      skills: ["Data pipelines"],
      domains: ["Product analytics"],
      verified: true,
    },
  ],
  projects: [
    {
      id: "s-proj-1",
      name: "Regional Datathon",
      date: "Jan 2025",
      role: "Team lead",
      award: "3rd place among 64 teams",
      problem: "Predict subscriber churn from usage logs.",
      actions: ["Engineered behavioural features"],
      results: ["Placed 3rd among 64 teams"],
      evidence: [
        {
          id: "s-ev-4",
          statement:
            "Placed 3rd among 64 teams with a gradient boosting churn model built in Python.",
          type: "award",
          verified: true,
        },
      ],
      technologies: ["Python", "XGBoost"],
      skills: ["Modelling"],
      verified: true,
    },
  ],
  skills: [
    { id: "s-sk-1", name: "Programming", skills: ["Python", "SQL", "R"] },
    {
      id: "s-sk-2",
      name: "Data Analytics",
      skills: ["Feature engineering", "Modelling"],
    },
  ],
  preferences: DEFAULT_PREFERENCES,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

export const SAMPLE_ANALYSIS: JobAnalysis = {
  roleCategory: "Data Science",
  seniority: "Internship",
  responsibilities: [
    "Build fraud detection features",
    "Present findings to analysts",
  ],
  mandatoryRequirements: ["Python", "SQL", "Currently enrolled in a degree"],
  preferredRequirements: ["Snowflake", "Kubernetes"],
  technicalSkills: ["Python", "SQL", "Snowflake", "Kubernetes"],
  domainSkills: ["Risk", "Payments"],
  collaborationRequirements: ["Work with risk analysts"],
  keywords: ["fraud", "feature engineering", "Python", "SQL", "Kubernetes"],
  expectedOutcomes: ["Reduced fraud losses"],
  eligibilityConditions: ["Must be eligible to work in Singapore"],
  availabilityConditions: ["Minimum 12-week commitment"],
  requirements: [
    {
      requirement: "Proficiency in Python for data processing",
      category: "technical",
      importance: "mandatory",
      matchLevel: "strong",
      evidenceIds: ["s-ev-1"],
      explanation: "Engineered 150 fraud features in Python on 40M records.",
      recommendedSection: "experience",
    },
    {
      requirement: "SQL for analysis on large datasets",
      category: "technical",
      importance: "mandatory",
      matchLevel: "strong",
      evidenceIds: ["s-ev-1"],
      explanation: "Worked in Snowflake SQL across transaction data.",
      recommendedSection: "skills",
    },
    {
      requirement: "Currently enrolled in a quantitative degree",
      category: "education",
      importance: "mandatory",
      matchLevel: "strong",
      evidenceIds: [],
      explanation: "Business Analytics degree, expected May 2027.",
      recommendedSection: "education",
    },
    {
      requirement: "Experience presenting to non-technical stakeholders",
      category: "communication",
      importance: "preferred",
      matchLevel: "partial",
      evidenceIds: ["s-ev-2"],
      explanation: "Presented to the risk analytics team, though not externally.",
      recommendedSection: "experience",
    },
    {
      requirement: "Kubernetes for model deployment",
      category: "technical",
      importance: "preferred",
      matchLevel: "missing",
      evidenceIds: [],
      explanation: "No saved evidence mentions Kubernetes.",
      recommendedSection: "none",
    },
  ],
  concerns: [
    "The posting asks for a minimum 12-week commitment; check this against your availability.",
  ],
};

export const SAMPLE_MATCH_SCORE = 78;

export const SAMPLE_RANKING: RankingResult = {
  experiences: [
    {
      id: "s-exp-1",
      score: 61,
      matchedKeywords: ["Python", "SQL", "fraud", "feature engineering"],
      reasons: [
        "Covers 2 mandatory requirement(s)",
        "Technical overlap: Python, SQL, Snowflake",
        "1 verified quantified result(s)",
        "Recency: 2025",
      ],
    },
    {
      id: "s-exp-2",
      score: 34,
      matchedKeywords: ["Python"],
      reasons: [
        "Covers 1 mandatory requirement(s)",
        "1 verified quantified result(s)",
        "Recency: 2025",
      ],
    },
  ],
  projects: [
    {
      id: "s-proj-1",
      score: 29,
      matchedKeywords: ["Python"],
      reasons: ["Technical overlap: Python", "Demonstrates ownership", "Recency: 2025"],
    },
  ],
};

export const SAMPLE_RESUME: GeneratedResume = {
  profileSummary:
    "Business analytics undergraduate with internship experience in fraud analytics and product data, combining Python and Snowflake feature engineering with clear reporting to risk teams, targeting a data science internship.",
  selectedExperienceIds: ["s-exp-1", "s-exp-2"],
  selectedProjectIds: ["s-proj-1"],
  skillCategories: [
    { id: "s-sk-1", name: "Programming", skills: ["Python", "SQL", "R"] },
    {
      id: "s-sk-2",
      name: "Data Analytics",
      skills: ["Feature engineering", "Modelling"],
    },
  ],
  experienceBullets: {
    "s-exp-1": [
      {
        id: "s-b-1",
        text: "Analysed more than 40M transaction records and engineered 150 Python and Snowflake SQL features across device, transaction and behavioural data.",
        sourceEvidenceIds: ["s-ev-1"],
        keywordsCovered: ["Python", "SQL", "feature engineering"],
        locked: false,
      },
      {
        id: "s-b-2",
        text: "Presented feature performance findings to the risk analytics team, translating model behaviour into decisions analysts could act on.",
        sourceEvidenceIds: ["s-ev-2"],
        keywordsCovered: ["fraud"],
        locked: false,
      },
    ],
    "s-exp-2": [
      {
        id: "s-b-3",
        text: "Built an automated ingestion workflow that converted manual spreadsheet preparation into a scheduled pipeline, reducing preparation effort by 60 percent.",
        sourceEvidenceIds: ["s-ev-3"],
        keywordsCovered: ["Python"],
        locked: false,
      },
    ],
  },
  projectBullets: {
    "s-proj-1": [
      {
        id: "s-b-4",
        text: "Placed 3rd among 64 teams with a gradient boosting churn model built in Python, engineering behavioural features from raw usage logs.",
        sourceEvidenceIds: ["s-ev-4"],
        keywordsCovered: ["Python"],
        locked: false,
      },
    ],
  },
  latex: "",
  suggestedFilename: "Sample_Candidate_Acme_Analytics_Data_Science_Intern_Resume",
  warnings: [],
};

export const SAMPLE_COVER_LETTER = `Sample Candidate
Singapore
+65 0000 0000
sample@example.com

4 March 2026

Hiring Team
Acme Analytics
Singapore

Dear Hiring Team,

I am writing to apply for the Data Science Intern role. I am a business analytics
undergraduate at Northwind University, graduating in May 2027, and I am available
from January 2027.

During my internship at Acme Analytics I analysed more than 40M transaction records
and engineered 150 fraud detection features in Python and Snowflake, then presented
the results to the risk analytics team so they could act on what the models showed.

My technical work sits close to the analysts who use it. At Brightpath Labs I built
an automated ingestion workflow that cut manual preparation effort by 60 percent,
and in a regional datathon my team placed 3rd among 64 teams with a churn model.

I would welcome the chance to discuss how this experience applies to your fraud
programme.

Sincerely,
Sample Candidate`;

export const SAMPLE_SELECTION = {
  experienceIds: ["s-exp-1", "s-exp-2"],
  projectIds: ["s-proj-1"],
  lockedIds: [] as string[],
};
