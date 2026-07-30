import { localStorageRepositories } from "./localStorage";
import type { Repositories } from "./types";

/**
 * The single place the storage backend is chosen. Swapping to a hosted database
 * later means changing this binding, not the pages that consume it.
 */
export const repositories: Repositories = localStorageRepositories;

export const profileRepository = repositories.profiles;
export const applicationRepository = repositories.applications;

export type { Repositories, ProfileRepository, ApplicationRepository } from "./types";
