// Configuración plana de ESLint compartida por todo Clover.
// Uso en un paquete o app (eslint.config.mjs):
//   import { base, react } from "@clover/config/eslint";
//   export default [...base, ...react];
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

/** Reglas para todo archivo TypeScript/JavaScript. */
export const base = tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.next/**",
      "**/.expo/**",
      "**/web-build/**",
      "**/coverage/**",
      "**/next-env.d.ts",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "module",
      globals: { ...globals.es2021, ...globals.node },
    },
    rules: {
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-console": ["warn", { allow: ["warn", "error"] }],
      eqeqeq: ["error", "always"],
    },
  },
);

/** Reglas de React (web y React Native). */
export const react = [
  {
    files: ["**/*.tsx", "**/*.jsx"],
    plugins: { "react-hooks": reactHooks },
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      ...reactHooks.configs.recommended.rules,
    },
  },
];

/** Archivos de prueba: se permiten algunas libertades. */
export const pruebas = [
  {
    files: ["**/*.test.ts", "**/*.test.tsx", "**/__tests__/**"],
    languageOptions: { globals: { ...globals.vitest, ...globals.jest } },
    rules: {
      "@typescript-eslint/no-non-null-assertion": "off",
    },
  },
];

export default [...base, ...react, ...pruebas];
