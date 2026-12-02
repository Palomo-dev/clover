'use client';

/**
 * R14 · Mapa de números. Bloques contados por el repositorio (`obtenerBloques`, el total entre 10)
 * y un tramo de 100 números abierto (`obtenerMapa(rifaId, { desde, hasta })`). Con 1.000 boletos
 * cada bloque es un tramo, como en la mesa; con bloques grandes (100.000 boletos → 10.000 por
 * bloque) el bloque se abre por tramos de 100 y se busca un número (`obtenerNumero`).
 * Los estados se dicen con el vocabulario de la norma (A-10): Disponible, Reservado y Vendido en venta;
 * con las ventas cerradas, No vendido y Ganador (`estadoNorma`, de `mapa.ts`).
 */
import { useEffect, useState, type CSSProperties } from 'react';
import {
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearHora,
  numeroBoleto,
  type BloqueNumeros,
  type EstadoNumero,
  type Venta,
} from '@clover/datos-rifadores';
import { useRepositorio } from '@/datos/proveedor';
import { Icono } from '@/locales/icono';
import {
  bloqueDe,
  CLASE_ESTADO,
  contarEstados,
  estadoNorma,
  errorBuscador,
  etiquetaBloque,
  leerNumeroBuscado,
  rangoBloque,
  rangoEnTexto,
  resumenConteo,
  TAMANO_TRAMO,
  tamanoDeBloque,
  tramoDe,
  type EstadoNorma,
} from './mapa';

export interface OpcionesMapa {
  rifaId: string;
  total: number;
  cifras: number;
  bloques: BloqueNumeros[];
  ventasPorNumero: Map<number, Venta>;
  /** Número elegido al llegar (el de la venta más reciente). */
  numeroInicial: number | null;
  /** En celular el bloque llega abierto solo en la mesa «Bloque abierto». */
  abrirEnMovil: boolean;
  /** Clic en una celda vendida con comprador conocido (abre el panel en escritorio). */
  alElegirVendido?: (venta: Venta) => void;
  /** Ventas cerradas (A-10): lo no vendido pasa a «No vendido» y el boleto ganador vendido a «Ganador». */
  cierre?: { cerrada: boolean; ganador: number | null };
}

export type EstadoMapa = ReturnType<typeof useMapa>;

