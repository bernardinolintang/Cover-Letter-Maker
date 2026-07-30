import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import CandidateProfilePage from "@/pages/CandidateProfilePage";
import { profileRepository } from "@/lib/repository";

// pdfjs-dist (pulled in transitively for resume file uploads) calls DOMMatrix at
// import time, which jsdom does not provide. None of these tests touch upload, so
// the module is replaced rather than pulling a browser API polyfill into the
// global test environment for something unrelated to what is being verified here.
vi.mock("@/lib/fileTextExtractor", () => ({
  extractTextFromFile: vi.fn(),
}));

/**
 * Regression cover for a real report: editing a field on this page and then
 * navigating away lost the edit, because persistence only happened on an explicit
 * button click with no indication anything was unsaved. These tests prove edits
 * autosave without the button, and that the status text reflects reality.
 */

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/profile"]}>
      <TooltipProvider>
        <CandidateProfilePage />
      </TooltipProvider>
    </MemoryRouter>
  );
}

describe("CandidateProfilePage autosave", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("persists an edit on its own, without the Save button being clicked", async () => {
    renderPage();

    await waitFor(() => expect(screen.getByLabelText(/full name/i)).toBeInTheDocument());
    expect(screen.getByText(/all changes saved/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/full name/i), {
      target: { value: "Bernardino Lintang" },
    });

    // Editing marks the change as pending before anything is written.
    expect(screen.getByText(/unsaved changes/i)).toBeInTheDocument();
    expect((await profileRepository.get())?.personal.fullName).not.toBe(
      "Bernardino Lintang"
    );

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });

    await waitFor(() =>
      expect(screen.getByText(/all changes saved/i)).toBeInTheDocument()
    );
    expect((await profileRepository.get())?.personal.fullName).toBe(
      "Bernardino Lintang"
    );
  });

  it("warns before the tab closes while a change is still pending", async () => {
    renderPage();

    await waitFor(() => expect(screen.getByLabelText(/full name/i)).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/full name/i), {
      target: { value: "Someone" },
    });

    const event = new Event("beforeunload", { cancelable: true }) as BeforeUnloadEvent;
    const prevented = !window.dispatchEvent(event);
    expect(prevented).toBe(true);

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });

    const settled = new Event("beforeunload", { cancelable: true }) as BeforeUnloadEvent;
    expect(window.dispatchEvent(settled)).toBe(true);
  });

  it("saves an imported legacy profile immediately, not just in memory", async () => {
    localStorage.setItem(
      "covercraft-profile",
      JSON.stringify({
        name: "Imported Person",
        location: "Singapore",
        phone: "123",
        email: "a@b.com",
        skills: ["Python"],
        experiences: [],
        projects: [],
        education: [],
      })
    );

    renderPage();
    const importButton = await screen.findByRole("button", {
      name: /import my old covercraft profile/i,
    });
    fireEvent.click(importButton);

    await waitFor(() =>
      expect(screen.getByDisplayValue("Imported Person")).toBeInTheDocument()
    );
    // No debounce wait required: bulk imports persist synchronously.
    expect((await profileRepository.get())?.personal.fullName).toBe(
      "Imported Person"
    );
  });
});
