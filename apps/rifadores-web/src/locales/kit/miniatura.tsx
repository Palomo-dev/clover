/**
 * El premio en chico: la foto que subió el rifador o, si no tiene, el dibujo de su categoría sobre el color del estado
 * (56 en listas, 64 en celular).
 * menta: se arma o viene · pino: está andando · tinta: te toca a ti · trebol: logrado.
 *
 *   <MiniaturaPremio premio={rifa.premio} tono="pino" />
 *   <PortadaPremio premio={rifa.premio} />                    // grande, en una tarjeta
 */
import { esCategoria, type NombreCategoria } from '@clover/tokens/categorias';
import { FotoPremio, Icono, Ilustracion, type FotoPremioProps } from '@clover/ui-web';
import type { AnchoFotoPremio } from '@clover/datos-rifadores';
import { useFotoPremio, type PremioConFoto } from '@/datos/fotos';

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

export function MiniaturaPremio({ premio, ancho = 320, tono = 'menta', className }: { premio?: PremioConFoto | undefined; /** Los puntos de la foto: 800 si se ve grande. */ ancho?: AnchoFotoPremio; tono?: TonoMiniatura; className?: string }) {
  const dibujo = dibujoCategoria(premio?.categoria);
  const { url, cargando } = useFotoPremio(premio, ancho);
  return (
    <span className={`rw-mini rw-mini--${tono}${cargando ? ' is-cargando' : ''}${className ? ` ${className}` : ''}`} aria-hidden>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- la da el servidor con la sesión (blob:)
        <img src={url} alt="" />
      ) : cargando ? null : dibujo ? <Ilustracion categoria={dibujo} tamano={40} sobreOscuro={tono === 'pino' || tono === 'tinta'} sobreTrebol={tono === 'trebol'} /> : <Icono nombre="premio" tamano={24} />}
    </span>
  );
}

/** La portada en grande. Sin foto, el marcador con la categoría. */
export function PortadaPremio({ premio, ancho = 800, className, ...resto }: { premio: PremioConFoto; ancho?: AnchoFotoPremio } & Omit<FotoPremioProps, 'imagen' | 'categoria'>) {
  const { url, cargando } = useFotoPremio(premio, ancho);
  if (cargando) return <div className={`cl-foto${className ? ` ${className}` : ''}`} aria-hidden="true" />;
  return <FotoPremio {...resto} {...(url ? { imagen: url } : {})} categoria={dibujoCategoria(premio.categoria) ?? 'premio'} {...(className ? { className } : {})} />;
}
