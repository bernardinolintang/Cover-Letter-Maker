import { z } from "zod";

/**
 * Data model for the Application Pack Builder.
 *
 * The central idea is the *evidence bank*: every factual claim that can appear in a
 * generated resume or cover letter must trace back to an EvidenceItem the user has
 * saved and confirmed. The AI selects and rewords evidence; it never introduces facts.
 */

// ── Evidence ───────────────────────────────────────────────────────

export const EvidenceTypeSchema = z.enum([
  "responsibility",
  "achievement",
  "metric",
  "technology",
  "award",
  "skill",
]);

export const EvidenceItemSchema = z.object({
  id: z.string().min(1),
  statement: z.string().min(1),
  type: EvidenceTypeSchema,
  source: z.string().optional(),
  verified: z.boolean().default(false),
});

// ── Profile sections ───────────────────────────────────────────────

export const EducationEntrySchema = z.object({
  id: z.string().min(1),
  institution: z.string().default(""),
  location: z.string().optional(),
  degree: z.string().default(""),
  field: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  expectedGraduation: z.string().optional(),
  gpa: z.string().optional(),
  coursework: z.array(z.string()).default([]),
  verified: z.boolean().default(false),
});

export const ExperienceEntrySchema = z.object({
  id: z.string().min(1),
  company: z.string().default(""),
  location: z.string().optional(),
  role: z.string().default(""),
  startDate: z.string().default(""),
  endDate: z.string().default(""),
  rawDescription: z.string().optional(),
  evidence: z.array(EvidenceItemSchema).default([]),
  technologies: z.array(z.string()).default([]),
  skills: z.array(z.string()).default([]),
  domains: z.array(z.string()).default([]),
  verified: z.boolean().default(false),
});

export const ProjectEntrySchema = z.object({
  id: z.string().min(1),
  name: z.string().default(""),
  date: z.string().optional(),
  role: z.string().optional(),
  link: z.string().optional(),
  problem: z.string().optional(),
  actions: z.array(z.string()).default([]),
  results: z.array(z.string()).default([]),
  evidence: z.array(EvidenceItemSchema).default([]),
  technologies: z.array(z.string()).default([]),
  skills: z.array(z.string()).default([]),
  award: z.string().optional(),
  verified: z.boolean().default(false),
});

export const SkillCategorySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  skills: z.array(z.string()).default([]),
});

export const ResumePreferencesSchema = z.object({
  pageLimit: z.union([z.literal(1), z.literal(2)]).default(1),
  includeProfile: z.boolean().default(true),
  experienceLimit: z.number().int().min(0).max(10).default(4),
  projectLimit: z.number().int().min(0).max(10).default(4),
  bulletsPerEntry: z
    .union([z.literal(1), z.literal(2), z.literal(3)])
    .default(2),
  template: z.literal("technical-compact").default("technical-compact"),
  outputFormat: z.literal("latex").default("latex"),
  compactness: z
    .enum(["comfortable", "compact", "maximum"])
    .default("compact"),
  dateFormat: z.enum(["short", "long"]).default("short"),
});

export const PersonalInfoSchema = z.object({
  fullName: z.string().default(""),
  email: z.string().default(""),
  phone: z.string().optional(),
  location: z.string().optional(),
  linkedin: z.string().optional(),
  github: z.string().optional(),
  website: z.string().optional(),
  availability: z.string().optional(),
  workAuthorisation: z.string().optional(),
});

export const CandidateProfileSchema = z.object({
  id: z.string().min(1),
  personal: PersonalInfoSchema,
  education: z.array(EducationEntrySchema).default([]),
  experiences: z.array(ExperienceEntrySchema).default([]),
  projects: z.array(ProjectEntrySchema).default([]),
  skills: z.array(SkillCategorySchema).default([]),
  preferences: ResumePreferencesSchema,
  createdAt: z.string().default(() => new Date().toISOString()),
  updatedAt: z.string().default(() => new Date().toISOString()),
});

export type EvidenceType = z.infer<typeof EvidenceTypeSchema>;
export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;
export type EducationEntry = z.infer<typeof EducationEntrySchema>;
export type ExperienceEntry = z.infer<typeof ExperienceEntrySchema>;
export type ProjectEntry = z.infer<typeof ProjectEntrySchema>;
export type SkillCategory = z.infer<typeof SkillCategorySchema>;
export type ResumePreferences = z.infer<typeof ResumePreferencesSchema>;
export type PersonalInfo = z.infer<typeof PersonalInfoSchema>;
export type CandidateProfile = z.infer<typeof CandidateProfileSchema>;

