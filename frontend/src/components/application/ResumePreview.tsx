import { useMemo } from "react";
import type {
  CandidateProfile,
  GeneratedResume,
  ResumePreferences,
} from "@/types/application";
import { buildResumeHtml } from "@/lib/resumeHtml";

interface Props {
  profile: CandidateProfile;
  resume: GeneratedResume;
  preferences?: Partial<ResumePreferences>;
}

/**
 * Live A4 preview.
 *
 * Rendered from the same structured content as the LaTeX output so what the user
 * edits is what they see. The sheet is forced to a light background because it
 * represents printed paper, not app chrome.
 */
export function ResumePreview({ profile, resume, preferences }: Props) {
  const html = useMemo(
    () => buildResumeHtml({ profile, resume, preferences }),
    [profile, resume, preferences]
  );

  return (
    <div className="flex justify-center overflow-auto rounded-xl border border-border bg-muted/40 p-4">
      <div
        className="w-[794px] max-w-full shrink-0 bg-white px-[52px] py-[44px] text-black shadow-lg"
        style={{ minHeight: 1123 }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