export function useMapa(o: OpcionesMapa) {
  const repo = useRepositorio();
  const { bloques, total, cifras } = o;
  const grande = bloques.length > 0 && tamanoDeBloque(bloques[0] as BloqueNumeros) > TAMANO_TRAMO;
  const inicioBloque = o.numeroInicial !== null ? bloqueDe(o.numeroInicial, bloques) : 0;
  const inicioTramo = o.numeroInicial !== null ? tramoDe(o.numeroInicial) : (bloques[0]?.desde ?? 0);

  const [abierto, setAbierto] = useState(inicioBloque);
  const [abiertoMovil, setAbiertoMovil] = useState<number | null>(o.abrirEnMovil ? inicioBloque : null);
  const [tramoDesde, setTramoDesde] = useState(inicioTramo);
  const [seleccion, setSeleccion] = useState<number | null>(o.numeroInicial);
  const [busqueda, setBusqueda] = useState('');
  const [error, setError] = useState('');
  const [tramo, setTramo] = useState<{ desde: number; estados: EstadoNumero[] } | null>(null);
  const [info, setInfo] = useState<{ numero: number; estado: EstadoNumero; comprador?: string } | null>(null);

  const tramoHasta = Math.min(total - 1, tramoDesde + TAMANO_TRAMO - 1);

  useEffect(() => {
    let vivo = true;
    repo.obtenerMapa(o.rifaId, { desde: tramoDesde, hasta: tramoHasta }).then(
      (m) => vivo && setTramo({ desde: m.desde, estados: m.estados }),
      () => vivo && setTramo({ desde: tramoDesde, estados: [] }),
    );
    return () => {
      vivo = false;
    };
  }, [repo, o.rifaId, tramoDesde, tramoHasta]);

  useEffect(() => {
    if (seleccion === null) return;
    let vivo = true;
    repo.obtenerNumero(o.rifaId, seleccion).then(
      (r) => vivo && setInfo(r),
      () => vivo && setInfo(null),
    );
    return () => {
      vivo = false;
    };
  }, [repo, o.rifaId, seleccion]);

  const cierre = o.cierre ?? { cerrada: false, ganador: null };
  const estadoDe = (n: number): EstadoNumero | undefined => (tramo && n >= tramo.desde && n < tramo.desde + tramo.estados.length ? tramo.estados[n - tramo.desde] : undefined);
  /** Estado con el vocabulario de la norma (A-10). */
  const normaDe = (n: number): EstadoNorma | undefined => {
    const e = estadoDe(n);
    return e ? estadoNorma(e, n, cierre) : undefined;
  };

  /** «N.º 0427 · Vendido · laura.r · 30/11/2026 · 09:12»; con las ventas cerradas, «N.º 0427 · Ganador · laura.r …» o «N.º 0055 · No vendido». */
  const detalle = (n: number): string => {
    const venta = o.ventasPorNumero.get(n);
    const crudo = estadoDe(n) ?? (info?.numero === n ? info.estado : undefined);
    if (!crudo) return formatearBoleto(n, cifras);
    const estado = estadoNorma(crudo, n, cierre);
    const conComprador = crudo === 'Vendido';
    if (conComprador && venta) return `${formatearBoleto(n, cifras)} · ${estado} · ${venta.comprador.alias} · ${formatearFecha(venta.instante)} · ${formatearHora(venta.instante)}`;
    const comprador = info?.numero === n && info.comprador ? ` · ${info.comprador}` : '';
    return `${formatearBoleto(n, cifras)} · ${estado}${conComprador ? comprador : ''}`;
  };

  const abrirBloque = (i: number, movil: boolean) => {
    const b = bloques[i];
    if (!b) return;
    if (movil) setAbiertoMovil((v) => (v === i ? null : i));
    else setAbierto(i);
    setTramoDesde(seleccion !== null && seleccion >= b.desde && seleccion <= b.hasta ? tramoDe(seleccion) : b.desde);
  };

  const irANumero = (n: number) => {
    const i = bloqueDe(n, bloques);
    setAbierto(i);
    setAbiertoMovil(i);
    setTramoDesde(tramoDe(n));
    setSeleccion(n);
  };

  const buscar = (texto: string, confirmar: boolean) => {
    setBusqueda(texto);
    if (texto === '') return setError('');
    const n = leerNumeroBuscado(texto, total, cifras);
    const completo = confirmar || texto.length === cifras;
    if (/\D/.test(texto) || (completo && n === null)) {
      setError(errorBuscador(total, cifras));
      return;
    }
    setError('');
    if (n !== null && completo) irANumero(n);
  };

  const elegir = (n: number, abrirPanel: boolean) => {
    setSeleccion(n);
    const v = o.ventasPorNumero.get(n);
    if (abrirPanel && v && estadoDe(n) === 'Vendido') o.alElegirVendido?.(v);
  };

  return {
    ...o,
    cerrada: cierre.cerrada,
    ganador: cierre.ganador,
    grande,
    abierto,
    abiertoMovil,
    tramoDesde,
    tramoHasta,
    tramo,
    seleccion,
    busqueda,
    error,
    estadoDe,
    normaDe,
    detalle,
    abrirBloque,
    setTramoDesde,
    buscar,
    elegir,
  };
}

// ---------------------------------------------------------------- piezas

