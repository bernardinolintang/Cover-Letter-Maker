import type { CandidateProfile, JobApplication } from "@/types/application";

/**
 * Storage contract.
 *
 * The MVP persists to localStorage, but every read and write goes through this
 * interface so a Supabase- or API-backed implementation can replace it without
 * touching a single page component.
 */
export interface ProfileRepository {
  get(): Promise<CandidateProfile | null>;
  save(profile: CandidateProfile): Promise<CandidateProfile>;
  clear(): Promise<void>;
}

export interface ApplicationRepository {
  list(): Promise<JobApplication[]>;
  get(id: string): Promise<JobApplication | null>;
  create(
    application: Omit<JobApplication, "id" | "createdAt" | "updatedAt">
  ): Promise<JobApplication>;
  update(id: string, updates: Partial<JobApplication>): Promise<JobApplication>;
  remove(id: string): Promise<void>;
  duplicate(id: string): Promise<JobApplication>;
}

export interface Repositories {
  profiles: ProfileRepository;
  applications: ApplicationRepository;
}
