/**
 * Configuración aparte para la prueba en vivo contra la API (no corre con `npm test`).
 *
 *   node ../../node_modules/vitest/vitest.mjs run -c herramientas/vivo.config.mts
 *
 * Variables: CLOVER_API_URL (por omisión http://127.0.0.1:8000) y CLOVER_VIVO_USUARIO
 * (por omisión jtorres).
 */
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
  test: {
    root: fileURLToPath(new URL("..", import.meta.url)),
    include: ["herramientas/**/*.vivo.ts"],
    environment: "node",
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
