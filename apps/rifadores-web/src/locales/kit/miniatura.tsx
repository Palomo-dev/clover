/**
 * El premio en chico, con el dibujo de su categoría sobre el color del estado (56 en listas, 64 en celular).
 * menta: se arma o viene · pino: está andando · tinta: te toca a ti · trebol: logrado.
 *
 *   <MiniaturaPremio categoria={rifa.premio.categoria} tono="pino" />
 *   <FotoPremio categoria={dibujoCategoria(rifa.premio.categoria) ?? 'premio'} />
 */
import { esCategoria, type NombreCategoria } from '@clover/tokens/categorias';
import { Icono, Ilustracion } from '@clover/ui-web';

export type TonoMiniatura = 'menta' | 'pino' | 'tinta' | 'trebol';

/** La API manda la categoría en texto («Motos», «Computadores y tecnología»): el dibujo se busca por palabra. */
const PALABRAS: [RegExp, NombreCategoria][] = [
  [/moto/, 'motos'],
  [/carro|vehiculo|camioneta/, 'carros'],
  [/electrodom|nevera|cocina/, 'electrodomesticos'],
  [/videojuego|consola/, 'videojuegos'],
  [/tecno|celular|comput|televis|audio|electron/, 'tecnologia'],
  [/viaje|turismo/, 'viajes'],
  [/deport|bici/, 'deportes'],
  [/music|instrument/, 'musica'],
  [/herramient/, 'herramientas'],
  [/hogar|mueble|casa|apartamento|vivienda/, 'hogar'],
];

export function dibujoCategoria(categoria?: string): NombreCategoria | undefined {
  if (!categoria) return undefined;
  const c = categoria
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return esCategoria(c) ? c : PALABRAS.find(([p]) => p.test(c))?.[1];
}

export function MiniaturaPremio({ categoria, tono = 'menta', className }: { categoria?: string | undefined; tono?: TonoMiniatura; className?: string }) {
  const dibujo = dibujoCategoria(categoria);
  return (
    <span className={`rw-mini rw-mini--${tono}${className ? ` ${className}` : ''}`} aria-hidden>
      {dibujo ? <Ilustracion categoria={dibujo} tamano={40} sobreOscuro={tono === 'pino' || tono === 'tinta'} sobreTrebol={tono === 'trebol'} /> : <Icono nombre="premio" tamano={24} />}
    </span>
  );
}
