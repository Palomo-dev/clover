'use client';

/**
 * Compra (C5 a C7): cabecera con pasos, reloj de la reserva y resumen (tableros Ingreso, Codigo, Datos y Pago).
 * Estilos en `compra.css`.
 */
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  fechaHora,
  nombreLoteria,
  pesos,
  reservaPorVencer,
  segundosRestantes,
  temporizador,
  temporizadorHablado,
  type Reserva,
  type Rifa,
  type Rifador,
} from '@clover/datos-compradores';
import { CabeceraCelular, Firma, Icono, Pie, useSalirCompra } from '@/locales';
import { Esqueleto, FotoRifa } from '@/locales/kit';
import { SelloYFrase } from './comun';

/** Segundos que le quedan a la reserva (derivados de la hora). Llama `alVencer` una sola vez al llegar a cero. */
export function useSegundos(vence: string | undefined, alVencer?: () => void): number | null {
  const [ahora, setAhora] = useState(() => new Date());
  const avisado = useRef<string | null>(null);
  const alVencerRef = useRef(alVencer);
  useEffect(() => {
    alVencerRef.current = alVencer;
  }, [alVencer]);
  useEffect(() => {
    if (!vence) return;
    const t = window.setInterval(() => setAhora(new Date()), 1000);
    return () => window.clearInterval(t);
  }, [vence]);
  const seg = vence ? segundosRestantes(vence, ahora) : null;
  useEffect(() => {
    if (seg === 0 && vence && avisado.current !== vence) {
      avisado.current = vence;
      alVencerRef.current?.();
    }
  }, [seg, vence]);
  return seg;
}

/** Anuncia una vez, al cruzar 01:00, que la reserva está por vencer (el texto ya no cambia después). */
function AnuncioPorVencer({ seg }: { seg: number }) {
  return (
    <span className="cl-oculto" aria-live="assertive">
      {seg <= 60 ? 'Queda menos de un minuto de tu reserva.' : ''}
    </span>
  );
}

/** Reloj de la cabecera de compra: píldora Menta con «08:55», y ámbar cuando se está acabando. */
export function RelojReserva({ seg }: { seg: number }) {
  return (
    <span className={`cw-reloj${reservaPorVencer(seg) ? ' is-por-vencer' : ''}`} role="timer" aria-label={`Tu reserva vence en ${temporizadorHablado(seg)}`}>
      <Icono nombre="reloj" tam={20} />
      <span aria-hidden="true">{temporizador(seg)}</span>
    </span>
  );
}

/** «Tu reserva vence en 09:22», en tarjeta (C6). Ámbar cuando se está acabando. */
export function TarjetaReloj({ seg }: { seg: number }) {
  return (
    <div className={`cw-vence${reservaPorVencer(seg) ? ' is-por-vencer' : ''}`} role="timer" aria-label={`Tu reserva vence en ${temporizadorHablado(seg)}`}>
      <p aria-hidden="true">
        <b>Tu reserva vence en</b>
        <span>Después, los números quedan libres</span>
      </p>
      <strong aria-hidden="true">{temporizador(seg)}</strong>
    </div>
  );
}

const PASOS = ['Números', 'Tus datos', 'Pago'] as const;

/**
 * Marco de compra (C5 y C6), sin menú: firma, los tres pasos, el reloj de la reserva y la salida.
 * En tableta la firma es el símbolo y «Salir» va corto; en celular, la cabecera de paso de la app.
 * `alSalir` reemplaza el diálogo «¿Salir de la compra?» cuando ya no hay reserva (menor de edad).
 */
