import type {
  CandidateProfile,
  GeneratedResume,
  ResumePreferences,
  ExperienceEntry,
  ProjectEntry,
} from "../types/application.js";
import { escapeLatex, latexLink } from "./escape.js";

/**
 * Deterministic LaTeX renderer.
 *
 * The model chooses *what* the resume says; this file decides how it looks. The
 * preamble is a constant and never derived from model output, so a compromised or
 * confused generation can only ever change escaped text inside a fixed structure.
 */

type Compactness = ResumePreferences["compactness"];

interface SpacingProfile {
  itemSep: string;
  topSep: string;
  sectionSkip: string;
  entrySkip: string;
}

const SPACING: Record<Compactness, SpacingProfile> = {
  comfortable: {
    itemSep: "2pt",
    topSep: "4pt",
    sectionSkip: "-7pt",
    entrySkip: "-3pt",
  },
  compact: {
    itemSep: "1pt",
    topSep: "2pt",
    sectionSkip: "-9pt",
    entrySkip: "-5pt",
  },
  maximum: {
    itemSep: "0pt",
    topSep: "1pt",
    sectionSkip: "-11pt",
    entrySkip: "-6pt",
  },
};

function buildPreamble(compactness: Compactness): string {
  const s = SPACING[compactness] ?? SPACING.compact;

  return String.raw`\documentclass[a4paper,10pt]{article}

\usepackage[empty]{fullpage}
\usepackage{titlesec}
\usepackage[usenames,dvipsnames]{color}
\usepackage{enumitem}
\usepackage[hidelinks]{hyperref}
\usepackage{fancyhdr}
\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}

\pagestyle{fancy}
\fancyhf{}
\renewcommand{\headrulewidth}{0pt}
\renewcommand{\footrulewidth}{0pt}
\setlength{\footskip}{4pt}

\addtolength{\oddsidemargin}{-0.5in}
\addtolength{\evensidemargin}{-0.5in}
\addtolength{\textwidth}{1in}
\addtolength{\topmargin}{-0.82in}
\addtolength{\textheight}{1.65in}

\urlstyle{rm}
\raggedbottom
\raggedright
\setlength{\parindent}{0pt}

\titleformat{\section}
  {\vspace{${s.sectionSkip}}\scshape\raggedright\large}
  {}{0em}{}
  [\color{black}\titlerule\vspace{-7pt}]

\newcommand{\resumeBullet}[1]{
  \item\small{#1\vspace{-2pt}}
}

\newcommand{\resumeSubheading}[4]{
  \vspace{-1pt}\item
  \noindent
  \begin{minipage}[t]{0.72\textwidth}
    \textbf{#1}\\[-1pt]
    \textit{#3}
  \end{minipage}%
  \hfill
  \begin{minipage}[t]{0.25\textwidth}
    \raggedleft #2\\[-1pt]
    \textit{#4}
  \end{minipage}
  \vspace{${s.entrySkip}}
}

\newcommand{\resumeSubItem}[2]{
  \item\small{\textbf{#1}: #2\vspace{-3pt}}
}

\newcommand{\resumeSubHeadingListStart}{
  \begin{itemize}[leftmargin=*,label={},itemsep=0pt,topsep=2pt]
}

\newcommand{\resumeSubHeadingListEnd}{
  \end{itemize}
}

\newcommand{\resumeItemListStart}{
  \begin{itemize}[leftmargin=0.18in,itemsep=${s.itemSep},topsep=${s.topSep}]
}

\newcommand{\resumeItemListEnd}{
  \end{itemize}\vspace{-5pt}
}
`;
}

function formatDateRange(start?: string, end?: string): string {
  const from = escapeLatex(start);
  const to = escapeLatex(end) || (from ? "Present" : "");
  if (from && to) return `${from} -- ${to}`;
  return from || to;
}

function contactLine(value: string | undefined, asLink: boolean): string {
  if (!value?.trim()) return "";
  return asLink ? latexLink(value) : escapeLatex(value);
}

function buildHeader(profile: CandidateProfile): string {
  const p = profile.personal;

  const left = [
    p.website ? contactLine(p.website, true) : "",
    p.linkedin ? contactLine(p.linkedin, true) : "",
  ].filter(Boolean);

  const right = [
    p.email ? latexLink(`mailto:${p.email}`, p.email) : "",
    p.phone ? escapeLatex(p.phone) : "",
    p.github ? contactLine(p.github, true) : "",
  ].filter(Boolean);

  // Location is useful but has no dedicated slot; append it to whichever column
  // is shorter so the header stays balanced.
  if (p.location) {
    const loc = escapeLatex(p.location);
    if (left.length <= right.length) left.push(loc);
    else right.push(loc);
  }

  const name = escapeLatex(p.fullName) || "Your Name";

  return String.raw`\begin{minipage}[t]{0.6\textwidth}
  {\LARGE \textbf{${name}}}\\[3pt]
  \small ${left.join(" \\\\\n  ")}
\end{minipage}%
\hfill
\begin{minipage}[t]{0.38\textwidth}
  \raggedleft
  \small ${right.join(" \\\\\n  ")}
\end{minipage}

\vspace{4pt}
`;
}

function buildProfileSection(summary: string | undefined): string {
  if (!summary?.trim()) return "";
  return `\\section{Profile}\n\\small{${escapeLatex(summary)}}\n\\vspace{2pt}\n\n`;
}

