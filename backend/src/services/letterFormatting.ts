/**
 * Shared cover-letter text formatting.
 *
 * Both the original generator and the evidence-grounded generator enforce the same
 * house style, so the rules live in one place.
 */

/** Enforce the no-dash, no-bullet, single-blank-line house style. */
export function postProcessLetter(text: string): string {
  let result = text.trim();

  // Strip markdown fences if the model wrapped the output
  result = result.replace(/^```[\w]*\n?/, "").replace(/\n?```$/, "");

  // Replace all dash variants with commas or spaces
  result = result.replace(/\s*[–—]\s*/g, ", ");
  result = result.replace(/-/g, " ");

  // Remove any bullet-like lines (convert to inline text)
  result = result
    .split("\n")
    .map((line) => {
      const trimmed = line.trimStart();
      if (/^[*•]\s/.test(trimmed)) return trimmed.slice(2);
      if (/^\d+\.\s/.test(trimmed)) return trimmed.replace(/^\d+\.\s/, "");
      return line;
    })
    .join("\n");

  // Normalize multiple blank lines to exactly one
  result = result.replace(/\n{3,}/g, "\n\n");

  return result.trim();
}

/** Format a date as "4 March 2026". */
export function formatDateBlock(d: Date): string {
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}
