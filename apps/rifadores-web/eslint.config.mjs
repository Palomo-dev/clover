import { base, react, pruebas } from "@clover/config/eslint";
import nextVitals from "eslint-config-next/core-web-vitals";

const config = [
  ...nextVitals,
  ...base,
  ...react,
  ...pruebas,
  { ignores: [".next/**", ".next-*/**", "capturas/**", "next-env.d.ts", "public/**"] },
];

export default config;