export function MarcoCompraF1({
  paso,
  reserva,
  seg,
  children,
  celular,
  alSalir,
}: {
  paso: 1 | 2 | 3;
  reserva?: Reserva;
  seg?: number | null;
  children: ReactNode;
  celular: { titulo?: string; atras?: string | (() => void) };
  alSalir?: () => void;
}) {
  const { abrir, dialogo } = useSalirCompra(reserva);
  const reloj = typeof seg === 'number' ? <RelojReserva seg={seg} /> : null;
  return (
    <div className="cw-raiz cw-f1-compra-raiz">
      <div className="cw-cabeza-fija">
        <header className="cw-paga cw-solo-escritorio">
          <span className="cw-paga__firma">
            <Firma className="cw-paga__firma-larga" />
            <Firma simbolo className="cw-paga__firma-corta" />
          </span>
          <ol className="cw-paga__pasos" aria-label="Pasos de la compra">
            {PASOS.map((p, i) => {
              const hecho = i + 1 < paso;
              return (
                <li key={p} className={hecho ? 'is-hecho' : undefined} aria-current={i + 1 === paso ? 'step' : undefined}>
                  <i aria-hidden="true">{hecho ? <Icono nombre="check" tam={16} /> : i + 1}</i>
                  {p}
                  {hecho && <span className="cl-oculto"> (hecho)</span>}
                </li>
              );
            })}
          </ol>
          <div className="cw-paga__lado">
            {reloj}
            <button type="button" className="cl-btn cl-btn--texto" aria-label="Salir de la compra" onClick={alSalir ?? abrir}>
              Salir<span className="cw-paga__resto"> de la compra</span>
            </button>
          </div>
        </header>
        {/* Con números guardados, volver es salir de la compra: se pregunta antes de liberarlos. */}
        <CabeceraCelular
          titulo={celular.titulo}
          atras={reserva && !alSalir && typeof celular.atras === 'string' ? abrir : celular.atras}
          acciones={reloj ?? undefined}
        />
      </div>
      <main id="contenido">{children}</main>
      {typeof seg === 'number' && <AnuncioPorVencer seg={seg} />}
      <div className="cw-solo-escritorio">
        <Pie />
      </div>
      {!alSalir && dialogo}
    </div>
  );
}

/** Pasos del ingreso en celular: tres segmentos y «Paso 2 de 3». */
export function PasosMovil({ paso }: { paso: 1 | 2 | 3 }) {
  return (
    <div className="cw-pasos cw-solo-celular">
      <div aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <span key={i} className={i > paso ? 'is-pendiente' : undefined} />
        ))}
      </div>
      <p>Paso {paso} de 3</p>
    </div>
  );
}

/** Foto, nombre de la rifa y una línea de apoyo. */
export function CabezaResumen({ rifa, apoyo, enlace }: { rifa: Rifa; /** El rifador, o la fecha del sorteo. */ apoyo: string; enlace?: boolean }) {
  const dentro = (
    <>
      <span className="cw-rifa-corta__foto">
        <FotoRifa rifa={rifa} />
      </span>
      <span>
        <b>{rifa.nombre}</b>
        <small>{apoyo}</small>
      </span>
    </>
  );
  return enlace ? (
    <Link className="cw-rifa-corta" href={`/rifas/${rifa.id}`}>
      {dentro}
    </Link>
  ) : (
    <div className="cw-rifa-corta">{dentro}</div>
  );
}

/** Resumen al lado del ingreso y del registro: la rifa, sus datos, los números y el total. */
export function ResumenCompra({ rifa, rifador, numeros }: { rifa: Rifa; rifador: Rifador; numeros: string[] }) {
  return (
    <>
      <div className="cw-tarjeta cw-com-resumen">
        <CabezaResumen rifa={rifa} apoyo={rifador.nombre} />
        <dl>
          <div>
            <dt>Sorteo</dt>
            <dd>{fechaHora(rifa.fechaSorteo)}</dd>
          </div>
          <div>
            <dt>{rifa.loteria ? 'Lotería' : 'Se elige con'}</dt>
            <dd>{nombreLoteria(rifa.loteria)}</dd>
          </div>
          <div>
            <dt>Precio por boleto</dt>
            <dd>{pesos(rifa.precioBoleto, rifa.moneda)}</dd>
          </div>
        </dl>
        <div className="cw-com-resumen__pie">
          <NumerosCompra numeros={numeros} />
          <p>
            <span>Total</span>
            <b>{pesos(rifa.precioBoleto * numeros.length, rifa.moneda)}</b>
          </p>
        </div>
      </div>
      <SelloYFrase rifa={rifa} />
    </>
  );
}

/** Los números de la compra, en fichas negras (o Trébol sobre negro). */
export function NumerosCompra({ numeros, sobreNegro }: { numeros: string[]; sobreNegro?: boolean }) {
  return (
    <ul className="cw-com-numeros" aria-label="Tus números">
      {numeros.map((n) => (
        <li key={n} className={`cl-numero ${sobreNegro ? 'is-ganador' : 'is-seleccionado'}`}>
          {n}
        </li>
      ))}
    </ul>
  );
}

/** Silueta del resumen mientras se lee la reserva. */
export function ResumenCargando({ alto = 380 }: { alto?: number }) {
  return (
    <div aria-busy="true">
      <span className="cl-oculto" role="status">
        Cargando
      </span>
      <Esqueleto alto={alto} />
    </div>
  );
}
