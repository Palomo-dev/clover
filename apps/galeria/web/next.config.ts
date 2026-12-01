import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@clover/tokens", "@clover/ui-web"],
  reactStrictMode: true,
  // Sin el indicador de desarrollo: tapa la esquina de las capturas que se comparan con el diseño.
  devIndicators: false,
  // No generar AGENTS.md en la carpeta de la galería.
  agentRules: false,
};

export default config;
