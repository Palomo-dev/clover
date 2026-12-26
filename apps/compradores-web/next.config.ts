import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";

const config: NextConfig = {
  transpilePackages: ["@clover/tokens", "@clover/ui-web", "@clover/datos-compradores"],
  reactStrictMode: true,
  poweredByHeader: false,
  // Para la imagen de AWS (infra/aws/web/Dockerfile): una carpeta que corre sola, sin node_modules completo.
  ...(process.env.CLOVER_IMAGEN ? { output: "standalone" as const, outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)) } : {}),
  // Carpeta de compilación aparte para correr una segunda instancia (p. ej. en modo API) junto al servidor de desarrollo.
  ...(process.env.CLOVER_DIST ? { distDir: process.env.CLOVER_DIST } : {}),
  // El indicador de desarrollo tapa la pestaña «Descubrir» en celular y ensucia capturas y pruebas.
  devIndicators: false,
};

export default config;
