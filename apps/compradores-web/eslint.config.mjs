import { base, react, pruebas } from "@clover/config/eslint";
import next from "eslint-config-next";

const configuracion = [
  ...next,
  ...base,
  ...react,
  ...pruebas,
  { ignores: [".next/**", "next-env.d.ts", ".capturas/**"] },
  // Herramientas de línea de comandos (capturas, consola): imprimen su resultado.
  { files: ["herramientas/**"], rules: { "no-console": "off" } },
];

export default configuracion;
