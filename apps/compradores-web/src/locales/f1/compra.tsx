'use client';

/**
 * Compra (C4 a C8): navegación reducida con pasos, temporizadores de la reserva y resumen de compra,
 * con el marcado de las mesas `diseno/cweb/f1/C5-1440.html` y `C6-1440.html`.
 */
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  DURACION_RESERVA_MS,
  fechaHora,
  nombreLoteria,
  pesos,
  reservaPorVencer,
  segundosRestantes,
  temporizador,
  temporizadorHablado,
  type Comprador,
  type Reserva,
  type Rifa,
  type Rifador,
} from '@clover/datos-compradores';
import { BandaEnsayo, CabeceraCelular, Firma, Icono, Responsable, useSalirCompra } from '@/locales';
import { ensayo } from '@/datos/proveedor';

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

/** Temporizador compacto de la navegación reducida: ícono reloj y «08:55». */
export function RelojReserva({ seg }: { seg: number }) {
  const porVencer = reservaPorVencer(seg);
  return (
    <span
      className={`cw-f1-reloj${porVencer ? ' is-por-vencer' : ''}`}
      role="timer"
      aria-label={`Tu reserva vence en ${temporizadorHablado(seg)}`}
    >
      <Icono nombre={porVencer ? 'alerta' : 'reloj'} />
      <span aria-hidden="true">{temporizador(seg)}</span>
    </span>
  );
}

function listaNumeros(numeros: string[]): string {
  if (numeros.length <= 1) return numeros[0] ?? '';
  return `${numeros.slice(0, -1).join(', ')} y ${numeros[numeros.length - 1]}`;
}

/** Temporizador de reserva compacto: «Reservamos el 0427 por 08:55». */
export function TemporizadorCorto({ seg, numeros }: { seg: number; numeros: string[] }) {
  const porVencer = reservaPorVencer(seg);
  return (
    <div className={`cw-f1-temporizador-s${porVencer ? ' is-por-vencer' : ''}`}>
      <Icono nombre={porVencer ? 'alerta' : 'boleto'} />
      <span>
        {numeros.length > 1 ? `Reservamos el ${listaNumeros(numeros)} por` : `Reservamos el ${numeros[0] ?? ''} por`}
      </span>
      <b role="timer" aria-label={`${temporizadorHablado(seg)}`}>
        {temporizador(seg)}
      </b>
      <AnuncioPorVencer seg={seg} />
    </div>
  );
}

/** Temporizador de reserva completo (C6): tiempo grande, barra negra que se vacía y explicación. */
export function TemporizadorCompleto({ seg }: { seg: number }) {
  const porVencer = reservaPorVencer(seg);
  const lleno = Math.max(0, Math.min(100, Math.round((seg * 1000 * 100) / DURACION_RESERVA_MS)));
  return (
    <div className={`cw-f1-temporizador${porVencer ? ' is-por-vencer' : ''}`} role="timer" aria-label={`Tu reserva vence en ${temporizadorHablado(seg)}`}>
      <p className="cl-pie cl-texto-2">
        {porVencer && <Icono nombre="alerta" tam={16} />}
        Tu reserva vence en
      </p>
      <p className="cw-f1-mono28 cw-f1-m4" aria-hidden="true">
        {temporizador(seg)}
      </p>
      <div className="cw-f1-barra-tiempo cw-f1-m8" aria-hidden="true">
        <span style={{ width: `${lleno}%` }} />
      </div>
      <p className="cl-cuerpo cl-texto-2 cw-f1-m8">
        {porVencer
          ? 'Termina el pago ahora. Si el tiempo se acaba, tus números se liberan.'
          : 'Si no pagas antes, tus números vuelven a estar disponibles.'}
      </p>
      <AnuncioPorVencer seg={seg} />
    </div>
  );
}

const PASOS = ['Números', 'Tus datos', 'Pago'] as const;

/**
 * Navegación reducida de compra (C5, C6 y C8 en escritorio) y encabezado de paso en celular.
 * `alSalir` reemplaza el diálogo «¿Salir de la compra?» (C8: ya no hay reserva).
 */
