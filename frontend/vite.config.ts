import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    // 8080 is commonly held by Docker Desktop / WSL's network relay, which Vite
    // silently works around by picking the next free port. That is convenient for
    // a stateless app, but this one persists everything in browser storage keyed
    // by origin (including port), so a silent port change makes previously saved
    // profiles and applications look like they vanished. strictPort turns that
    // into a loud, immediate startup error instead of a confusing empty app.
    port: 5173,
    strictPort: true,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