export function Buscador({ id, m, className, estilo }: { id: string; m: EstadoMapa; className?: string; estilo?: CSSProperties }) {
  const ejemplo = m.numeroInicial !== null ? numeroBoleto(m.numeroInicial, m.cifras) : numeroBoleto(0, m.cifras);
  return (
    <div className={`cl-campo${m.error ? ' is-error' : ''}${className ? ` ${className}` : ''}`} style={estilo}>
      <label className="cl-oculto" htmlFor={id}>
        Buscar un número
      </label>
      <span className="cl-entrada cl-entrada--mono">
        <Icono nombre="buscar" tamano={20} />
        <input
          id={id}
          placeholder={ejemplo}
          maxLength={m.cifras}
          inputMode="numeric"
          autoComplete="off"
          value={m.busqueda}
          aria-invalid={m.error ? true : undefined}
          aria-describedby={m.error ? `${id}-error` : undefined}
          onChange={(e) => m.buscar(e.target.value, false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') m.buscar(m.busqueda, true);
          }}
        />
      </span>
      {m.error ? (
        <span className="cl-campo__error r6-error-flotante" id={`${id}-error`} role="alert">
          {m.error}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Leyenda del mapa con los estados de la norma (A-10). En venta: Disponible, Reservado y Vendido.
 * Con las ventas cerradas: Vendido, No vendido (lo que quedó disponible o reservado) y Ganador, si el ganador se vendió.
 */
export function Leyenda({ totales, estilo, cerrada, ganador }: { totales: { vendidos: number; reservados: number; disponibles: number }; estilo?: CSSProperties; cerrada?: boolean; ganador?: boolean }) {
  if (cerrada) {
    return (
      <ul className="w6-leyenda" aria-label="Leyenda" style={estilo}>
        <li>
          <span className="w6-muestra w6-muestra--v" />
          Vendido <b>{formatearCantidad(totales.vendidos)}</b>
        </li>
        <li>
          <span className="w6-muestra" />
          No vendido <b>{formatearCantidad(totales.reservados + totales.disponibles)}</b>
        </li>
        {ganador ? (
          <li>
            <span className="w6-muestra w6-muestra--g" />
            Ganador
          </li>
        ) : null}
      </ul>
    );
  }
  return (
    <ul className="w6-leyenda" aria-label="Leyenda" style={estilo}>
      <li>
        <span className="w6-muestra w6-muestra--v" />
        Vendido <b>{formatearCantidad(totales.vendidos)}</b>
      </li>
      <li>
        <span className="w6-muestra w6-muestra--r" />
        Reservado <b>{formatearCantidad(totales.reservados)}</b>
      </li>
      <li>
        <span className="w6-muestra" />
        Disponible <b>{formatearCantidad(totales.disponibles)}</b>
      </li>
    </ul>
  );
}

export function FilaBloque({ b, cifras, abierto, alAbrir, movil, cerrada }: { b: BloqueNumeros; cifras: number; abierto: boolean; alAbrir: () => void; movil?: boolean; cerrada?: boolean }) {
  const total = tamanoDeBloque(b);
  return (
    <button
      className={`w6-bloque r6-boton${movil ? ' w6-m-bloque' : ''}${cifras > 4 ? ' r6-bloque--ancho' : ''}`}
      type="button"
      aria-current={abierto ? 'true' : undefined}
      aria-expanded={movil ? abierto : undefined}
      aria-label={etiquetaBloque(b, cifras, cerrada)}
      onClick={alAbrir}
    >
      <span className="w6-bloque__rango">{rangoBloque(b, cifras)}</span>
      <span className="w6-apilada" aria-hidden="true">
        <i className="v" style={{ width: `${(b.vendidos * 100) / total}%` }} />
        {cerrada ? null : <i className="r" style={{ width: `${(b.reservados * 100) / total}%` }} />}
      </span>
      <span className="w6-bloque__cuentas">
        {cerrada ? (
          <>
            {formatearCantidad(b.vendidos)} · {formatearCantidad(b.reservados + b.disponibles)}
          </>
        ) : (
          <>
            {formatearCantidad(b.vendidos)} · {formatearCantidad(b.reservados)} · {formatearCantidad(b.disponibles)}
          </>
        )}
      </span>
      <Icono nombre={movil && abierto ? 'abajo' : 'adelante'} tamano={16} />
    </button>
  );
}

/** El tramo abierto: cabeza, 10 × 10 celdas, fila de detalle y los botones anterior y siguiente. */
export function TramoAbierto({ m, bloque, movil }: { m: EstadoMapa; bloque: number; movil?: boolean }) {
  const b = m.bloques[bloque];
  if (!b) return null;
  const desde = m.tramoDesde >= b.desde && m.tramoDesde <= b.hasta ? m.tramoDesde : b.desde;
  const hasta = Math.min(b.hasta, desde + TAMANO_TRAMO - 1);
  const tramo = { desde, hasta };
  const numeros = Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i);
  const listo = m.tramo !== null && m.tramo.desde === desde;
  const crudos = listo ? numeros.map((n) => m.estadoDe(n) ?? 'Disponible') : [];
  const estados: EstadoNorma[] = crudos.map((e, i) => estadoNorma(e, numeros[i] as number, { cerrada: m.cerrada, ganador: m.ganador }));
  const elegido = m.seleccion !== null && m.seleccion >= desde && m.seleccion <= hasta ? m.seleccion : null;
  const conteo = m.grande ? contarEstados(crudos) : b;
  const ultimo = m.bloques.length - 1;

  const anterior = m.grande
    ? { texto: 'Tramo anterior', deshabilitado: desde <= b.desde, ir: () => m.setTramoDesde(desde - TAMANO_TRAMO) }
    : { texto: 'Bloque anterior', deshabilitado: bloque === 0, ir: () => m.abrirBloque(bloque - 1, Boolean(movil)) };
  const siguiente = m.grande
    ? { texto: 'Tramo siguiente', deshabilitado: hasta >= b.hasta, ir: () => m.setTramoDesde(desde + TAMANO_TRAMO) }
    : { texto: 'Bloque siguiente', deshabilitado: bloque === ultimo, ir: () => (movil ? m.abrirBloque(bloque + 1, true) : m.abrirBloque(bloque + 1, false)) };

  const contenido = (
    <>
      <div className="w6-abierto__cabeza" style={movil ? { margin: '4px 0 12px' } : undefined}>
        <strong>Números {rangoEnTexto(tramo, m.cifras)}</strong>
        <span>{listo || !m.grande ? resumenConteo(conteo, m.cerrada) : ' '}</span>
      </div>
      <div className={`w6-celdas${movil ? ' w6-m-celdas' : ''}${m.cifras > 4 && !movil ? ' r6-celdas--5' : ''}`} role="group" aria-label={`Números ${rangoEnTexto(tramo, m.cifras)}`} aria-busy={!listo}>
        {numeros.map((n, i) => {
          const estado = estados[i];
          const texto = numeroBoleto(n, m.cifras);
          return (
            <button
              key={n}
              type="button"
              className={`w6-celda r6-celda ${estado ? CLASE_ESTADO[estado] : 'r6-celda--cargando'}${n === elegido ? ' s' : ''}`}
              aria-label={estado ? `Número ${texto}, ${estado.toLowerCase()}` : `Número ${texto}`}
              aria-pressed={n === elegido}
              title={estado ? m.detalle(n) : undefined}
              onClick={() => m.elegir(n, !movil)}
            >
              {movil ? texto.slice(-2) : texto}
            </button>
          );
        })}
      </div>
      <p className="w6-detalle-celda" role="status" aria-live="polite" style={movil ? { letterSpacing: '-.03em' } : undefined}>
        {m.seleccion !== null ? m.detalle(m.seleccion) : ' '}
      </p>
      <div className="w6-abierto__botones" style={movil ? { marginTop: 12, gap: 16 } : undefined}>
        <button className="cl-btn cl-btn--secundario" type="button" disabled={anterior.deshabilitado} onClick={anterior.ir}>
          {movil ? null : <Icono nombre="atras" tamano={20} />}
          {anterior.texto}
        </button>
        <button className="cl-btn cl-btn--secundario" type="button" disabled={siguiente.deshabilitado} onClick={siguiente.ir}>
          {siguiente.texto}
          {movil ? null : <Icono nombre="adelante" tamano={20} />}
        </button>
      </div>
    </>
  );
  return movil ? (
    <section className="w6-m-abierto" aria-label={`Números ${rangoEnTexto(tramo, m.cifras)}`}>
      {contenido}
    </section>
  ) : (
    <div className="w6-abierto">{contenido}</div>
  );
}

/** «Haz clic en un bloque para ver sus 100 números.» (con bloques grandes, se abren de a 100). */
export function AyudaBloques({ m, movil }: { m: EstadoMapa; movil?: boolean }) {
  const n = m.bloques[0] ? tamanoDeBloque(m.bloques[0]) : TAMANO_TRAMO;
  return (
    <>
      {movil ? 'Toca' : 'Haz clic en'} un bloque para ver sus <span className="w6-mono">{formatearCantidad(n)}</span> números.
    </>
  );
}
