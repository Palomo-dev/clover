'use client';

/**
 * La tarjeta de una rifa, igual en todas las pantallas: catálogo, guardadas, perfil del rifador y Asistente.
 * Desde 768 px es la compacta del catálogo web; en celular, la vertical de la app. Destacada (una por pantalla)
 * va a lo ancho con el bloque Trébol.
 *
 *   <ul className="cw-rejilla">
 *     {rifas.map((r) => <li key={r.id}><TarjetaDeRifa rifa={r} guardada={…} alGuardar={() => guardar(r)} /></li>)}
 *   </ul>
 */
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { faltan, fecha, nivelDe, nombreLoteria, pesos, type Categoria, type Rifa } from '@clover/datos-compradores';
import type { NombreCategoria } from '@clover/tokens/categorias';
import { BotonIcono, FotoPremio, Ilustracion, SelloGarantias, TarjetaRifa } from '@clover/ui-web';
import { disponibles, useMedia } from '../f1/comun';
import { DibujoPremio, MosaicoCombo, dibujoDe } from '../compra2026/dibujos';
import { alcance, textoMinimo } from '../compra2026/lugar-texto';

type Tono = 'menta' | 'trebol' | 'pino';
/** El dibujo de cada categoría, con su fondo, para las rifas que todavía no tienen foto. */
const DIBUJOS: Record<Categoria, [NombreCategoria, Tono]> = {
  Motos: ['motos', 'pino'],
  Carros: ['carros', 'trebol'],
  Tecnología: ['tecnologia', 'pino'],
  Hogar: ['hogar', 'trebol'],
  Electrodomésticos: ['electrodomesticos', 'menta'],
  Viajes: ['viajes', 'trebol'],
  'Deportes y bicicletas': ['deportes', 'menta'],
  Videojuegos: ['videojuegos', 'pino'],
  'Instrumentos musicales': ['musica', 'menta'],
  Herramientas: ['herramientas', 'trebol'],
};

const AREA_CELULAR = { ancho: 350, alto: 200 };

/** En el celular, sin foto va el mismo dibujo de la app: el del premio o el marcador con su categoría. */
function DibujoCelular({ rifa }: { rifa: Pick<Rifa, 'categoria'> & Partial<Pick<Rifa, 'nombre'>> }) {
  const propio = dibujoDe(rifa.nombre ?? '', rifa.categoria);
  const categoria = (DIBUJOS as Partial<typeof DIBUJOS>)[rifa.categoria]?.[0];
  return propio ? <DibujoPremio clave={propio} /> : <FotoPremio areaPatron={AREA_CELULAR} {...(categoria ? { categoria } : {})} />;
}

/** Foto del premio o, si el rifador no la ha subido, el dibujo de la categoría. */
export function FotoRifa({ rifa, alt = '', chica = false, prioritaria = false }: { rifa: Pick<Rifa, 'portada' | 'categoria'> & Partial<Pick<Rifa, 'nombre' | 'esCombo' | 'premios'>>; alt?: string; chica?: boolean; prioritaria?: boolean }) {
  // Si la foto no carga (404), va el dibujo de la categoría y nunca un hueco roto.
  const [rota, setRota] = useState<string>();
  const celular = useMedia('(max-width: 767px)');
  const portada = rifa.portada === rota ? undefined : rifa.portada;
  if (rifa.esCombo && rifa.premios?.length) return <MosaicoCombo rifa={rifa} chico={chica} />;
  if (portada) return <FotoPremio imagen={portada} alt={alt} prioritaria={prioritaria} {...(chica ? { medida: '96px' } : {})} alFallar={() => setRota(portada)} />;
  if (celular) return <DibujoCelular rifa={rifa} />;
  // Motos y carros ya tienen su dibujo de categoría, igual en toda la web.
  const propio = dibujoDe(rifa.nombre ?? '');
  if (propio && propio !== 'moto' && propio !== 'carro') return <DibujoPremio clave={propio} />;
  // El servidor puede estrenar una categoría antes que la web.
  const dibujo = (DIBUJOS as Partial<typeof DIBUJOS>)[rifa.categoria];
  if (!dibujo) return <FotoPremio tamanoIcono={48} />;
  return (
    <div className={`cw-dibujo cl-bloque--${dibujo[1]}`} aria-hidden="true">
      <Ilustracion categoria={dibujo[0]} sobreTrebol={dibujo[1] === 'trebol'} sobreOscuro={dibujo[1] === 'pino'} />
    </div>
  );
}

/** «Sortea en 23 días», o la fecha si ya no está en venta. */
export function textoFaltan(rifa: Pick<Rifa, 'estado' | 'fechaSorteo'>, ahora = new Date()): string {
  return rifa.estado === 'en_venta' && new Date(rifa.fechaSorteo) > ahora ? `Sortea en ${faltan(ahora, rifa.fechaSorteo)}` : `Sorteo ${fecha(rifa.fechaSorteo)}`;
}

export function TarjetaDeRifa({
  rifa,
  destacada = false,
  guardada = false,
  alGuardar,
  etiqueta,
  nivelTitulo = 2,
}: {
  rifa: Rifa;
  destacada?: boolean;
  guardada?: boolean;
  /** Sin esta prop no se ve el botón de guardar. */
  alGuardar?: () => void;
  /** Algo junto al sello, solo si dice algo de esta rifa. */
  etiqueta?: ReactNode;
  nivelTitulo?: 2 | 3 | 4;
}) {
  const celular = useMedia('(max-width: 767px)');
  const donde = alcance(rifa.lugar);
  const minimo = textoMinimo(rifa, pesos);
  return (
    <TarjetaRifa
      formato={celular ? 'vertical' : 'catalogo'}
      destacada={destacada}
      titulo={rifa.nombre}
      precio={pesos(rifa.precioBoleto, rifa.moneda)}
      fechaSorteo={fecha(rifa.fechaSorteo)}
      faltan={textoFaltan(rifa)}
      loteria={nombreLoteria(rifa.loteria)}
      vendidos={rifa.vendidos}
      total={rifa.cantidadBoletos}
      disponibles={disponibles(rifa)}
      {...(rifa.rifadorNombre ? { rifador: rifa.rifadorNombre } : {})}
      verificado={rifa.rifadorVerificado ?? false}
      sello={<SelloGarantias nivel={nivelDe(rifa)} />}
      {...(etiqueta ? { etiqueta } : {})}
      {...(donde ? { alcance: donde } : {})}
      {...(minimo ? { minimo } : {})}
      {...(rifa.esCombo ? { textoElegir: 'Elegir número' } : {})}
      foto={<FotoRifa rifa={rifa} />}
      {...(alGuardar
        ? {
            guardar: (
              <BotonIcono icono="guardar" variante="sobre-video" etiqueta={`Guardar ${rifa.nombre}`} aria-pressed={guardada} onClick={alGuardar} />
            ),
          }
        : {})}
      href={`/rifas/${rifa.id}`}
      comoEnlace={Link}
      nivelTitulo={nivelTitulo}
    />
  );
}
