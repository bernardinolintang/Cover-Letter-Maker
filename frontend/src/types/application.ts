/**
 * Application Pack Builder types.
 *
 * These mirror `backend/src/types/application.ts`. The backend owns validation via
 * Zod; the frontend keeps structural types only so the two can be compared at a
 * glance when either side changes.
 */

export type EvidenceType =
  | "responsibility"
  | "achievement"
  | "metric"
  | "technology"
  | "award"
  | "skill";

export interface EvidenceItem {
  id: string;
  statement: string;
  type: EvidenceType;
  source?: string;
  verified: boolean;
}

export interface EducationEntry {
  id: string;
  institution: string;
  location?: string;
  degree: string;
  field?: string;
  startDate?: string;
  endDate?: string;
  expectedGraduation?: string;
  gpa?: string;
  coursework: string[];
  verified: boolean;
}

export interface ExperienceEntry {
  id: string;
  company: string;
  location?: string;
  role: string;
  startDate: string;
  endDate: string;
  rawDescription?: string;
  evidence: EvidenceItem[];
  technologies: string[];
  skills: string[];
  domains: string[];
  verified: boolean;
}

export interface ProjectEntry {
  id: string;
  name: string;
  date?: string;
  role?: string;
  link?: string;
  problem?: string;
  actions: string[];
  results: string[];
  evidence: EvidenceItem[];
  technologies: string[];
  skills: string[];
  award?: string;
  verified: boolean;
}

export interface SkillCategory {
  id: string;
  name: string;
  skills: string[];
}

export type Compactness = "comfortable" | "compact" | "maximum";

export interface ResumePreferences {
  pageLimit: 1 | 2;
  includeProfile: boolean;
  experienceLimit: number;
  projectLimit: number;
  bulletsPerEntry: 1 | 2 | 3;
  template: "technical-compact";
  outputFormat: "latex";
  compactness: Compactness;
  dateFormat: "short" | "long";
}

export interface PersonalInfo {
  fullName: string;
  email: string;
  phone?: string;
  location?: string;
  linkedin?: string;
  github?: string;
  website?: string;
  availability?: string;
  workAuthorisation?: string;
}

export interface CandidateProfile {
  id: string;
  personal: PersonalInfo;
  education: EducationEntry[];
  experiences: ExperienceEntry[];
  projects: ProjectEntry[];
  skills: SkillCategory[];
  preferences: ResumePreferences;
  createdAt: string;
  updatedAt: string;
}

// ── Job analysis ───────────────────────────────────────────────────

export type RequirementCategory =
  | "education"
  | "technical"
  | "experience"
  | "domain"
  | "communication"
  | "availability"
  | "eligibility";

export type MatchLevel = "strong" | "partial" | "missing";

export interface RequirementMatch {
  requirement: string;
  category: RequirementCategory;
  importance: "mandatory" | "preferred";
  matchLevel: MatchLevel;
  evidenceIds: string[];
  explanation: string;
  recommendedSection:
    | "profile"
    | "education"
    | "skills"
    | "experience"
    | "projects"
    | "none";
}

export interface JobAnalysis {
  roleCategory: string;
  seniority: string;
  responsibilities: string[];
  mandatoryRequirements: string[];
  preferredRequirements: string[];
  technicalSkills: string[];
  domainSkills: string[];
  collaborationRequirements: string[];
  keywords: string[];
  expectedOutcomes: string[];
  eligibilityConditions: string[];
  availabilityConditions: string[];
  requirements: RequirementMatch[];
  concerns: string[];
}

// ── Generated documents ────────────────────────────────────────────

export interface TailoredBullet {
  id: string;
  sourceEvidenceIds: string[];
  text: string;
  keywordsCovered: string[];
  locked: boolean;
}

export interface GeneratedResume {
  profileSummary?: string;
  selectedExperienceIds: string[];
  selectedProjectIds: string[];
  skillCategories: SkillCategory[];
  experienceBullets: Record<string, TailoredBullet[]>;
  projectBullets: Record<string, TailoredBullet[]>;
  latex: string;
  suggestedFilename: string;
  warnings: string[];
}

export interface GeneratedCoverLetter {
  text: string;
  paragraphs: Array<{ text: string; sourceEvidenceIds: string[] }>;
  suggestedFilename: string;
  warnings: string[];
}

export type WarningSeverity = "error" | "warning" | "info";

export interface ValidationWarning {
  code: string;
  severity: WarningSeverity;
  message: string;
  targetId?: string;
}

export interface RankedEntry {
  id: string;
  score: number;
  matchedKeywords: string[];
  reasons: string[];
}

export interface RankingResult {
  experiences: RankedEntry[];
  projects: RankedEntry[];
}

// ── API responses ──────────────────────────────────────────────────

export interface JobAnalysisResponse {
  analysis: JobAnalysis;
  matchScore: number;
  ranking: RankingResult;
  warnings: ValidationWarning[];
}

export interface ResumeGenerationResponse {
  resume: GeneratedResume;
  warnings: ValidationWarning[];
  estimate: { lines: number; budget: number; fits: boolean };
  ranking: RankingResult;
}

export interface CoverLetterPackResponse {
  coverLetter: GeneratedCoverLetter;
  warnings: ValidationWarning[];
  qualityChecks: {
    no_dashes: boolean;
    format_ok: boolean;
    length_ok: boolean;
    availability_mentioned: boolean;
    no_bullets: boolean;
  };
}

export interface ConsistencyResponse {
  warnings: ValidationWarning[];
  consistent: boolean;
}

export interface ProfileDraft {
  personal: {
    fullName: string;
    email: string;
    phone: string;
    location: string;
    linkedin: string;
    github: string;
    website: string;
  };
  education: EducationEntry[];
  experiences: ExperienceEntry[];
  projects: ProjectEntry[];
  skills: SkillCategory[];
}

// ── Saved applications ─────────────────────────────────────────────

export type ApplicationStatus =
  | "interested"
  | "drafting"
  | "applied"
  | "assessment"
  | "interview"
  | "rejected"
  | "offer";

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  "interested",
  "drafting",
  "applied",
  "assessment",
  "interview",
  "rejected",
  "offer",
];

export interface OverriddenWarning {
  code: string;
  message: string;
  overriddenAt: string;
}

export interface JobApplication {
  id: string;
  profileId: string;
  company: string;
  roleTitle: string;
  location?: string;
  employmentType?: string;
  jobDescription: string;
  jobUrl?: string;
  deadline?: string;
  availabilityToMention?: string;
  notes?: string;
  status: ApplicationStatus;
  archived: boolean;
  analysis?: JobAnalysis;
  matchScore?: number;
  ranking?: RankingResult;
  resumeVersion?: GeneratedResume;
  coverLetterVersion?: GeneratedCoverLetter;
  warnings: ValidationWarning[];
  /** Warnings the user chose to export anyway; kept as a permanent record. */
  overriddenWarnings: OverriddenWarning[];
  createdAt: string;
  updatedAt: string;
}
