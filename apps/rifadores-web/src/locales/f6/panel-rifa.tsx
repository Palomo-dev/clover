'use client';

/**
 * R14 · Panel de la rifa (rweb/f6.md, plantilla Tablero). Mesas: R14-1440 (en vivo),
 * `?estado=comprador`, `?estado=compartir`, R14-390 y `?estado=bloque` (390 con el bloque abierto).
 * Variantes sin mesa: `cerradas`, `lectura`, `sin-conexion`, `cargando` y `error`.
 * Todas las cifras salen del repositorio (`obtenerRifa`, `obtenerVentas`, `listarVentasRecientes`, `obtenerBloques`, `obtenerMapa` por tramos y `obtenerNumero`).
 * El tamaño de la rifa sale del catálogo `obtenerReglas().tamanos`: con 100.000 boletos el mapa va por bloques y tramos.
 * Coljuegos 2025: el cierre de ventas y su cuenta regresiva se leen de `rifa.cierreVentas` (A-01), los minutos de la
 * reserva de `reglas.reservaMinutos`, y con las ventas cerradas el mapa dice «No vendido» y «Ganador» (A-10).
 * Transparencia (diseno/sorteo, TR3): acceso corto «Sello de tus boletos» con `obtenerSello` (en Garantías y, en
 * celular, como fila), que lleva a `/rifas/[id]/sello`.
 */
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  calcularAdelanto,
  diasEntre,
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearHora,
  formatearPesos,
  numeroBoleto,
  tamanoDe,
  type BloqueNumeros,
  type Conversacion,
  type ReglasRifa,
  type ResultadoSorteo,
  type ResumenVentas,
  type Rifa,
  type Rifador,
  type SelloBoletos,
  type TamanoRifa,
  type Venta,
} from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { PanelDerecho } from '@/locales/dialogo';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import {
  AvisoBreve,
  copiarTexto,
  EtiquetaContorno,
  FranjaLegal,
  migasRifa,
  nombreParcial,
  nombreSorteo,
  razonCierre,
  rutaConversacion,
  TextoCierre,
  TituloConEtiqueta,
  useAvisoBreve,
  useRifaId,
} from './comunes';
import { CampoEnlace, DescargarQr, mensajeDeTexto, Miniaturas, PanelCompartir, type Pieza } from './compartir';
import { HORA_ESCENA } from './datos-locales';
import { ventasYaCerradas } from './mapa';
import { AyudaBloques, Buscador, FilaBloque, Leyenda, TramoAbierto, useMapa, type EstadoMapa } from './mapa-numeros';
import { AccesoSello } from './sello';
import { InsigniaVerificado } from '@clover/ui-web';

interface DatosPanel {
  rifa: Rifa;
  ventas: ResumenVentas;
  recientes: Venta[];
  bloques: BloqueNumeros[];
  tamano: TamanoRifa;
  reglas: ReglasRifa;
  hoy: string;
  rifador: Rifador;
  conversaciones: Conversacion[];
  resultado: ResultadoSorteo | null;
  /** Sello público de los boletos (TR3); `null` si todavía no hay datos. */
  sello: SelloBoletos | null;
}

export function PanelRifa() {
  const id = useRifaId();
  const variante = useVariante();
  const datos = useDatos<DatosPanel>(async (r) => {
    const [rifa, ventas, recientes, bloques, reglas, sesion, rifador, conversaciones, resultado, sello] = await Promise.all([
      r.obtenerRifa(id),
      r.obtenerVentas(id),
      r.listarVentasRecientes(id, 20),
      r.obtenerBloques(id),
      r.obtenerReglas(),
      r.obtenerSesion(),
      r.obtenerRifador(),
      r.listarConversaciones(),
      r.obtenerResultado(id),
      // El sello no debe tumbar el panel: si no se puede leer, el acceso dice que aún no hay datos.
      r.obtenerSello(id).catch(() => null),
    ]);
    return { rifa, ventas, recientes, bloques, tamano: tamanoDe(rifa.boletos, reglas.tamanos), reglas, hoy: sesion?.hoy ?? '', rifador, conversaciones, resultado, sello };
  }, [id]);

  if (variante === 'error' || datos.estado === 'error') {
    return (
      <MarcoEscritorio activo="rifas" migas="Mis rifas" titulo="Panel de la rifa">
        <ErrorCarga titulo="No pudimos cargar la rifa." texto={datos.error ?? 'Revisa tu conexión.'} reintentar={datos.recargar} />
      </MarcoEscritorio>
    );
  }
  if (variante === 'cargando' || datos.estado === 'cargando') {
    return (
      <MarcoEscritorio activo="rifas" migas="Mis rifas" titulo="Panel de la rifa">
        <Cargando texto="Cargando la rifa…" filas={6} />
      </MarcoEscritorio>
    );
  }
  return <Tablero d={datos.datos} variante={variante} recargar={datos.recargar} />;
}

// ---------------------------------------------------------------- utilidades

/** «N.º 0427», «N.º 0108, N.º 0109», «N.º 0900 a N.º 0909» (con espacios duros). */
export function formatearNumeros(boletos: readonly number[], cifras = 4): string {
  const duro = (n: number) => formatearBoleto(n, cifras).replace(' ', ' ');
  const orden = [...boletos].sort((a, b) => a - b);
  const seguidos = orden.length > 2 && orden.every((n, i) => i === 0 || n === (orden[i - 1] as number) + 1);
  if (seguidos) return `${duro(orden[0] as number)} a ${duro(orden[orden.length - 1] as number)}`;
  return orden.map(duro).join(', ');
}

function textoBoletos(n: number): string {
  return `${formatearCantidad(n)} boleto${n === 1 ? '' : 's'}`;
}

