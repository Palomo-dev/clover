// Copia los estilos de componentes de diseno/clover/clover.css (secciones 2 a 22) a
// src/estilos/componentes.css. Los tokens y las fuentes vienen de @clover/tokens.
// Uso: npm run estilos -w @clover/ui-web
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const ORIGEN = join(AQUI, "..", "..", "..", "diseno", "clover", "clover.css");
const DESTINO = join(AQUI, "..", "src", "estilos", "componentes.css");
const css = readFileSync(ORIGEN, "utf8");
const inicio = css.indexOf("/* 2. Base y mesas");
if (inicio < 0) throw new Error("No encontré la sección 2 de clover.css");
writeFileSync(
  DESTINO,
  "/* COPIADO por herramientas/copiar-estilos.mjs desde diseno/clover/clover.css (secciones 2 a 22).\n" +
    "   No editar a mano: los cambios de diseño se hacen en clover.css y se vuelven a copiar.\n" +
    "   Los ajustes propios del código van en src/estilos/codigo.css. */\n\n" +
    css.slice(inicio),
);
console.warn("Estilos de componentes copiados.");
