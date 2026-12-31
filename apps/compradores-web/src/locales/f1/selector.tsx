'use client';

/**
 * C4 · Piezas para elegir números (tableros Numeros*): bloques, cuadrícula de 100 y leyenda.
 * Hasta 1.000 boletos: columna de bloques de 100 y su cuadrícula. Más de 1.000: primero se entra a un bloque de 1.000.
 */
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { miles, type BloqueNumeros, type Numero } from '@clover/datos-compradores';
import { Icono } from '@clover/ui-web';
import { TEXTO_ESTADO_NUMERO, estadoVisible, type EstadoVisibleNumero } from '@/locales/estados-numero';

function textoLibres(b: BloqueNumeros): string {
  return b.disponibles === 0 ? 'Sin libres' : `${miles(b.disponibles)} ${b.disponibles === 1 ? 'libre' : 'libres'}`;
}

/** Bloques de 100: columna junto a la cuadrícula; en celular, tira que se desliza. */
export function ColumnaBloques({ bloques, activo, alElegir, titulo }: { bloques: BloqueNumeros[] | null; activo: number; alElegir: (i: number) => void; titulo: string }) {
  const caja = useRef<HTMLDivElement>(null);
  // En la tira de celular, el bloque elegido queda al centro.
  useEffect(() => {
    const el = caja.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (el && caja.current) caja.current.scrollTo?.({ left: el.offsetLeft - caja.current.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
  }, [activo, bloques]);
  return (
    <div className="cw-num__bloques">
      <h2 id="c4-bloques">{titulo}</h2>
      <div ref={caja} role="group" aria-labelledby="c4-bloques">
        {bloques
          ? bloques.map((b, i) => (
              <button key={b.desde} className="cw-num__bloque" type="button" aria-pressed={i === activo} onClick={() => alElegir(i)}>
                <b>
                  {b.desde}–{b.hasta}
                </b>
                <span>{textoLibres(b)}</span>
              </button>
            ))
          : Array.from({ length: 10 }, (_, i) => <span key={i} className="cl-esqueleto cw-num__bloque" aria-hidden="true" />)}
      </div>
    </div>
  );
}

/** Bloques de 1.000 de una rifa grande, de 20 en 20. El primero con libres, en Trébol. */
export function BloquesMil({ bloques, cuantos, alElegir }: { bloques: BloqueNumeros[] | null; cuantos: number; alElegir: (i: number) => void }) {
  if (!bloques) {
    return (
      <div className="cw-num__miles" aria-hidden="true">
        {Array.from({ length: 20 }, (_, i) => (
          <span key={i} className="cl-esqueleto cw-num__mil" />
        ))}
      </div>
    );
  }
  const primero = bloques.findIndex((b) => b.disponibles > 0);
  return (
    <div className="cw-num__miles" role="group" aria-label="Bloques de 1.000 números">
      {bloques.slice(0, cuantos).map((b, i) => (
        <button
          key={b.desde}
          type="button"
          className={`cw-num__mil${i === primero ? ' is-primero' : ''}`}
          aria-label={`${b.desde} al ${b.hasta}, ${textoLibres(b)}`}
          disabled={b.disponibles === 0}
          onClick={() => alElegir(i)}
        >
          <b>{b.desde}</b>
          <small>al {b.hasta}</small>
          <span>{textoLibres(b)}</span>
        </button>
      ))}
    </div>
  );
}

export type EstadoCelda = EstadoVisibleNumero | 'elegido';

function nombreCelda(numero: string, estado: EstadoCelda): string {
  switch (estado) {
    case 'disponible':
      return `${numero}, disponible`;
    case 'reservado':
      return `${numero}, reservado por otra persona`;
    case 'vendido':
      return `${numero}, vendido`;
    case 'no_vendido':
      return `${numero}, no vendido`;
    case 'ganador':
      return `${numero}, ganador`;
    case 'elegido':
      return `${numero}, elegido por ti`;
    case 'tuyo':
      return `${numero}, ya es tuyo`;
  }
}

const CLASE_CELDA: Record<EstadoCelda, string> = {
  disponible: ' is-libre',
  reservado: ' is-reservado',
  vendido: ' is-vendido',
  no_vendido: ' is-no-vendido',
  ganador: ' is-ganador',
  elegido: ' is-seleccionado',
  tuyo: ' is-mio',
};

/**
 * Cuadrícula de números: una sola parada de tabulación. Flechas mueven el foco, Espacio o Enter elige,
 * Re Pág / Av Pág cambian de bloque, Inicio / Fin van al principio y al final de la fila (con Ctrl, del bloque).
 */
export function Cuadricula({
  celdas,
  elegidos,
  columnas,
  foco,
  alFoco,
  alElegir,
  alCambiarBloque,
  resaltado,
  etiqueta,
  atenuada,
  enfocar,
}: {
  celdas: Numero[];
  elegidos: string[];
  columnas: number;
  foco: number;
  alFoco: (i: number) => void;
  alElegir: (n: Numero) => void;
  alCambiarBloque: (paso: 1 | -1) => void;
  resaltado: string | null;
  etiqueta: string;
  atenuada?: boolean;
  /** Cambia cuando la cuadrícula debe tomar el foco (al cambiar de bloque con el teclado). */
  enfocar?: number;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const tomarFoco = useRef(false);

  useEffect(() => {
    if (!tomarFoco.current) return;
    tomarFoco.current = false;
    caja.current?.querySelector<HTMLElement>(`[data-i="${foco}"]`)?.focus();
  }, [foco, celdas]);

  const enfocado = useRef(enfocar);
  useEffect(() => {
    if (enfocar === undefined || enfocar === enfocado.current) return;
    enfocado.current = enfocar;
    caja.current?.querySelector<HTMLElement>(`[data-i="${foco}"]`)?.focus();
  }, [enfocar, foco]);

  const mover = (i: number) => {
    const n = Math.max(0, Math.min(celdas.length - 1, i));
    tomarFoco.current = true;
    alFoco(n);
  };

  const tecla = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = e.key;
    if (k === 'ArrowRight') mover(foco + 1);
    else if (k === 'ArrowLeft') mover(foco - 1);
    else if (k === 'ArrowDown') mover(foco + columnas);
    else if (k === 'ArrowUp') mover(foco - columnas);
    else if (k === 'Home') mover(e.ctrlKey ? 0 : foco - (foco % columnas));
    else if (k === 'End') mover(e.ctrlKey ? celdas.length - 1 : foco - (foco % columnas) + columnas - 1);
    else if (k === 'PageDown') {
      tomarFoco.current = true;
      alCambiarBloque(1);
    } else if (k === 'PageUp') {
      tomarFoco.current = true;
      alCambiarBloque(-1);
    } else return;
    e.preventDefault();
  };

  const filas: Numero[][] = [];
  for (let i = 0; i < celdas.length; i += columnas) filas.push(celdas.slice(i, i + columnas));

  const celda = (c: Numero, i: number) => {
    const estado: EstadoCelda = elegidos.includes(c.numero) ? 'elegido' : estadoVisible(c);
    // Tuyo pero sin pagar: se ve como lo reservado, con su reloj, no como lo que ya compraste.
    const porPagar = estado === 'tuyo' && Boolean(c.reservaId);
    const clase = CLASE_CELDA[porPagar ? 'reservado' : estado];
    const ocupado = estado !== 'disponible' && estado !== 'elegido';
    return (
      <button
        key={c.numero}
        data-i={i}
        type="button"
        role="gridcell"
        className={`cl-numero${clase}${resaltado === c.numero ? ' is-resaltado' : ''}`}
        tabIndex={i === foco ? 0 : -1}
        aria-selected={estado === 'elegido' || estado === 'tuyo'}
        aria-disabled={ocupado ? true : undefined}
        aria-label={porPagar ? `${c.numero}, guardado para ti, falta pagarlo` : nombreCelda(c.numero, estado)}
        onClick={() => {
          alFoco(i);
          alElegir(c);
        }}
      >
        {(estado === 'reservado' || porPagar) && <Icono nombre="reloj" tamano={16} />}
        {c.numero}
      </button>
    );
  };

  return (
    <div
      ref={caja}
      className={`cw-num__grilla${atenuada ? ' is-atenuada' : ''}`}
      role="grid"
      aria-label={etiqueta}
      aria-rowcount={filas.length}
      aria-colcount={columnas}
      onKeyDown={tecla}
    >
      {filas.map((f, fi) => (
        <div key={fi} role="row">
          {f.map((c, ci) => celda(c, fi * columnas + ci))}
        </div>
      ))}
    </div>
  );
}

/**
 * Leyenda de estados (norma, A-10): Libre · Elegido · Reservado · Vendido · Tuyo y, cuando aparecen (al cierre de
 * ventas o con el resultado), No vendido y Ganador.
 */
export function Leyenda({ extra = [] }: { extra?: ('no_vendido' | 'ganador')[] }) {
  const items: [string, string][] = [
    ['is-libre', 'Libre'],
    ['is-seleccionado', 'Elegido'],
    ['is-reservado', TEXTO_ESTADO_NUMERO.reservado],
    ['is-vendido', TEXTO_ESTADO_NUMERO.vendido],
    ['is-mio', TEXTO_ESTADO_NUMERO.tuyo],
    ...(extra.includes('no_vendido') ? ([['is-no-vendido', TEXTO_ESTADO_NUMERO.no_vendido]] as [string, string][]) : []),
    ...(extra.includes('ganador') ? ([['is-ganador', TEXTO_ESTADO_NUMERO.ganador]] as [string, string][]) : []),
  ];
  return (
    <ul className="cw-num__leyenda" aria-label="Leyenda">
      {items.map(([clase, texto]) => (
        <li key={clase}>
          <span className={`cl-numero ${clase}`} aria-hidden="true" />
          {texto}
        </li>
      ))}
    </ul>
  );
}
