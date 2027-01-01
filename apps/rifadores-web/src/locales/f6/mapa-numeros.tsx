'use client';

/**
 * R14 · Pestaña «Números»: buscador, leyenda, bloques y el tramo abierto (tablero o lista), con el detalle de cada número.
 * Con 1.000 boletos los bloques van al lado del tramo; con más, se baja de nivel en nivel; con 100, los números directos.
 * Solo se pide el tramo que se ve (`obtenerMapa` con rango).
 */
import Link from 'next/link';
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  formatearCantidad,
  formatearFecha,
  formatearHora,
  formatearPesos,
  numeroBoleto,
  type BloqueNumeros,
  type Conversacion,
  type EstadoNumero,
  type MapaNumeros,
  type ReglasRifa,
  type Rifa,
  type Venta,
} from '@clover/datos-rifadores';
import { Boton, BotonIcono, Buscador, Icono, Numero, Segmentado, type EstadoNumero as EstadoCelda } from '@clover/ui-web';
import { useDatos, useRepositorio, type Carga } from '@/datos/proveedor';
import { Dialogo } from '@/locales/kit';
import { contarEstados, errorBuscador, estadoNorma, etiquetaBloque, leerNumeroBuscado, rangoBloque, rangoEnTexto, resumenConteo, TAMANO_TRAMO, tramoDe, type EstadoNorma } from './mapa';
import { leerBloques, nivelesDe, tramosDe } from './mapa-datos';
import { chatDe, LeyendaNumeros, numerosCortos, textoBoletos, type ClaveLeyenda } from './panel-piezas';

const CELDA: Record<EstadoNorma, EstadoCelda> = { Vendido: 'vendido', Reservado: 'reservado', Disponible: 'libre', 'No vendido': 'no-vendido', Ganador: 'ganador' };

export interface CierreMapa {
  cerrada: boolean;
  /** Boleto ganador, solo si se vendió. */
  ganador: number | null;
}

interface PropsMapa {
  rifa: Rifa;
  cifras: number;
  bloques: readonly BloqueNumeros[];
  ventasPorNumero: ReadonlyMap<number, Venta>;
  /** Última venta: su tramo llega abierto cuando los bloques van al lado. */
  numeroInicial: number | null;
  /** Llega con el tramo de la última venta abierto también en celular. */
  abierto: boolean;
  /** Llega con el detalle de este número. */
  detalleInicial: number | null;
  cierre: CierreMapa;
  /** Previa: los números del tramo no cargan. */
  sinCarga?: boolean;
}

