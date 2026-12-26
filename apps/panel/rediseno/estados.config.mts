/** Genera el HTML de los `loading.tsx` y `error.tsx` reales para poder capturarlos (duran lo que tarda el servidor). */
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
  test: {
    root: fileURLToPath(new URL("..", import.meta.url)),
    include: ["rediseno/estados.gen.tsx"],
    environment: "node",
    testTimeout: 60_000,
  },
});