// ── Job analysis ───────────────────────────────────────────────────

export const RequirementCategorySchema = z.enum([
  "education",
  "technical",
  "experience",
  "domain",
  "communication",
  "availability",
  "eligibility",
]);

export const RequirementMatchSchema = z.object({
  requirement: z.string().min(1),
  category: RequirementCategorySchema,
  importance: z.enum(["mandatory", "preferred"]),
  matchLevel: z.enum(["strong", "partial", "missing"]),
  evidenceIds: z.array(z.string()).default([]),
  explanation: z.string().default(""),
  recommendedSection: z
    .enum(["profile", "education", "skills", "experience", "projects", "none"])
    .default("none"),
});

export const JobAnalysisSchema = z.object({
  roleCategory: z.string().default(""),
  seniority: z.string().default(""),
  responsibilities: z.array(z.string()).default([]),
  mandatoryRequirements: z.array(z.string()).default([]),
  preferredRequirements: z.array(z.string()).default([]),
  technicalSkills: z.array(z.string()).default([]),
  domainSkills: z.array(z.string()).default([]),
  collaborationRequirements: z.array(z.string()).default([]),
  keywords: z.array(z.string()).default([]),
  expectedOutcomes: z.array(z.string()).default([]),
  eligibilityConditions: z.array(z.string()).default([]),
  availabilityConditions: z.array(z.string()).default([]),
  requirements: z.array(RequirementMatchSchema).default([]),
  concerns: z.array(z.string()).default([]),
});

export type RequirementCategory = z.infer<typeof RequirementCategorySchema>;
export type RequirementMatch = z.infer<typeof RequirementMatchSchema>;
export type JobAnalysis = z.infer<typeof JobAnalysisSchema>;

/**
 * Shape the model is asked to return for job analysis. The model never sees or sets
 * `recommendedSection` defaults — those are normalised on our side.
 */
export const JobAnalysisAiSchema = z.object({
  roleCategory: z.string(),
  seniority: z.string(),
  responsibilities: z.array(z.string()),
  mandatoryRequirements: z.array(z.string()),
  preferredRequirements: z.array(z.string()),
  technicalSkills: z.array(z.string()),
  domainSkills: z.array(z.string()),
  collaborationRequirements: z.array(z.string()),
  keywords: z.array(z.string()),
  expectedOutcomes: z.array(z.string()),
  eligibilityConditions: z.array(z.string()),
  availabilityConditions: z.array(z.string()),
  requirements: z.array(
    z.object({
      requirement: z.string(),
      category: RequirementCategorySchema.catch("technical"),
      importance: z.enum(["mandatory", "preferred"]).catch("preferred"),
      matchLevel: z.enum(["strong", "partial", "missing"]).catch("missing"),
      evidenceIds: z.array(z.string()).default([]),
      explanation: z.string().default(""),
      recommendedSection: z
        .enum([
          "profile",
          "education",
          "skills",
          "experience",
          "projects",
          "none",
        ])
        .catch("none")
        .default("none"),
    })
  ),
  concerns: z.array(z.string()),
});

// ── Generated resume ───────────────────────────────────────────────

export const TailoredBulletSchema = z.object({
  id: z.string().min(1),
  sourceEvidenceIds: z.array(z.string()).min(1),
  text: z.string().min(1),
  keywordsCovered: z.array(z.string()).default([]),
  locked: z.boolean().default(false),
});

export const GeneratedResumeSchema = z.object({
  profileSummary: z.string().optional(),
  selectedExperienceIds: z.array(z.string()).default([]),
  selectedProjectIds: z.array(z.string()).default([]),
  skillCategories: z.array(SkillCategorySchema).default([]),
  experienceBullets: z.record(z.array(TailoredBulletSchema)).default({}),
  projectBullets: z.record(z.array(TailoredBulletSchema)).default({}),
  latex: z.string().default(""),
  suggestedFilename: z.string().default("resume"),
  warnings: z.array(z.string()).default([]),
});

export type TailoredBullet = z.infer<typeof TailoredBulletSchema>;
export type GeneratedResume = z.infer<typeof GeneratedResumeSchema>;