export function useMapa({ rifa, cifras, bloques, ventasPorNumero, numeroInicial, abierto, detalleInicial, cierre, sinCarga = false }: PropsMapa) {
  const repo = useRepositorio();
  const total = rifa.boletos;
  const niveles = useMemo(() => nivelesDe(total), [total]);
  const caminoDe = (n: number) => niveles.map((t) => Math.floor(n / t) * t);
  const [camino, setCamino] = useState<number[]>(() => (abierto && numeroInicial !== null ? caminoDe(numeroInicial) : []));
  const [texto, setTexto] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [buscado, setBuscado] = useState<number | null>(null);
  const [detalle, setDetalle] = useState<number | null>(detalleInicial);
  const [vista, setVista] = useState<'tablero' | 'lista'>('tablero');

  const alLado = niveles.length === 1;
  const enTramo = camino.length === niveles.length;
  // Al lado de los bloques siempre hay un tramo abierto: el que se eligió o el de la última venta.
  const desde = niveles.length === 0 ? 0 : enTramo ? (camino[camino.length - 1] as number) : alLado ? tramoDe(numeroInicial ?? 0) : null;
  const hasta = desde === null ? null : Math.min(total - 1, desde + TAMANO_TRAMO - 1);

  const nivel = alLado ? 0 : Math.min(camino.length, Math.max(0, niveles.length - 1));
  const padre = nivel === 0 ? null : (camino[nivel - 1] as number);
  const padreHasta = padre === null ? total - 1 : Math.min(total - 1, padre + (niveles[nivel - 1] as number) - 1);
  const tamano = niveles[nivel] ?? TAMANO_TRAMO;
  const conBloques = niveles.length > 0;
  const lista = useDatos<BloqueNumeros[]>((r) => (conBloques ? leerBloques(r, rifa.id, bloques, tamano, padre ?? 0, padreHasta) : Promise.resolve([])), [rifa.id, tamano, padre, conBloques]);
  const tramo = useDatos<MapaNumeros | null>((r) => (sinCarga ? Promise.reject(new Error('previa')) : desde === null || hasta === null ? Promise.resolve(null) : r.obtenerMapa(rifa.id, { desde, hasta })), [rifa.id, desde, sinCarga]);

  const ir = (n: number) => setCamino(caminoDe(n));
  const buscar = (valor: string, forzar: boolean) => {
    const limpio = valor.trim();
    if (!limpio) {
      setError(null);
      setBuscado(null);
      return;
    }
    const n = leerNumeroBuscado(limpio, total, cifras);
    // Mientras se escribe solo se avisa de lo que ya no puede ser: una letra o las cifras completas fuera de la rifa.
    if (n === null) {
      setBuscado(null);
      setError(forzar || limpio.length >= cifras || !/^\d*$/.test(limpio) ? errorBuscador(total, cifras) : null);
      return;
    }
    setError(null);
    if (!forzar && limpio.length < cifras) {
      setBuscado(null);
      return;
    }
    setBuscado(n);
    ir(n);
  };

  return {
    rifa, cifras, total, niveles, alLado, enTramo, camino, desde, hasta, nivel, lista, tramo, ventasPorNumero, cierre, texto, error, buscado, detalle, vista, repo,
    setVista,
    setDetalle,
    escribir: (v: string) => {
      setTexto(v);
      buscar(v, false);
    },
    enviar: () => buscar(texto, true),
    abrir: (b: BloqueNumeros) => {
      setBuscado(null);
      setCamino(alLado ? [b.desde] : [...camino.slice(0, nivel), b.desde]);
    },
    ir: (n: number) => {
      setBuscado(null);
      ir(n);
    },
    irNivel: (n: number) => setCamino(camino.slice(0, n)),
    /** Pasa al bloque de al lado en el mismo nivel (las flechas de celular). */
    mover: (d: number) => {
      setBuscado(null);
      setCamino([...camino.slice(0, -1), d]);
    },
    /** Abre el tramo de un número, lo marca y muestra su detalle (el buscador de celular). */
    hallar: (n: number) => {
      setBuscado(n);
      setDetalle(n);
      ir(n);
    },
    /** Volver un nivel (la flecha de la cabecera en celular). `null` si ya se ven todos los bloques. */
    volver: camino.length > 0 ? () => setCamino(camino.slice(0, -1)) : null,
  };
}

export type EstadoMapa = ReturnType<typeof useMapa>;

// ---------------------------------------------------------------- piezas

function leyendaDe(c: { vendidos: number; reservados: number; disponibles: number }, cierre: CierreMapa, conGanador: boolean): { clave: ClaveLeyenda; texto: string; cantidad: number }[] {
  if (!cierre.cerrada)
    return [
      { clave: 'vendido', texto: 'Vendido', cantidad: c.vendidos },
      { clave: 'reservado', texto: 'Reservado', cantidad: c.reservados },
      { clave: 'libre', texto: 'Disponible', cantidad: c.disponibles },
    ];
  return [
    ...(conGanador ? [{ clave: 'ganador' as const, texto: 'Ganador', cantidad: 1 }] : []),
    { clave: 'vendido', texto: 'Vendido', cantidad: c.vendidos - (conGanador ? 1 : 0) },
    { clave: 'no-vendido', texto: 'No vendido', cantidad: c.reservados + c.disponibles },
  ];
}

