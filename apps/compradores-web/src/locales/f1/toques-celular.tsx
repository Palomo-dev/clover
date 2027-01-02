'use client';

/** Descubrir en el celular: lo que se ve al manejar el video con los dedos, igual que en la app. Las reglas están en `@clover/datos-compradores`. */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { SEGUNDOS_SALTO, VELOCIDAD_LENTA, fraccionEnBarra, textoVelocidad } from '@clover/datos-compradores';
import { Icono } from '@clover/ui-web';

/** «0:32» */
export function duracion(segundos: number): string {
  const s = Math.max(0, Math.round(segundos));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Dos flechas seguidas, hacia adelante o hacia atrás. */
const Flechas = ({ hacia, tamano }: { hacia: 'adelante' | 'atras'; tamano: number }) => (
  <svg aria-hidden="true" width={tamano} height={tamano} viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round">
    <path d={hacia === 'adelante' ? 'M5 6l7 6-7 6zM13 6l7 6-7 6z' : 'M19 6l-7 6 7 6zM11 6l-7 6 7 6z'} />
  </svg>
);

/** «Más rápido · 1,5×» o «Más lento · 0,5×», arriba, mientras no va a velocidad normal. */
export function PastillaVelocidad({ velocidad }: { velocidad: number }) {
  const lento = velocidad === VELOCIDAD_LENTA;
  return (
    <span className="cw-des__rapido" aria-hidden="true">
      {lento ? <Icono nombre="reloj" tamano={20} /> : <Flechas hacia="adelante" tamano={18} />}
      {`${lento ? 'Más lento' : 'Más rápido'} · ${textoVelocidad(velocidad)}`}
    </span>
  );
}

/** Cuánto lleva saltado con los toques en un costado: «5 s atrás», «10 s adelante». */
export const SenalToque = ({ lado, segundos }: { lado: 'atras' | 'adelante'; segundos: number }) => (
  <span className={`cw-des__senal cw-des__senal--${lado}`} aria-hidden="true">
    <Flechas hacia={lado} tamano={34} />
    {`${segundos} s ${lado === 'atras' ? 'atrás' : 'adelante'}`}
  </span>
);

/** Cuánto se corre el dedo para que sea arrastrar la barra y no un toque en ella. */
const EMPIEZA = 4;
/** El video sigue al dedo, pero no a cada píxel. */
const CADA_MS = 120;
/** Lo que la barra deja a cada lado dentro de la zona que se toca. */
const MARGEN = 20;

/**
 * La barra de avance. Delgada mientras reproduce; en pausa crece y muestra la bolita. Se toca o se arrastra para ir a
 * cualquier parte; si el dedo sube o baja, no es con ella: la persona está pasando de video (`useDeslizar`).
 */
export function BarraAvance({ avance, dura, gruesa, alArrastrar, alLlevar, alSumar }: { avance: number; dura: number; gruesa: boolean; alArrastrar: (si: boolean) => void; alLlevar: (fraccion: number) => void; alSumar: (segundos: number) => void }) {
  const [dedo, setDedo] = useState<number | null>(null);
  const [arrastra, setArrastra] = useState(false);
  const toma = useRef<{ id: number; x: number; y: number; ultimo: number; va: boolean } | null>(null);
  const reloj = useRef<number | undefined>(undefined);
  const espera = useRef<number | undefined>(undefined);
  useEffect(
    () => () => {
      window.clearTimeout(reloj.current);
      window.clearTimeout(espera.current);
    },
    [],
  );

  const llevar = (e: PointerEvent<HTMLElement>, yaMismo: boolean) => {
    const caja = e.currentTarget.getBoundingClientRect();
    const f = fraccionEnBarra(e.clientX - caja.left, caja.width, MARGEN);
    setDedo(f);
    const t = toma.current;
    if (!t) return;
    const lleva = () => {
      t.ultimo = Date.now();
      alLlevar(f);
    };
    // Si va muy seguido, espera: así la imagen queda donde el dedo se detuvo.
    const falta = yaMismo ? 0 : CADA_MS - (Date.now() - t.ultimo);
    window.clearTimeout(espera.current);
    if (falta > 0) espera.current = window.setTimeout(lleva, falta);
    else lleva();
  };
  const acabar = (e: PointerEvent<HTMLElement>, cuenta: boolean) => {
    const t = toma.current;
    if (t?.id !== e.pointerId) return;
    window.clearTimeout(espera.current);
    if (cuenta) llevar(e, true);
    toma.current = null;
    if (t.va) {
      e.stopPropagation();
      setArrastra(false);
      alArrastrar(false);
    }
    // El reproductor tarda un momento en decir el segundo nuevo: mientras tanto la bolita no se devuelve.
    window.clearTimeout(reloj.current);
    reloj.current = window.setTimeout(() => setDedo(null), 400);
  };
  const tecla = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    alSumar(e.key === 'ArrowLeft' ? -SEGUNDOS_SALTO : SEGUNDOS_SALTO);
  };

  const va = dedo ?? avance;
  const parte = `${Math.round(va * 1000) / 10}%`;
  return (
    <>
      {arrastra && (
        <p className="cw-des__tiempo" aria-hidden="true">
          {duracion(va * dura)} <small>/ {duracion(dura)}</small>
        </p>
      )}
      <div
        className={`cw-des__barra${arrastra ? ' is-arrastra' : gruesa ? ' is-gruesa' : ''}`}
        role="slider"
        tabIndex={0}
        aria-label="Avance del video"
        aria-valuemin={0}
        aria-valuemax={Math.round(dura)}
        aria-valuenow={Math.round(va * dura)}
        aria-valuetext={`${Math.round(va * dura)} de ${Math.round(dura)} segundos`}
        onKeyDown={tecla}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          window.clearTimeout(reloj.current);
          toma.current = { id: e.pointerId, x: e.clientX, y: e.clientY, ultimo: 0, va: false };
        }}
        onPointerMove={(e) => {
          const t = toma.current;
          if (t?.id !== e.pointerId) return;
          if (!t.va) {
            const dx = Math.abs(e.clientX - t.x);
            const dy = Math.abs(e.clientY - t.y);
            if (dy > 2 * EMPIEZA && dy > dx) toma.current = null;
            if (dx < EMPIEZA || dy > dx) return;
            t.va = true;
            e.currentTarget.setPointerCapture?.(e.pointerId);
            setArrastra(true);
            alArrastrar(true);
          }
          e.stopPropagation();
          llevar(e, false);
        }}
        onPointerUp={(e) => acabar(e, true)}
        onPointerCancel={(e) => acabar(e, false)}
      >
        <span className="cw-des__avance">
          <span style={{ width: parte }} />
          <i style={{ left: parte }} />
        </span>
      </div>
    </>
  );
}

