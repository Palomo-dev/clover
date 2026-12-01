/**
 * Prueba de anchos con Chrome real (no corre con `npm test`: necesita `next dev` en el
 * 3103 con datos de ejemplo).
 *
 *   node ../../node_modules/vitest/vitest.mjs run -c herramientas/anchos.config.mts
 */
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  test: {
    root: fileURLToPath(new URL("..", import.meta.url)),
    include: ["herramientas/**/*.e2e.mts"],
    environment: "node",
    fileParallelism: false,
    testTimeout: 180_000,
    hookTimeout: 180_000,
  },
});
