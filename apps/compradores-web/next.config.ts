import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@clover/tokens", "@clover/ui-web", "@clover/datos-compradores"],
  reactStrictMode: true,
  // Carpeta de compilación aparte para correr una segunda instancia (p. ej. en modo API) junto al servidor de desarrollo.
  ...(process.env.CLOVER_DIST ? { distDir: process.env.CLOVER_DIST } : {}),
  // El indicador de desarrollo tapa la pestaña «Descubrir» en celular y ensucia capturas y pruebas.
  devIndicators: false,
};

export default config;
