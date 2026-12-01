/**
 * Ícono de Clover: el de @clover/ui-web (SVG en línea, color currentColor).
 * Decorativo por defecto: el texto va al lado. `tam` 20 en listas densas del panel.
 */
import { Icono as IconoBase } from "@clover/ui-web";
import type { NombreIcono } from "@clover/tokens/iconos";

export type { NombreIcono };

export function Icono({ nombre, tam = 20, className }: { nombre: NombreIcono; tam?: 16 | 20 | 24 | 32 | 48; className?: string }) {
  return <IconoBase nombre={nombre} tamano={tam} className={className} />;
}
