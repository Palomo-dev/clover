'use client';

/**
 * R15 · Sorteo y resultado (rweb/f6.md, plantilla Estado 7 + 5). Mesas: R15-1440 (resultado y
 * ganador) y `?estado=cerradas` (ventas cerradas, esperando el sorteo). Sin parámetro se muestra
 * el resultado si el repositorio ya lo tiene. El ganador sale de `boletoGanador({ numero, serie }, tamano)`.
 * Con la API, las horas (cierre de ventas, publicación), el nombre completo y la ciudad del ganador, el estado
 * de su identidad y la línea del ganador salen de `ResultadoSorteo`; las horas y la cédula de la escena
 * (`datos-locales.ts`) solo se usan con la fuente de ejemplo.
 */
import Link from 'next/link';
import { useEffect, useState, type CSSProperties } from 'react';
import {
  boletoGanador,
  cifrasGanadoras,
  explicarGanador,
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearHora,
  formatearPesos,
  horaCierreVentas,
  loteria,
  numeroBoleto,
  tamanoDe,
  type BloqueNumeros,
  type Conversacion,
  type EstadoNumero,
  type ReglasRifa,
  type ResultadoSorteo,
  type Rifa,
  type TamanoRifa,
} from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { ComoSeElige, EtiquetaContorno, FranjaLegal, migasRifa, Paso, rutaConversacion, TituloConEtiqueta, useRifaId } from './comunes';
import { REPORTE_SORTEO, RESULTADO_ESCENA } from './datos-locales';
import { bloqueDe, rangoBloque, rangoEnTexto, TAMANO_TRAMO, tramoDe } from './mapa';

interface DatosSorteo {
  rifa: Rifa;
  resultado: ResultadoSorteo | null;
  reglas: ReglasRifa;
  tamano: TamanoRifa;
  bloques: BloqueNumeros[];
  conversaciones: Conversacion[];
}

export function SorteoResultado() {
  const id = useRifaId();
  const variante = useVariante();
  const datos = useDatos<DatosSorteo>(async (r) => {
    const [rifa, resultado, reglas, bloques, conversaciones] = await Promise.all([r.obtenerRifa(id), r.obtenerResultado(id), r.obtenerReglas(), r.obtenerBloques(id), r.listarConversaciones()]);
    return { rifa, resultado, reglas, tamano: tamanoDe(rifa.boletos, reglas.tamanos), bloques, conversaciones };
  }, [id]);

  if (variante === 'error' || datos.estado === 'error') {
    return (
      <MarcoEscritorio activo="rifas" migas="Mis rifas" titulo="Sorteo y resultado">
        <ErrorCarga titulo="No pudimos cargar el resultado. Revisa tu conexión." texto="" reintentar={datos.recargar} />
      </MarcoEscritorio>
    );
  }
  if (variante === 'cargando' || datos.estado === 'cargando') {
    return (
      <MarcoEscritorio activo="rifas" migas="Mis rifas" titulo="Sorteo y resultado">
        <Cargando texto="Cargando el sorteo…" />
      </MarcoEscritorio>
    );
  }
  const d = datos.datos;
  const cerradas = variante === 'cerradas' || !d.resultado;
  return (
    <MarcoEscritorio
      activo="rifas"
      migas={migasRifa(d.rifa)}
      titulo={<TituloConEtiqueta titulo="Sorteo y resultado" etiqueta={<EtiquetaContorno>{cerradas ? 'Ventas cerradas' : 'Sorteada'}</EtiquetaContorno>} />}
      sinContenido
    >
      <FranjaLegal rifa={d.rifa} />
      <main className="w6-contenido r6-contenido">{cerradas ? <VentasCerradas d={d} /> : <Resultado d={d} resultado={d.resultado as ResultadoSorteo} />}</main>
    </MarcoEscritorio>
  );
}

