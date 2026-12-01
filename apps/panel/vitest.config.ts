import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Las pruebas de componentes (.test.tsx) declaran `// @vitest-environment jsdom` en la primera línea.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    environment: "node",
  },
});
