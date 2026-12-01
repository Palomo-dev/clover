'use client';

/**
 * Calendario de dos meses (R9). Las fechas válidas llegan de `fechasSorteoValidas` del paquete.
 * Teclado: flechas izquierda/derecha (un día), arriba/abajo (una semana), Inicio/Fin (semana);
 * si la flecha sale de los dos meses visibles, el calendario avanza o retrocede un mes.
 * Los días no válidos quedan con `aria-disabled` y al elegirlos se explica por qué.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { diaSemana, formatearFecha, sumarDias } from '@clover/datos-rifadores';
import { Icono } from '@/locales/icono';
import { M, mesCapital } from './comun';

const SEMANA = ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do'];

function iso(a: number, m: number, d: number): string {
  return `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function diasDelMes(a: number, m: number): number {
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}
function mesSiguiente(a: number, m: number, n = 1): [number, number] {
  const t = (a * 12 + (m - 1) + n);
  return [Math.floor(t / 12), (t % 12) + 1];
}

export interface PropsCalendario {
  /** Primer mes visible: `AAAA-MM`. */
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
}

export function Calendario({ mes, alCambiarMes, mesMinimo, validas, elegida, alElegir, alNoValida, descripcion }: PropsCalendario) {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  const meses: [number, number][] = [[a, m], mesSiguiente(a, m)];
  const primeraVisible = iso(a, m, 1);
  const [a2, m2] = mesSiguiente(a, m);
  const ultimaVisible = iso(a2, m2, diasDelMes(a2, m2));
  const [foco, setFoco] = useState<string | null>(null);
  const moverFoco = useRef(false);
  const refCal = useRef<HTMLDivElement>(null);

  const enVista = (f: string) => f >= primeraVisible && f <= ultimaVisible;
  const primeraValidaEnVista = [...validas].sort().find(enVista);
  const activo = foco && enVista(foco) ? foco : elegida && enVista(elegida) ? elegida : (primeraValidaEnVista ?? primeraVisible);

  useEffect(() => {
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

  const puedeAtras = mes > mesMinimo;
  return (
    <div className="w5-cal" ref={refCal} style={{ marginTop: 8 }} role="group" aria-label="Fecha del sorteo" {...(descripcion ? { 'aria-describedby': descripcion } : {})}>
      <button
        className="w5-cal__flecha w5-cal__flecha--izq"
        type="button"
        aria-label="Mes anterior"
        disabled={!puedeAtras}
        onClick={() => alCambiarMes(iso(...mesSiguiente(a, m, -1), 1).slice(0, 7))}
      >
        <Icono nombre="atras" tamano={20} />
      </button>
      <button className="w5-cal__flecha w5-cal__flecha--der" type="button" aria-label="Mes siguiente" onClick={() => alCambiarMes(iso(...mesSiguiente(a, m, 1), 1).slice(0, 7))}>
        <Icono nombre="adelante" tamano={20} />
      </button>
      {meses.map(([ma, mm]) => {
        const inicio = (diaSemana(iso(ma, mm, 1)) + 6) % 7;
        const total = diasDelMes(ma, mm);
        const titulo = `${mesCapital(mm)} ${ma}`;
        return (
          <div key={`${ma}-${mm}`}>
            <p className="w5-mes__titulo" id={`r9-mes-${ma}-${mm}`}>
              {mesCapital(mm)} <M>{ma}</M>
            </p>
            <div className="w5-dias" role="group" aria-label={titulo}>
              {SEMANA.map((s) => (
                <span key={s} className="w5-sem" aria-hidden="true">
                  {s}
                </span>
              ))}
              {Array.from({ length: inicio }, (_, i) => (
                <span key={`h${i}`} aria-hidden="true" />
              ))}
              {Array.from({ length: total }, (_, i) => {
                const f = iso(ma, mm, i + 1);
                const valida = validas.has(f);
                const es = elegida === f;
                return (
                  <button
                    key={f}
                    type="button"
                    data-fecha={f}
                    className={es ? 'is-elegida' : valida ? 'is-disp' : undefined}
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
          </div>
        );
      })}
    </div>
  );
}
