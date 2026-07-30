import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  FolderOpen,
  PenLine,
  ShieldCheck,
  User,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useCandidateProfile } from "@/hooks/useCandidateProfile";
import { applicationRepository } from "@/lib/repository";
import { assessProfile, countVerified } from "@/lib/profileModel";
import type { JobApplication } from "@/types/application";

const Dashboard = () => {
  const { profile, loading } = useCandidateProfile();
  const [applications, setApplications] = useState<JobApplication[]>([]);

  useEffect(() => {
    void applicationRepository.list().then(setApplications);
  }, []);

  const status = profile ? assessProfile(profile) : null;
  const evidence = profile ? countVerified(profile) : { verified: 0, total: 0 };
  const active = applications.filter((a) => !a.archived);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">
          Application Pack Builder
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Save your experience once as verified evidence, then turn any job description
          into a requirement match, a tailored one-page resume and a matching cover
          letter that cannot contradict each other.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <User className="h-4 w-4 text-accent" />
            Candidate profile
          </div>
          {loading ? (
            <p className="mt-3 text-sm text-muted-foreground">Loading...</p>
          ) : (
            <>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-semibold">{status?.percent ?? 0}%</span>
                <span className="text-xs text-muted-foreground">complete</span>
              </div>
              <Progress value={status?.percent ?? 0} className="mt-2 h-1.5" />
              <p className="mt-2 text-xs text-muted-foreground">
                {evidence.verified} of {evidence.total} evidence statements confirmed
              </p>
              <Button asChild variant="outline" size="sm" className="mt-3 gap-1.5">
                <Link to="/profile">
                  Edit profile
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </Button>
            </>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <FolderOpen className="h-4 w-4 text-accent" />
            Applications
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-semibold">{active.length}</span>
            <span className="text-xs text-muted-foreground">active</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {Object.entries(
              active.reduce<Record<string, number>>(
                (acc, app) => ({ ...acc, [app.status]: (acc[app.status] ?? 0) + 1 }),
                {}
              )
            ).map(([status, count]) => (
              <Badge key={status} variant="secondary" className="text-[10px]">
                {count} {status}
              </Badge>
            ))}
          </div>
          <Button asChild variant="outline" size="sm" className="mt-3 gap-1.5">
            <Link to="/applications">
              View all
              <ArrowRight className="h-3 w-3" />
            </Link>
          </Button>
        </div>

        <div className="rounded-xl border border-accent/30 bg-accent/5 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <PenLine className="h-4 w-4 text-accent" />
            Build a resume or cover letter
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Paste a job description, then choose whether you want a tailored resume, a
            cover letter, or both. You see the match analysis either way.
          </p>
          <Button
            asChild
            size="sm"
            className="mt-3 gap-1.5 bg-accent text-accent-foreground hover:bg-accent/90"
          >
            <Link to="/applications/new">
              Start building
              <ArrowRight className="h-3 w-3" />
            </Link>
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <ShieldCheck className="h-4 w-4 text-accent" />
          How the guard rails work
        </div>
        <ul className="mt-3 grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
          {[
            "Every generated bullet must cite evidence you saved. Unsourced bullets are dropped, not published.",
            "Figures are checked against your evidence bank; a number that is not there is flagged.",
            "Skills come only from your profile, never from the job description.",
            "Requirement matches claiming absent evidence are downgraded automatically.",
            "The resume and cover letter are cross-checked for contradicting dates, titles and rankings.",
            "Page fitting is deterministic: wording is tightened before any evidence is removed.",
          ].map((item) => (
            <li key={item} className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green-600" />
              {item}
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 p-4">
        <div>
          <p className="text-sm font-medium">Just need a one-off cover letter?</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            The quick generator writes a letter from a job posting without an evidence
            bank. It is faster, but nothing it writes is checked against saved facts.
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="gap-1.5">
          <Link to="/quick">
            Quick cover letter
            <ArrowRight className="h-3 w-3" />
          </Link>
        </Button>
      </div>

      {active.length > 0 && (
        <div>
          <h2 className="mb-3 text-sm font-semibold">Recent applications</h2>
          <div className="grid gap-2">
            {active.slice(0, 5).map((app) => (
              <Link
                key={app.id}
                to={`/applications/new?id=${app.id}`}
                className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3 transition-colors hover:border-accent/50"
              >
                <div>
                  <p className="text-sm font-medium">{app.company}</p>
                  <p className="text-xs text-muted-foreground">{app.roleTitle}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-[10px]">
                    {app.status}
                  </Badge>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
