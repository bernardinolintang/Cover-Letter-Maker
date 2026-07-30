import { useRef, useState, type DragEvent } from "react";
import { FileUp, Loader2, Sparkles, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

interface Props {
  parsing: boolean;
  /** Extract text from a dropped/selected file, then parse it. */
  onFile: (file: File) => void;
  onText: (text: string) => void;
  onImportLegacy: () => void;
  onImportJson: (file: File) => void;
  /** Emphasise the card when there is nothing in the profile yet. */
  emptyProfile: boolean;
}

const ACCEPTED = ".pdf,.docx,.txt,.md";

/**
 * Resume import.
 *
 * This is the fastest path to a filled profile, so it sits at the top of the page
 * rather than behind a tab — when the evidence bank is empty there is nothing else
 * worth doing first.
 */
export function ResumeImportCard({
  parsing,
  onFile,
  onText,
  onImportLegacy,
  onImportJson,
  emptyProfile,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [pastedText, setPastedText] = useState("");
  const [showPaste, setShowPaste] = useState(false);

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) onFile(file);
  };

  return (
    <div
      className={`rounded-xl border p-4 transition-colors ${
        emptyProfile
          ? "border-accent/40 bg-accent/5"
          : "border-border bg-card"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <FileUp className="h-4 w-4 text-accent" />
            Fill this profile from your resume
          </h2>
          <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
            Upload a PDF, DOCX or TXT and every section below is filled in: personal
            details, education, experience, projects and skills, with each bullet split
            into its own evidence statement. Nothing is marked confirmed until you
            review it.
          </p>
        </div>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`mt-3 flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors ${
          dragging
            ? "border-accent bg-accent/10"
            : "border-border bg-background/40"
        }`}
      >
        {parsing ? (
          <>
            <Loader2 className="h-6 w-6 animate-spin text-accent" />
            <p className="mt-2 text-sm font-medium">Reading your resume...</p>
            <p className="text-xs text-muted-foreground">
              Extracting text, then structuring it into evidence. This takes a few seconds.
            </p>
          </>
        ) : (
          <>
            <Upload className="h-6 w-6 text-muted-foreground" />
            <p className="mt-2 text-sm font-medium">
              Drop your resume here, or choose a file
            </p>
            <p className="text-xs text-muted-foreground">PDF, DOCX, TXT or Markdown</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <Button
                size="sm"
                className="gap-1.5 bg-accent text-accent-foreground hover:bg-accent/90"
                onClick={() => fileInputRef.current?.click()}
              >
                <FileUp className="h-3.5 w-3.5" />
                Choose resume file
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowPaste((v) => !v)}
              >
                Paste text instead
              </Button>
            </div>
          </>
        )}
      </div>

      {showPaste && !parsing && (
        <div className="mt-3">
          <Textarea
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            placeholder="Paste your resume text here..."
            className="min-h-[140px] resize-y text-sm"
          />
          <Button
            size="sm"
            className="mt-2 gap-1.5 bg-accent text-accent-foreground hover:bg-accent/90"
            disabled={pastedText.trim().length < 20}
            onClick={() => onText(pastedText)}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Extract into evidence bank
          </Button>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
        <span className="text-[11px] text-muted-foreground">Already have data?</span>
        <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={onImportLegacy}>
          Import my old CoverCraft profile
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 text-xs"
          onClick={() => jsonInputRef.current?.click()}
        >
          Import JSON export
        </Button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }}
      />
      <input
        ref={jsonInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onImportJson(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}