/** `gesto`: «Dos toques». `nota`: letra pequeña debajo. */
function Columna({ icono, gesto, hace, manten, nota }: { icono: ReactNode; gesto: string; hace: string; manten?: string; nota?: string }) {
  return (
    <li>
      {icono}
      <p>
        {gesto} <b>{hace}</b>
      </p>
      {manten && (
        <p>
          Mantén <b>{manten}</b>
        </p>
      )}
      {nota && <small>{nota}</small>}
    </li>
  );
}

/** La primera vez que abre Descubrir: qué hace cada parte de la pantalla. Cualquier toque la cierra y no vuelve. */
export const AyudaToques = ({ alCerrar }: { alCerrar: () => void }) => (
  <div className="cw-des__ayuda" role="group" aria-label="Así manejas el video" onClick={alCerrar}>
    <h2>Así manejas el video</h2>
    <ul>
      <Columna icono={<Flechas hacia="atras" tamano={36} />} gesto="Dos toques" hace={`${SEGUNDOS_SALTO} s atrás`} manten="Más lento" />
      <Columna icono={<Icono nombre="reproducir" tamano={32} />} gesto="Un toque" hace="Pausa o sigue" nota="En cualquier parte" />
      <Columna icono={<Flechas hacia="adelante" tamano={36} />} gesto="Dos toques" hace={`${SEGUNDOS_SALTO} s adelante`} manten="Al doble" />
    </ul>
    <button type="button">Entendido</button>
    <p>Arrastra la barra para ir a otra parte</p>
  </div>
);