export function MarcoCompraF1({
  paso,
  reserva,
  seg,
  children,
  celular,
  alSalir,
  bandaEnsayo,
}: {
  paso: 1 | 2 | 3;
  reserva?: Reserva;
  seg?: number | null;
  children: ReactNode;
  celular: { titulo?: string; atras?: string | (() => void); acciones?: ReactNode; cerrar?: () => void };
  alSalir?: () => void;
  bandaEnsayo?: boolean;
}) {
  const { abrir, dialogo } = useSalirCompra(reserva);
  return (
    <div className="cw-raiz cw-f1-compra-raiz">
      <div className="cw-cabeza-fija">
        {(ensayo || bandaEnsayo) && <BandaEnsayo />}
        <header className="cw-nav cw-nav--compra cw-f1-nav-compra cw-solo-escritorio">
          <div className="cw-contenedor">
            <span className="cw-nav__logo">
              <Firma />
            </span>
            <ol className="cw-f1-pasos" aria-label="Pasos de la compra">
              {PASOS.map((p, i) => (
                <li key={p} className={i + 1 < paso ? 'is-hecho' : undefined} aria-current={i + 1 === paso ? 'step' : undefined}>
                  <span>
                    {i + 1 < paso && <Icono nombre="check" />}
                    {p}
                    {i + 1 < paso && <span className="cl-oculto"> (hecho)</span>}
                  </span>
                </li>
              ))}
            </ol>
            <div className="cw-nav__lado">
              {typeof seg === 'number' && <RelojReserva seg={seg} />}
              <button type="button" className="cl-btn cl-btn--texto" onClick={alSalir ?? abrir}>
                Salir de la compra
              </button>
            </div>
          </div>
        </header>
        {celular.cerrar ? (
          <header className="cw-f1-cabecera-cerrar cw-f1-solo-movil">
            <button className="cl-btn-icono" type="button" aria-label="Cerrar" onClick={celular.cerrar}>
              <Icono nombre="cerrar" />
            </button>
          </header>
        ) : (
          <CabeceraCelular titulo={celular.titulo} atras={celular.atras} acciones={celular.acciones} />
        )}
      </div>
      <main id="contenido">{children}</main>
      {!alSalir && dialogo}
    </div>
  );
}

/** Pasos con avance de celular: tres segmentos y «Paso 3 de 3». */
export function PasosMovil({ paso }: { paso: 1 | 2 | 3 }) {
  return (
    <div className="cw-f1-pasos-movil cw-f1-solo-movil">
      <div aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <span key={i} className={i > paso ? 'is-pendiente' : undefined} />
        ))}
      </div>
      <p className="cw-f1-mono12 cl-texto-2">Paso {paso} de 3</p>
    </div>
  );
}

/** Rifa (nombre y rifador) del resumen de compra. */
export function CabezaResumen({ rifa, rifador, enlace }: { rifa: Rifa; rifador: Rifador; enlace?: boolean }) {
  if (enlace) {
    return (
      <Link className="cw-f1-resumen-rifa" href={`/rifas/${rifa.id}`}>
        <span className="cl-foto">
          <Icono nombre="premio" />
        </span>
        <span className="cw-f1-col">
          <span className="cl-h3">{rifa.nombre}</span>
          <span className="cl-pie cl-texto-2">{rifador.nombre}</span>
        </span>
      </Link>
    );
  }
  return (
    <div className="cw-f1-col">
      <p className="cl-h3">{rifa.nombre}</p>
      <p className="cl-pie cl-texto-2">{rifador.nombre}</p>
    </div>
  );
}

/** Filas del resumen de compra (C5, C6): sorteo, lotería, números, precio, cantidad y total. */
export function FilasResumen({ rifa, numeros, className }: { rifa: Rifa; numeros: string[]; className?: string }) {
  return (
    <dl className={['cw-f1-filas', className ?? ''].filter(Boolean).join(' ')}>
      <div>
        <dt>Sorteo</dt>
        <dd>{fechaHora(rifa.fechaSorteo)}</dd>
      </div>
      <div>
        <dt>Lotería</dt>
        <dd>{nombreLoteria(rifa.loteria)}</dd>
      </div>
      <div className="cw-f1-fila-numeros">
        <dt>Tus números</dt>
        <dd>
          <span className="cw-f1-chips-num cw-f1-chips-num--derecha">
            {numeros.map((n) => (
              <span key={n} className="cw-f1-chip-num cw-f1-chip-num--fijo">
                {n}
              </span>
            ))}
          </span>
        </dd>
      </div>
      <div>
        <dt>Precio por boleto</dt>
        <dd>{pesos(rifa.precioBoleto)}</dd>
      </div>
      <div>
        <dt>Cantidad</dt>
        <dd>{numeros.length}</dd>
      </div>
      <div className="cw-f1-total">
        <dt>Total</dt>
        <dd className="cw-f1-mono20">{pesos(rifa.precioBoleto * numeros.length)}</dd>
      </div>
    </dl>
  );
}

/** «El boleto queda a nombre de Laura Restrepo · C.C. terminada en 4821.» */
export function TitularBoleto({ comprador, className }: { comprador: Comprador | null; className?: string }) {
  if (!comprador?.nombre.trim()) return null;
  return (
    <p className={['cl-pie cl-texto-2', className ?? ''].filter(Boolean).join(' ')}>
      El boleto queda a nombre de {comprador.nombre} {comprador.apellido} · C.C. terminada en {comprador.documentoTerminaEn}.
    </p>
  );
}

/** Línea de juego responsable dentro de un bloque con margen. */
export function ResponsableBloque({ className }: { className?: string }) {
  return (
    <div className={className ?? 'cw-f1-m12'}>
      <Responsable />
    </div>
  );
}
