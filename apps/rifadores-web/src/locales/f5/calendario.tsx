'use client';

/**
 * Calendario de un mes (R9). Las fechas válidas llegan de `fechasSorteoValidas` del paquete.
 * Teclado: flechas izquierda/derecha (un día), arriba/abajo (una semana), Inicio/Fin (semana);
 * si la flecha sale del mes visible, el calendario avanza o retrocede.
 * Los días no válidos quedan con `aria-disabled` y al elegirlos se explica por qué.
 */
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { diaSemana, formatearFecha, sumarDias } from '@clover/datos-rifadores';
import { Icono } from '@clover/ui-web';
import { useCelular } from '@/locales/kit';
import { mesCapital } from './comun';

const SEMANA = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
/** En celular, como los escribe la app. */
const SEMANA_CELULAR = ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do'];

function iso(a: number, m: number, d: number): string {
  return `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function diasDelMes(a: number, m: number): number {
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}
function mesSiguiente(a: number, m: number, n = 1): [number, number] {
  const t = a * 12 + (m - 1) + n;
  return [Math.floor(t / 12), (t % 12) + 1];
}

export interface PropsCalendario {
  /** Mes visible: `AAAA-MM`. */
  mes: string;
  alCambiarMes: (mes: string) => void;
  /** No se puede ir antes de este mes. */
  mesMinimo: string;
  validas: ReadonlySet<string>;
  elegida?: string | undefined;
  alElegir: (fecha: string) => void;
  /** Toque en una fecha apagada: el porqué. */
  alNoValida: (fecha: string) => void;
  descripcion?: string;
  /** Qué fecha se elige; sin esto, la del sorteo. */
  etiqueta?: string;
  /** Solo el mes: sin las explicaciones de abajo. */
  simple?: boolean;
}

export function Calendario({ mes, alCambiarMes, mesMinimo, validas, elegida, alElegir, alNoValida, descripcion, etiqueta = 'Fecha del sorteo', simple = false }: PropsCalendario) {
  const celular = useCelular();
  const [a, m] = mes.split('-').map(Number) as [number, number];
  const primeraVisible = iso(a, m, 1);
  const total = diasDelMes(a, m);
  const ultimaVisible = iso(a, m, total);
  const inicio = (diaSemana(primeraVisible) + 6) % 7;
  const [foco, setFoco] = useState<string | null>(null);
  const moverFoco = useRef(false);
  const refCal = useRef<HTMLDivElement>(null);

  const enVista = (f: string) => f >= primeraVisible && f <= ultimaVisible;
  const primeraValidaEnVista = [...validas].sort().find(enVista);
  const activo = foco && enVista(foco) ? foco : elegida && enVista(elegida) ? elegida : (primeraValidaEnVista ?? primeraVisible);

  // Antes de pintar: si el foco pasara después, una segunda flecha rápida caería en el día anterior.
  useLayoutEffect(() => {
    if (!moverFoco.current) return;
    moverFoco.current = false;
    refCal.current?.querySelector<HTMLButtonElement>(`[data-fecha="${activo}"]`)?.focus();
  }, [activo, mes]);

  const ir = (f: string) => {
    moverFoco.current = true;
    setFoco(f);
    if (f < primeraVisible) {
      if (mes > mesMinimo) alCambiarMes(iso(...mesSiguiente(a, m, -1), 1).slice(0, 7));
      else return setFoco(primeraVisible);
    } else if (f > ultimaVisible) {
      alCambiarMes(iso(...mesSiguiente(a, m, 1), 1).slice(0, 7));
    }
  };

  const tecla = (e: KeyboardEvent, f: string) => {
    const saltos: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in saltos) {
      e.preventDefault();
      ir(sumarDias(f, saltos[e.key] ?? 0));
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const dow = (diaSemana(f) + 6) % 7;
      ir(sumarDias(f, e.key === 'Home' ? -dow : 6 - dow));
    }
  };

  const titulo = `${mesCapital(m)} ${a}`;
  return (
    <div className="rw-c-tarjeta rw-c-cal" ref={refCal} role="group" aria-label={etiqueta} {...(descripcion ? { 'aria-describedby': descripcion } : {})}>
      <div className="rw-c-cal__cabeza">
        <button className="cl-btn-icono" type="button" aria-label="Mes anterior" disabled={mes <= mesMinimo} onClick={() => alCambiarMes(iso(...mesSiguiente(a, m, -1), 1).slice(0, 7))}>
          <Icono nombre="atras" />
        </button>
        <p aria-live="polite">{titulo}</p>
        <button className="cl-btn-icono" type="button" aria-label="Mes siguiente" onClick={() => alCambiarMes(iso(...mesSiguiente(a, m, 1), 1).slice(0, 7))}>
          <Icono nombre="adelante" />
        </button>
      </div>
      <div className="rw-c-cal__dias" role="group" aria-label={titulo}>
        {(celular ? SEMANA_CELULAR : SEMANA).map((s, i) => (
          <span key={i} aria-hidden="true">
            {s}
          </span>
        ))}
        {Array.from({ length: total }, (_, i) => {
          const f = iso(a, m, i + 1);
          const valida = validas.has(f);
          const es = elegida === f;
          return (
            <button
              key={f}
              type="button"
              data-fecha={f}
              className={es ? 'is-elegida' : valida ? 'is-disponible' : undefined}
              {...(i === 0 ? { style: { gridColumnStart: inicio + 1 } } : {})}
              tabIndex={f === activo ? 0 : -1}
              aria-pressed={es}
              aria-disabled={!valida}
              aria-label={`${formatearFecha(f)}${es ? ', elegida' : valida ? ', disponible' : ', no disponible'}`}
              onClick={() => {
                setFoco(f);
                if (valida) alElegir(f);
                else alNoValida(f);
              }}
              onKeyDown={(e) => tecla(e, f)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      {simple ? null : (
        <div className="rw-c-cal__leyenda" aria-hidden="true">
          <span>Disponible</span>
          <span>Elegida</span>
          <span>No disponible</span>
        </div>
      )}
      {celular && !simple ? (
        <p className="rw-c-cal__elegida" aria-live="polite">
          <Icono nombre="fecha" tamano={20} />
          {elegida ? (
            <>
              Fecha elegida <b>{formatearFecha(elegida)}</b>
            </>
          ) : (
            'Elige una fecha en el calendario.'
          )}
        </p>
      ) : null}
    </div>
  );
}
