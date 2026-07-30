import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Archive,
  ArchiveRestore,
  Copy,
  Download,
  FileCode2,
  Loader2,
  PenLine,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { applicationRepository } from "@/lib/repository";
import { trackEvent } from "@/lib/analytics";
import { downloadLatex, downloadTextFile } from "@/lib/resumeExport";
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
  type JobApplication,
} from "@/types/application";

const STATUS_STYLE: Record<ApplicationStatus, string> = {
  interested: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
  drafting: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  applied: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
  assessment: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  interview: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  rejected: "bg-red-500/10 text-red-600 dark:text-red-400",
  offer: "bg-green-500/10 text-green-600 dark:text-green-400",
};

const SavedApplications = () => {
  const [applications, setApplications] = useState<JobApplication[] | null>(null);
  const [query, setQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const navigate = useNavigate();

  const refresh = () => applicationRepository.list().then(setApplications);
  useEffect(() => {
    void refresh();
  }, []);

  if (!applications) {
    return (
      <div className="flex h-64 items-center justify-center text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading applications...
      </div>
    );
  }

  const visible = applications
    .filter((app) => app.archived === showArchived)
    .filter((app) =>
      `${app.company} ${app.roleTitle} ${app.location ?? ""}`
        .toLowerCase()
        .includes(query.toLowerCase())
    );

  const update = async (id: string, updates: Partial<JobApplication>) => {
    await applicationRepository.update(id, updates);
    await refresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            Saved Applications
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Every version you generated, with the job description it came from.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search company or role"
            className="h-9 w-56"
          />
          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-1.5"
            onClick={() => setShowArchived((v) => !v)}
          >
            {showArchived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
            {showArchived ? "Show active" : "Show archived"}
          </Button>
        </div>
      </div>

      {visible.length === 0 && (
        <div className="rounded-xl border border-dashed border-border p-10 text-center">
          <p className="text-sm text-muted-foreground">
            {showArchived ? "Nothing archived yet." : "No applications saved yet."}
          </p>
          {!showArchived && (
            <Button asChild className="mt-4">
              <Link to="/applications/new">Start an application</Link>
            </Button>
          )}
        </div>
      )}

      <div className="grid gap-3">
        {visible.map((app) => (
          <div key={app.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold">{app.company || "Untitled"}</h2>
                  <Badge className={`text-[10px] ${STATUS_STYLE[app.status]}`} variant="secondary">
                    {app.status}
                  </Badge>
                  {typeof app.matchScore === "number" && (
                    <Badge variant="outline" className="text-[10px]">
                      {app.matchScore}% coverage
                    </Badge>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  {[app.roleTitle, app.location].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Created {new Date(app.createdAt).toLocaleDateString()} · Updated{" "}
                  {new Date(app.updatedAt).toLocaleDateString()}
                  {app.deadline && ` · Deadline ${app.deadline}`}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {app.resumeVersion && (
                    <Badge variant="secondary" className="text-[10px]">Resume saved</Badge>
                  )}
                  {app.coverLetterVersion && (
                    <Badge variant="secondary" className="text-[10px]">Cover letter saved</Badge>
                  )}
                  {app.overriddenWarnings.length > 0 && (
                    <Badge variant="outline" className="text-[10px]">
                      {app.overriddenWarnings.length} accepted warning(s)
                    </Badge>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Select
                  value={app.status}
                  onValueChange={(status) =>
                    void update(app.id, { status: status as ApplicationStatus })
                  }
                >
                  <SelectTrigger className="h-8 w-36 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {APPLICATION_STATUSES.map((status) => (
                      <SelectItem key={status} value={status} className="text-xs">
                        {status}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                  onClick={() => navigate(`/applications/new?id=${app.id}`)}
                >
                  <PenLine className="h-3 w-3" />
                  Open
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                  onClick={async () => {
                    await applicationRepository.duplicate(app.id);
                    trackEvent("application_duplicated");
                    await refresh();
                    toast.success("Application duplicated");
                  }}
                >
                  <Copy className="h-3 w-3" />
                  Duplicate
                </Button>

                {app.resumeVersion && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 text-xs"
                    onClick={() =>
                      downloadLatex(
                        app.resumeVersion!.latex,
                        app.resumeVersion!.suggestedFilename
                      )
                    }
                  >
                    <FileCode2 className="h-3 w-3" />
                    .tex
                  </Button>
                )}

                {app.coverLetterVersion && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 text-xs"
                    onClick={() =>
                      downloadTextFile(
                        app.coverLetterVersion!.text,
                        `${app.coverLetterVersion!.suggestedFilename}.txt`
                      )
                    }
                  >
                    <Download className="h-3 w-3" />
                    Letter
                  </Button>
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0"
                  onClick={() => void update(app.id, { archived: !app.archived })}
                  aria-label={app.archived ? "Restore" : "Archive"}
                >
                  {app.archived ? (
                    <ArchiveRestore className="h-3.5 w-3.5" />
                  ) : (
                    <Archive className="h-3.5 w-3.5" />
                  )}
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                  onClick={async () => {
                    await applicationRepository.remove(app.id);
                    await refresh();
                    toast.success("Application deleted");
                  }}
                  aria-label="Delete"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {app.notes && (
              <p className="mt-3 rounded-lg bg-muted/40 p-2 text-xs text-muted-foreground">
                {app.notes}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default SavedApplications;
