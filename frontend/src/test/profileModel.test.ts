import { describe, it, expect } from "vitest";
import {
  assessProfile,
  countVerified,
  emptyProfile,
  exportProfileJson,
  fromLegacyProfile,
  importProfileJson,
  mergeDraft,
  newEvidence,
  newExperience,
  verifyAll,
} from "@/lib/profileModel";
import type { CandidateProfile, ProfileDraft } from "@/types/application";
import type { CandidateProfile as LegacyProfile } from "@/types/profile";

function populated(): CandidateProfile {
  const base = emptyProfile();
  const experience = {
    ...newExperience(),
    company: "Superbank",
    role: "Data Science Intern",
    startDate: "May 2025",
    endDate: "Aug 2025",
    evidence: [newEvidence("Engineered 200 fraud features.", "metric")],
  };

  return {
    ...base,
    personal: { fullName: "A B", email: "a@b.com", location: "Singapore" },
    education: [
      {
        id: "edu-1",
        institution: "NUS",
        degree: "BSc",
        coursework: [],
        verified: true,
      },
    ],
    experiences: [experience],
    skills: [{ id: "s1", name: "Programming", skills: ["Python"] }],
  };
}

describe("assessProfile", () => {
  it("reports an empty profile as not ready", () => {
    const status = assessProfile(emptyProfile());
    expect(status.ready).toBe(false);
    expect(status.percent).toBe(0);
    expect(status.missing).toContain("Full name");
  });

  it("reports a populated profile as ready", () => {
    const status = assessProfile(populated());
    expect(status.ready).toBe(true);
    expect(status.percent).toBe(100);
    expect(status.missing).toEqual([]);
  });

  it("counts a profile with contact details but no evidence as incomplete", () => {
    const profile = { ...populated(), experiences: [], projects: [] };
    const status = assessProfile(profile);
    expect(status.ready).toBe(false);
    expect(status.missing).toContain("At least one saved evidence statement");
  });
});

describe("evidence verification", () => {
  it("counts confirmed statements", () => {
    expect(countVerified(populated())).toEqual({ verified: 0, total: 1 });
  });

  it("confirms everything at once", () => {
    const verified = verifyAll(populated());
    expect(countVerified(verified)).toEqual({ verified: 1, total: 1 });
    expect(verified.experiences[0].verified).toBe(true);
  });
});

describe("mergeDraft", () => {
  const draft: ProfileDraft = {
    personal: {
      fullName: "Parsed Name",
      email: "",
      phone: "123",
      location: "",
      linkedin: "",
      github: "",
      website: "",
    },
    education: [],
    experiences: [
      { ...newExperience(), company: "Crayon Data", role: "Analyst" },
    ],
    projects: [],
    skills: [],
  };

  it("appends parsed entries without discarding existing ones", () => {
    const merged = mergeDraft(populated(), draft, "append");
    expect(merged.experiences).toHaveLength(2);
    expect(merged.personal.email).toBe("a@b.com");
    expect(merged.personal.phone).toBe("123");
  });

  it("replaces entries when asked to", () => {
    const merged = mergeDraft(populated(), draft, "replace");
    expect(merged.experiences).toHaveLength(1);
    expect(merged.experiences[0].company).toBe("Crayon Data");
  });

  it("never marks parsed content as verified", () => {
    const merged = mergeDraft(emptyProfile(), draft, "replace");
    expect(merged.experiences.every((e) => !e.verified)).toBe(true);
  });
});

describe("fromLegacyProfile", () => {
  const legacy: LegacyProfile = {
    name: "Bernardino Lintang",
    location: "Singapore",
    phone: "+65",
    email: "b@example.com",
    linkedin_url: "https://linkedin.com/in/x",
    website_url: "",
    availability_default: "From January 2027",
    skills: ["Python", "SQL"],
    experiences: [
      {
        id: "1",
        title: "Data Science Intern",
        company: "Superbank",
        start_date: "May 2025",
        end_date: "Aug 2025",
        description: "Built fraud features.",
        outcomes: ["Created 200 features"],
      },
    ],
    projects: [
      {
        id: "2",
        name: "NUS Datathon",
        description: "Churn modelling.",
        technologies: ["XGBoost"],
        outcomes: ["Placed 2nd among 87 teams"],
      },
    ],
    education: [
      { id: "3", programme: "Business Analytics", university: "NUS", degree_year: "2027" },
    ],
  };

  it("maps contact details and availability across", () => {
    const migrated = fromLegacyProfile(legacy);
    expect(migrated.personal.fullName).toBe("Bernardino Lintang");
    expect(migrated.personal.availability).toBe("From January 2027");
  });

  it("turns descriptions and outcomes into unverified evidence", () => {
    const migrated = fromLegacyProfile(legacy);
    expect(migrated.experiences[0].evidence).toHaveLength(2);
    expect(migrated.experiences[0].evidence.every((e) => !e.verified)).toBe(true);
    expect(migrated.projects[0].evidence.map((e) => e.statement)).toContain(
      "Placed 2nd among 87 teams"
    );
  });

  it("keeps the old flat skills list as a single category", () => {
    expect(fromLegacyProfile(legacy).skills[0].skills).toEqual(["Python", "SQL"]);
  });

  it("handles an empty legacy profile", () => {
    const migrated = fromLegacyProfile({
      name: "",
      location: "",
      phone: "",
      email: "",
      skills: [],
      experiences: [],
      projects: [],
      education: [],
    });
    expect(migrated.experiences).toEqual([]);
    expect(migrated.skills).toEqual([]);
  });
});

describe("profile JSON round trip", () => {
  it("survives export and import unchanged", () => {
    const original = populated();
    const restored = importProfileJson(exportProfileJson(original));
    expect(restored.personal).toEqual(original.personal);
    expect(restored.experiences[0].evidence[0].statement).toBe(
      original.experiences[0].evidence[0].statement
    );
  });

  it("rejects a file that is not a profile export", () => {
    expect(() => importProfileJson('{"hello":"world"}')).toThrow(
      /not a CoverCraft profile/i
    );
  });

  it("rejects malformed JSON", () => {
    expect(() => importProfileJson("not json")).toThrow();
  });
});
