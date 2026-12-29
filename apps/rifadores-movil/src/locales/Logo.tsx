import { Logo as LogoBase } from "@clover/ui-movil";
import { logos, type NombreLogo } from "@clover/tokens/logos";

/** Logo original de Clover por su ancho (el componente compartido lo mide por el alto). */
export function Logo({ variante = "horizontal", negativo, ancho = 112 }: { variante?: "horizontal" | "simbolo"; negativo?: boolean; ancho?: number }) {
  const nombre = `${variante}_${negativo ? "negativo" : "positivo"}_sinfondo` as NombreLogo;
  return <LogoBase variante={nombre} alto={Math.round(ancho / logos[nombre].proporcion)} />;
}
