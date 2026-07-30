import type {
  CandidateProfile,
  GeneratedResume,
  ResumePreferences,
} from "@/types/application";

/**
 * HTML mirror of the LaTeX resume template.
 *
 * This is what the user sees in the editor and what the PDF button exports. It
 * deliberately reproduces the LaTeX section order, spacing ratios and typography
 * so the preview is an honest representation of the compiled document — but it is
 * a preview, not a LaTeX compilation, and the UI says so where it matters.
 */

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string | undefined | null): string {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
}

interface Spacing {
  fontSize: string;
  lineHeight: string;
  sectionGap: string;
  entryGap: string;
  bulletGap: string;
}

const SPACING: Record<ResumePreferences["compactness"], Spacing> = {
  comfortable: {
    fontSize: "10.5pt",
    lineHeight: "1.32",
    sectionGap: "9pt",
    entryGap: "6pt",
    bulletGap: "3pt",
  },
  compact: {
    fontSize: "10pt",
    lineHeight: "1.22",
    sectionGap: "7pt",
    entryGap: "4pt",
    bulletGap: "2pt",
  },
  maximum: {
    fontSize: "9.5pt",
    lineHeight: "1.14",
    sectionGap: "5pt",
    entryGap: "3pt",
    bulletGap: "1pt",
  },
};

function link(value: string | undefined, label?: string): string {
  if (!value?.trim()) return "";
  const raw = value.trim();
  const text = escapeHtml(
    label ?? raw.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/+$/, "")
  );
  if (!/^(https?:\/\/|mailto:)/i.test(raw)) return text;
  return `<a href="${escapeHtml(raw)}" style="color:inherit;text-decoration:none">${text}</a>`;
}

function dateRange(start?: string, end?: string): string {
  const from = escapeHtml(start);
  const to = escapeHtml(end) || (from ? "Present" : "");
  return from && to ? `${from} &ndash; ${to}` : from || to;
}

function section(title: string, body: string, s: Spacing): string {
  if (!body.trim()) return "";
  return `<section style="margin-top:${s.sectionGap}">
    <h2 style="font-variant:small-caps;font-size:1.18em;font-weight:600;letter-spacing:.03em;margin:0 0 2pt;border-bottom:0.6pt solid currentColor;padding-bottom:1pt">${escapeHtml(
      title
    )}</h2>
    ${body}
  </section>`;
}

function entryHeader(
  left: string,
  right: string,
  subLeft: string,
  subRight: string,
  s: Spacing
): string {
  return `<div style="display:flex;justify-content:space-between;gap:12pt;align-items:baseline">
      <div style="font-weight:600">${left}</div>
      <div style="text-align:right;white-space:nowrap">${right}</div>
    </div>
    <div style="display:flex;justify-content:space-between;gap:12pt;align-items:baseline;font-style:italic;margin-bottom:${s.bulletGap}">
      <div>${subLeft}</div>
      <div style="text-align:right">${subRight}</div>
    </div>`;
}

function bulletList(texts: string[], s: Spacing): string {
  if (texts.length === 0) return "";
  return `<ul style="margin:0 0 0 14pt;padding:0">${texts
    .map(
      (t) =>
        `<li style="margin-bottom:${s.bulletGap};padding-left:2pt">${escapeHtml(t)}</li>`
    )
    .join("")}</ul>`;
}

export interface ResumeHtmlOptions {
  profile: CandidateProfile;
  resume: GeneratedResume;
  preferences?: Partial<ResumePreferences>;
}

