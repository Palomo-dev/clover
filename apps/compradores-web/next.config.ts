import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@clover/tokens", "@clover/ui-web", "@clover/datos-compradores"],
  reactStrictMode: true,
  // El indicador de desarrollo tapa la pestaña «Descubrir» en celular y ensucia capturas y pruebas.
  devIndicators: false,
};

export default config;
