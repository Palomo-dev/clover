'use client';

/**
 * R1 · Bienvenida y requisitos (diseno/rweb/src/R1-1440.html, R1-390.html y R1-390-desplazada.html).
 * Las cifras salen de `obtenerReglas()` y del ejemplo calculado con sus porcentajes.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { aplicarPorcentaje, formatearCantidad, formatearPesos, formatearPorcentaje, type ReglasRifa } from '@clover/datos-rifadores';
import { useDatos } from '@/datos/proveedor';
import { Icono } from '@/locales/icono';
import { MarcoEntrada } from '@/locales/marcos';
import { InvitaApp, YaTienesCuenta } from './comun';

/** Ejemplo de la moto (rifa/f4.md §R1 zona 3): 1.000 boletos a $ 80.000 y cierre con 900 vendidos. */
const EJEMPLO = { boletos: 1000, precio: 80_000, vendidosAlCierre: 900 };

interface Cifras {
  derechos: string;
  minimo: string;
  rifasMes: string;
  dias: string;
  total: string;
  adelanto: string;
  premioMinimo: string;
  cierre: string;
  devolucion: string;
}

function cifras(r: ReglasRifa): Cifras {
  const total = EJEMPLO.boletos * EJEMPLO.precio;
  const cierre = EJEMPLO.vendidosAlCierre * EJEMPLO.precio;
  const derechos = aplicarPorcentaje(total, r.porcentajes.derechos.valor);
  return {
    derechos: formatearPorcentaje(r.porcentajes.derechos.valor),
    minimo: formatearPorcentaje(r.porcentajes.premioMinimo.valor),
    rifasMes: String(r.rifasPorMes),
    dias: String(r.diasMinimosSorteo),
    total: formatearPesos(total),
    adelanto: formatearPesos(derechos),
    premioMinimo: formatearPesos(aplicarPorcentaje(total, r.porcentajes.premioMinimo.valor)),
    cierre: formatearPesos(cierre),
    devolucion: formatearPesos(derechos - aplicarPorcentaje(cierre, r.porcentajes.derechos.valor)),
  };
}

const N = ({ children }: { children: ReactNode }) => <span className="w4-n">{children}</span>;

interface Regla {
  num: string;
  icono: string;
  texto: (c: Cifras | null) => ReactNode;
  porque: string;
}

const REGLAS: Regla[] = [
  {
    num: '01',
    icono: 'derechos-pagados',
    texto: (c) => (
      <>
        Pagas por adelantado el <N>{c?.derechos ?? '—'}</N> del total de boletos que emites.
      </>
    ),
    porque: 'Son los derechos de explotación que exige la ley. Si no vendes todo, al cerrar te devolvemos la diferencia.',
  },
  {
    num: '02',
    icono: 'premio',
    texto: (c) => (
      <>
        El premio vale al menos el <N>{c?.minimo ?? '—'}</N> de ese total.
      </>
    ),
    porque: 'Así quien compra sabe que el premio está a la altura de lo que se recauda.',
  },
  {
    num: '03',
    icono: 'fecha',
    texto: (c) => (
      <>
        Puedes enviar a revisión máximo <N>{c?.rifasMes ?? '—'}</N> rifas al mes.
      </>
    ),
    porque: 'Lo pone la ley. Cuentan por el mes en que envías cada rifa a revisión.',
  },
  {
    num: '04',
    icono: 'factura',
    texto: () => 'El premio es nuevo y tiene factura a tu nombre. Nunca dinero ni bienes usados.',
    porque: 'Así comprobamos que el premio existe y es tuyo antes de vender el primer boleto.',
  },
  {
    num: '05',
    icono: 'sorteo',
    texto: (c) => (
      <>
        El sorteo es a más de <N>{c?.dias ?? '—'}</N> días desde que creas la rifa.
      </>
    ),
    porque: 'Da tiempo para revisar, tramitar la autorización y vender sin afanes.',
  },
  {
    num: '06',
    icono: 'poliza',
    texto: () => 'Tomas una póliza por el valor del premio.',
    porque: 'Si algo impide entregarlo, la aseguradora responde ante el ganador.',
  },
];

const TEN_A_MANO: { icono: string; texto: ReactNode }[] = [
  { icono: 'cedula', texto: 'Tu cédula original. Si es una empresa, la del representante legal.' },
  { icono: 'documento', texto: 'Si es una empresa: NIT y certificado de Cámara de Comercio.' },
  { icono: 'banco', texto: 'La certificación de una cuenta bancaria a tu nombre o al de tu empresa.' },
  {
    icono: 'reloj',
    texto: (
      <>
        Unos <N>10</N> minutos y buena luz para las fotos.
      </>
    ),
  },
];