function BloquesMapa({ m }: { m: EstadoMapa }) {
  const carga = m.lista;
  if (carga.estado === 'error') return <NoCargo alReintentar={carga.recargar} otros={false} />;
  if (carga.estado === 'cargando')
    return (
      <div className="rw-p-bloques" aria-busy="true" role="status" aria-label="Cargando los bloques">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className="cl-esqueleto rw-p-bloque-esq" />
        ))}
      </div>
    );
  return (
    <div className="rw-p-bloques" role="group" aria-label="Bloques de números">
      {carga.datos.map((b) => {
        const elegido = m.alLado && m.desde === b.desde;
        const pct = Math.round((b.vendidos * 100) / (b.hasta - b.desde + 1));
        return (
          <button key={b.desde} type="button" className="rw-p-bloque" aria-label={etiquetaBloque(b, m.cifras, m.cierre.cerrada)} {...(elegido ? { 'aria-current': 'true' as const } : {})} onClick={() => m.abrir(b)}>
            <b>{rangoBloque(b, m.cifras)}</b>
            <span>{formatearCantidad(b.vendidos)} {b.vendidos === 1 ? 'vendido' : 'vendidos'}</span>
            <span className="rw-p-barra">
              <i style={{ width: `${pct}%` }} />
            </span>
          </button>
        );
      })}
    </div>
  );
}

function NoCargo({ alReintentar, otros = true }: { alReintentar: () => void; otros?: boolean }) {
  return (
    <div className="rw-p-no-cargo" role="alert">
      <Icono nombre="sin-red" tamano={24} />
      <h3>No pudimos cargar estos números</h3>
      {otros ? <p>Los demás bloques siguen abiertos.</p> : null}
      <Boton variante="secundario" compacto onClick={alReintentar}>
        Reintentar
      </Boton>
    </div>
  );
}

/** Cien celdas que se tocan todas. Con las flechas se pasa de una a otra. */
function Tablero({ m, estados }: { m: EstadoMapa; estados: readonly EstadoNumero[] }) {
  const desde = m.desde ?? 0;
  const caja = useRef<HTMLDivElement>(null);
  const [activo, setActivo] = useState(0);
  const elegido = m.buscado !== null && m.buscado >= desde && m.buscado < desde + estados.length ? m.buscado - desde : null;
  const actual = Math.min(activo, estados.length - 1);
  const mover = (e: KeyboardEvent) => {
    const columnas = caja.current ? getComputedStyle(caja.current).gridTemplateColumns.split(' ').length : 10;
    const paso = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columnas, ArrowUp: -columnas }[e.key];
    const destino = e.key === 'Home' ? 0 : e.key === 'End' ? estados.length - 1 : paso === undefined ? null : actual + paso;
    if (destino === null || destino < 0 || destino >= estados.length) return;
    e.preventDefault();
    setActivo(destino);
    caja.current?.querySelectorAll('button')[destino]?.focus();
  };
  return (
    <div ref={caja} className={`rw-p-tablero${m.cifras > 4 ? ' rw-p-tablero--largo' : ''}`} role="group" aria-label={`Números ${rangoEnTexto({ desde, hasta: desde + estados.length - 1 }, m.cifras)}`} onKeyDown={mover}>
      {estados.map((e, i) => {
        const n = desde + i;
        const norma = estadoNorma(e, n, m.cierre);
        const numero = numeroBoleto(n, m.cifras);
        return (
          <Numero
            key={n}
            numero={numero}
            estado={CELDA[norma]}
            aria-disabled={undefined}
            aria-pressed={undefined}
            aria-haspopup="dialog"
            aria-label={`Número ${numero}, ${norma.toLowerCase()}`}
            {...(elegido === i ? { className: 'is-buscado', 'aria-current': 'true' as const } : {})}
            tabIndex={i === actual ? 0 : -1}
            onFocus={() => setActivo(i)}
            onClick={() => m.setDetalle(n)}
          />
        );
      })}
    </div>
  );
}