/** Shape the model returns for resume content. Layout is never model-controlled. */
export const ResumeContentAiSchema = z.object({
  matchSummary: z
    .object({
      strongMatches: z
        .array(
          z.object({
            requirement: z.string(),
            evidenceIds: z.array(z.string()).default([]),
            explanation: z.string().default(""),
          })
        )
        .default([]),
      partialMatches: z
        .array(
          z.object({
            requirement: z.string(),
            evidenceIds: z.array(z.string()).default([]),
            explanation: z.string().default(""),
          })
        )
        .default([]),
      missingRequirements: z
        .array(
          z.object({
            requirement: z.string(),
            explanation: z.string().default(""),
          })
        )
        .default([]),
    })
    .default({
      strongMatches: [],
      partialMatches: [],
      missingRequirements: [],
    }),
  profileSummary: z.string().default(""),
  skillCategories: z
    .array(z.object({ name: z.string(), skills: z.array(z.string()) }))
    .default([]),
  experiences: z
    .array(
      z.object({
        experienceId: z.string(),
        bullets: z.array(
          z.object({
            text: z.string(),
            sourceEvidenceIds: z.array(z.string()).default([]),
            keywordsCovered: z.array(z.string()).default([]),
          })
        ),
      })
    )
    .default([]),
  projects: z
    .array(
      z.object({
        projectId: z.string(),
        bullets: z.array(
          z.object({
            text: z.string(),
            sourceEvidenceIds: z.array(z.string()).default([]),
            keywordsCovered: z.array(z.string()).default([]),
          })
        ),
      })
    )
    .default([]),
  warnings: z.array(z.string()).default([]),
  suggestedFilename: z.string().default(""),
});

export type ResumeContentAi = z.infer<typeof ResumeContentAiSchema>;

/** Single-bullet regeneration response. */
export const BulletRewriteAiSchema = z.object({
  text: z.string().min(1),
  sourceEvidenceIds: z.array(z.string()).default([]),
  keywordsCovered: z.array(z.string()).default([]),
});

// ── Generated cover letter ─────────────────────────────────────────

export const CoverLetterParagraphSchema = z.object({
  text: z.string(),
  sourceEvidenceIds: z.array(z.string()).default([]),
});

export const GeneratedCoverLetterSchema = z.object({
  text: z.string().default(""),
  paragraphs: z.array(CoverLetterParagraphSchema).default([]),
  suggestedFilename: z.string().default("cover-letter"),
  warnings: z.array(z.string()).default([]),
});

export type GeneratedCoverLetter = z.infer<typeof GeneratedCoverLetterSchema>;

export const CoverLetterAiSchema = z.object({
  header: z.array(z.string()).default([]),
  date: z.string().default(""),
  recipientBlock: z.array(z.string()).default([]),
  salutation: z.string().default("Dear Hiring Team,"),
  paragraphs: z
    .array(
      z.object({
        text: z.string(),
        sourceEvidenceIds: z.array(z.string()).default([]),
      })
    )
    .min(3),
  signOff: z.string().default("Sincerely,"),
  warnings: z.array(z.string()).default([]),
});

// ── Validation warnings ────────────────────────────────────────────

export type WarningSeverity = "error" | "warning" | "info";

export interface ValidationWarning {
  code: string;
  severity: WarningSeverity;
  message: string;
  /** Bullet / entry the warning is attached to, when applicable. */
  targetId?: string;
}

// ── Saved applications ─────────────────────────────────────────────

export const ApplicationStatusSchema = z.enum([
  "interested",
  "drafting",
  "applied",
  "assessment",
  "interview",
  "rejected",
  "offer",
]);

export type ApplicationStatus = z.infer<typeof ApplicationStatusSchema>;

// ── API request schemas ────────────────────────────────────────────

export const AnalyseJobRequestSchema = z.object({
  profile: CandidateProfileSchema,
  jobDescription: z.string().min(40, "Job description is too short to analyse"),
  company: z.string().optional(),
  roleTitle: z.string().optional(),
  location: z.string().optional(),
  employmentType: z.string().optional(),
});

export const EvidenceSelectionSchema = z.object({
  experienceIds: z.array(z.string()).default([]),
  projectIds: z.array(z.string()).default([]),
  lockedBulletTexts: z.record(z.array(z.string())).default({}),
  excludedEvidenceIds: z.array(z.string()).default([]),
});

export const GenerateResumeRequestSchema = z.object({
  profile: CandidateProfileSchema,
  analysis: JobAnalysisSchema,
  jobDescription: z.string().min(1),
  company: z.string().default(""),
  roleTitle: z.string().default(""),
  selection: EvidenceSelectionSchema.optional(),
  preferences: ResumePreferencesSchema.partial().optional(),
});

