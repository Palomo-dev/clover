import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";

/** API de Clover detrás de un proxy del mismo origen: el navegador no depende de CORS. */
const API_INTERNA = process.env.CLOVER_API_INTERNA ?? "http://127.0.0.1:8000";

const config: NextConfig = {
  transpilePackages: ["@clover/tokens", "@clover/ui-web", "@clover/datos-rifadores"],
  reactStrictMode: true,
  poweredByHeader: false,
  // Para la imagen de AWS (infra/aws/web/Dockerfile): una carpeta que corre sola, sin node_modules completo.
  ...(process.env.CLOVER_IMAGEN ? { output: "standalone" as const, outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)) } : {}),
  // Carpeta de compilación aparte para correr una segunda instancia (p. ej. en modo API) junto al servidor de desarrollo.
  ...(process.env.CLOVER_DIST ? { distDir: process.env.CLOVER_DIST } : {}),
  devIndicators: false,
  async rewrites() {
    return [{ source: "/api-clover/:ruta*", destination: `${API_INTERNA}/:ruta*` }];
  },
};

export default config;
