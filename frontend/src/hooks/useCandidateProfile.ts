import { useCallback, useEffect, useState } from "react";
import type { CandidateProfile } from "@/types/application";
import { profileRepository } from "@/lib/repository";
import { emptyProfile } from "@/lib/profileModel";

/**
 * Load and persist the single candidate profile.
 *
 * Reads go through the repository so this hook keeps working unchanged when
 * storage moves off localStorage.
 */
export function useCandidateProfile() {
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    profileRepository
      .get()
      .then((stored) => {
        if (!cancelled) setProfile(stored ?? emptyProfile());
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = useCallback(async (next: CandidateProfile) => {
    const saved = await profileRepository.save(next);
    setProfile(saved);
    return saved;
  }, []);

  return { profile, setProfile, save, loading };
}
