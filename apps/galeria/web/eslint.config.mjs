import { base, react, pruebas } from "@clover/config/eslint";
import next from "eslint-config-next";

const configuracion = [...next, ...base, ...react, ...pruebas, { ignores: [".next/**", "next-env.d.ts"] }];

export default configuracion;
