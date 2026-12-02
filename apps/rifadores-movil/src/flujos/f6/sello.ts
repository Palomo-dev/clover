/** TR3 · Textos del sello de los boletos (pantalla `app/rifa/[id]/sello.tsx` y la tarjeta de entrada en R14). */
import { formatearCantidad, type SelloBoletos } from "@clover/datos-rifadores";

/** «2 boletos con sello demorado» / «1 boleto con sello demorado». */
export function textoDemorados(n: number): string {
  return `${formatearCantidad(n)} ${n === 1 ? "boleto" : "boletos"} con sello demorado`;
}

/** «634 de 640 sellados». */
export function textoSellados(s: Pick<SelloBoletos, "sellados" | "vendidos">): string {
  return `${formatearCantidad(s.sellados)} de ${formatearCantidad(s.vendidos)} sellados`;
}
