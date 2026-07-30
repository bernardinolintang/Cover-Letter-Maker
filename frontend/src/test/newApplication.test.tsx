import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import NewApplication from "@/pages/NewApplication";
import { profileRepository } from "@/lib/repository";
import { emptyProfile, newEvidence, newExperience } from "@/lib/profileModel";
import type { CandidateProfile } from "@/types/application";

/**
 * Regression cover for the hook-order crash.
 *
 * `useCandidateProfile` resolves asynchronously, so the page always renders once in
 * a loading state and again with a profile. A hook declared after the loading early
 * return runs on the second pass only, which React treats as a fatal error and which
 * blanked the entire app rather than just this route.
 */

function readyProfile(): CandidateProfile {
  const base = emptyProfile();
  return {
    ...base,
    personal: { fullName: "A B", email: "a@b.com", location: "Singapore" },
    education: [
      { id: "edu-1", institution: "NUS", degree: "BSc", coursework: [], verified: true },
    ],
    experiences: [
      {
        ...newExperience(),
        company: "Superbank",
        role: "Data Science Intern",
        evidence: [newEvidence("Engineered 200 fraud features.", "metric")],
      },
    ],
    skills: [{ id: "s1", name: "Programming", skills: ["Python"] }],
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/applications/new"]}>
      <TooltipProvider>
        <NewApplication />
      </TooltipProvider>
    </MemoryRouter>
  );
}

describe("NewApplication", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("renders through the loading-to-loaded transition without crashing", async () => {
    await profileRepository.save(readyProfile());

    // A hook-order violation surfaces as a console error before the throw.
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    renderPage();

    expect(screen.getByText(/loading profile/i)).toBeInTheDocument();

    await waitFor(() =>
      expect(screen.getByText(/profile check/i)).toBeInTheDocument()
    );

    const hookErrors = consoleError.mock.calls
      .flat()
      .filter((arg) => typeof arg === "string" && /hook/i.test(arg));
    expect(hookErrors).toEqual([]);
  });

  it("tells an incomplete profile what is still missing", async () => {
    await profileRepository.save(emptyProfile());
    renderPage();

    await waitFor(() =>
      expect(screen.getByText(/go to candidate profile/i)).toBeInTheDocument()
    );
    expect(screen.getByText(/still needed/i)).toBeInTheDocument();
  });

  it("previews a step's real layout on sample data before anything has run", async () => {
    await profileRepository.save(readyProfile());
    renderPage();

    await waitFor(() =>
      expect(screen.getByText(/profile check/i)).toBeInTheDocument()
    );

    const stepper = within(
      screen.getByRole("list", { name: /application steps/i })
    );

    // Match has no analysis behind it, but must still be reachable.
    fireEvent.click(stepper.getByRole("button", { name: /match/i }));
    expect(screen.getByText(/no job has been analysed yet/i)).toBeInTheDocument();

    // The real table renders, on data that is unmistakably not the user's.
    const preview = within(screen.getByTestId("sample-preview"));
    expect(screen.getByText(/sample data, not yours/i)).toBeInTheDocument();
    expect(preview.getByText(/requirement coverage/i)).toBeInTheDocument();
    expect(preview.getByText(/Kubernetes for model deployment/i)).toBeInTheDocument();
    // Sample evidence, not the profile saved above.
    expect(
      preview.getAllByText(/40M transaction records/i).length
    ).toBeGreaterThan(0);

    // The preview is inert so nothing in it can be edited or fire a request.
    expect(screen.getByTestId("sample-preview").className).toMatch(/pointer-events-none/);

    // The call to action sits outside the inert wrapper and still works.
    fireEvent.click(
      screen.getByRole("button", { name: /go to job and analyse/i })
    );
    expect(
      screen.getByText(/pasted text is the authoritative input/i)
    ).toBeInTheDocument();
  });

  it("previews the export step without offering downloads of nothing", async () => {
    await profileRepository.save(readyProfile());
    renderPage();

    await waitFor(() =>
      expect(screen.getByText(/profile check/i)).toBeInTheDocument()
    );

    const stepper = within(
      screen.getByRole("list", { name: /application steps/i })
    );
    fireEvent.click(stepper.getByRole("button", { name: /export/i }));

    expect(screen.getByText(/nothing has been generated yet/i)).toBeInTheDocument();
    // The sample export buttons exist for layout, but are inside the inert wrapper.
    const preview = screen.getByTestId("sample-preview");
    expect(preview.className).toMatch(/pointer-events-none/);
    expect(
      within(preview).getByRole("button", { name: /resume pdf/i })
    ).toBeInTheDocument();
  });

  it("only ticks a step whose work has actually been done", async () => {
    await profileRepository.save(readyProfile());
    renderPage();

    await waitFor(() =>
      expect(screen.getByText(/profile check/i)).toBeInTheDocument()
    );

    const stepper = within(
      screen.getByRole("list", { name: /application steps/i })
    );

    const ticked = () =>
      stepper
        .getAllByRole("button")
        .filter((b) => b.querySelector(".bg-green-600"))
        .map((b) => b.textContent?.replace(/^\d+/, "").trim());

    // The current step shows its number, so move off Profile to see its tick.
    fireEvent.click(stepper.getByRole("button", { name: /match/i }));

    // Profile is genuinely complete; Job and Match have not run despite being
    // earlier in the list and having been navigated past.
    expect(ticked()).toEqual(["Profile"]);

    fireEvent.click(stepper.getByRole("button", { name: /export/i }));
    expect(ticked()).toEqual(["Profile"]);
  });

  it("shows every step of the pack when both documents are selected", async () => {
    await profileRepository.save(readyProfile());
    renderPage();

    await waitFor(() =>
      expect(screen.getByText(/profile check/i)).toBeInTheDocument()
    );

    const stepper = within(
      screen.getByRole("list", { name: /application steps/i })
    );
    for (const label of [
      "Profile",
      "Job",
      "Match",
      "Select Evidence",
      "Resume",
      "Cover Letter",
      "Export",
    ]) {
      expect(
        stepper.getByRole("button", { name: new RegExp(label, "i") })
      ).toBeInTheDocument();
    }
  });
});
