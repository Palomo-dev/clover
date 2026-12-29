'use client';

/**
 * Dibujo de cada premio cuando el rifador no ha subido la foto, y el mosaico de los combos: el premio principal
 * a la izquierda y los otros dos apilados a la derecha.
 */
import { useState, type ReactNode } from 'react';
import type { PremioRifa, Rifa } from '@clover/datos-compradores';
import { FotoPremio } from '@clover/ui-web';

type Tono = 'menta' | 'trebol' | 'pino' | 'negro';
export type ClaveDibujo = 'nevera' | 'televisor' | 'celular' | 'carro' | 'moto' | 'apartamento';

const T = 'var(--cl-protagonista)';
const M = 'var(--cl-energia)';
const P = 'var(--cl-autoridad)';
const N = '#000';
const B = '#fff';

const DIBUJOS: Record<ClaveDibujo, [Tono, ReactNode]> = {
  nevera: [
    'menta',
    <>
      <rect x="40" y="8" width="40" height="74" rx="6" fill={B} />
      <path d="M40 34h40" stroke={P} strokeWidth="2.5" />
      <path d="M47 17v9M47 43v16" stroke={P} strokeWidth="3.5" strokeLinecap="round" />
      <path d="M46 82v3M74 82v3" stroke={P} strokeWidth="4" />
    </>,
  ],
  televisor: [
    'pino',
    <>
      <rect x="16" y="14" width="88" height="54" rx="5" fill={N} />
      <rect x="20" y="18" width="80" height="46" rx="2" fill={T} />
      <path d="M20 64l28-26 18 16 14-12 20 18v4z" fill={M} />
      <path d="M44 78h32M60 68v10" stroke={B} strokeWidth="4" strokeLinecap="round" />
    </>,
  ],
  celular: [
    'negro',
    <>
      <rect x="42" y="8" width="38" height="76" rx="9" fill={M} />
      <rect x="46" y="12" width="21" height="22" rx="7" fill={P} />
      <circle cx="52.5" cy="18.5" r="3.5" fill={N} />
      <circle cx="52.5" cy="27.5" r="3.5" fill={N} />
      <circle cx="60.5" cy="23" r="3.5" fill={N} />
    </>,
  ],
  carro: [
    'trebol',
    <>
      <path d="M10 58c0-8 4-13 13-14l12-14c3-4 7-6 12-6h22c6 0 10 2 14 6l11 13c12 1 17 6 17 15v5a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3z" fill={N} />
      <path d="M41 42l9-10h13v10zM68 32h7c3 0 5 1 7 3l6 7H68z" fill={M} />
      <circle cx="34" cy="66" r="10" fill={B} stroke={N} strokeWidth="5" />
      <circle cx="88" cy="66" r="10" fill={B} stroke={N} strokeWidth="5" />
    </>,
  ],
  moto: [
    'menta',
    <>
      <circle cx="32" cy="62" r="15" fill="none" stroke={P} strokeWidth="6" />
      <circle cx="90" cy="62" r="15" fill="none" stroke={P} strokeWidth="6" />
      <path d="M32 62l16-22h26l16 22M48 40l10 22h14l4-22" fill="none" stroke={N} strokeWidth="6" strokeLinejoin="round" />
      <path d="M44 36c8-8 22-8 30 0z" fill={T} />
      <path d="M28 34h18M74 24l-6 10" stroke={N} strokeWidth="6" strokeLinecap="round" />
    </>,
  ],
  apartamento: [
    'pino',
    <>
      <rect x="30" y="8" width="42" height="78" rx="4" fill={B} />
      <rect x="72" y="32" width="24" height="54" rx="4" fill={T} />
      <path d="M38 18h9v9h-9zM55 18h9v9h-9zM38 35h9v9h-9zM55 35h9v9h-9zM38 52h9v9h-9zM55 52h9v9h-9z" fill={T} />
      <path d="M79 41h10v7H79zM79 55h10v7H79zM79 69h10v7H79z" fill={M} />
      <rect x="45" y="70" width="12" height="16" rx="2" fill={N} />
    </>,
  ],
};

const PISTAS: [RegExp, ClaveDibujo][] = [
  [/nevera|nevec[oó]n/i, 'nevera'],
  [/televisor|smart tv/i, 'televisor'],
  [/iphone|celular/i, 'celular'],
  [/\b(apartamentos?|casas?|vivienda|lote)\b/i, 'apartamento'],
  [/moto\b|motos/i, 'moto'],
  [/carro|camioneta|autom[oó]vil|renault|chevrolet|mazda|kia/i, 'carro'],
];

/** El dibujo que le toca a un premio por su nombre o su categoría; nada si no hay uno propio. */
export function dibujoDe(nombre: string, categoria = ''): ClaveDibujo | undefined {
  return (PISTAS.find(([p]) => p.test(nombre)) ?? PISTAS.find(([p]) => p.test(categoria)))?.[1];
}

export function DibujoPremio({ clave }: { clave: ClaveDibujo }) {
  const [tono, trazos] = DIBUJOS[clave];
  return (
    <span className={`cw-dibujo cw-dibujo--premio cw-dibujo--${tono}`} aria-hidden="true">
      <svg viewBox="0 0 120 90" focusable="false">
        {trazos}
      </svg>
    </span>
  );
}

/** Foto de un premio, o su dibujo. Llena la caja que la contiene (`position: relative`). */
export function FotoDePremio({ premio, alt = '', medida = '(min-width: 768px) 240px, 60vw' }: { premio: Pick<PremioRifa, 'nombre' | 'categoria' | 'portada' | 'fotos'>; alt?: string; medida?: string }) {
  const [rota, setRota] = useState<string>();
  const propia = premio.portada ?? premio.fotos?.[0];
  const foto = propia === rota ? undefined : propia;
  if (foto) return <FotoPremio imagen={foto} alt={alt} medida={medida} alFallar={() => setRota(foto)} />;
  const clave = dibujoDe(premio.nombre, premio.categoria);
  return clave ? <DibujoPremio clave={clave} /> : <FotoPremio tamanoIcono={32} />;
}

/** Los premios de un combo juntos. Con cuatro o más, se ven los tres primeros y la ficha los lista todos. */
export function MosaicoCombo({ rifa, chico = false }: { rifa: Pick<Rifa, 'premios'>; chico?: boolean }) {
  const premios = (rifa.premios ?? []).slice(0, 3);
  return (
    <span className={`cw-mosaico cw-mosaico--${premios.length}${chico ? ' cw-mosaico--chico' : ''}`} aria-hidden="true">
      {premios.map((p) => (
        <span key={p.id}>
          <FotoDePremio premio={p} {...(chico ? { medida: '64px' } : {})} />
        </span>
      ))}
    </span>
  );
}
