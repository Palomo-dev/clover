import type { NextConfig } from "next";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Carpeta de la app, aunque `next dev` se lance desde otro directorio. */
const raiz = dirname(fileURLToPath(import.meta.url));

const config: NextConfig = {
  transpilePackages: ["@clover/tokens", "@clover/ui-web"],
  reactStrictMode: true,
  poweredByHeader: false,
  // Para la imagen de AWS (infra/aws/web/Dockerfile): una carpeta que corre sola, sin node_modules completo.
  ...(process.env.CLOVER_IMAGEN ? { output: "standalone" as const, outputFileTracingRoot: join(raiz, "../..") } : {}),
  // Carpeta de compilación aparte para correr una segunda copia sin pisar la que está abierta.
  ...(process.env.CLOVER_DIST ? { distDir: process.env.CLOVER_DIST } : {}),
  devIndicators: false,
  // Cotizaciones, actas y fotos de una entrega: hasta 10 MB cada una.
  experimental: { serverActions: { bodySizeLimit: "22mb" } },
  env: { CLOVER_PANEL_RAIZ: raiz },
};

export default config;
