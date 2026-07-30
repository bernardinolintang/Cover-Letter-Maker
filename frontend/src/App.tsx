import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { Analytics } from "@vercel/analytics/react";
import { AppShell } from "@/components/AppShell";
import Index from "./pages/Index";
import Dashboard from "./pages/Dashboard";
import CandidateProfilePage from "./pages/CandidateProfilePage";
import NewApplication from "./pages/NewApplication";
import SavedApplications from "./pages/SavedApplications";
import SettingsPage from "./pages/SettingsPage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/profile" element={<CandidateProfilePage />} />
              <Route path="/applications" element={<SavedApplications />} />
              <Route path="/applications/new" element={<NewApplication />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route
                path="/resume"
                element={<Navigate to="/applications/new" replace />}
              />
            </Route>
            {/*
              The original one-off generator still works, but it lives at /quick and
              is reached from the dashboard rather than the main nav — having it
              alongside the evidence-backed builder made the two look like rival
              answers to the same question.
            */}
            <Route path="/quick" element={<Index />} />
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
        <Analytics />
      </TooltipProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
