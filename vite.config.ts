import { defineConfig } from "vite";

// The port lives under redwhiteblue.net/booth/ on plain shared
// hosting: every asset URL the build emits must carry the prefix.
export default defineConfig({
  base: "/booth/",
});