function buildEducationSection(profile: CandidateProfile): string {
  const entries = profile.education.filter(
    (e) => e.institution.trim() || e.degree.trim()
  );
  if (entries.length === 0) return "";

  const body = entries
    .map((e) => {
      const degreeLine = [escapeLatex(e.degree), escapeLatex(e.field)]
        .filter(Boolean)
        .join(", ");
      const dates =
        formatDateRange(e.startDate, e.endDate || e.expectedGraduation) ||
        escapeLatex(e.expectedGraduation);

      const details: string[] = [];
      if (e.gpa?.trim()) details.push(`GPA: ${escapeLatex(e.gpa)}`);
      if (e.coursework?.length) {
        details.push(
          `Relevant coursework: ${e.coursework.map(escapeLatex).join(", ")}`
        );
      }

      const bullets = details.length
        ? `\n  \\resumeItemListStart\n${details
            .map((d) => `    \\resumeBullet{${d}}`)
            .join("\n")}\n  \\resumeItemListEnd`
        : "";

      return `  \\resumeSubheading{${escapeLatex(e.institution)}}{${dates}}{${degreeLine}}{${escapeLatex(
        e.location
      )}}${bullets}`;
    })
    .join("\n");

  return `\\section{Education}\n\\resumeSubHeadingListStart\n${body}\n\\resumeSubHeadingListEnd\n\n`;
}

function buildSkillsSection(resume: GeneratedResume): string {
  const categories = resume.skillCategories.filter((c) => c.skills.length > 0);
  if (categories.length === 0) return "";

  const body = categories
    .map(
      (c) =>
        `  \\resumeSubItem{${escapeLatex(c.name)}}{${c.skills
          .map(escapeLatex)
          .join(", ")}}`
    )
    .join("\n");

  return `\\section{Skills}\n\\resumeSubHeadingListStart\n${body}\n\\resumeSubHeadingListEnd\n\n`;
}

function buildExperienceSection(
  profile: CandidateProfile,
  resume: GeneratedResume
): string {
  const byId = new Map<string, ExperienceEntry>(
    profile.experiences.map((e) => [e.id, e])
  );
  const entries = resume.selectedExperienceIds
    .map((id) => byId.get(id))
    .filter((e): e is ExperienceEntry => Boolean(e));

  if (entries.length === 0) return "";

  const body = entries
    .map((e) => {
      const bullets = resume.experienceBullets[e.id] ?? [];
      const bulletBlock = bullets.length
        ? `\n  \\resumeItemListStart\n${bullets
            .map((b) => `    \\resumeBullet{${escapeLatex(b.text)}}`)
            .join("\n")}\n  \\resumeItemListEnd`
        : "";

      return `  \\resumeSubheading{${escapeLatex(e.company)}}{${formatDateRange(
        e.startDate,
        e.endDate
      )}}{${escapeLatex(e.role)}}{${escapeLatex(e.location)}}${bulletBlock}`;
    })
    .join("\n");

  return `\\section{Experience}\n\\resumeSubHeadingListStart\n${body}\n\\resumeSubHeadingListEnd\n\n`;
}

function buildProjectsSection(
  profile: CandidateProfile,
  resume: GeneratedResume
): string {
  const byId = new Map<string, ProjectEntry>(
    profile.projects.map((p) => [p.id, p])
  );
  const entries = resume.selectedProjectIds
    .map((id) => byId.get(id))
    .filter((p): p is ProjectEntry => Boolean(p));

  if (entries.length === 0) return "";

  const body = entries
    .map((p) => {
      const bullets = resume.projectBullets[p.id] ?? [];
      const bulletBlock = bullets.length
        ? `\n  \\resumeItemListStart\n${bullets
            .map((b) => `    \\resumeBullet{${escapeLatex(b.text)}}`)
            .join("\n")}\n  \\resumeItemListEnd`
        : "";

      const title = p.link
        ? `${escapeLatex(p.name)} \\, {\\small ${latexLink(p.link)}}`
        : escapeLatex(p.name);

      const subtitle = [escapeLatex(p.role), escapeLatex(p.award)]
        .filter(Boolean)
        .join(" | ");

      const techs = p.technologies.length
        ? p.technologies.map(escapeLatex).join(", ")
        : "";

      return `  \\resumeSubheading{${title}}{${escapeLatex(
        p.date
      )}}{${subtitle}}{${techs}}${bulletBlock}`;
    })
    .join("\n");

  return `\\section{Projects and Competitions}\n\\resumeSubHeadingListStart\n${body}\n\\resumeSubHeadingListEnd\n\n`;
}

export interface RenderResumeOptions {
  profile: CandidateProfile;
  resume: GeneratedResume;
  preferences?: Partial<ResumePreferences>;
}

/**
 * Render a compilable one-page LaTeX resume from validated structured content.
 * Section order is fixed: Header, Profile, Education, Skills, Experience, Projects.
 */
export function renderResumeLatex(options: RenderResumeOptions): string {
  const { profile, resume } = options;
  const prefs: ResumePreferences = {
    ...profile.preferences,
    ...options.preferences,
  };

  const sections = [
    buildHeader(profile),
    prefs.includeProfile ? buildProfileSection(resume.profileSummary) : "",
    buildEducationSection(profile),
    buildSkillsSection(resume),
    buildExperienceSection(profile, resume),
    buildProjectsSection(profile, resume),
  ].filter(Boolean);

  return `${buildPreamble(prefs.compactness)}
\\begin{document}

${sections.join("")}\\end{document}
`;
}