/** Cuenta regresiva `HH:MM:SS` que corre. */
function Reloj({ inicial }: { inicial: number }) {
  const [s, setS] = useState(inicial);
  useEffect(() => {
    const t = setInterval(() => setS((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  const p = (n: number) => String(n).padStart(2, '0');
  return (
    <p className="w6-cuenta" style={{ margin: '4px 0' }} role="timer" aria-live="off">
      {p(Math.floor(s / 3600))}:{p(Math.floor((s % 3600) / 60))}:{p(s % 60)}
    </p>
  );
}

function minutos(h: string): number {
  const [a, b] = h.split(':').map(Number) as [number, number];
  return a * 60 + b;
}

/** `15/01/2027 · 23:40` de un instante ISO. */
function fechaYHora(instante: string): string {
  return `${formatearFecha(instante)} · ${formatearHora(instante)}`;
}

// ---------------------------------------------------------------- (a) ventas cerradas

function VentasCerradas({ d }: { d: DatosSorteo }) {
  const { rifa, resultado, reglas, tamano } = d;
  // Horas del reporte y su código: marcadores de la escena, solo con la fuente de ejemplo.
  const escena = useRepositorio().origen === 'ejemplo';
  const vendidos = resultado?.vendidosAlCierre ?? rifa.vendidos;
  const sinVender = rifa.boletos - vendidos;
  const porcentaje = Math.round((vendidos * 100) / rifa.boletos);
  // Hora real del cierre si la API la da; si no, la que dicta la regla (horas antes del sorteo).
  const cerradasEn = resultado?.ventasCerradas;
  const fecha = formatearFecha(cerradasEn || resultado?.cierreVentas || rifa.fechaSorteo);
  const cierre = cerradasEn ? formatearHora(cerradasEn) : horaCierreVentas(rifa.horaSorteo, reglas.horasCierreAntesDelSorteo);
  const publicado = resultado?.resultadoPublicado;
  const lot = loteria(rifa.loteria).nombre;
  return (
    <div className="w-reticula">
      <section className="w6-tarjeta w-c7" aria-label="Reporte previo al sorteo">
        <h2 className="w6-h3">Reporte previo al sorteo</h2>
        <p style={{ margin: '8px 0 24px' }}>
          Es la lista de los <span className="w6-dato">{formatearCantidad(vendidos)}</span> boletos vendidos. Se envía antes del sorteo para que nadie pueda cambiarla después.
        </p>
        <ol className="cl-pasos w6-tiempo">
          <Paso estado="hecho" n={1} titulo="Ventas cerradas" fecha={`${fecha} · ${cierre}`} />
          <Paso estado="hecho" n={2} titulo="Lista enviada a Clover" fecha={escena ? `${fecha} · ${REPORTE_SORTEO.enviadaAClover}` : undefined} />
          <Paso estado="hecho" n={3} titulo="Lista enviada al operador" fecha={escena ? `${fecha} · ${REPORTE_SORTEO.enviadaAlOperador}` : undefined} />
          <Paso estado={publicado ? 'hecho' : 'pendiente'} n={4} titulo={`Sorteo de la ${lot}`} fecha={`${formatearFecha(rifa.fechaSorteo)} · ${rifa.horaSorteo}`} />
          <Paso estado={publicado ? 'hecho' : 'pendiente'} n={5} titulo="Resultado publicado en Clover" fecha={publicado ? fechaYHora(publicado) : undefined} />
        </ol>
        {escena ? (
          <div className="w6-datos__fila" style={{ marginTop: 16, borderTop: '1px solid var(--cl-linea)' }}>
            <span>Código del reporte</span>
            <span>{REPORTE_SORTEO.codigo}</span>
          </div>
        ) : null}
        <button className="cl-btn cl-btn--secundario" type="button" style={{ marginTop: 8 }}>
          <Icono nombre="documento" tamano={20} />
          Ver el reporte (PDF)
        </button>
        <p className="w6-pie" style={{ marginTop: 16 }}>
          Tu copia muestra el número y el alias de cada boleto. Clover y el operador reciben además el nombre y el documento de cada comprador.
        </p>
      </section>

      <div className="w-c5 w-pila-4">
        <section className="w6-tarjeta w-pila-2" aria-label="Cierre de ventas">
          <p className="w6-pie">
            Ventas cerradas el <span className="w6-mono">{fecha}</span> a las <span className="w6-mono">{cierre}</span>
          </p>
          <div className="w6-fila w6-fila--base" style={{ gap: 12 }}>
            <span className="w6-ventas__grande">{formatearCantidad(vendidos)}</span>
            <span>
              de <span className="w6-dato">{formatearCantidad(rifa.boletos)}</span> boletos vendidos
            </span>
          </div>
          <div className="w6-barra" role="img" aria-label={`${porcentaje} % vendido: ${formatearCantidad(vendidos)} de ${formatearCantidad(rifa.boletos)} boletos`}>
            <div className="cl-progreso__barra">
              <span style={{ '--valor': `${porcentaje}%` } as CSSProperties} />
            </div>
            <span>{porcentaje} %</span>
          </div>
          <div className="w6-datos w6-datos--compacta">
            <div className="w6-datos__fila">
              <span>Recaudo</span>
              <span>{formatearPesos(vendidos * rifa.precio)}</span>
            </div>
            <div className="w6-datos__fila">
              <span>Sin vender</span>
              <span>{formatearCantidad(sinVender)} boletos</span>
            </div>
          </div>
          <p className="w6-pie">
            Los <span className="w6-mono">{formatearCantidad(sinVender)}</span> boletos sin vender no participan en el sorteo.
          </p>
        </section>
        <section className="w6-tarjeta" aria-label="Cuenta regresiva al sorteo">
          <p className="w6-pie">El sorteo empieza en</p>
          <Reloj inicial={(minutos(rifa.horaSorteo) - minutos(REPORTE_SORTEO.enviadaAlOperador)) * 60} />
          <p className="w6-pie">
            Hoy, <span className="w6-mono">{formatearFecha(rifa.fechaSorteo)}</span>, a las <span className="w6-mono">{rifa.horaSorteo}</span> · {lot}
          </p>
        </section>
        <ComoSeElige rifa={rifa} tamano={tamano} compacto />
        <div className="w-pila-2">
          <p className="w6-pie" id="r6-ayuda-coordinar">
            Podrás coordinar la entrega cuando Clover verifique al ganador.
          </p>
          <button className="cl-btn cl-btn--bloque r6-deshabilitado" type="button" disabled aria-describedby="r6-ayuda-coordinar">
            Coordinar la entrega
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- (b) y (c) resultado y ganador

/** Número del premio mayor con las cifras que no cuentan en gris y las que cuentan subrayadas. */
function CifrasPremio({ valor, cuentan, etiqueta }: { valor: string; cuentan: number; etiqueta: string }) {
  const corte = Math.max(0, valor.length - cuentan);
  return (
    <p className="w6-premio" role="img" aria-label={`${etiqueta} ${valor}. Cuentan: ${valor.slice(corte).split('').join(', ')}.`}>
      {corte > 0 ? <span className="gris">{valor.slice(0, corte)}</span> : null}
      <u>{valor.slice(corte)}</u>
    </p>
  );
}

function Resultado({ d, resultado }: { d: DatosSorteo; resultado: ResultadoSorteo }) {
  // Horas de la escena y cédula del ganador: solo con los datos de ejemplo. La API no las trae (BRECHAS-api.md).
  const escena = useRepositorio().origen === 'ejemplo';
  const conHora = (f: string, h: string) => (escena ? `${f} · ${h}` : f);
  const { rifa, tamano, conversaciones } = d;
  const premio = { numero: resultado.numeroPremioMayor, ...(resultado.seriePremioMayor ? { serie: resultado.seriePremioMayor } : {}) };
  const ganador = boletoGanador(premio, tamano);
  const lot = loteria(rifa.loteria).nombre;
  const fecha = formatearFecha(resultado.fecha);
  const regla = tamano.regla;
  const cuentanNumero = regla.tipo === 'ultimas-cifras' ? regla.cifras : regla.cifrasNumero;
  const g = resultado.ganador;
  const rutaCanal = rutaConversacion(conversaciones, (c) => c.tipo === 'canal' && c.rifaId === rifa.id);
  // Datos reales del ganador para coordinar la entrega (API). Sin ellos, la pantalla sigue como en la escena.
  const ge = resultado.ganadorEntrega;
  const nombreGanador = ge?.nombreCompleto || g?.nombre || '';
  const ciudadGanador = ge ? ge.ciudad || g?.ciudad || 'Ciudad por confirmar' : '';
  const verificada = ge ? ge.verificacionIdentidad === 'verificada' : Boolean(g?.verificado);
  const fechaVerificada = ge?.identidadVerificada || g?.verificado || '';
  const avisado = ge ? Boolean(ge.notificado) : true;
  const confirmado = resultado.resultadoPublicado ? fechaYHora(resultado.resultadoPublicado) : conHora(fecha, RESULTADO_ESCENA.confirmado);
  return (
    <div className="w-reticula">
      <div className="w-c7 w-pila-5">
        <section className="w6-tarjeta" aria-label="Resultado oficial">
          <p className="w6-pie">
            Resultado oficial · {lot} · Sorteo del <span className="w6-mono">{fecha}</span>
          </p>
          <div className="r6-premio">
            <div>
              <p style={{ marginTop: 12, fontWeight: 600 }}>Premio mayor</p>
              <div style={{ margin: '4px 0 12px' }}>
                <CifrasPremio valor={resultado.numeroPremioMayor} cuentan={cuentanNumero} etiqueta="Premio mayor" />
              </div>
            </div>
            {resultado.seriePremioMayor && regla.tipo === 'numero-y-serie' ? (
              <div>
                <p style={{ marginTop: 12, fontWeight: 600 }}>Serie</p>
                <div style={{ margin: '4px 0 12px' }}>
                  <CifrasPremio valor={resultado.seriePremioMayor} cuentan={regla.cifrasSerie} etiqueta="Serie" />
                </div>
              </div>
            ) : null}
          </div>
          <p>{explicarGanador(premio, tamano)}</p>
        </section>

        <section className="w6-tarjeta" aria-label="Evidencia oficial">
          <h2 className="w6-h3" style={{ marginBottom: 16 }}>
            Evidencia oficial
          </h2>
          <div className="w6-evidencia">
            <div className="w6-evidencia__foto">
              <Icono nombre="documento" tamano={32} />
              Captura del resultado oficial
            </div>
            <div>
              <div className="w6-datos w6-datos--apilada">
                <div className="w6-datos__fila">
                  <span>Fuente 1</span>
                  <span className="w6-texto">Sitio oficial de la {lot}</span>
                </div>
                <div className="w6-datos__fila">
                  <span>Fuente 2</span>
                  <span className="w6-texto">Acta del sorteo publicada por la lotería</span>
                </div>
                <div className="w6-datos__fila">
                  <span>Confirmado por Clover</span>
                  <span>{confirmado}</span>
                </div>
              </div>
              <button className="cl-btn cl-btn--secundario" type="button" style={{ marginTop: 12 }}>
                Ver la evidencia
              </button>
            </div>
          </div>
        </section>

        <MapaCierre d={d} ganador={resultado.vendido ? ganador : null} numeroGanador={ganador} />
      </div>

      <div className="w-c5 w-pila-5">
        {resultado.vendido && g ? (
          <div className="w-pila-2">
            <section className="w6-ganador" aria-label="Boleto ganador">
              <span className="cl-etiqueta cl-etiqueta--ganador">
                <Icono nombre="ganador" tamano={16} />
                Ganador
              </span>
              <p className="w6-ganador__rotulo">Boleto ganador</p>
              <p className="w6-ganador__numero">{formatearBoleto(ganador, tamano.cifras)}</p>
              <p className="w6-ganador__nombre">{nombreGanador}</p>
              <p className="w6-ganador__sub">
                {g.alias}
                {ciudadGanador ? ` · ${ciudadGanador}` : null}
                {escena && !ge ? (
                  <>
                    {' '}· C.C. terminada en <span className="w6-mono">{RESULTADO_ESCENA.cedulaTermina}</span>
                  </>
                ) : null}
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="w6-ganador__simbolo r6-giro" src="/marca/clover_simbolo_negativo_sinfondo.svg" alt="" />
            </section>
            <p>
              El boleto <span className="w6-dato">{formatearBoleto(ganador, tamano.cifras)}</span> ganó la {rifa.titulo}.{avisado ? ' Clover ya le avisó al ganador.' : ''}
            </p>
          </div>
        ) : (
          <section className="w6-tarjeta" aria-label="Número ganador sin vender">
            <p>
              El número {numeroBoleto(ganador, cifrasGanadoras(tamano))} no se vendió. El premio se sortea de nuevo entre los {formatearCantidad(resultado.vendidosAlCierre)} boletos vendidos con el siguiente sorteo de la {lot}.
            </p>
          </section>
        )}

        {g ? (
          <section className="w6-tarjeta" aria-label="Verificación del ganador">
            <h2 className="w6-h3" style={{ marginBottom: 16 }}>
              Verificación del ganador
            </h2>
            <ol className="cl-pasos w6-tiempo w6-tiempo--compacta">
              {resultado.lineaGanador?.length ? (
                resultado.lineaGanador.map((p, i) => <Paso key={p.paso} estado={p.estado} n={i + 1} titulo={p.titulo} fecha={p.fecha ? fechaYHora(p.fecha) : undefined} />)
              ) : (
                <>
                  <Paso estado="hecho" n={1} titulo="Resultado publicado" fecha={confirmado} />
                  <Paso estado="hecho" n={2} titulo="Ganador notificado" fecha={conHora(fecha, RESULTADO_ESCENA.notificado)} />
                  <Paso estado="hecho" n={3} titulo="Verificando identidad" />
                  <Paso estado={verificada ? 'hecho' : 'actual'} n={4} titulo="Identidad verificada" fecha={fechaVerificada ? formatearFecha(fechaVerificada) : undefined} />
                </>
              )}
            </ol>
            {verificada ? (
              <div className="cl-aviso cl-aviso--exito" style={{ marginTop: 16 }}>
                <Icono nombre="verificado" className="r6-icono-negro" />
                <p>
                  Clover verificó la identidad del ganador
                  {fechaVerificada ? (
                    <>
                      {' '}el <span className="w6-dato">{formatearFecha(fechaVerificada)}</span>
                    </>
                  ) : null}
                  . Ya puedes coordinar la entrega.
                </p>
              </div>
            ) : ge?.verificacionIdentidad === 'rechazada' ? (
              <div className="cl-aviso cl-aviso--alerta" style={{ marginTop: 16 }} role="status">
                <Icono nombre="alerta" className="r6-icono-negro" />
                <p id="r6-ayuda-coordinar">
                  <b>{ge.verificacionTexto}</b>. Todavía no puedes coordinar la entrega.
                </p>
              </div>
            ) : (
              <div className="cl-aviso" style={{ marginTop: 16 }} role="status">
                <Icono nombre="reloj" />
                <p id="r6-ayuda-coordinar">
                  <b>{ge?.verificacionTexto || 'Verificando identidad'}</b>. Podrás coordinar la entrega cuando Clover verifique al ganador.
                </p>
              </div>
            )}
          </section>
        ) : null}

        <div className="w-pila-2">
          {g && verificada ? (
            <Link className="cl-btn cl-btn--bloque" href={`/rifas/${rifa.id}/entrega`}>
              Coordinar la entrega
            </Link>
          ) : g ? (
            <button className="cl-btn cl-btn--bloque r6-deshabilitado" type="button" disabled aria-describedby="r6-ayuda-coordinar">
              Coordinar la entrega
            </button>
          ) : null}
          <Link className="cl-btn cl-btn--texto" href={rutaCanal} style={{ alignSelf: 'center' }}>
            <Icono nombre="canal" tamano={20} />
            Escribir en el canal de la rifa
          </Link>
        </div>

        <ComoSeElige rifa={rifa} tamano={tamano} />
      </div>
    </div>
  );
}

/** Mapa al cierre: el tramo de 100 números del ganador, con el ganador en verde. */
function MapaCierre({ d, ganador, numeroGanador }: { d: DatosSorteo; ganador: number | null; numeroGanador: number }) {
  const repo = useRepositorio();
  const { rifa, bloques, tamano } = d;
  const [bloque, setBloque] = useState(() => bloqueDe(numeroGanador, bloques));
  const b = bloques[bloque];
  const desde = b ? (numeroGanador >= b.desde && numeroGanador <= b.hasta ? tramoDe(numeroGanador) : b.desde) : 0;
  const hasta = Math.min(rifa.boletos - 1, desde + TAMANO_TRAMO - 1);
  const [estados, setEstados] = useState<{ desde: number; lista: EstadoNumero[] } | null>(null);

  useEffect(() => {
    let vivo = true;
    repo.obtenerMapa(rifa.id, { desde, hasta }).then(
      (m) => vivo && setEstados({ desde: m.desde, lista: m.estados }),
      () => vivo && setEstados({ desde, lista: [] }),
    );
    return () => {
      vivo = false;
    };
  }, [repo, rifa.id, desde, hasta]);

  const lista = estados && estados.desde === desde ? estados.lista : [];
  const vendidos = lista.filter((e: EstadoNumero) => e === 'Vendido').length;
  const tramo = { desde, hasta };
  return (
    <section className="w6-tarjeta" aria-label="Mapa al cierre">
      <div className="w6-tarjeta__cabeza">
        <div>
          <h2 className="w6-h3">Números {rangoEnTexto(tramo, tamano.cifras)}</h2>
          <p className="w6-pie w6-mono" style={{ marginTop: 2 }}>
            {lista.length ? `${formatearCantidad(vendidos)} vendidos · ${formatearCantidad(lista.length - vendidos)} sin vender` : ' '}
          </p>
        </div>
        <label className="w6-fila" style={{ gap: 8 }}>
          <span className="w6-pie">Bloque</span>
          <span className="w6-selector r6-selector">
            <select value={bloque} onChange={(e) => setBloque(Number(e.target.value))} aria-label="Elegir bloque">
              {bloques.map((x, i) => (
                <option key={x.desde} value={i}>
                  {rangoBloque(x, tamano.cifras)}
                </option>
              ))}
            </select>
            <Icono nombre="abajo" tamano={16} />
          </span>
        </label>
      </div>
      <div className={`w6-celdas w6-celdas--cierre r6-celdas-cierre${tamano.cifras > 4 ? ' r6-celdas--5' : ''}`} role="group" aria-label={`Números ${rangoEnTexto(tramo, tamano.cifras)}`} aria-busy={!lista.length}>
        {Array.from({ length: hasta - desde + 1 }, (_, i) => {
          const n = desde + i;
          const e = lista[i];
          const esGanador = n === ganador;
          const clase = !e ? 'r6-celda--cargando' : esGanador ? 'g' : e === 'Vendido' ? 'v' : 'n';
          const texto = numeroBoleto(n, tamano.cifras);
          return (
            <span key={n} className={`w6-celda ${clase}`} aria-label={`Número ${texto}, ${esGanador ? 'ganador' : e === 'Vendido' ? 'vendido' : 'sin vender'}`}>
              {texto}
            </span>
          );
        })}
      </div>
      <ul className="w6-leyenda" aria-label="Leyenda" style={{ marginTop: 16 }}>
        <li>
          <span className="w6-muestra w6-muestra--v" />
          Vendido
        </li>
        <li>
          <span className="w6-muestra" />
          Sin vender
        </li>
        <li>
          <span className="w6-muestra w6-muestra--g" />
          Ganador
        </li>
      </ul>
    </section>
  );
}