function ListaEstados({ m, estados }: { m: EstadoMapa; estados: readonly EstadoNumero[] }) {
  const desde = m.desde ?? 0;
  const grupos: { titulo: string; clave: ClaveLeyenda; estado: EstadoNorma }[] = m.cierre.cerrada
    ? [
        { titulo: 'Ganador', clave: 'ganador', estado: 'Ganador' },
        { titulo: 'Vendidos', clave: 'vendido', estado: 'Vendido' },
        { titulo: 'No vendidos', clave: 'no-vendido', estado: 'No vendido' },
      ]
    : [
        { titulo: 'Reservados', clave: 'reservado', estado: 'Reservado' },
        { titulo: 'Disponibles', clave: 'libre', estado: 'Disponible' },
        { titulo: 'Vendidos', clave: 'vendido', estado: 'Vendido' },
      ];
  return (
    <div className="rw-p-por-estado">
      {grupos.map((g) => {
        const numeros = estados.flatMap((e, i) => (estadoNorma(e, desde + i, m.cierre) === g.estado ? [desde + i] : []));
        return numeros.length === 0 ? null : (
          <section key={g.clave}>
            <h3>
              <i className={`is-${g.clave}`} aria-hidden="true" />
              {g.titulo} <span>{numeros.length}</span>
            </h3>
            <p>{tramosDe(numeros, m.cifras)}</p>
          </section>
        );
      })}
    </div>
  );
}

function Tramo({ m, carga }: { m: EstadoMapa; carga: Carga<MapaNumeros | null> }) {
  const { desde, hasta, cifras, cierre } = m;
  if (desde === null || hasta === null) return null;
  const directo = m.niveles.length === 0;
  const estados = carga.estado === 'listo' && carga.datos ? carga.datos.estados : null;
  const conteo = estados ? contarEstados(estados) : null;
  const ganadorAqui = cierre.ganador !== null && cierre.ganador >= desde && cierre.ganador <= hasta;
  const suma = conteo ? leyendaDe(conteo, cierre, ganadorAqui) : null;
  return (
    <section className="rw-p-tramo" aria-label={`Números ${rangoEnTexto({ desde, hasta }, cifras)}`} aria-busy={carga.estado === 'cargando'}>
      {directo ? null : (
        <div className="rw-p-tramo__cabeza">
          <BotonIcono icono="atras" etiqueta={`${TAMANO_TRAMO} anteriores`} variante="relleno" deshabilitado={desde === 0} onClick={() => m.ir(desde - TAMANO_TRAMO)} />
          <div className="rw-p-tramo__rango">
            <h2>
              {numeroBoleto(desde, cifras)} – {numeroBoleto(hasta, cifras)}
            </h2>
            <p role="status">{cierre.cerrada ? 'Ventas cerradas' : conteo ? resumenConteo(conteo) : carga.estado === 'error' ? 'Sin cargar' : 'Cargando…'}</p>
          </div>
          <BotonIcono icono="adelante" etiqueta={`${TAMANO_TRAMO} siguientes`} variante="relleno" deshabilitado={hasta >= m.total - 1} onClick={() => m.ir(desde + TAMANO_TRAMO)} />
          <span className="rw-p-tramo__aire" />
          {cierre.cerrada ? (
            suma && <LeyendaNumeros filas={suma} />
          ) : (
            <Segmentado
              className="rw-p-tramo__vista"
              etiqueta="Cómo ver los números"
              opciones={[
                { clave: 'tablero', etiqueta: 'Tablero' },
                { clave: 'lista', etiqueta: 'Lista' },
              ]}
              activa={m.vista}
              alCambiar={m.setVista}
            />
          )}
        </div>
      )}
      {carga.estado === 'error' ? (
        <NoCargo alReintentar={carga.recargar} otros={!directo} />
      ) : !estados ? (
        <div className="rw-p-tablero" role="status" aria-label="Cargando los números">
          {Array.from({ length: hasta - desde + 1 }, (_, i) => (
            <span key={i} className="cl-esqueleto rw-p-celda-esq" />
          ))}
        </div>
      ) : m.vista === 'lista' && !cierre.cerrada ? (
        <ListaEstados m={m} estados={estados} />
      ) : (
        <>
          {!directo && !cierre.cerrada && suma ? (
            <div className="rw-p-tramo__leyenda">
              <LeyendaNumeros filas={suma} />
            </div>
          ) : null}
          <Tablero key={desde} m={m} estados={estados} />
        </>
      )}
    </section>
  );
}

