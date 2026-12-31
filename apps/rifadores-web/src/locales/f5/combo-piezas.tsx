'use client';

/** Lo que se repite en los combos: el dibujo y el color de cada premio, el mosaico y la lista con su valor. */
import type { ReactNode } from 'react';
import { formatearPesos, type PremioCombo } from '@clover/datos-rifadores';
import { Icono, Ilustracion } from '@clover/ui-web';
import { dibujoCategoria } from '@/locales/kit/miniatura';
import { sinCortar } from './comun';
import { detalleDe, nombreCorto, tonoPremio } from './combo';
import { useFotoPremio } from '@/datos/fotos';

const PINO = 'var(--cl-sobre-energia)';
const MENTA = 'var(--cl-energia)';
const TREBOL = 'var(--cl-protagonista)';
const TINTA = 'var(--cl-estructura)';
const BLANCO = 'var(--cl-superficie-elevada)';

/** Dibujos grandes de los tableros de combos. Lo que no tiene dibujo propio usa el de su categoría. */
const DIBUJOS: Record<string, ReactNode> = {
  apartamento: (
    <>
      <rect x="30" y="8" width="42" height="78" rx="4" fill={BLANCO} />
      <rect x="72" y="32" width="24" height="54" rx="4" fill={TREBOL} />
      <path d="M38 18h9v9h-9zM55 18h9v9h-9zM38 35h9v9h-9zM55 35h9v9h-9zM38 52h9v9h-9zM55 52h9v9h-9z" fill={TREBOL} />
      <path d="M79 41h10v7H79zM79 55h10v7H79zM79 69h10v7H79z" fill={MENTA} />
      <rect x="45" y="70" width="12" height="16" rx="2" fill={TINTA} />
    </>
  ),
  carro: (
    <>
      <path d="M10 58c0-8 4-13 13-14l12-14c3-4 7-6 12-6h22c6 0 10 2 14 6l11 13c12 1 17 6 17 15v5a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3z" fill={TINTA} />
      <path d="M41 42l9-10h13v10zM68 32h7c3 0 5 1 7 3l6 7H68z" fill={MENTA} />
      <circle cx="34" cy="66" r="10" fill={BLANCO} stroke={TINTA} strokeWidth="5" />
      <circle cx="88" cy="66" r="10" fill={BLANCO} stroke={TINTA} strokeWidth="5" />
    </>
  ),
  moto: (
    <>
      <circle cx="32" cy="62" r="15" fill="none" stroke={PINO} strokeWidth="6" />
      <circle cx="90" cy="62" r="15" fill="none" stroke={PINO} strokeWidth="6" />
      <path d="M32 62l16-22h26l16 22M48 40l10 22h14l4-22" fill="none" stroke={TINTA} strokeWidth="6" strokeLinejoin="round" />
      <path d="M44 36c8-8 22-8 30 0z" fill={TREBOL} />
      <path d="M28 34h18M74 24l-6 10" stroke={TINTA} strokeWidth="6" strokeLinecap="round" />
    </>
  ),
  nevera: (
    <>
      <rect x="40" y="8" width="40" height="74" rx="6" fill={BLANCO} />
      <path d="M40 34h40" stroke={PINO} strokeWidth="2.5" />
      <path d="M47 17v9M47 43v16" stroke={PINO} strokeWidth="3.5" strokeLinecap="round" />
      <path d="M46 82v3M74 82v3" stroke={PINO} strokeWidth="4" />
    </>
  ),
  televisor: (
    <>
      <rect x="16" y="14" width="88" height="54" rx="5" fill={TINTA} />
      <rect x="20" y="18" width="80" height="46" rx="2" fill={TREBOL} />
      <path d="M20 64l28-26 18 16 14-12 20 18v4z" fill={MENTA} />
      <path d="M44 78h32M60 68v10" stroke={BLANCO} strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  celular: (
    <>
      <rect x="42" y="8" width="38" height="76" rx="9" fill={MENTA} />
      <rect x="46" y="12" width="21" height="22" rx="7" fill={PINO} />
      <circle cx="52.5" cy="18.5" r="3.5" fill={TINTA} />
      <circle cx="52.5" cy="27.5" r="3.5" fill={TINTA} />
      <circle cx="60.5" cy="23" r="3.5" fill={TINTA} />
    </>
  ),
};

/** El dibujo del premio sobre su color. Llena la caja que le dé `className`. */
export function DibujoPremio({ premio, className, foto }: { premio: Pick<PremioCombo, 'nombre' | 'categoria' | 'tipo'> & { fotosRef?: readonly string[] | undefined }; className?: string; foto?: string | undefined }) {
  const guardada = useFotoPremio(foto ? null : premio, 800);
  const imagen = foto ?? guardada.url;
  const corto = nombreCorto(premio);
  const tono = tonoPremio(premio);
  const dibujo = DIBUJOS[premio.tipo === 'vivienda' ? 'apartamento' : corto];
  const categoria = dibujoCategoria(premio.categoria);
  return (
    <span className={`rw-co-dibujo rw-co-dibujo--${tono}${className ? ` ${className}` : ''}`} aria-hidden="true">
      {imagen ? (
        // eslint-disable-next-line @next/next/no-img-element -- es la vista previa local (blob:) o la que da el servidor con la sesión
        <img src={imagen} alt="" />
      ) : guardada.cargando ? null : dibujo ? (
        <svg viewBox="0 0 120 90" fill="none" focusable="false">
          {dibujo}
        </svg>
      ) : categoria ? (
        <Ilustracion categoria={categoria} tamano={44} sobreOscuro={tono === 'pino' || tono === 'tinta'} sobreTrebol={tono === 'trebol'} />
      ) : (
        <Icono nombre="premio" />
      )}
    </span>
  );
}

/** Los premios en un mosaico: la portada grande y los demás al lado. */
export function MosaicoCombo({ premios, className }: { premios: readonly (Pick<PremioCombo, 'id' | 'nombre' | 'categoria' | 'tipo'> & { fotosRef?: readonly string[] | undefined })[]; className?: string }) {
  return (
    <span className={`rw-co-mosaico rw-co-mosaico--${Math.min(premios.length, 5)}${className ? ` ${className}` : ''}`} role="img" aria-label={premios.length === 1 ? 'El premio' : `Los ${premios.length} premios del combo`}>
      {premios.slice(0, 5).map((p) => (
        <DibujoPremio key={p.id} premio={p} />
      ))}
    </span>
  );
}

/** Los del ejemplo que explica qué es un combo. */
export const COMBO_DE_MUESTRA = [
  { id: 'a', nombre: 'Apartamento', categoria: 'Vivienda', tipo: 'vivienda' },
  { id: 'b', nombre: 'Carro', categoria: 'Carros', tipo: 'vehiculo' },
  { id: 'c', nombre: 'Moto', categoria: 'Motos', tipo: 'vehiculo' },
] as const;

/** «Lo que lleva»: cada premio con su detalle y su valor. */
export function ListaPremios({ titulo, premios }: { titulo: string; premios: readonly PremioCombo[] }) {
  return (
    <section aria-label={titulo}>
      <h2 className="rw-co-titulo">{titulo}</h2>
      <ul className="rw-c-tarjeta rw-c-tarjeta--lista rw-co-lista">
        {premios.map((p) => (
          <li key={p.id}>
            <DibujoPremio premio={p} className="rw-co-mini" />
            <span className="rw-c-fila__texto">
              <b>{p.nombre || 'Sin nombre'}</b>
              <small>{sinCortar(detalleDe(p))}</small>
            </span>
            <b className="rw-co-valor">{p.valor ? sinCortar(formatearPesos(p.valor)) : 'Sin valor'}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Las filas con ícono de los laterales. */
export function FilasIcono({ filas }: { filas: { icono: Parameters<typeof Icono>[0]['nombre']; titulo: string; detalle?: string | undefined; derecha?: ReactNode }[] }) {
  return (
    <ul className="rw-c-tarjeta rw-c-tarjeta--lista rw-co-lista">
      {filas.map((f) => (
        <li key={f.titulo}>
          <span className="cl-icono-caja">
            <Icono nombre={f.icono} />
          </span>
          <span className="rw-c-fila__texto">
            <b>{sinCortar(f.titulo)}</b>
            {f.detalle ? <small>{sinCortar(f.detalle)}</small> : null}
          </span>
          {f.derecha ?? null}
        </li>
      ))}
    </ul>
  );
}
