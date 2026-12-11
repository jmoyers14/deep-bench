import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// Both packages read the one root .env. The browser needs the Clerk publishable
// key under a VITE_ name, so it's derived here rather than duplicated in .env.
const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, repoRoot, "");
  return {
    plugins: [react(), tailwindcss()],
    envDir: repoRoot,
    define: {
      "import.meta.env.VITE_CLERK_PUBLISHABLE_KEY": JSON.stringify(
        env.VITE_CLERK_PUBLISHABLE_KEY ?? env.CLERK_PUBLISHABLE_KEY ?? "",
      ),
    },
    server: {
      port: 5173,
      fs: {
        allow: [repoRoot],
      },
    },
  };
});
