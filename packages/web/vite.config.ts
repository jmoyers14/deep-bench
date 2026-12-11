import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Both packages read the one root .env. CLERK_PUBLISHABLE_ is exposed to the
// browser by prefix (it is public by design); CLERK_SECRET_KEY doesn't match.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  envDir: fileURLToPath(new URL("../..", import.meta.url)),
  envPrefix: ["VITE_", "CLERK_PUBLISHABLE_"],
});
