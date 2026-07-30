import type {
  ApplicationRepository,
  ProfileRepository,
  Repositories,
} from "./types";
import type { CandidateProfile, JobApplication } from "@/types/application";
import { DEFAULT_PREFERENCES, emptyProfile } from "@/lib/profileModel";

const PROFILE_KEY = "covercraft-candidate-profile";
const APPLICATIONS_KEY = "covercraft-applications";

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value));
}

/**
 * Fill in fields added after a profile was saved, so an older stored profile never
 * crashes a newer build.
 */
function hydrateProfile(stored: Partial<CandidateProfile>): CandidateProfile {
  const base = emptyProfile();
  return {
    ...base,
    ...stored,
    id: stored.id ?? base.id,
    personal: { ...base.personal, ...(stored.personal ?? {}) },
    education: stored.education ?? [],
    experiences: stored.experiences ?? [],
    projects: stored.projects ?? [],
    skills: stored.skills ?? [],
    preferences: { ...DEFAULT_PREFERENCES, ...(stored.preferences ?? {}) },
  };
}

const profiles: ProfileRepository = {
  async get() {
    const stored = readJson<Partial<CandidateProfile> | null>(PROFILE_KEY, null);
    return stored ? hydrateProfile(stored) : null;
  },

  async save(profile) {
    const next = { ...profile, updatedAt: new Date().toISOString() };
    writeJson(PROFILE_KEY, next);
    return next;
  },

  async clear() {
    localStorage.removeItem(PROFILE_KEY);
  },
};

function loadApplications(): JobApplication[] {
  return readJson<JobApplication[]>(APPLICATIONS_KEY, []).map((app) => ({
    ...app,
    warnings: app.warnings ?? [],
    overriddenWarnings: app.overriddenWarnings ?? [],
    archived: app.archived ?? false,
  }));
}

const applications: ApplicationRepository = {
  async list() {
    return loadApplications().sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  },

  async get(id) {
    return loadApplications().find((a) => a.id === id) ?? null;
  },

  async create(application) {
    const now = new Date().toISOString();
    const record: JobApplication = {
      ...application,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    writeJson(APPLICATIONS_KEY, [record, ...loadApplications()]);
    return record;
  },

  async update(id, updates) {
    const all = loadApplications();
    const index = all.findIndex((a) => a.id === id);
    if (index < 0) throw new Error(`Application ${id} not found`);

    const next: JobApplication = {
      ...all[index],
      ...updates,
      id: all[index].id,
      createdAt: all[index].createdAt,
      updatedAt: new Date().toISOString(),
    };
    all[index] = next;
    writeJson(APPLICATIONS_KEY, all);
    return next;
  },

  async remove(id) {
    writeJson(
      APPLICATIONS_KEY,
      loadApplications().filter((a) => a.id !== id)
    );
  },

  async duplicate(id) {
    const source = await applications.get(id);
    if (!source) throw new Error(`Application ${id} not found`);

    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = source;
    return applications.create({
      ...rest,
      company: `${source.company} (copy)`,
      status: "drafting",
      archived: false,
    });
  },
};

export const localStorageRepositories: Repositories = { profiles, applications };
