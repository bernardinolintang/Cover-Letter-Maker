import {
  CandidateProfileSchema,
  JobAnalysisSchema,
  type CandidateProfile,
  type JobAnalysis,
} from "../../src/types/application.js";

/** A small but realistic evidence bank used across the backend test suite. */
export function makeProfile(
  overrides: Partial<CandidateProfile> = {}
): CandidateProfile {
  return CandidateProfileSchema.parse({
    id: "profile-1",
    personal: {
      fullName: "Bernardino Lintang",
      email: "bernardino@example.com",
      phone: "+65 8000 0000",
      location: "Singapore",
      linkedin: "https://linkedin.com/in/example",
      github: "https://github.com/example",
      website: "https://example.dev",
      availability: "Available from 5 January 2027",
      workAuthorisation: "Singapore Student Pass",
    },
    education: [
      {
        id: "edu-1",
        institution: "National University of Singapore",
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
        id: "exp-fraud",
        company: "Superbank",
        location: "Jakarta",
        role: "Data Science Intern",
        startDate: "May 2025",
        endDate: "Aug 2025",
        rawDescription: "Fraud feature engineering on transaction data.",
        evidence: [
          {
            id: "ev-1",
            statement:
              "Used Python and Snowflake to work with 50M transaction records and created 200 fraud features.",
            type: "metric",
            verified: true,
          },
          {
            id: "ev-2",
            statement: "Presented feature findings to the risk analytics team.",
            type: "responsibility",
            verified: true,
          },
        ],
        technologies: ["Python", "Snowflake", "SQL"],
        skills: ["Feature engineering", "Fraud analytics"],
        domains: ["Financial services", "Risk"],
        verified: true,
      },
      {
        id: "exp-offers",
        company: "Crayon Data",
        location: "Singapore",
        role: "Product Analyst Intern",
        startDate: "Jan 2025",
        endDate: "Apr 2025",
        evidence: [
          {
            id: "ev-3",
            statement:
              "Built an LLM assisted ingestion workflow that reduced manual offer processing by more than 70%.",
            type: "achievement",
            verified: true,
          },
        ],
        technologies: ["Python", "LangChain"],
        skills: ["Data pipelines"],
        domains: ["Merchant offers"],
        verified: true,
      },
      {
        id: "exp-old",
        company: "Micron",
        location: "Singapore",
        role: "Operations Intern",
        startDate: "Jun 2021",
        endDate: "Aug 2021",
        evidence: [
          {
            id: "ev-4",
            statement: "Coordinated shift scheduling for the packaging line.",
            type: "responsibility",
            verified: true,
          },
        ],
        technologies: ["Excel"],
        skills: ["Scheduling"],
        domains: ["Manufacturing"],
        verified: true,
      },
    ],
    projects: [
      {
        id: "proj-datathon",
        name: "NUS Datathon",
        date: "Jan 2025",
        role: "Team lead",
        award: "2nd place among 87 teams",
        problem: "Predict customer churn from telco data.",
        actions: ["Engineered features", "Tuned gradient boosting models"],
        results: ["Placed 2nd among 87 teams"],
        evidence: [
          {
            id: "ev-5",
            statement:
              "Placed 2nd among 87 teams at the NUS Datathon with a gradient boosting churn model.",
            type: "award",
            verified: true,
          },
        ],
        technologies: ["Python", "XGBoost"],
        skills: ["Modelling"],
        verified: true,
      },
      {
        id: "proj-blaze",
        name: "BlazeReport",
        date: "2024",
        problem: "Automate wildfire incident reporting.",
        actions: ["Built ingestion pipeline"],
        results: [],
        evidence: [
          {
            id: "ev-6",
            statement:
              "Built a reporting dashboard that consolidated incident data for responders.",
            type: "achievement",
            verified: true,
          },
        ],
        technologies: ["React", "Supabase"],
        skills: ["Dashboarding"],
        verified: true,
      },
    ],
    skills: [
      {
        id: "sk-1",
        name: "Programming",
        skills: ["Python", "SQL", "R"],
      },
      {
        id: "sk-2",
        name: "Data Analytics",
        skills: ["Feature engineering", "Modelling", "Dashboarding"],
      },
    ],
    preferences: {},
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  });
}

export function makeAnalysis(overrides: Partial<JobAnalysis> = {}): JobAnalysis {
  return JobAnalysisSchema.parse({
    roleCategory: "Data Science",
    seniority: "Internship",
    responsibilities: ["Build fraud detection features", "Present findings"],
    mandatoryRequirements: ["Python", "SQL"],
    preferredRequirements: ["Snowflake"],
    technicalSkills: ["Python", "SQL", "Snowflake", "Kubernetes"],
    domainSkills: ["Risk"],
    collaborationRequirements: ["Work with analysts"],
    keywords: ["fraud", "feature engineering", "Python"],
    expectedOutcomes: ["Reduced fraud losses"],
    eligibilityConditions: [],
    availabilityConditions: [],
    requirements: [
      {
        requirement: "Python",
        category: "technical",
        importance: "mandatory",
        matchLevel: "strong",
        evidenceIds: ["ev-1"],
        explanation: "Used Python for fraud features.",
        recommendedSection: "experience",
      },
      {
        requirement: "Kubernetes",
        category: "technical",
        importance: "preferred",
        matchLevel: "missing",
        evidenceIds: [],
        explanation: "No evidence.",
        recommendedSection: "none",
      },
    ],
    concerns: [],
    ...overrides,
  });
}
