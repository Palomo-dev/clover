/** Miniatura del premio para filas del panel: la silueta de su categoría en un cuadro con la Esquina Ganadora. */
import { Ilustracion } from "@clover/ui-web";
import type { NombreCategoria } from "@clover/tokens/categorias";
import { Icono } from "./Icono";

/**
 * Los datos del panel no traen la categoría en las filas: se reconoce por el nombre del premio.
 * Lo que no tiene una silueta parecida (una bicicleta, un scooter) queda con el regalo.
 */
const PISTAS: [RegExp, NombreCategoria][] = [
  [/\bmoto|yamaha (mt|nmax|fz)|honda (cb|xr)|\bakt\b|bajaj|suzuki gixxer|pulsar/i, "motos"],
  [/picanto|kia |mazda|renault|chevrolet|toyota|hyundai|nissan|carro|camioneta|swift/i, "carros"],
  [/nintendo|playstation|\bps5|xbox|consola/i, "videojuegos"],
  [/guitarra|teclado|bater[ií]a musical/i, "musica"],
  [/herramienta|taladro|hidrolavadora|generador|compresor|soldador/i, "herramientas"],
  [/viaje|tiquete|crucero|hotel/i, "viajes"],
  [/nevera|lavadora|secadora|horno|estufa|freidora|aspiradora|aire acondicionado|cafetera|licuadora|lavavajillas/i, "electrodomesticos"],
  [/sof[aá]|comedor|cama|colch[oó]n|mueble/i, "hogar"],
  [/iphone|galaxy|celular|televisor|smart tv|monitor|proyector|parlante|bafle|soundbar|sonido|gafas|port[aá]til|macbook|ipad|tableta|c[aá]mara|dron|computador|reloj/i, "tecnologia"],
];

export function categoriaDe(nombre: string): NombreCategoria | null {
  return PISTAS.find(([r]) => r.test(nombre))?.[1] ?? null;
}

export function MiniPremio({ nombre, lado = 56 }: { nombre: string; lado?: number }) {
  const categoria = categoriaDe(nombre);
  return (
    <span className="pn-mini" style={{ width: lado, height: lado }} aria-hidden="true">
      {categoria ? <Ilustracion categoria={categoria} /> : <Icono nombre="premio" tam={24} />}
    </span>
  );
}