export const RegenerateBulletRequestSchema = z.object({
  profile: CandidateProfileSchema,
  analysis: JobAnalysisSchema,
  entryKind: z.enum(["experience", "project"]),
  entryId: z.string().min(1),
  currentText: z.string().default(""),
  style: z
    .enum([
      "shorter",
      "technical",
      "product",
      "analytical",
      "regenerate",
      "restore",
    ])
    .default("regenerate"),
});

export const GenerateCoverLetterRequestSchema = z.object({
  profile: CandidateProfileSchema,
  analysis: JobAnalysisSchema,
  resume: GeneratedResumeSchema.optional(),
  jobDescription: z.string().min(1),
  company: z.string().default(""),
  roleTitle: z.string().default(""),
  recipientName: z.string().optional(),
  recipientTitle: z.string().optional(),
  recipientLocation: z.string().optional(),
  date: z.string().optional(),
  tone: z
    .enum(["professional", "confident", "concise", "story-driven", "technical"])
    .optional(),
  mentionAvailability: z.boolean().default(false),
  mentionWorkAuthorisation: z.boolean().default(false),
  mentionRelocation: z.boolean().default(false),
  avoidTopics: z.array(z.string()).default([]),
  systemPrompt: z.string().optional(),
});

export const CheckConsistencyRequestSchema = z.object({
  profile: CandidateProfileSchema,
  resume: GeneratedResumeSchema,
  coverLetterText: z.string().default(""),
});

export const RenderLatexRequestSchema = z.object({
  profile: CandidateProfileSchema,
  resume: GeneratedResumeSchema,
  company: z.string().default(""),
  roleTitle: z.string().default(""),
  preferences: ResumePreferencesSchema.partial().optional(),
});

export const ParseProfileRequestSchema = z.object({
  text: z.string().min(20, "Provide at least 20 characters of document text"),
});

export type AnalyseJobRequest = z.infer<typeof AnalyseJobRequestSchema>;
export type GenerateResumeRequest = z.infer<typeof GenerateResumeRequestSchema>;
export type RegenerateBulletRequest = z.infer<
  typeof RegenerateBulletRequestSchema
>;
export type GenerateCoverLetterRequest = z.infer<
  typeof GenerateCoverLetterRequestSchema
>;
export type CheckConsistencyRequest = z.infer<
  typeof CheckConsistencyRequestSchema
>;
export type RenderLatexRequest = z.infer<typeof RenderLatexRequestSchema>;
export type EvidenceSelection = z.infer<typeof EvidenceSelectionSchema>;

// ── Profile parsing (resume upload → structured draft) ─────────────

export const ProfileParseAiSchema = z.object({
  personal: z.object({
    fullName: z.string().default(""),
    email: z.string().default(""),
    phone: z.string().default(""),
    location: z.string().default(""),
    linkedin: z.string().default(""),
    github: z.string().default(""),
    website: z.string().default(""),
  }),
  education: z
    .array(
      z.object({
        institution: z.string().default(""),
        location: z.string().default(""),
        degree: z.string().default(""),
        field: z.string().default(""),
        startDate: z.string().default(""),
        endDate: z.string().default(""),
        expectedGraduation: z.string().default(""),
        gpa: z.string().default(""),
        coursework: z.array(z.string()).default([]),
      })
    )
    .default([]),
  experiences: z
    .array(
      z.object({
        company: z.string().default(""),
        location: z.string().default(""),
        role: z.string().default(""),
        startDate: z.string().default(""),
        endDate: z.string().default(""),
        rawDescription: z.string().default(""),
        evidence: z
          .array(
            z.object({
              statement: z.string(),
              type: EvidenceTypeSchema.catch("responsibility"),
            })
          )
          .default([]),
        technologies: z.array(z.string()).default([]),
        skills: z.array(z.string()).default([]),
        domains: z.array(z.string()).default([]),
      })
    )
    .default([]),
  projects: z
    .array(
      z.object({
        name: z.string().default(""),
        date: z.string().default(""),
        role: z.string().default(""),
        link: z.string().default(""),
        problem: z.string().default(""),
        actions: z.array(z.string()).default([]),
        results: z.array(z.string()).default([]),
        evidence: z
          .array(
            z.object({
              statement: z.string(),
              type: EvidenceTypeSchema.catch("responsibility"),
            })
          )
          .default([]),
        technologies: z.array(z.string()).default([]),
        skills: z.array(z.string()).default([]),
        award: z.string().default(""),
      })
    )
    .default([]),
  skills: z
    .array(z.object({ name: z.string(), skills: z.array(z.string()) }))
    .default([]),
});

export type ProfileParseAi = z.infer<typeof ProfileParseAiSchema>;
