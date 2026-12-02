'use client';

/**
 * C4 · Cuadrícula de números y tiras de bloques (diseno/cweb/f1/C4-1440.html y C4-390.html).
 *
 * El tamaño de la rifa no es fijo (regla posterior al diseño): la rifa se divide en niveles de
 * bloques de diez en diez hasta llegar a bloques de 100, que es lo que muestra la cuadrícula.
 * 1.000 boletos → una tira de centenas (la del diseño). 10.000 → miles y centenas.
 * 100.000 → decenas de miles, miles y centenas. 100 o menos → sin tira.
 */
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { miles, type BloqueNumeros, type Numero, type RangoNumeros } from '@clover/datos-compradores';
import { Icono } from '@/locales';
import { TEXTO_ESTADO_NUMERO, estadoVisible, type EstadoVisibleNumero } from '@/locales/estados-numero';

/** Tamaños de bloque de cada nivel, del más grande al de 100. */
export function nivelesDe(cantidad: number): number[] {
  const tamanos: number[] = [];
  for (let t = 100; t < cantidad; t *= 10) tamanos.unshift(t);
  return tamanos;
}

export function rangoDe(b: Pick<BloqueNumeros, 'desde' | 'hasta'>): RangoNumeros {
  return { desde: Number(b.desde), hasta: Number(b.hasta) };
}

export function textoRango(b: Pick<BloqueNumeros, 'desde' | 'hasta'>): string {
  return `${b.desde}–${b.hasta}`;
}

export function textoDisponibles(b: BloqueNumeros | undefined): string {
  if (!b) return '—';
  return b.disponibles === 0 ? 'Sin disponibles' : `${miles(b.disponibles)} disponibles`;
}

/** Tira de rangos: vertical junto a la cuadrícula (centenas a 1440) u horizontal (niveles de arriba y celular). */
export function TiraRangos({
  id,
  bloques,
  activo,
  alElegir,
  etiqueta,
  vertical,
  cargando,
}: {
  id?: string;
  bloques: BloqueNumeros[] | null;
  activo: number;
  alElegir: (i: number) => void;
  etiqueta: string;
  vertical?: boolean;
  cargando?: boolean;
}) {
  const fila = useRef<HTMLDivElement>(null);
  // Al activarse, el chip se centra en la tira horizontal.
  useEffect(() => {
    if (vertical) return;
    const el = fila.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (el && fila.current) {
      const caja = fila.current;
      caja.scrollTo?.({ left: el.offsetLeft - caja.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
    }
  }, [activo, vertical, bloques]);
  const lista = bloques ?? Array.from({ length: 10 }, () => undefined);
  return (
    <div ref={fila} id={id} className={vertical ? 'cw-f1-tira' : 'cw-f1-tira-h'} role="group" aria-label={etiqueta}>
      {lista.map((b, i) => (
        <button
          key={b ? b.desde : i}
          className="cw-f1-rango"
          type="button"
          aria-pressed={i === activo}
          disabled={!b || cargando}
          onClick={() => alElegir(i)}
        >
          <b>{b ? textoRango(b) : '—'}</b>
          <span>{cargando ? '—' : textoDisponibles(b)}</span>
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
  disponible: '',
  reservado: ' is-reservado',
  vendido: ' is-vendido',
  no_vendido: ' is-no-vendido',
  ganador: ' is-ganador',
  elegido: ' is-seleccionado',
  tuyo: ' is-seleccionado',
};

/**
 * Cuadrícula de números: una sola parada de tabulación. Flechas mueven el foco, Espacio o Enter elige,
 * Re Pág / Av Pág cambian de bloque, Inicio / Fin van a la primera y la última celda.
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
  movil,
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
  movil?: boolean;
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
    else if (k === 'Home') mover(e.ctrlKey ? 0 : 0);
    else if (k === 'End') mover(celdas.length - 1);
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
    const clase = CLASE_CELDA[estado];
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
        aria-label={nombreCelda(c.numero, estado)}
        onClick={() => {
          alFoco(i);
          alElegir(c);
        }}
      >
        {c.numero}
        {(estado === 'elegido' || estado === 'tuyo') && <Icono nombre="check" className="cw-f1-marca" />}
        {estado === 'reservado' && <Icono nombre="reloj" className="cw-f1-marca" />}
        {estado === 'ganador' && <Icono nombre="ganador" className="cw-f1-marca" />}
      </button>
    );
  };

  // En celular, cada dos filas de 5 forman una decena con 4 px extra de aire.
  const grupos: Numero[][][] = [];
  if (movil) for (let i = 0; i < filas.length; i += 2) grupos.push(filas.slice(i, i + 2));

  return (
    <div
      ref={caja}
      className={`${movil ? 'cw-f1-cuadricula-movil' : 'cw-f1-cuadricula'}${atenuada ? ' is-atenuada' : ''}`}
      role="grid"
      aria-label={etiqueta}
      aria-rowcount={filas.length}
      aria-colcount={columnas}
      onKeyDown={tecla}
    >
      {movil
        ? grupos.map((g, gi) => (
            <div key={gi} className="cw-f1-decena" role="rowgroup">
              {g.map((f, fi) => (
                <div key={fi} role="row" className="cw-f1-fila-celdas">
                  {f.map((c, ci) => celda(c, (gi * 2 + fi) * columnas + ci))}
                </div>
              ))}
            </div>
          ))
        : filas.map((f, fi) => (
            <div key={fi} role="row" className="cw-f1-fila-celdas">
              {f.map((c, ci) => celda(c, fi * columnas + ci))}
            </div>
          ))}
    </div>
  );
}

/**
 * Leyenda de estados (norma, A-10): Disponible · Reservado · Vendido · Tuyo y, cuando aparecen (al cierre de
 * ventas o con el resultado), No vendido y Ganador.
 */
export function Leyenda({ grande, extra = [] }: { grande?: boolean; extra?: ('no_vendido' | 'ganador')[] }) {
  return (
    <ul className={`cw-f1-leyenda${grande ? ' cw-f1-leyenda--grande' : ''}${extra.length ? ' cw-f1-leyenda--norma' : ''}`} aria-label="Leyenda">
      <li>
        <span className="cl-numero" />
        Disponible
      </li>
      <li>
        <span className="cl-numero is-reservado" />
        Reservado
      </li>
      <li>
        <span className="cl-numero is-vendido" />
        Vendido
      </li>
      <li>
        <span className="cl-numero is-seleccionado" />
        Tuyo
      </li>
      {extra.includes('no_vendido') && (
        <li>
          <span className="cl-numero is-no-vendido" />
          {TEXTO_ESTADO_NUMERO.no_vendido}
        </li>
      )}
      {extra.includes('ganador') && (
        <li>
          <span className="cl-numero is-ganador" />
          {TEXTO_ESTADO_NUMERO.ganador}
        </li>
      )}
    </ul>
  );
}
