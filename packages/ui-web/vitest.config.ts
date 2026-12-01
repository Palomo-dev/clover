import { defineConfig } from "vitest/config";

// Seis sesiones comparten este equipo: con forks y muchos workers, vitest no alcanza a
// arrancarlos («Timeout waiting for worker to respond»). Hilos y pocos workers lo evitan.
export default defineConfig({
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.tsx", "src/**/*.test.ts"],
    setupFiles: ["./vitest.setup.ts"],
    pool: "threads",
    maxWorkers: 2,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