function horaVenta(v: Venta, hoy: string): string {
  return v.instante.slice(0, 10) === hoy ? `Hoy, ${formatearHora(v.instante)}` : `${formatearFecha(v.instante)}, ${formatearHora(v.instante)}`;
}

/** Hora `HH:MM` del reloj del navegador. */
function horaAhora(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Fecha `AAAA-MM-DD` del reloj del navegador. */
function hoyNavegador(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function segundosEntre(desdeFecha: string, desdeHora: string, hastaFecha: string, hastaHora: string): number {
  const s = (h: string) => {
    const [a, b] = h.split(':').map(Number) as [number, number];
    return a * 3600 + b * 60;
  };
  return Math.max(0, diasEntre(desdeFecha, hastaFecha) * 86_400 + s(hastaHora) - s(desdeHora));
}

/** Segundos del reloj del navegador hasta un instante ISO con zona (el cierre de ventas de la rifa). */
function segundosHasta(instante: string): number {
  return Math.max(0, Math.floor((Date.parse(instante) - Date.now()) / 1000));
}

/** `N días HH:MM:SS`. */
export function formatearCuenta(segundos: number): string {
  const d = Math.floor(segundos / 86_400);
  const r = segundos % 86_400;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d} días ${p(Math.floor(r / 3600))}:${p(Math.floor((r % 3600) / 60))}:${p(r % 60)}`;
}

function CuentaRegresiva({ inicial, className, estilo }: { inicial: number; className?: string; estilo?: CSSProperties }) {
  const [s, setS] = useState(inicial);
  useEffect(() => {
    const t = setInterval(() => setS((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <p className={className} style={estilo} role="timer" aria-live="off">
      {formatearCuenta(s)}
    </p>
  );
}

/** «Un número reservado vuelve a estar disponible si no se paga en 10 minutos.» con `reglas.reservaMinutos`. */
function AvisoReserva({ reglas }: { reglas: ReglasRifa }) {
  const n = reglas.reservaMinutos;
  if (n === undefined) return <>Un número reservado vuelve a estar disponible si no se paga antes de que venza la reserva.</>;
  return (
    <>
      Un número reservado vuelve a estar disponible si no se paga en <span className="w6-mono">{formatearCantidad(n)}</span> {n === 1 ? 'minuto' : 'minutos'}.
    </>
  );
}

// ---------------------------------------------------------------- tablero

function Tablero({ d, variante, recargar }: { d: DatosPanel; variante: string; recargar: () => void }) {
  const { rifa, recientes, reglas, hoy, rifador, conversaciones, resultado, tamano } = d;
  const repo = useRepositorio();
  // La hora de la escena (09:41) solo vale con la fuente de ejemplo; con la API, la hora real de la consulta.
  const escena = repo.origen === 'ejemplo';
  const [ventas, setVentas] = useState(d.ventas);
  const [actualizado, setActualizado] = useState(() => (escena ? HORA_ESCENA : horaAhora()));
  const [aviso, avisar] = useAvisoBreve();

  // Se actualiza solo cada 30 segundos (supuesto de la app), sin mover la pantalla.
  useEffect(() => {
    const t = setInterval(() => {
      repo.obtenerVentas(rifa.id).then(
        (v) => {
          setVentas(v);
          if (!escena) setActualizado(horaAhora());
        },
        () => undefined,
      );
    }, 30_000);
    return () => clearInterval(t);
  }, [repo, rifa.id, escena]);

  const ventasPorNumero = useMemo(() => {
    const m = new Map<number, Venta>();
    for (const v of recientes) for (const n of v.boletos) m.set(n, v);
    return m;
  }, [recientes]);
  const ultima = recientes[0];
  const numeroInicial = ultima?.boletos[0] ?? null;
  const cifrasBoleto = tamano.cifras;

  const cerradas = variante === 'cerradas';
  const lectura = variante === 'lectura';
  const enVenta = !cerradas && !lectura;
  // A-10: con las ventas cerradas (variante o estado de la rifa), lo no vendido y el ganador se dicen con la norma.
  const ventasCerradas = cerradas || lectura || ventasYaCerradas(rifa.estado);
  const ganadorVendido = ventasCerradas && resultado?.vendido ? resultado.boletoGanador : null;

  const [comprador, setComprador] = useState<Venta | null>(variante === 'comprador' && numeroInicial !== null ? (ventasPorNumero.get(numeroInicial) ?? null) : null);
  const [compartir, setCompartir] = useState<Pieza | null>(variante === 'compartir' ? 'historia' : null);
  const [garantias, setGarantias] = useState(false);

  const m = useMapa({
    rifaId: rifa.id,
    total: rifa.boletos,
    cifras: cifrasBoleto,
    bloques: d.bloques,
    ventasPorNumero,
    numeroInicial,
    abrirEnMovil: variante === 'bloque',
    alElegirVendido: setComprador,
    cierre: { cerrada: ventasCerradas, ganador: ganadorVendido },
  });

  const copiarEnlace = async () => {
    if (await copiarTexto(rifa.enlace)) avisar('Enlace copiado');
  };
  const copiarMensaje = async (texto: string) => {
    if (await copiarTexto(texto)) avisar('Mensaje copiado');
  };

  // Cifras de la tarjeta de ventas: en solo lectura, las del cierre.
  const vendidos = lectura && resultado ? resultado.vendidosAlCierre : ventas.vendidos;
  const cifras = lectura && resultado
    ? { vendidos, recaudo: vendidos * rifa.precio, hoy: { boletos: 0, recaudo: 0 }, reservados: 0, disponibles: rifa.boletos - vendidos }
    : { vendidos, recaudo: ventas.recaudo, hoy: ventas.hoy, reservados: ventas.reservados, disponibles: ventas.disponibles };
  const porcentaje = Math.round((cifras.vendidos * 100) / rifa.boletos);
  const totales = { vendidos: cifras.vendidos, reservados: cifras.reservados, disponibles: cifras.disponibles };

  // A-01: el cierre lo da la rifa; la app no lo calcula. Sin `cierreVentas` no hay cuenta regresiva, solo la regla.
  const cierre = rifa.cierreVentas || undefined;
  const segundosCierre = cierre
    ? escena
      ? segundosEntre(hoy || hoyNavegador(), HORA_ESCENA, cierre.slice(0, 10), formatearHora(cierre))
      : segundosHasta(cierre)
    : null;
  const textoCierre = <TextoCierre cierre={cierre} reglas={reglas} />;
  // Ventas ya cerradas: el instante real del cierre si el resultado lo trae; si no, el de la rifa.
  const cerradasEn = resultado?.ventasCerradas || cierre;
  const razon = razonCierre(reglas);

  const rutaCanal = rutaConversacion(conversaciones, (c) => c.tipo === 'canal' && c.rifaId === rifa.id);
  const etiqueta = lectura ? 'Liquidada' : cerradas ? 'Ventas cerradas' : rifa.estado;

  const acciones = lectura ? (
    <>
      <Link className="cl-btn cl-btn--texto" href={`/rifas/${rifa.id}/sorteo`}>
        Sorteo y resultado
      </Link>
      <Link className="cl-btn cl-btn--texto" href={`/rifas/${rifa.id}/entrega`}>
        Entrega
      </Link>
      <Link className="cl-btn cl-btn--texto" href={`/rifas/${rifa.id}/liquidacion`}>
        Liquidación
      </Link>
    </>
  ) : (
    <>
      <MasOpciones rutaCanal={rutaCanal} />
      {enVenta ? (
        <button className="cl-btn" type="button" onClick={() => setCompartir('historia')}>
          <Icono nombre="compartir" tamano={20} />
          Compartir
        </button>
      ) : null}
    </>
  );

  const avisoSinConexion =
    variante === 'sin-conexion' ? (
      <div className="cl-aviso r6-aviso-tinta w-c12" role="status">
        <Icono nombre="alerta" />
        <div className="r6-aviso-fila">
          <p>
            No pudimos actualizar las ventas. Lo que ves es de las <span className="w6-mono">{actualizado}</span>.
          </p>
          <button className="cl-btn cl-btn--texto" type="button" onClick={recargar}>
            Reintentar
          </button>
        </div>
      </div>
    ) : null;

  const tarjetaCierre = cerradas ? (
    <section className="w6-tarjeta w-pila-3" aria-label="Ventas cerradas">
      <p>
        {cerradasEn ? (
          <>
            Las ventas se cerraron el <span className="w6-mono">{formatearFecha(cerradasEn)}</span> a las <span className="w6-mono">{formatearHora(cerradasEn)}</span>
            {razon ? `, ${razon}` : ''}.
          </>
        ) : (
          <>Las ventas se cerraron{razon ? `, ${razon}` : ''}.</>
        )}{' '}
        Vendiste{' '}
        <span className="w6-mono">{formatearCantidad(resultado?.vendidosAlCierre ?? ventas.vendidos)}</span> de <span className="w6-mono">{formatearCantidad(rifa.boletos)}</span> boletos.
      </p>
      <Link className="cl-btn cl-btn--bloque" href={`/rifas/${rifa.id}/sorteo?estado=cerradas`}>
        Ver el sorteo
      </Link>
    </section>
  ) : enVenta ? (
    <section className="w6-tarjeta" aria-label="Cierre de ventas">
      <p className="w6-pie">{segundosCierre === null ? 'Cierre de ventas' : 'Cierre de ventas en'}</p>
      {segundosCierre === null ? null : <CuentaRegresiva inicial={segundosCierre} className="w6-cuenta" estilo={{ margin: '4px 0 8px' }} />}
      <p className="w6-pie">{textoCierre}</p>
    </section>
  ) : null;

  const filasGarantias = <FilasGarantias rifa={rifa} rifador={rifador} reglas={reglas} />;

  return (
    <MarcoEscritorio
      activo="rifas"
      migas={migasRifa(rifa)}
      titulo={<TituloConEtiqueta titulo={rifa.titulo} etiqueta={<EtiquetaContorno>{etiqueta}</EtiquetaContorno>} />}
      acciones={acciones}
      sinContenido
      sinCabeceraEnMovil
    >
      <FranjaLegal rifa={rifa} />
      {/* ------------------------------------------------ escritorio */}
      <main className="w6-contenido r6-contenido r6-escritorio">
        <div className="w-reticula">
          {avisoSinConexion}
          <section className={`w6-tarjeta w6-ventas w-c12${variante === 'sin-conexion' ? ' r6-gris' : ''}`} aria-label="Ventas en vivo">
            <div className="w6-ventas__izq">
              <div className="w6-tarjeta__cabeza">
                <span className="w6-pie" style={{ color: 'var(--cl-texto)' }}>
                  Ventas en vivo
                </span>
                <span className="w6-pie w6-mono">Actualizado {actualizado}</span>
              </div>
              <div className="w6-fila w6-fila--base" style={{ gap: 12 }}>
                <span className="w6-ventas__grande">{formatearCantidad(cifras.vendidos)}</span>
                <span>
                  de <span className="w6-mono" style={{ fontSize: 14 }}>{formatearCantidad(rifa.boletos)}</span> boletos vendidos
                </span>
              </div>
              <BarraVentas porcentaje={porcentaje} vendidos={cifras.vendidos} total={rifa.boletos} />
            </div>
            <div className="w6-ventas__der">
              <div className="w6-ventas__dato">
                <span className="w6-pie">Recaudo</span>
                <span className="w6-ventas__valor">{formatearPesos(cifras.recaudo)}</span>
              </div>
              <div className="w6-ventas__dato">
                <span className="w6-pie">Vendidos hoy</span>
                <span className="w6-ventas__valor">{textoBoletos(cifras.hoy.boletos)}</span>
                <span className="w6-dato">{formatearPesos(cifras.hoy.recaudo)}</span>
              </div>
              <div className="w6-ventas__dato">
                <span className="w6-pie">Reservados ahora</span>
                <span className="w6-ventas__valor">{formatearCantidad(cifras.reservados)}</span>
              </div>
              <div className="w6-ventas__dato">
                <span className="w6-pie">Disponibles</span>
                <span className="w6-ventas__valor">{formatearCantidad(cifras.disponibles)}</span>
              </div>
              <p className="w6-pie" style={{ gridColumn: '3/5', padding: '8px 0 0 16px', borderLeft: '1px solid var(--cl-linea)' }}>
                <AvisoReserva reglas={reglas} />
              </p>
            </div>
          </section>

          <section className="w6-tarjeta w6-mapa w-c8" aria-label="Mapa de números" style={{ minHeight: 592 }}>
            <div className="w6-fila w6-fila--base">
              <h2 className="w6-h3">Mapa de números</h2>
              <span className="w6-dato" style={{ color: 'var(--cl-texto-2)' }}>
                {numeroBoleto(0, cifrasBoleto)} a {numeroBoleto(rifa.boletos - 1, cifrasBoleto)}
              </span>
            </div>
            <div className="w6-mapa__herr">
              <Buscador id="r6-buscar" m={m} className="w6-buscador" />
              <Leyenda totales={totales} cerrada={m.cerrada} ganador={m.ganador !== null} />
            </div>
            <div className="w6-mapa__cuerpo">
              <div>
                <div className="w6-bloques">
                  {m.bloques.map((b, i) => (
                    <FilaBloque key={b.desde} b={b} cifras={cifrasBoleto} abierto={i === m.abierto} alAbrir={() => m.abrirBloque(i, false)} cerrada={m.cerrada} />
                  ))}
                </div>
                <p className="w6-pie" style={{ marginTop: 12 }}>
                  <AyudaBloques m={m} />
                </p>
              </div>
              <TramoAbierto m={m} bloque={m.abierto} />
            </div>
          </section>

          <div className="w-c4 w-pila-5">
            {tarjetaCierre}
            {enVenta ? (
              <section className="w6-tarjeta w-pila-4" aria-label="Comparte tu rifa">
                <h2 className="w6-h3">Comparte tu rifa</h2>
                <CampoEnlace enlace={rifa.enlace} alCopiar={copiarEnlace} />
                <Miniaturas alElegir={setCompartir} />
                <DescargarQr />
                <p className="w6-pie">Las piezas se generan con los datos de tu rifa. El texto legal no se puede quitar.</p>
                <p className="cl-responsable" style={{ textAlign: 'left' }}>
                  Juega con responsabilidad · +18 · Aplican condiciones
                </p>
              </section>
            ) : null}
          </div>

          <Compradores ventas={recientes} total={ventas.compradoresDistintos} hoy={hoy} cifras={cifrasBoleto} alAbrir={setComprador} />

          <section className="w6-tarjeta w-c4" aria-label="Garantías de esta rifa">
            <h2 className="w6-h3" style={{ marginBottom: 8 }}>
              Garantías de esta rifa
            </h2>
            {filasGarantias}
            <AccesoSello rifaId={rifa.id} sello={d.sello} />
            <button className="cl-btn cl-btn--texto" type="button" style={{ margin: '8px 0 4px -12px' }} onClick={() => setGarantias(true)}>
              Ver los comprobantes
            </button>
            <p className="w6-pie">Tus compradores ven este mismo sello en la ficha de la rifa y en su boleto.</p>
          </section>
        </div>
      </main>

      {/* ------------------------------------------------ celular (390) */}
      <Movil
        d={d}
        cifras={cifras}
        porcentaje={porcentaje}
        etiqueta={etiqueta}
        enVenta={enVenta}
        tarjetaCierre={
          enVenta ? (
            <div className="w6-m-cierre" role="group" aria-label="Cierre de ventas">
              <p className="w6-pie">{segundosCierre === null ? 'Cierre de ventas' : 'Cierre de ventas en'}</p>
              {segundosCierre === null ? null : <CuentaRegresiva inicial={segundosCierre} className="w6-cuenta" estilo={{ margin: '2px 0 6px' }} />}
              <p className="w6-pie">{textoCierre}</p>
            </div>
          ) : null
        }
        avisoSinConexion={avisoSinConexion}
        actualizado={actualizado}
        m={m}
        totales={totales}
        filasGarantias={filasGarantias}
        alCopiar={copiarEnlace}
        alCompartir={(p) => setCompartir(p)}
        variante={variante}
      />
      {enVenta ? (
        <div className="w6-m-barra r6-movil r6-m-barra">
          <button
            className="cl-btn cl-btn--bloque"
            type="button"
            onClick={() => {
              const texto = mensajeDeTexto(rifa, rifador);
              if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
                navigator.share({ title: rifa.titulo, text: texto }).catch(() => undefined);
              } else {
                setCompartir('historia');
              }
            }}
          >
            <Icono nombre="compartir" tamano={20} />
            Compartir
          </button>
        </div>
      ) : null}

      {/* ------------------------------------------------ capas */}
      {comprador ? <PanelComprador venta={comprador} cifras={cifrasBoleto} conversaciones={conversaciones} alCerrar={() => setComprador(null)} /> : null}
      {compartir ? (
        <>
          <div className="w6-velo r6-velo" aria-hidden="true" onClick={() => setCompartir(null)} />
          <PanelCompartir rifa={rifa} rifador={rifador} tamano={tamano} inicial={compartir} alCerrar={() => setCompartir(null)} alCopiarEnlace={copiarEnlace} alCopiarMensaje={copiarMensaje} />
        </>
      ) : null}
      {garantias ? <PanelComprobantes rifa={rifa} alCerrar={() => setGarantias(false)} /> : null}
      <AvisoBreve texto={aviso} />
    </MarcoEscritorio>
  );
}

// ---------------------------------------------------------------- piezas

function BarraVentas({ porcentaje, vendidos, total }: { porcentaje: number; vendidos: number; total: number }) {
  return (
    <div className="w6-barra" role="img" aria-label={`${porcentaje} % vendido: ${formatearCantidad(vendidos)} de ${formatearCantidad(total)} boletos`}>
      <div className="cl-progreso__barra">
        <span style={{ '--valor': `${porcentaje}%` } as CSSProperties} />
      </div>
      <span>{porcentaje} %</span>
    </div>
  );
}

function Compradores({ ventas, total, hoy, cifras, alAbrir }: { ventas: Venta[]; total: number; hoy: string; cifras: number; alAbrir: (v: Venta) => void }) {
  const [orden, setOrden] = useState<'recientes' | 'boletos'>('recientes');
  const [todos, setTodos] = useState(false);
  const [filtro, setFiltro] = useState('');
  const lista = useMemo(() => {
    const base = orden === 'boletos' ? [...ventas].sort((a, b) => b.boletos.length - a.boletos.length) : ventas;
    const filtrada = filtro ? base.filter((v) => v.comprador.alias.toLowerCase().includes(filtro.trim().toLowerCase())) : base;
    return todos ? filtrada.slice(0, 25) : filtrada.slice(0, 5);
  }, [ventas, orden, todos, filtro]);
  return (
    <section className="w6-tarjeta w-c8" aria-label="Compradores">
      <div className="w6-tarjeta__cabeza">
        <div className="w6-fila w6-fila--base">
          <h2 className="w6-h3">Compradores</h2>
          <span className="w6-dato">{formatearCantidad(total)}</span>
        </div>
        <div className="cl-segmentado" role="tablist" aria-label="Orden de los compradores" style={{ width: 300 }}>
          <button role="tab" type="button" aria-selected={orden === 'recientes'} onClick={() => setOrden('recientes')}>
            Más recientes
          </button>
          <button role="tab" type="button" aria-selected={orden === 'boletos'} onClick={() => setOrden('boletos')}>
            Más boletos
          </button>
        </div>
      </div>
      <p className="w6-pie" style={{ margin: '4px 0' }}>
        Ves el alias y el nombre parcial de cada comprador. Los datos completos solo aparecen del ganador, cuando Clover verifique su identidad.
      </p>
      {todos ? (
        <div className="cl-campo" style={{ width: 280, margin: '8px 0' }}>
          <label className="cl-oculto" htmlFor="r6-buscar-alias">
            Buscar por alias
          </label>
          <span className="cl-entrada">
            <Icono nombre="buscar" tamano={20} />
            <input id="r6-buscar-alias" placeholder="Buscar por alias" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
          </span>
        </div>
      ) : null}
      {ventas.length === 0 ? (
        <p className="w6-pie" role="status" style={{ margin: '16px 0 0', color: 'var(--cl-texto)' }}>
          Aún no hay ventas en esta rifa. Cuando alguien compre, lo verás aquí.
        </p>
      ) : (
        <table className="cl-tabla w6-tabla">
          <colgroup>
            <col style={{ width: 220 }} />
            <col />
            <col style={{ width: 110 }} />
            <col style={{ width: 110 }} />
          </colgroup>
          <thead>
            <tr>
              <th>Comprador</th>
              <th>Números</th>
              <th className="cl-tabla__num">Boletos</th>
              <th className="cl-tabla__num">Hora</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((v) => (
              <tr key={v.id}>
                <td>
                  <button className="w6-comprador r6-boton" type="button" onClick={() => alAbrir(v)} aria-label={`Ver al comprador ${v.comprador.alias}`}>
                    <span className="cl-avatar" aria-hidden="true">
                      {v.comprador.alias.charAt(0).toUpperCase()}
                    </span>
                    <span>
                      <span className="cl-tabla__principal">{v.comprador.alias}</span>
                      <span className="cl-tabla__sub">{nombreParcial(v.comprador.nombre)}</span>
                    </span>
                  </button>
                </td>
                <td className="w6-numeros">{formatearNumeros(v.boletos, cifras)}</td>
                <td className="cl-tabla__dato cl-tabla__num">{textoBoletos(v.boletos.length)}</td>
                <td className="cl-tabla__dato cl-tabla__num">{horaVenta(v, hoy)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {todos || ventas.length === 0 ? null : (
        <button className="cl-btn cl-btn--secundario" type="button" style={{ marginTop: 16 }} onClick={() => setTodos(true)}>
          Ver los <span className="cl-btn__dato">{formatearCantidad(total)}</span> compradores
        </button>
      )}
    </section>
  );
}

function FilasGarantias({ rifa, rifador, reglas }: { rifa: Rifa; rifador: Rifador; reglas: ReglasRifa }) {
  const autorizada = [...rifa.linea].reverse().find((h) => h.estado === 'Autorizada');
  const derechos = calcularAdelanto({ boletos: rifa.boletos, precio: rifa.precio, valorPremio: rifa.premio.valor, porcentajes: reglas.porcentajes }).derechos;
  const premioVerificado = rifa.evidencias.filter((e) => e.id !== 'propiedad').every((e) => e.estado === 'Aprobada');
  const [comprobante, numeroComprobante] = (rifa.comprobanteDerechos ?? '').split(/\s(?=N\.º)/);
  return (
    <>
      {rifador.verificado ? (
        <Garantia icono={<InsigniaVerificado tamano={24} decorativo />} titulo="Rifador verificado">
          {rifador.nombre}
          {rifador.nit ? (
            <>
              {' '}
              · NIT <span className="w6-mono">{rifador.nit}</span>
            </>
          ) : null}
        </Garantia>
      ) : null}
      {premioVerificado ? (
        <Garantia icono="premio" titulo="Premio verificado">
          Factura y serial revisados por Clover
        </Garantia>
      ) : null}
      {rifa.autorizacion ? (
        <Garantia
          icono="autorizacion"
          titulo={
            <>
              Autorizada ·{' '}
              <span className="w6-mono" style={{ fontSize: 14 }}>
                {rifa.autorizacion}
              </span>
            </>
          }
        >
          {autorizada ? (
            <>
              Autorizada el <span className="w6-mono">{formatearFecha(autorizada.fecha)}</span>
            </>
          ) : null}
        </Garantia>
      ) : null}
      {rifa.poliza?.vigente ? (
        <Garantia icono="poliza" titulo="Póliza vigente">
          <span className="w6-mono">{rifa.poliza.numero}</span>
          {rifa.poliza.modo === 'aliada' ? ' · Aseguradora aliada' : null}
        </Garantia>
      ) : null}
      {rifa.comprobanteDerechos ? (
        <Garantia icono="derechos-pagados" titulo="Derechos pagados">
          <span className="w6-mono">{formatearPesos(derechos)}</span> · {comprobante} {numeroComprobante ? <span className="w6-mono">{numeroComprobante}</span> : null}
        </Garantia>
      ) : null}
    </>
  );
}

function Garantia({ icono, titulo, children }: { icono: string | ReactNode; titulo: ReactNode; children: ReactNode }) {
  return (
    <div className="w6-garantia">
      <span className="cl-icono-caja">{typeof icono === 'string' ? <Icono nombre={icono} /> : icono}</span>
      <div>
        <p>{titulo}</p>
        <small>{children}</small>
      </div>
    </div>
  );
}

function MasOpciones({ rutaCanal }: { rutaCanal: string }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAbierto(false);
    };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto]);
  return (
    <span className="r6-menu-ancla" ref={ref}>
      <button className="cl-btn-icono" type="button" aria-label="Más opciones" aria-haspopup="menu" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>
        <Icono nombre="mas-opciones" />
      </button>
      {abierto ? (
        <div className="w6-menu r6-menu" role="menu" aria-label="Más opciones">
          <button className="r6-boton" role="menuitem" type="button" onClick={() => setAbierto(false)}>
            Ver la ficha pública
          </button>
          <button className="r6-boton" role="menuitem" type="button" onClick={() => setAbierto(false)}>
            Descargar el reporte de ventas (PDF)
          </button>
          <Link role="menuitem" href={rutaCanal}>
            Ir al canal de la rifa
          </Link>
          <Link role="menuitem" href="/preguntas">
            Ver las preguntas de la rifa
          </Link>
          <Link role="menuitem" href="/respuestas-automaticas">
            Respuestas automáticas
          </Link>
          <Link role="menuitem" href="/videos/nuevo">
            Subir video
          </Link>
          <Link role="menuitem" href="/asistente">
            Ayuda con esta rifa
          </Link>
        </div>
      ) : null}
    </span>
  );
}

function PanelComprador({ venta, cifras, conversaciones, alCerrar }: { venta: Venta; cifras: number; conversaciones: Conversacion[]; alCerrar: () => void }) {
  const alias = venta.comprador.alias;
  const ruta = rutaConversacion(conversaciones, (c) => c.tipo === 'comprador' && c.titulo === alias);
  return (
    <PanelDerecho etiqueta={`Comprador ${alias}`} alCerrar={alCerrar} className="w6-panel r6-panel">
      <div className="w6-panel__cabeza">
        <div className="w6-fila">
          <span className="cl-avatar w6-avatar-gris" aria-hidden="true">
            {alias.charAt(0).toUpperCase()}
          </span>
          <div>
            <p className="w6-h3 r6-foco-titulo" tabIndex={-1} data-foco-inicial>
              {alias}
            </p>
            <p className="w6-pie" style={{ fontSize: 16, lineHeight: '24px' }}>
              {nombreParcial(venta.comprador.nombre)}
            </p>
          </div>
        </div>
        <button className="cl-btn-icono" type="button" aria-label="Cerrar" onClick={alCerrar}>
          <Icono nombre="cerrar" />
        </button>
      </div>
      <div className="w6-panel__cuerpo" style={{ paddingTop: 8 }}>
        <div className="w6-datos" style={{ borderTop: '1px solid var(--cl-linea)' }}>
          <div className="w6-datos__fila">
            <span>Boletos</span>
            <span>{formatearNumeros(venta.boletos, cifras)}</span>
          </div>
          <div className="w6-datos__fila">
            <span>Comprado</span>
            <span>
              {formatearFecha(venta.instante)} · {formatearHora(venta.instante)}
            </span>
          </div>
          <div className="w6-datos__fila" style={{ borderBottom: '1px solid var(--cl-linea)' }}>
            <span>Total</span>
            <span>{formatearPesos(venta.total)}</span>
          </div>
        </div>
        <p className="w6-pie">Ves el alias y el nombre parcial de cada comprador. Los datos completos solo aparecen del ganador, cuando Clover verifique su identidad.</p>
        <Link className="cl-btn cl-btn--secundario" href={ruta} style={{ alignSelf: 'flex-start' }}>
          <Icono nombre="mensajes" tamano={20} />
          Escribirle a {alias}
        </Link>
      </div>
    </PanelDerecho>
  );
}

function PanelComprobantes({ rifa, alCerrar }: { rifa: Rifa; alCerrar: () => void }) {
  const filas = [rifa.autorizacion, rifa.poliza?.numero, rifa.comprobanteDerechos].filter((x): x is string => Boolean(x));
  return (
    <PanelDerecho etiqueta="Garantías de esta rifa" alCerrar={alCerrar} className="w6-panel r6-panel">
      <div className="w6-panel__cabeza">
        <h2 className="w6-h3 r6-foco-titulo" tabIndex={-1} data-foco-inicial>
          Garantías de esta rifa
        </h2>
        <button className="cl-btn-icono" type="button" aria-label="Cerrar" onClick={alCerrar}>
          <Icono nombre="cerrar" />
        </button>
      </div>
      <div className="w6-panel__cuerpo">
        <div className="w6-datos" style={{ borderTop: '1px solid var(--cl-linea)' }}>
          {filas.map((f) => (
            <div className="w6-datos__fila" key={f}>
              <span className="w6-mono" style={{ color: 'var(--cl-texto)' }}>
                {f}
              </span>
              <button className="cl-btn cl-btn--texto" type="button" style={{ fontFamily: 'var(--cl-tipografia-familia-sans)', fontSize: 16 }}>
                Descargar
              </button>
            </div>
          ))}
        </div>
      </div>
    </PanelDerecho>
  );
}

// ---------------------------------------------------------------- celular

function Movil({
  d,
  cifras,
  porcentaje,
  etiqueta,
  enVenta,
  tarjetaCierre,
  avisoSinConexion,
  actualizado,
  m,
  totales,
  filasGarantias,
  alCopiar,
  alCompartir,
  variante,
}: {
  d: DatosPanel;
  cifras: { vendidos: number; recaudo: number; hoy: { boletos: number }; reservados: number; disponibles: number };
  porcentaje: number;
  etiqueta: string;
  enVenta: boolean;
  tarjetaCierre: ReactNode;
  avisoSinConexion: ReactNode;
  actualizado: string;
  m: EstadoMapa;
  totales: { vendidos: number; reservados: number; disponibles: number };
  filasGarantias: ReactNode;
  alCopiar: () => void;
  alCompartir: (p: Pieza) => void;
  variante: string;
}) {
  const { rifa, ventas } = d;
  const [verGarantias, setVerGarantias] = useState(false);
  const [verCompradores, setVerCompradores] = useState(false);
  const contenedor = useRef<HTMLElement>(null);
  const abiertoRef = useRef<HTMLDivElement>(null);
  const bloqueVariante = variante === 'bloque';

  // Mesa «Bloque abierto · 390»: la página llega desplazada hasta el bloque desplegado.
  useEffect(() => {
    if (!bloqueVariante) return;
    const main = contenedor.current;
    const fila = abiertoRef.current;
    if (main && fila) main.scrollTop = fila.offsetTop - main.offsetTop - 41;
  }, [bloqueVariante]);

  const { bloques, abiertoMovil: abierto } = m;
  const antes = abierto === null ? bloques : bloques.slice(0, abierto);
  const despues = abierto === null ? [] : bloques.slice(abierto + 1);
  const bAbierto = abierto === null ? null : bloques[abierto];

  return (
    <main ref={contenedor} className="w-movil__contenido w6-m-compacta r6-movil r6-m-contenido" aria-label={rifa.titulo}>
      <div className="w-pila-2">
        <Link className="w6-m-atras" href="/rifas">
          <Icono nombre="atras" tamano={20} />
          Mis rifas
        </Link>
        <div className="w6-titulo">
          <h1 className="w6-h3">{rifa.titulo}</h1>
          <EtiquetaContorno>{etiqueta}</EtiquetaContorno>
        </div>
        <div className="w6-m-rifa">
          <span className="cl-foto" aria-hidden="true">
            <Icono nombre="premio" />
          </span>
          <div className="w6-m-rifa__datos">
            <span className="w6-dato">
              <Icono nombre="fecha" tamano={16} />
              Sorteo {formatearFecha(rifa.fechaSorteo)} · {rifa.horaSorteo}
            </span>
            <span>{nombreLoteria(rifa)}</span>
            <span>
              Boleto <span className="w6-dato">{formatearPesos(rifa.precio)}</span> · <span className="w6-dato">{formatearCantidad(rifa.boletos)}</span> boletos
            </span>
            {rifa.autorizacion ? (
              <span className="w6-dato" style={{ color: 'var(--cl-texto-2)' }}>
                {rifa.autorizacion}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {avisoSinConexion}
      <section className={`w6-tarjeta w-pila-2${variante === 'sin-conexion' ? ' r6-gris' : ''}`} style={{ padding: 16 }} aria-label="Ventas en vivo">
        <div className="w6-tarjeta__cabeza">
          <span className="w6-pie" style={{ color: 'var(--cl-texto)' }}>
            Ventas en vivo
          </span>
          <span className="w6-pie w6-mono">Actualizado {actualizado}</span>
        </div>
        <div className="w6-fila w6-fila--base" style={{ gap: 10 }}>
          <span className="w6-ventas__grande">{formatearCantidad(cifras.vendidos)}</span>
          <span>
            de <span className="w6-dato">{formatearCantidad(rifa.boletos)}</span> boletos vendidos
          </span>
        </div>
        <BarraVentas porcentaje={porcentaje} vendidos={cifras.vendidos} total={rifa.boletos} />
        <div className="w6-m-cifras w6-m-cifras--filetes">
          <div className="w6-m-cifra">
            <span className="w6-pie">Recaudo</span>
            <span>{formatearPesos(cifras.recaudo)}</span>
          </div>
          <div className="w6-m-cifra">
            <span className="w6-pie">Vendidos hoy</span>
            <span>{textoBoletos(cifras.hoy.boletos)}</span>
          </div>
          <div className="w6-m-cifra">
            <span className="w6-pie">Reservados ahora</span>
            <span>{formatearCantidad(cifras.reservados)}</span>
          </div>
          <div className="w6-m-cifra">
            <span className="w6-pie">Disponibles</span>
            <span>{formatearCantidad(cifras.disponibles)}</span>
          </div>
        </div>
        <p className="w6-pie">
          <AvisoReserva reglas={d.reglas} />
        </p>
        {tarjetaCierre}
      </section>

      <section aria-label="Mapa de números">
        <div className="w6-fila w6-fila--base">
          <h2 className="w6-h3">Mapa de números</h2>
          <span className="w6-dato" style={{ color: 'var(--cl-texto-2)' }}>
            {numeroBoleto(0, m.cifras)} a {numeroBoleto(rifa.boletos - 1, m.cifras)}
          </span>
        </div>
        <Buscador id="r6-buscar-movil" m={m} estilo={{ margin: '10px 0 8px' }} />
        <Leyenda totales={totales} estilo={{ marginBottom: 8, rowGap: 6 }} cerrada={m.cerrada} ganador={m.ganador !== null} />
        <div className={`w6-bloques${bAbierto ? '' : ' w6-m-bloques--compacta'}`}>
          {antes.map((b, i) => (
            <FilaBloque key={b.desde} b={b} cifras={m.cifras} abierto={false} alAbrir={() => m.abrirBloque(i, true)} movil cerrada={m.cerrada} />
          ))}
        </div>
        {bAbierto && abierto !== null ? (
          <>
            <div className="w6-bloques" ref={abiertoRef}>
              <FilaBloque b={bAbierto} cifras={m.cifras} abierto alAbrir={() => m.abrirBloque(abierto, true)} movil cerrada={m.cerrada} />
            </div>
            <TramoAbierto m={m} bloque={abierto} movil />
            {despues.length ? (
              <div className="w6-bloques" style={{ marginTop: 12, borderTop: '1px solid var(--cl-linea)' }}>
                {despues.map((b, i) => (
                  <FilaBloque key={b.desde} b={b} cifras={m.cifras} abierto={false} alAbrir={() => m.abrirBloque(abierto + 1 + i, true)} movil cerrada={m.cerrada} />
                ))}
              </div>
            ) : null}
          </>
        ) : null}
        <p className="w6-pie" style={{ marginTop: 8 }}>
          <AyudaBloques m={m} movil />
        </p>
      </section>

      <div>
        <button className="w6-m-fila r6-boton" type="button" style={{ borderTop: '1px solid var(--cl-linea)' }} aria-expanded={verCompradores} onClick={() => setVerCompradores((v) => !v)}>
          Compradores
          <span className="w6-dato" style={{ color: 'var(--cl-texto-2)', fontWeight: 500 }}>
            {formatearCantidad(ventas.compradoresDistintos)}
          </span>
          <Icono nombre={verCompradores ? 'abajo' : 'adelante'} tamano={20} className="w6-empuje" />
        </button>
        {verCompradores && d.recientes.length === 0 ? (
          <p className="w6-pie" role="status" style={{ padding: '8px 0' }}>
            Aún no hay ventas en esta rifa.
          </p>
        ) : verCompradores ? (
          <ul className="r6-m-compradores">
            {d.recientes.map((v) => (
              <li key={v.id}>
                <span>
                  <b>{v.comprador.alias}</b> {nombreParcial(v.comprador.nombre)}
                </span>
                <span className="w6-dato">{formatearNumeros(v.boletos, m.cifras)}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <button className="w6-m-fila r6-boton" type="button" aria-expanded={verGarantias} onClick={() => setVerGarantias((v) => !v)}>
          Garantías de esta rifa
          <Icono nombre={verGarantias ? 'arriba' : 'abajo'} tamano={20} className="w6-empuje" />
        </button>
        {verGarantias ? <div className="r6-m-garantias">{filasGarantias}</div> : null}
        <AccesoSello rifaId={rifa.id} sello={d.sello} movil />
      </div>

      {enVenta ? (
        <section className="w-pila-3 w6-m-comparte" aria-label="Comparte tu rifa">
          <h2 className="w6-h3">Comparte tu rifa</h2>
          <CampoEnlace enlace={rifa.enlace} alCopiar={alCopiar} />
          <Miniaturas alElegir={alCompartir} carrusel />
          <DescargarQr />
          <p className="w6-pie">Las piezas se generan con los datos de tu rifa. El texto legal no se puede quitar.</p>
          <p className="cl-responsable" style={{ textAlign: 'left' }}>
            Juega con responsabilidad · +18 · Aplican condiciones
          </p>
        </section>
      ) : null}
    </main>
  );
}

function nombreLoteria(rifa: Rifa): string {
  if (rifa.tipoSorteo === 'aleatorio') return nombreSorteo(rifa);
  const nombres: Record<Rifa['loteria'], string> = { medellin: 'Lotería de Medellín', manizales: 'Lotería de Manizales', bogota: 'Lotería de Bogotá', boyaca: 'Lotería de Boyacá' };
  return nombres[rifa.loteria];
}