function TenAMano({ movil }: { movil?: boolean }) {
  return (
    <div className={`w4-mano${movil ? ' w4-mano--m' : ''}`}>
      <h2 className="cl-h3">Ten a mano</h2>
      <ul>
        {TEN_A_MANO.map((f) => (
          <li key={f.icono}>
            <Icono nombre={f.icono} tamano={20} />
            <span>{f.texto}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Intro({ movil }: { movil?: boolean }) {
  return (
    <>
      <p className="w4-pie w4-mayus w4-g300" style={movil ? { marginTop: 24 } : undefined}>
        PARA RIFADORES
      </p>
      <h1 className="cl-h1" style={movil ? { marginTop: 12 } : undefined}>
        Rifas legales.
        <br />
        Reglas claras.
      </h1>
      <p className={`cl-cuerpo${movil ? ' w4-g300' : ''}`} style={movil ? { marginTop: 16 } : undefined}>
        Antes de empezar, conoce lo que pide la ley en Colombia. Estas reglas te protegen a ti y a quienes te compran.
      </p>
      <p className="w4-pie w4-g400" style={movil ? { marginTop: 12 } : undefined}>
        Creas la cuenta una vez. Después, cada rifa la revisamos contigo antes de publicarla.
      </p>
    </>
  );
}

function Encabezado({ movil }: { movil?: boolean }) {
  return (
    <>
      <h2 className="cl-h2">Seis reglas para cada rifa</h2>
      <p className="cl-cuerpo cl-texto-2" style={movil ? { marginTop: 8 } : undefined}>
        Son de la ley de juegos de suerte y azar. Te las mostramos todas antes de que pagues algo.
      </p>
    </>
  );
}

function EjemploEscritorio({ c }: { c: Cifras | null }) {
  return (
    <div className="w4-ejemplo">
      <p className="w4-rotulo">EJEMPLO: LA RIFA DE UNA MOTO</p>
      <div className="w4-ejemplo__celdas">
        <div className="w4-ejemplo__celda">
          <p>
            <N>{formatearCantidad(EJEMPLO.boletos)}</N> boletos a <N>{formatearPesos(EJEMPLO.precio)}</N>
          </p>
          <p className="w4-pie cl-texto-2">Total emitido</p>
        </div>
        <div className="w4-ejemplo__celda">
          <p>
            Pagas por adelantado (<N>{c?.derechos ?? '—'}</N>)
          </p>
        </div>
        <div className="w4-ejemplo__celda">
          <p>
            El premio debe valer al menos (<N>{c?.minimo ?? '—'}</N>)
          </p>
        </div>
        <p className="w4-dato20">{c?.total ?? '—'}</p>
        <p className="w4-dato20">{c?.adelanto ?? '—'}</p>
        <p className="w4-dato20">{c?.premioMinimo ?? '—'}</p>
      </div>
      <hr className="w4-sep" />
      <Cierre c={c} />
      <p className="w4-pie cl-texto-2">Además pagas la comisión de Clover y la póliza. Antes de pagar ves cada valor en el simulador.</p>
    </div>
  );
}

function Cierre({ c }: { c: Cifras | null }) {
  return (
    <p>
      Si al cierre vendes <N>{formatearCantidad(EJEMPLO.vendidosAlCierre)}</N> boletos, los derechos se calculan sobre <N>{c?.cierre ?? '—'}</N> y te devolvemos{' '}
      <N>{c?.devolucion ?? '—'}</N>.
    </p>
  );
}

function EjemploMovil({ c }: { c: Cifras | null }) {
  return (
    <div className="w4-ejemplo w4-ejemplo--m">
      <p className="w4-rotulo">EJEMPLO: LA RIFA DE UNA MOTO</p>
      <div className="w4-ej-fila">
        <div>
          <p>
            <N>{formatearCantidad(EJEMPLO.boletos)}</N> boletos a <N>{formatearPesos(EJEMPLO.precio)}</N>
          </p>
          <p className="w4-pie cl-texto-2">Total emitido</p>
        </div>
        <span className="cl-dato">{c?.total ?? '—'}</span>
      </div>
      <div className="w4-ej-fila">
        <p>
          Pagas por adelantado (<N>{c?.derechos ?? '—'}</N>)
        </p>
        <span className="cl-dato">{c?.adelanto ?? '—'}</span>
      </div>
      <div className="w4-ej-fila">
        <p>
          El premio debe valer al menos (<N>{c?.minimo ?? '—'}</N>)
        </p>
        <span className="cl-dato">{c?.premioMinimo ?? '—'}</span>
      </div>
      <hr className="w4-sep" />
      <Cierre c={c} />
      <p className="w4-pie cl-texto-2">Además pagas la comisión de Clover y la póliza. Antes de pagar ves cada valor en el simulador.</p>
    </div>
  );
}

function Accion({ movil }: { movil?: boolean }) {
  return movil ? (
    <div className="w4-franja r4-movil">
      <Link className="cl-btn" href="/registro">
        Crear cuenta
      </Link>
      <YaTienesCuenta />
    </div>
  ) : (
    <div className="w4-accion" style={{ marginTop: 32 }}>
      <Link className="cl-btn" href="/registro">
        Crear cuenta
      </Link>
      <YaTienesCuenta />
    </div>
  );
}

export function Bienvenida() {
  const reglas = useDatos((r) => r.obtenerReglas(), []);
  const c = reglas.estado === 'listo' ? cifras(reglas.datos) : null;

  const marca = (
    <div className="w4-r1-negro">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="w4-firma" style={{ width: 128 }} src="/marca/clover_horizontal_negativo_sinfondo.svg" alt="Clover" />
      <div className="w4-r1-intro">
        <Intro />
      </div>
      <TenAMano />
      <div className="w4-r1-pie">
        <a href="#reglas-completas">Lee las reglas completas</a>
        <p className="w4-pie w4-g400">
          Solo mayores de <N>18</N> años pueden crear rifas o comprar boletos.
        </p>
      </div>
    </div>
  );

  return (
    <MarcoEntrada marca={marca} claseTrabajo="w4-trabajo r4-trabajo r4-sin-cabecera">
      {/* Escritorio: reglas en 2 × 3 y el ejemplo en tres celdas */}
      <div className="w4-r1-blanco r4-escritorio">
        <div className="w4-encabezado">
          <Encabezado />
        </div>
        <div className="w4-reglas">
          {[0, 2, 4].map((i) => (
            <div key={i} className="w4-reglas__fila">
              {REGLAS.slice(i, i + 2).map((r) => (
                <div key={r.num} className="w4-regla">
                  <div className="w4-regla__cabeza">
                    <span className="cl-icono-caja">
                      <Icono nombre={r.icono} tamano={20} />
                    </span>
                    <span className="w4-regla__num">{r.num}</span>
                  </div>
                  <p className="w4-regla__texto">{r.texto(c)}</p>
                  <p className="w4-regla__porque">{r.porque}</p>
                </div>
              ))}
            </div>
          ))}
        </div>
        <EjemploEscritorio c={c} />
        <Accion />
      </div>

      {/* Celular web: abre en negativo y las reglas suben en la hoja blanca */}
      <section className="w4-r1m r4-r1m r4-movil" aria-label="Bienvenida y requisitos">
        <div className="w4-r1m__negro cl-negativo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/clover_horizontal_negativo_sinfondo.svg" alt="Clover" />
          <Intro movil />
          <a className="w4-r1m__desliza w4-pie" href="#reglas">
            <Icono nombre="abajo" tamano={20} className="r4-blanco" />
            Desliza para ver las reglas
          </a>
        </div>
        <div className="w4-r1m__hoja r4-hoja" id="reglas">
          <Encabezado movil />
          <ol className="w4-reglas-m">
            {REGLAS.map((r) => (
              <li key={r.num} className="w4-regla-m">
                <div className="w4-regla-m__lado">
                  <span className="cl-icono-caja">
                    <Icono nombre={r.icono} tamano={20} />
                  </span>
                  <span className="w4-regla__num">{r.num}</span>
                </div>
                <div className="w4-regla">
                  <p className="w4-regla__texto">{r.texto(c)}</p>
                  <p className="w4-regla__porque">{r.porque}</p>
                </div>
              </li>
            ))}
          </ol>
          <EjemploMovil c={c} />
          <TenAMano movil />
          <div className="w4-pila-12" style={{ marginTop: 20 }}>
            <a className="w4-enlace" href="#reglas-completas" style={{ alignSelf: 'flex-start' }}>
              Lee las reglas completas
            </a>
            <p className="w4-pie cl-texto-2">
              Solo mayores de <N>18</N> años pueden crear rifas o comprar boletos.
            </p>
          </div>
          <InvitaApp estilo={{ marginTop: 20 }} />
        </div>
        <Accion movil />
      </section>
    </MarcoEntrada>
  );
}
