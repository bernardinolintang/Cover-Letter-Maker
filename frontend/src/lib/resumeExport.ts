import html2pdf from "html2pdf.js";
import type {
  CandidateProfile,
  GeneratedResume,
  ResumePreferences,
} from "@/types/application";
import { A4_PAGE, buildResumePage } from "./resumeHtml";

/**
 * Export helpers.
 *
 * PDF output is rendered from the HTML preview, not compiled from LaTeX — Vercel
 * Functions have no TeX toolchain and shipping a WebAssembly TeX engine would add
 * tens of megabytes to the bundle. The .tex download is the LaTeX deliverable; the
 * UI labels the PDF as rendered from the preview so the difference is never implied
 * away.
 */

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function downloadTextFile(
  content: string,
  filename: string,
  mime = "text/plain;charset=utf-8"
): void {
  triggerDownload(new Blob([content], { type: mime }), filename);
}

export function downloadLatex(latex: string, basename: string): void {
  downloadTextFile(latex, `${basename}.tex`, "application/x-tex;charset=utf-8");
}

export async function copyToClipboard(text: string): Promise<void> {
  await navigator.clipboard.writeText(text);
}

export interface ResumePdfOptions {
  profile: CandidateProfile;
  resume: GeneratedResume;
  preferences?: Partial<ResumePreferences>;
  basename: string;
}

/** Render the resume preview to a PDF and download it. */
export async function downloadResumePdf(
  options: ResumePdfOptions
): Promise<void> {
  const { profile, resume, preferences, basename } = options;

  const host = document.createElement("div");
  // Rendered off-screen rather than hidden: html2canvas cannot measure display:none.
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${A4_PAGE.widthPx}px;background:#ffffff`;
  host.innerHTML = buildResumePage({ profile, resume, preferences });
  document.body.appendChild(host);

  try {
    await html2pdf()
      .set({
        margin: 0,
        filename: `${basename}.pdf`,
        image: { type: "jpeg" as const, quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
        jsPDF: { unit: "pt", format: "a4", orientation: "portrait" as const },
      })
      .from(host.firstElementChild as HTMLElement)
      .save();
  } finally {
    host.remove();
  }
}

/** Open a print dialog showing only the resume sheet. */
export function printResume(options: {
  profile: CandidateProfile;
  resume: GeneratedResume;
  preferences?: Partial<ResumePreferences>;
}): void {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);

  const doc = frame.contentDocument;
  if (!doc) {
    frame.remove();
    return;
  }

  doc.open();
  doc.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>Resume</title>
     <style>@page{size:A4;margin:0}body{margin:0}</style></head>
     <body>${buildResumePage(options)}</body></html>`
  );
  doc.close();

  frame.contentWindow?.focus();
  frame.contentWindow?.print();

  // The print dialog is modal but asynchronous; give it time before tearing down.
  window.setTimeout(() => frame.remove(), 1000);
}
