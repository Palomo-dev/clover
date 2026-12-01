import type { NextConfig } from "next";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

/** Carpeta de la app, aunque `next dev` se lance desde otro directorio. */
const raiz = dirname(fileURLToPath(import.meta.url));

const config: NextConfig = {
  transpilePackages: ["@clover/tokens", "@clover/ui-web"],
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  env: { CLOVER_PANEL_RAIZ: raiz },
};

export default config;
