import { base, react, pruebas } from "@clover/config/eslint";
import next from "@next/eslint-plugin-next";

export default [
  ...base,
  ...react,
  ...pruebas,
  {
    plugins: { "@next/next": next },
    rules: { ...next.configs.recommended.rules, ...next.configs["core-web-vitals"].rules },
  },
  { ignores: [".next/**", "next-env.d.ts"] },
];
