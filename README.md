# CoverCraft: AI Application Pack Builder

I built CoverCraft because tailoring a resume and cover letter for every application takes too long, and AI tools often invent facts.

CoverCraft is now an application pack builder. You save your real experience once, then it turns a job description into a match analysis, a tailored one page resume and a matching cover letter. Every claim is checked against the evidence you saved, so it should not invent facts about you.

**Live demo:** [cover-letter-maker-one.vercel.app](https://cover-letter-maker-one.vercel.app)

## Tech Stack

| Layer    | Stack                                               |
|----------|-----------------------------------------------------|
| Frontend | React 18, TypeScript, Vite, shadcn/ui, Tailwind CSS  |
| Backend  | Express.js, TypeScript, Zod, Groq SDK (Llama 3.3 70B)|
| Storage  | Browser localStorage behind a repository interface   |
| Deploy   | Vercel (frontend static + backend serverless)        |

## Project Structure

```
├── frontend/          React SPA (Vite)
├── backend/           Express API
│   └── src/
│       ├── latex/     Deterministic LaTeX renderer + escaping
│       ├── prompts/   System prompts (resume, job analysis, parsing, letter)
│       ├── services/  AI pipeline, claim validation, ranking, fitting
│       └── types/     Zod schemas and inferred types
├── api/               Vercel serverless entry point
├── vercel.json        Vercel deployment config
└── package.json       Root scripts (dev, build, test)
```

## Architecture

The core idea is the **evidence bank**: every factual claim on a generated document must trace back to an `EvidenceItem` the user saved. The AI selects and rewords evidence; it never introduces facts.

```
Candidate Profile + Job Description
                ↓
      AI returns strict JSON  ────── schema-validated, one repair retry
                ↓
      Claim validation        ────── unsourced bullets are dropped
                ↓
   Deterministic renderers    ────── layout, page fitting, escaping
                ↓
      LaTeX + HTML preview + PDF
```

**AI is never given control of layout or truth.** The model chooses content and wording inside a fixed structure; everything that determines whether the document is honest or compiles runs in code:

| Concern | Where it is decided |
|---|---|
| Which experiences and projects rank highest | `services/evidenceRanker.ts` (deterministic scoring) |
| Whether a bullet may appear at all | `services/claimValidator.ts` (evidence IDs, figures, technologies) |
| How the resume is shortened to fit a page | `services/fitting.ts` (fixed reduction order) |
| Document layout and character escaping | `latex/resumeTemplate.ts`, `latex/escape.ts` |
| Whether the two documents agree | `services/consistency.ts` |

### AI pipeline

Each step is a separate schema-validated operation, not one large unvalidated call:

| Operation | Schema | Notes |
|---|---|---|
| `parseCandidateProfile` | `ProfileParseAiSchema` | Output is always unverified until the user confirms it |
| `analyseJobDescription` | `JobAnalysisAiSchema` | Requirement matches must cite evidence IDs |
| `rankCandidateEvidence` | — | Deterministic, no model call |
| `generateResumeContent` | `ResumeContentAiSchema` | Bullets without evidence IDs are rejected |
| `validateGeneratedClaims` | — | Deterministic, no model call |
| `generateCoverLetter` | `CoverLetterAiSchema` | Paragraphs carry evidence IDs |
| `checkConsistency` | — | Deterministic, no model call |

Malformed or schema-invalid output is never silently accepted: `services/structuredLlm.ts` retries once with the specific validation errors appended, then fails loudly with a 502.

### Validation and safety checks

Run before export and surfaced in the UI. A user may override a warning, but the override is recorded on the saved application rather than erasing the warning.

- Bullets citing no (or unknown) evidence — **dropped**, not warned
- Figures that do not appear anywhere in the evidence bank
- Technologies pulled from the job description without supporting evidence
- Skills listed that the profile cannot support
- High-risk claims (A/B testing, PRD ownership, forecasting, leadership, production deployment) without evidence
- First-person language and generic filler in resume text
- Bullet length (35-word target, 45-word hard limit) and duplicate bullets
- Missing contact details, malformed email, unusable links
- Requirements reported as `strong` with no evidence — **downgraded to `missing`**
- Resume/cover-letter contradictions: graduation dates, job titles, award rankings, metrics, availability
- Page overflow after deterministic fitting

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Set up environment
#    Backend: set GROQ_API_KEY in backend/.env
#    Frontend: set VITE_API_URL=http://localhost:3001 in frontend/.env

# 3. Start both servers
npm run dev
```

- Frontend: http://localhost:8080
- Backend:  http://localhost:3001

```bash
npm run test:backend                          # 123 tests
npm --prefix frontend run test                # 35 tests
npx --prefix frontend tsc --noEmit -p frontend/tsconfig.app.json
npm run build
```

## Environment Variables

| Variable | Where | Required | Default |
|---|---|---|---|
| `GROQ_API_KEY` | Backend | Yes | — |
| `GROQ_MODEL` | Backend | No | `llama-3.3-70b-versatile` |
| `VITE_API_URL` | Frontend | Local dev only | `""` (same origin) |

No database migrations are needed — see *Storage* below.

## Deploy to Vercel

1. Push this repo to GitHub
2. Import the repo in [Vercel](https://vercel.com/new)
3. **Do NOT change** the Root Directory (keep it as the repo root)
4. Add environment variables in Vercel project settings (`GROQ_API_KEY`, optionally `GROQ_MODEL`)
5. Deploy

Vercel builds the frontend from `frontend/` as static files, deploys `api/index.ts` as a serverless function, routes `/api/*` to it and everything else to the SPA.

### Production checks

Open `https://<your-domain>/api/health` and confirm `status: "ok"`, `commit` matches the latest Git commit, and `groq_configured: true`.

## Routes

| Path | Purpose |
|---|---|
| `/` | Redirects to `/dashboard` |
| `/dashboard` | Overview of profile readiness and applications |
| `/profile` | Candidate profile and evidence bank |
| `/applications/new` | Resume + cover letter builder (stepper) |
| `/applications` | Saved applications with status tracking |
| `/settings` | Storage controls and system prompts |
| `/quick` | Original one-off cover letter generator, unchanged |

The builder and the quick generator answer different questions, so only the builder
is in the main navigation. The quick generator is reachable from the dashboard and
is the right tool when you want a letter without maintaining an evidence bank —
with the tradeoff that nothing it writes is checked against saved facts.

## API Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| POST | /api/application/analyse-job | Job analysis + requirement match + ranking |
| POST | /api/application/generate-resume | Tailored resume content, validated and rendered to LaTeX |
| POST | /api/application/regenerate-bullet | Rewrite one bullet in a given style |
| POST | /api/application/generate-cover-letter | Evidence-grounded cover letter |
| POST | /api/application/check-consistency | Resume vs cover letter contradictions (no AI) |
| POST | /api/application/render-latex | Re-render LaTeX after manual edits (no AI) |
| POST | /api/application/parse-profile | Resume text → structured, unverified profile draft |
| GET  | /api/application/prompts | Default system prompts |
| POST | /api/cover-letter | Generate cover letter (original generator) |
| POST | /api/job/fetch, /parse, /research | Job URL import, keyword parsing, company context |
| POST | /api/profile/extract | Legacy profile extraction |
| POST | /api/documents/upload, GET /api/documents | Document library (legacy endpoints) |
| GET  | /api/default-prompt | Original cover letter system prompt |
| GET  | /api/health | Health check |

## Storage

Profiles and applications live in browser localStorage behind `frontend/src/lib/repository/`. Every read and write goes through `ProfileRepository` / `ApplicationRepository`, so moving to a hosted database means writing one new implementation and changing the binding in `repository/index.ts` — no page component changes and no migrations today.

Keys: `covercraft-candidate-profile`, `covercraft-applications`, plus the original generator's `covercraft-profile`, `covercraft-history`, `covercraft-collections`, `covercraft-documents`, `covercraft-instructions`.

Returning users can pull their old profile into the evidence bank from **Candidate Profile → Import → Import my old CoverCraft profile**. Each old description and outcome becomes one unverified evidence statement to review, split up and confirm. The original data is not modified.

## Features

- **Evidence bank** — one confirmed statement per fact; the only material a document may draw on
- **Resume import** — client-side PDF/DOCX/TXT extraction, then AI structuring into an unverified draft you review
- **Requirement match analysis** — strong / partial / missing per requirement, with the evidence behind each
- **Deterministic ranking** — reproducible relevance scores you can reorder, include, exclude or lock
- **Tailored resume** — ATS-friendly, A4, 10 pt, single column, one page by default
- **One-page fitting** — tightens wording and trims low-priority bullets before ever removing evidence
- **Bullet controls** — shorter, more technical, more product, more analytical, regenerate, restore verified wording
- **Cover letter** — generated from the same evidence, cross-checked against the resume
- **Exports** — resume PDF, `.tex` source, cover letter PDF/TXT, clipboard, print
- **Saved applications** — status pipeline, notes, duplicate, archive, re-download
- **Privacy-conscious analytics** — event names and counts only, never document or profile content
- **Dark mode** and a **Quick Cover Letter** page preserving the original workflow

## PDF Output

Vercel Functions have no TeX toolchain, so PDFs are rendered from the HTML preview (`html2pdf.js`) rather than compiled from LaTeX, and the UI says so at the point of download. The `.tex` download is the LaTeX deliverable — compile it with pdfLaTeX or Overleaf for typeset output. The HTML preview mirrors the LaTeX template's section order, spacing and typography so the two stay recognisably the same document.

## AI quota

Generation runs on Groq. The free tier allows 100,000 tokens per day, and a full pack
(analysis + resume + cover letter) costs roughly 15,000 to 25,000, so about four to six
applications per day before the limit bites.

When the quota runs out the API returns a `429` with `code: "rate_limited"` and a plain
message naming the reset time. Provider payloads are never shown raw — `services/apiErrors.ts`
maps them server-side and `lib/errorMessages.ts` repeats the mapping in the browser, so an
unmapped or out-of-date server still cannot put nested JSON in front of a user.

To raise the ceiling, upgrade the key in the Groq console or point `GROQ_MODEL` at a
cheaper model.

## Known Limitations

- PDF export is an HTML rendering, not a LaTeX compilation (see above)
- Storage is per-browser; there are no accounts and nothing syncs across devices
- Claim validation compares figures and named technologies against saved text, so a rephrased but unsupported claim can still surface as a warning rather than a rejection
- Job URL import reads static HTML only; JavaScript-rendered postings must be pasted
- Page fitting uses a line-count estimate, so the fit indicator is close but not exact
- The match score is a weighted coverage percentage, not a prediction of outcome

## Next Improvements

- WebAssembly TeX compilation (SwiftLaTeX) or a containerised compile service for true LaTeX PDFs
- Supabase-backed repository implementation with accounts and cross-device sync
- Version comparison between two generations of the same application
- Additional resume templates beyond `technical-compact`
- DOCX resume export alongside PDF and LaTeX