/** Lo que se encontró, con quién lo compró si se sabe. */
function Encontrado({ m }: { m: EstadoMapa }) {
  const n = m.buscado;
  const carga = useDatos(async (r) => (n === null ? null : r.obtenerNumero(m.rifa.id, n)), [m.rifa.id, n]);
  if (n === null) return null;
  const numero = numeroBoleto(n, m.cifras);
  const datos = carga.estado === 'listo' ? carga.datos : null;
  const estado = datos ? estadoNorma(datos.estado, n, m.cierre) : null;
  const alias = m.ventasPorNumero.get(n)?.comprador.alias ?? datos?.comprador;
  return (
    <div className="rw-p-encontrado">
      <p role="status">
        <b>{numero}</b>
        {estado ? ` · ${estado}` : ''}
        {estado && alias && (estado === 'Vendido' || estado === 'Ganador') ? ` · ${alias}` : ''}
      </p>
      <button type="button" className="rw-c-enlace" onClick={() => m.setDetalle(n)}>
        Ver el número
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- pestaña

export function PestanaNumeros({ m, totales }: { m: EstadoMapa; totales: { vendidos: number; reservados: number; disponibles: number } }) {
  const { cifras, total, niveles, camino, alLado, enTramo } = m;
  const forma = alLado ? 'lado' : niveles.length === 0 ? 'directo' : 'niveles';
  const buscador = (
    <div className={`rw-p-buscar${m.error ? ' is-error' : ''}`}>
      <Buscador valor={m.texto} alCambiar={m.escribir} alBuscar={m.enviar} etiqueta="Buscar un número" />
      {m.error ? (
        <p className="rw-p-buscar__error" role="alert">
          <Icono nombre="alerta" tamano={16} />
          {m.error}
        </p>
      ) : null}
      <Encontrado m={m} />
    </div>
  );
  const leyenda = <LeyendaNumeros filas={leyendaDe(totales, m.cierre, m.cierre.ganador !== null)} />;
  const migas =
    forma === 'niveles' && camino.length > 0 ? (
      <nav className="rw-p-ruta" aria-label="Ruta de los números">
        <button type="button" onClick={() => m.irNivel(0)}>
          Todos
        </button>
        {camino.map((d, i) => {
          const texto = rangoBloque({ desde: d, hasta: Math.min(total - 1, d + (niveles[i] as number) - 1) }, cifras);
          return (
            <span key={d + '-' + i}>
              <Icono nombre="adelante" tamano={16} />
              {i === camino.length - 1 ? (
                <b aria-current="page">{texto}</b>
              ) : (
                <button type="button" onClick={() => m.irNivel(i + 1)}>
                  {texto}
                </button>
              )}
            </span>
          );
        })}
      </nav>
    ) : null;

  return (
    <div className={`rw-p-mapa rw-p-mapa--${forma}`} data-tramo={forma === 'directo' || enTramo}>
      <h2 className="cl-solo-lector">Números de la rifa</h2>
      {forma === 'niveles' ? (
        <>
          {camino.length === 0 ? (
            <div className="rw-p-mapa__arriba">
              {buscador}
              {leyenda}
            </div>
          ) : (
            migas
          )}
          {enTramo ? (
            <>
              {m.buscado !== null ? <Encontrado m={m} /> : null}
              <Tramo m={m} carga={m.tramo} />
            </>
          ) : (
            <>
              {camino.length > 0 ? <p className="rw-p-mapa__guia">{m.nivel === niveles.length - 1 ? 'Elige un tramo para ver sus números.' : 'Elige un bloque para acercarte.'}</p> : null}
              <BloquesMapa m={m} />
            </>
          )}
        </>
      ) : (
        <>
          <div className="rw-p-mapa__arriba">
            {buscador}
            {leyenda}
            {forma === 'lado' ? <BloquesMapa m={m} /> : null}
          </div>
          <Tramo m={m} carga={m.tramo} />
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- detalle de un número

export function DialogoNumero({ m, reglas, conversaciones, alCerrar, alCompartir }: { m: EstadoMapa; reglas: ReglasRifa; conversaciones: readonly Conversacion[]; alCerrar: () => void; alCompartir: () => void }) {
  const n = m.detalle;
  const carga = useDatos(async (r) => (n === null ? null : r.obtenerNumero(m.rifa.id, n)), [m.rifa.id, n]);
  if (n === null) return null;
  const numero = numeroBoleto(n, m.cifras);
  const datos = carga.estado === 'listo' ? carga.datos : null;
  const estado = datos ? estadoNorma(datos.estado, n, m.cierre) : null;
  const venta = m.ventasPorNumero.get(n);
  const alias = venta?.comprador.alias ?? datos?.comprador;
  const vendido = estado === 'Vendido' || estado === 'Ganador';
  const chat = vendido && alias ? chatDe(conversaciones, alias) : null;
  const minutos = reglas.reservaMinutos;
  const instante = venta?.instante ?? datos?.comprado;
  const cuando = instante ? `${formatearFecha(instante)} · ${formatearHora(instante)}` : null;
  const apoyo =
    carga.estado === 'error'
      ? 'Revisa tu conexión e intenta de nuevo.'
      : estado === null
        ? 'Cargando…'
        : estado === 'Ganador'
          ? 'Salió en el sorteo'
          : estado === 'Disponible'
            ? 'Todavía está a la venta'
            : estado === 'Reservado'
              ? 'Lo están pagando'
              : estado === 'No vendido'
                ? 'No participa en el sorteo'
                : cuando;
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo={`Número ${numero}`}
      ancho={440}
      className="rw-p-numero"
      pie={
        carga.estado === 'error' ? (
          <Boton onClick={carga.recargar}>Reintentar</Boton>
        ) : estado === 'Disponible' ? (
          <Boton variante="compra" icono="compartir" onClick={alCompartir}>
            Compartir la rifa
          </Boton>
        ) : chat ? (
          <Link className="cl-btn cl-btn--secundario" href={chat} aria-label={`Escribirle a ${alias}`}>
            Escribirle
          </Link>
        ) : undefined
      }
    >
      <div className="rw-p-numero__ficha">
        <span className={`rw-p-numero__cifra is-${estado ? CELDA[estado] : 'libre'}`}>{numero}</span>
        <div>
          <h3>{carga.estado === 'error' ? 'No pudimos cargarlo' : (estado ?? 'Un momento')}</h3>
          {apoyo ? <p>{apoyo}</p> : null}
        </div>
      </div>
      {vendido ? (
        <dl className="rw-p-datos">
          <div>
            <dt>Comprador</dt>
            <dd>{alias ?? 'Alias no disponible'}</dd>
          </div>
          {estado === 'Ganador' && cuando ? (
            <div>
              <dt>Comprado</dt>
              <dd>{cuando}</dd>
            </div>
          ) : null}
          {venta ? (
            <div>
              <dt>Pagó</dt>
              <dd>{formatearPesos(venta.total)}</dd>
            </div>
          ) : null}
          {venta && venta.boletos.length > 1 ? (
            <div>
              <dt>En la misma compra</dt>
              <dd>{textoBoletos(venta.boletos.length)}</dd>
              <dd className="rw-p-datos__nota">{numerosCortos(venta.boletos, m.cifras, 9)}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {estado === 'Reservado' ? (
        <p className="rw-p-numero__nota">{minutos === undefined ? 'Se libera si no se paga antes de que venza la reserva.' : `Se libera si no se paga en ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'}.`}</p>
      ) : null}
    </Dialogo>
  );
}
