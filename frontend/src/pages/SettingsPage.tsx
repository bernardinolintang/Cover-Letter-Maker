import { useEffect, useState } from "react";
import { Copy, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { copyToClipboard } from "@/lib/resumeExport";

const API_URL = import.meta.env.VITE_API_URL || "";

interface Prompts {
  resume_system_prompt: string;
  cover_letter_system_prompt: string;
}

const SettingsPage = () => {
  const [prompts, setPrompts] = useState<Prompts | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/api/application/prompts`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setPrompts)
      .catch(() => setPrompts(null));
  }, []);

  const clearLocalData = (key: string, label: string) => {
    localStorage.removeItem(key);
    toast.success(`${label} cleared. Reload the page to see the change.`);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          The prompts that drive generation, and control over the data stored in this
          browser.
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">Where your data lives</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Your profile and saved applications are stored in this browser's local storage,
          not on a server. Job descriptions and profile content are sent to the AI
          provider only while a document is being generated. Product analytics record
          event names and counts only — never resume content, job descriptions, personal
          details or generated documents.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => clearLocalData("covercraft-applications", "Saved applications")}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear saved applications
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => clearLocalData("covercraft-candidate-profile", "Candidate profile")}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear candidate profile
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">System prompts</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          These are the instructions the generator runs with. They are shown for
          transparency; the validation rules that drop unsourced claims run in code and
          cannot be prompted away.
        </p>

        {!prompts ? (
          <div className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading prompts...
          </div>
        ) : (
          <Tabs defaultValue="resume" className="mt-4">
            <TabsList>
              <TabsTrigger value="resume">Resume</TabsTrigger>
              <TabsTrigger value="letter">Cover letter</TabsTrigger>
            </TabsList>
            {(
              [
                ["resume", prompts.resume_system_prompt],
                ["letter", prompts.cover_letter_system_prompt],
              ] as const
            ).map(([value, text]) => (
              <TabsContent key={value} value={value} className="mt-3">
                <Button
                  variant="outline"
                  size="sm"
                  className="mb-2 gap-1.5"
                  onClick={async () => {
                    await copyToClipboard(text);
                    toast.success("Prompt copied");
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </Button>
                <pre className="max-h-[440px] overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-muted/40 p-3 text-[11px] leading-relaxed">
                  {text}
                </pre>
              </TabsContent>
            ))}
          </Tabs>
        )}
      </div>
    </div>
  );
};

export default SettingsPage;
