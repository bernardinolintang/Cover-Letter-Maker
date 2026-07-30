/**
 * LaTeX escaping utilities.
 *
 * All user/AI content is escaped before it reaches the template so the generated
 * document compiles without manual editing. The template preamble itself is never
 * built from untrusted input.
 */

/** The ten characters that are special in LaTeX text mode. */
const SPECIALS: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "{": "\\{",
  "}": "\\}",
  $: "\\$",
  "&": "\\&",
  "#": "\\#",
  "^": "\\textasciicircum{}",
  _: "\\_",
  "%": "\\%",
  "~": "\\textasciitilde{}",
};

const SPECIAL_PATTERN = /[\\{}$&#^_%~]/g;

/**
 * Escape a string for safe inclusion in LaTeX text mode.
 *
 * The substitution is a single pass. Running one replacement per character would
 * re-scan the braces and backslashes that earlier replacements introduce, turning
 * a lone backslash into `\textbackslash\{\}`.
 */
export function escapeLatex(value: string | null | undefined): string {
  if (value === null || value === undefined) return "";

  let out = String(value);

  // Normalise characters that are legal UTF-8 but render poorly or break T1 fonts.
  out = out
    .replace(/\r\n?/g, "\n")
    .replace(/ /g, " ")
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/[–—]/g, "--");

  out = out.replace(SPECIAL_PATTERN, (ch) => SPECIALS[ch]);

  // Collapse newlines: bullet and field content is always single-line in the template.
  return out.replace(/\s*\n\s*/g, " ").trim();
}

/**
 * Escape a URL for the first argument of `\href`.
 *
 * Percent, hash and backslash terminate or re-scan the argument, and ampersand is
 * an alignment character; the rest of the URL grammar is safe to pass through.
 */
export function escapeLatexUrl(value: string | null | undefined): string {
  if (!value) return "";
  return String(value)
    .trim()
    .replace(/\\/g, "")
    .replace(/([%#{}&])/g, "\\$1");
}

/** Human-readable link text: drop the scheme and any trailing slash. */
export function prettyUrl(value: string | null | undefined): string {
  if (!value) return "";
  return String(value)
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/+$/, "");
}

/**
 * Render a hyperlink, falling back to plain escaped text when the value is not a
 * usable URL (users often paste bare handles).
 */
export function latexLink(
  value: string | null | undefined,
  label?: string
): string {
  if (!value?.trim()) return "";
  const raw = value.trim();
  const text = escapeLatex(label ?? prettyUrl(raw));
  if (!/^(https?:\/\/|mailto:)/i.test(raw)) {
    return text;
  }
  return `\\href{${escapeLatexUrl(raw)}}{${text}}`;
}
