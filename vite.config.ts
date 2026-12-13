import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: "::",
    proxy: {
      "/api": "http://127.0.0.1:8888",
    },
  },
  test: {
    environment: "node",
    globals: true,
  },
});