/** Build the resume body markup (no page chrome), suitable for preview and print. */
export function buildResumeHtml(options: ResumeHtmlOptions): string {
  const { profile, resume } = options;
  const prefs = { ...profile.preferences, ...options.preferences };
  const s = SPACING[prefs.compactness] ?? SPACING.compact;
  const p = profile.personal;

  const leftContacts = [link(p.website), link(p.linkedin)].filter(Boolean);
  const rightContacts = [
    p.email ? link(`mailto:${p.email}`, p.email) : "",
    escapeHtml(p.phone),
    link(p.github),
  ].filter(Boolean);
  if (p.location) {
    const loc = escapeHtml(p.location);
    if (leftContacts.length <= rightContacts.length) leftContacts.push(loc);
    else rightContacts.push(loc);
  }

  const header = `<header style="display:flex;justify-content:space-between;gap:16pt;align-items:flex-start">
      <div>
        <div style="font-size:1.85em;font-weight:700;line-height:1.1;margin-bottom:3pt">${escapeHtml(
          p.fullName || "Your Name"
        )}</div>
        <div>${leftContacts.join("<br/>")}</div>
      </div>
      <div style="text-align:right">${rightContacts.join("<br/>")}</div>
    </header>`;

  const profileSection =
    prefs.includeProfile && resume.profileSummary?.trim()
      ? section("Profile", `<p style="margin:0">${escapeHtml(resume.profileSummary)}</p>`, s)
      : "";

  const educationBody = profile.education
    .filter((e) => e.institution.trim() || e.degree.trim())
    .map((e) => {
      const details: string[] = [];
      if (e.gpa?.trim()) details.push(`GPA: ${e.gpa}`);
      if (e.coursework.length) details.push(`Relevant coursework: ${e.coursework.join(", ")}`);

      return `<div style="margin-bottom:${s.entryGap}">
        ${entryHeader(
          escapeHtml(e.institution),
          dateRange(e.startDate, e.endDate || e.expectedGraduation),
          escapeHtml([e.degree, e.field].filter(Boolean).join(", ")),
          escapeHtml(e.location),
          s
        )}
        ${bulletList(details, s)}
      </div>`;
    })
    .join("");

  const skillsBody = resume.skillCategories
    .filter((c) => c.skills.length)
    .map(
      (c) =>
        `<div style="margin-bottom:${s.bulletGap}"><strong>${escapeHtml(
          c.name
        )}</strong>: ${escapeHtml(c.skills.join(", "))}</div>`
    )
    .join("");

  const experienceBody = resume.selectedExperienceIds
    .map((id) => {
      const e = profile.experiences.find((x) => x.id === id);
      if (!e) return "";
      const bullets = (resume.experienceBullets[id] ?? []).map((b) => b.text);
      return `<div style="margin-bottom:${s.entryGap}">
        ${entryHeader(
          escapeHtml(e.company),
          dateRange(e.startDate, e.endDate),
          escapeHtml(e.role),
          escapeHtml(e.location),
          s
        )}
        ${bulletList(bullets, s)}
      </div>`;
    })
    .join("");

  const projectsBody = resume.selectedProjectIds
    .map((id) => {
      const proj = profile.projects.find((x) => x.id === id);
      if (!proj) return "";
      const bullets = (resume.projectBullets[id] ?? []).map((b) => b.text);
      const title = proj.link
        ? `${escapeHtml(proj.name)} <span style="font-weight:400;font-size:.92em">${link(proj.link)}</span>`
        : escapeHtml(proj.name);
      return `<div style="margin-bottom:${s.entryGap}">
        ${entryHeader(
          title,
          escapeHtml(proj.date),
          escapeHtml([proj.role, proj.award].filter(Boolean).join(" | ")),
          escapeHtml(proj.technologies.join(", ")),
          s
        )}
        ${bulletList(bullets, s)}
      </div>`;
    })
    .join("");

  return `<div style="font-family:'Inter',system-ui,-apple-system,sans-serif;font-size:${s.fontSize};line-height:${s.lineHeight};color:#111827">
    ${header}
    ${profileSection}
    ${section("Education", educationBody, s)}
    ${section("Skills", skillsBody, s)}
    ${section("Experience", experienceBody, s)}
    ${section("Projects and Competitions", projectsBody, s)}
  </div>`;
}

/** A4 page dimensions at 96 dpi, used for both the on-screen sheet and the PDF. */
export const A4_PAGE = { widthPx: 794, heightPx: 1123, paddingPx: 44 };

/** Wrap the resume body in an A4 sheet with the template's margins. */
export function buildResumePage(options: ResumeHtmlOptions): string {
  return `<div style="width:${A4_PAGE.widthPx}px;min-height:${A4_PAGE.heightPx}px;padding:${A4_PAGE.paddingPx}px 52px;background:#ffffff;box-sizing:border-box">
    ${buildResumeHtml(options)}
  </div>`;
}
