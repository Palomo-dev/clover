/** La pantalla entera sin datos: el servidor no los dio. Dice por qué, con sus palabras, y no inventa nada. */
import { DetalleVacio } from "@/locales/estados";
import { Pagina } from "@/locales/marco";

export function NoDisponible({ titulo, mensaje }: { titulo: string; mensaje: string }) {
  return (
    <Pagina titulo={titulo}>
      <DetalleVacio titulo="No está disponible ahora" texto={mensaje} />
    </Pagina>
  );
}
