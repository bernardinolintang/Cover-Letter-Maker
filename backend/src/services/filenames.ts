/**
 * Filename helpers.
 *
 * Suggested names follow `FirstName_LastName_Company_Role_Resume` so a downloads
 * folder sorts sensibly per candidate and per employer.
 */

/** Combining diacritics left behind by NFKD normalisation. */
const COMBINING_MARKS = new RegExp("[\\u0300-\\u036f]", "g");

/** Reduce an arbitrary string to filesystem-safe ASCII words joined by underscores. */
export function sanitiseFilenamePart(value: string | undefined | null): string {
  if (!value) return "";
  return String(value)
    .normalize("NFKD")
    .replace(COMBINING_MARKS, "")
    .replace(/&/g, " and ")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join("_");
}

export interface FilenameParts {
  fullName?: string;
  company?: string;
  roleTitle?: string;
  kind: "Resume" | "CoverLetter";
}

const MAX_BASENAME_LENGTH = 120;

/** Build the base name (no extension) for a generated document. */
export function buildDocumentFilename(parts: FilenameParts): string {
  const segments = [
    sanitiseFilenamePart(parts.fullName),
    sanitiseFilenamePart(parts.company),
    sanitiseFilenamePart(parts.roleTitle),
    parts.kind,
  ].filter(Boolean);

  const base = segments.join("_") || parts.kind;
  return base.length > MAX_BASENAME_LENGTH
    ? base.slice(0, MAX_BASENAME_LENGTH).replace(/_+$/, "")
    : base;
}

/** Append an extension to a base name, avoiding a duplicated suffix. */
export function withExtension(base: string, extension: string): string {
  const ext = extension.startsWith(".") ? extension : `.${extension}`;
  return base.toLowerCase().endsWith(ext.toLowerCase()) ? base : `${base}${ext}`;
}
