import { Logo as LogoBase } from "@clover/ui-movil";
import { logos, type NombreLogo } from "@clover/tokens/logos";

/** Logo original de Clover por su ancho (el componente compartido lo mide por el alto). */
export function Logo({ nombre = "horizontal_positivo_sinfondo", ancho = 112 }: { nombre?: NombreLogo; ancho?: number }) {
  return <LogoBase variante={nombre} alto={Math.round(ancho / logos[nombre].proporcion)} />;
}
