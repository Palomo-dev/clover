'use client';

/**
 * C2 · Ficha de la rifa (diseno/cweb/f1/C2-1440.html y C2-390.html).
 * Galería y secciones a la izquierda (7 col), columna de compra fija a la derecha (5 col).
 * Por debajo de 1024, una sola columna con la Barra de compra fija abajo.
 * Disponibles y «En vivo» se actualizan solos con `suscribirConteos` (eventos del servidor, o consulta con ETag
 * si no hay); si la conexión falla se queda el último dato. Sin red, el aviso «Reconectando…».
 */
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  ErrorDatos,
  faltan,
  fecha,
  fechaHora,
  hora,
  miles,
  nombreLoteria,
  pesos,
  textoVendidos,
  type Rifa,
  type Rifador,
} from '@clover/datos-compradores';
import { InsigniaVerificado } from '@clover/ui-web';
import { Icono, Marco, Migas, Responsable } from '@/locales';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { useParametros } from '@/datos/parametros';
import { AvisoVentasEnPausa, pausaDeVentas } from '@/locales/ventas-pausa';
import {
  Aviso,
  EtiquetaRifa,
  NombreVerificado,
  RifadorPie,
  SelloCompacto,
  conConteos,
  disponibles,
  hrefGrupo,
  textoSorteo,
  useAhora,
  useConteosEnVivo,
  useSinRed,
} from '@/locales/f1/comun';
import { Modal, useCompartir } from '@/locales/f1/capas';
import { textoCompartirRifa } from '@/locales/f1/descubrir';
import { EnlaceSorteo } from '@/locales/sorteo/enlace';

const GARANTIAS = (r: Rifa) => ['Rifador verificado', 'Premio verificado', `Autorizada · ${r.garantias.autorizacion}`, 'Póliza vigente', 'Derechos pagados'];
const TOTAL_MEDIOS = 5;

function Galeria({ rifa, movil }: { rifa: Rifa; movil?: boolean }) {
  const [i, setI] = useState(0);
  const [video, setVideo] = useState(false);
  const esVideo = i === 0;
  const principal = (
    <div className={`cl-foto ${movil ? 'cw-f1-galeria-movil' : 'cw-f1-galeria'}`}>
      {esVideo ? (
        <button type="button" className="cw-f1-galeria__abrir" aria-label={`Ver video del premio, 0:32`} onClick={() => setVideo(true)}>
          <span className="cw-f1-reproducir">
            <Icono nombre="reproducir" tam={32} />
          </span>
        </button>
      ) : (
        <Icono nombre="premio" tam={48} etiqueta={`Foto ${i} del premio ${rifa.nombre}`} />
      )}
      {esVideo && (
        <span className="cw-f1-pildora" style={{ left: 16, bottom: 16 }}>
          <Icono nombre="reproducir" tam={16} />
          Ver video · 0:32
        </span>
      )}
      <span className="cw-f1-pildora cw-f1-pildora--mono" style={{ right: 16, bottom: 16 }} aria-live="polite">
        {i + 1} / {TOTAL_MEDIOS}
      </span>
      <button type="button" className="cl-btn-icono cw-f1-galeria__flecha cw-f1-galeria__flecha--izq" aria-label="Foto anterior" disabled={i === 0} onClick={() => setI(i - 1)}>
        <Icono nombre="atras" />
      </button>
      <button
        type="button"
        className="cl-btn-icono cw-f1-galeria__flecha cw-f1-galeria__flecha--der"
        aria-label="Foto siguiente"
        disabled={i === TOTAL_MEDIOS - 1}
        onClick={() => setI(i + 1)}
      >
        <Icono nombre="adelante" />
      </button>
    </div>
  );
  return (
    <div className="cw-f1-galeria-envoltura" role="region" aria-roledescription="carrusel" aria-label={`Fotos y video de ${rifa.nombre}`}>
      {principal}
      {!movil && (
        <div className="cw-f1-miniaturas cw-f1-m16">
          {Array.from({ length: TOTAL_MEDIOS }, (_, k) => (
            <button
              key={k}
              type="button"
              className="cl-foto"
              aria-current={k === i ? 'true' : undefined}
              aria-label={k === 0 ? 'Video del premio · 0:32' : `Foto ${k}`}
              onClick={() => setI(k)}
            >
              {k === 0 ? (
                <span className="cw-f1-reproducir cw-f1-reproducir--s">
                  <Icono nombre="reproducir" />
                </span>
              ) : (
                <Icono nombre="premio" />
              )}
            </button>
          ))}
        </div>
      )}
      <Modal abierto={video} alEscape={() => setVideo(false)} etiqueta={`Video de la rifa ${rifa.nombre}`} className="cw-f1-visor-video">
        <button type="button" className="cl-btn-icono cw-f1-visor-video__cerrar" aria-label="Cerrar" onClick={() => setVideo(false)} data-foco-inicial>
          <Icono nombre="cerrar" />
        </button>
        <Icono nombre="premio" tam={48} />
        <p className="cl-pie">Video del premio · 0:32 (muestra)</p>
      </Modal>
    </div>
  );
}

function CajaPrecio({ rifa, vivo }: { rifa: Rifa; vivo: boolean }) {
  const cerrada = rifa.estado !== 'en_venta';
  return (
    <div className="cw-f1-precio">
      <p className="cw-f1-precio__linea">
        <span className="cw-f1-mono20">{pesos(rifa.precioBoleto)}</span>
        <span className="cl-cuerpo cl-texto-2">por boleto</span>
      </p>
      <div className="cl-progreso cw-f1-m8">
        <div
          className="cl-progreso__barra"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={rifa.cantidadBoletos}
          aria-valuenow={rifa.vendidos}
          aria-label={`${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} boletos vendidos`}
        >
          <span style={{ ['--valor' as string]: `${cerrada ? 100 : Math.floor((rifa.vendidos / rifa.cantidadBoletos) * 100)}%` }} />
        </div>
      </div>
      <div className="cw-f1-entre cw-f1-precio__cifras cw-f1-m8">
        <span className="cl-dato">{textoVendidos(rifa.vendidos, rifa.cantidadBoletos)}</span>
        {!cerrada && (
          <span className="cl-dato" aria-live="polite">
            {miles(disponibles(rifa))} disponibles
          </span>
        )}
      </div>
      {cerrada ? (
        <p className="cl-pie cl-texto-2 cw-f1-m8">Ventas cerradas</p>
      ) : (
        <p className={`cw-f1-vivo cl-pie cl-texto-2 cw-f1-m8${vivo ? ' is-pulso' : ''}`}>En vivo · {miles(rifa.reservados)} en reserva ahora</p>
      )}
    </div>
  );
}

function FilasSorteo({ rifa, ahora }: { rifa: Rifa; ahora: Date }) {
  return (
    <>
      <div className="cw-f1-fila-icono">
        <span className="cl-icono-caja">
          <Icono nombre="fecha" />
        </span>
        <span className="cw-f1-col">
          <span className="cl-dato">{fechaHora(rifa.fechaSorteo)}</span>
          <span className="cl-pie cl-texto-2">Faltan {faltan(ahora, rifa.fechaSorteo)}</span>
        </span>
      </div>
      <div className="cw-f1-fila-icono cw-f1-m12">
        <span className="cl-icono-caja">
          <Icono nombre="sorteo" />
        </span>
        <span className="cl-cuerpo">{nombreLoteria(rifa.loteria)}</span>
      </div>
      <p className="cl-pie cl-texto-2 cw-f1-m4">
        Las ventas cierran el {fecha(rifa.cierreVentas)} a las {hora(rifa.cierreVentas)}.
      </p>
    </>
  );
}

function Desplegable({ titulo, children, enlace }: { titulo: string; children?: React.ReactNode; enlace?: string }) {
  const [abierto, setAbierto] = useState(false);
  if (enlace) {
    return (
      <li>
        <a className="cw-f1-desplegable__fila" href={enlace} target="_blank" rel="noreferrer">
          <span>{titulo}</span>
          <Icono nombre="enlace" />
          <span className="cl-oculto">(se abre en otra pestaña)</span>
        </a>
      </li>
    );
  }
  return (
    <li className={abierto ? 'is-abierto' : undefined}>
      <button type="button" className="cw-f1-desplegable__fila" aria-expanded={abierto} onClick={() => setAbierto((a) => !a)}>
        <span>{titulo}</span>
        <Icono nombre={abierto ? 'arriba' : 'abajo'} />
      </button>
      {abierto && <p className="cl-cuerpo cw-f1-desplegable__texto">{children}</p>}
    </li>
  );
}

function Secciones({ rifa, rifador, siguiendo, alSeguir, movil, ahora }: { rifa: Rifa; rifador: Rifador; siguiendo: boolean; alSeguir: () => void; movil?: boolean; ahora: Date }) {
  const noVendido = rifa.reglas.find((r) => r.startsWith('Si el número ganador no se vendió'));
  return (
    <>
      <section className="cw-seccion" aria-labelledby="sec-sorteo">
        <h2 className="cl-h3" id="sec-sorteo">
          Sorteo
        </h2>
        {movil && <FilasSorteo rifa={rifa} ahora={ahora} />}
        <p className="cl-cuerpo">{textoSorteo(rifa)}</p>
        <EnlaceSorteo rifaId={rifa.id} />
      </section>
      <section className="cw-seccion" aria-labelledby="sec-garantias">
        <h2 className="cl-h3" id="sec-garantias">
          Garantías
        </h2>
        <ul className="cw-f1-garantias" aria-label="5 garantías">
          {GARANTIAS(rifa).map((g) => (
            <li key={g}>
              {g === 'Rifador verificado' ? <InsigniaVerificado tamano={20} decorativo /> : <Icono nombre="verificado" />}
              {g}
            </li>
          ))}
        </ul>
        <Link className="cl-btn cl-btn--texto cw-f1-sin-relleno cw-f1-btn-corto" href={`/rifas/${rifa.id}/garantias`} style={{ alignSelf: 'flex-start' }}>
          Ver comprobantes
        </Link>
      </section>
      <section className="cw-seccion" aria-labelledby="sec-rifador">
        <h2 className="cl-h3" id="sec-rifador">
          Rifador
        </h2>
        <div className={`cw-f1-rifador${movil ? ' cw-f1-rifador--movil' : ''}`}>
          <span className="cl-avatar cl-avatar--rifador" aria-hidden="true">
            {rifador.iniciales}
          </span>
          <div className="cw-f1-col">
            <NombreVerificado rifador={rifador} />
            <span className="cl-pie cl-texto-2">
              {rifador.ciudad} · En Clover desde {rifador.enCloverDesde}
            </span>
          </div>
          <div className="cw-f1-fila">
            <button className="cl-btn cl-btn--secundario" type="button" aria-pressed={siguiendo} onClick={alSeguir}>
              {siguiendo ? 'Siguiendo' : 'Seguir'}
            </button>
            <Link className="cl-btn cl-btn--texto" href={`/rifadores/${rifador.id}`}>
              Ver perfil
            </Link>
          </div>
          <div className="cw-f1-cifras">
            <div>
              <b>{miles(rifador.rifasRealizadas)}</b>
              <span>rifas realizadas</span>
            </div>
            <div>
              <b>{miles(rifador.premiosEntregados)}</b>
              <span>premios entregados</span>
            </div>
            <div>
              <b>{miles(rifador.seguidores)}</b>
              <span>seguidores</span>
            </div>
          </div>
        </div>
      </section>
      <section className="cw-seccion" aria-labelledby="sec-premio">
        <h2 className="cl-h3" id="sec-premio">
          Sobre el premio
        </h2>
        <p className="cl-cuerpo">Nueva, 0 km, con factura a nombre del rifador. La entrega se coordina con el ganador después del sorteo.</p>
      </section>
      <section className="cw-seccion" aria-labelledby="sec-reglas">
        <h2 className="cl-h3" id="sec-reglas">
          Reglas
        </h2>
        <ul className="cw-f1-desplegable">
          <Desplegable titulo="Cómo se elige al ganador">
            El ganador sale de las últimas cifras del premio mayor de la {nombreLoteria(rifa.loteria)} del {fecha(rifa.fechaSorteo)}. El resultado se publica en la app y puedes ver la evidencia oficial.
          </Desplegable>
          <Desplegable titulo="Si el número ganador no se vendió">{noVendido ?? 'Texto legal por validar.'}</Desplegable>
          <Desplegable titulo="Cómo se entrega el premio">
            Si ganas, verificamos tu identidad y coordinamos la entrega con el rifador. Al recibirlo firmas un acta.
          </Desplegable>
          <Desplegable titulo="Reglamento completo" enlace="/perfil/cuenta#terminos" />
        </ul>
      </section>
      <section className="cw-seccion" aria-labelledby="sec-preguntas">
        <h2 className="cl-h3" id="sec-preguntas">
          Preguntas
        </h2>
        <ul className="cw-f1-desplegable">
          <li>
            <Link className="cw-f1-desplegable__fila" href={`/rifas/${rifa.id}/preguntas`}>
              <span>
                <Icono nombre="preguntar" />
                Preguntas sobre esta rifa
              </span>
              <Icono nombre="adelante" />
            </Link>
          </li>
          <li>
            <Link className="cw-f1-desplegable__fila" href={`/mensajes/asistente?rifa=${rifa.id}`}>
              <span>
                <Icono nombre="asistente" />
                <span className="cw-f1-envuelve">
                  Pregúntale al Asistente de Clover
                  <span className="cl-etiqueta cl-etiqueta--pendiente">Inteligencia artificial</span>
                </span>
              </span>
              <Icono nombre="adelante" />
            </Link>
          </li>
        </ul>
      </section>
    </>
  );
}

function Cargando() {
  return (
    <div className="cw-pagina cw-f1-c2" aria-busy="true">
      <span className="cl-oculto" role="status">
        Cargando
      </span>
      <div className="cw-contenedor">
        <div className="cw-reticula cw-f1-c2-reticula">
          <div className="cw-c7 cw-f1-col">
            <div className="cl-foto cw-f1-galeria">
              <Icono nombre="premio" tam={48} />
            </div>
          </div>
          <aside className="cw-c5 cw-columna cw-f1-compra" aria-hidden="true">
            <span className="cl-esqueleto" style={{ width: 96, height: 24 }} />
            <span className="cl-esqueleto cw-f1-m16" style={{ width: '80%', height: 32 }} />
            <span className="cl-esqueleto cw-f1-m16" style={{ width: '50%', height: 25 }} />
            <span className="cl-esqueleto cw-f1-m16" style={{ height: 120 }} />
            <span className="cl-esqueleto cw-f1-m16" style={{ width: '70%', height: 40 }} />
            <button className="cl-btn cl-btn--bloque cw-f1-m24" type="button" disabled>
              Elegir números
            </button>
          </aside>
        </div>
      </div>
    </div>
  );
}

export default function PaginaFicha() {
  const { rifa: id } = useParams<{ rifa: string }>();
  const repo = useRepositorio();
  const router = useRouter();
  const { comprador, refrescar } = useSesion();
  const ahora = useAhora(60000);
  const consulta = useConsulta((r) => r.rifa(id), [id]);
  const [siguiendo, setSiguiendo] = useState<boolean | null>(null);
  // Disponibilidad en vivo: se suscribe cuando la ficha cargó y cancela al salir o al cambiar de rifa.
  const { conteos, enVivo } = useConteosEnVivo(repo, id, consulta.estado === 'listo');
  const sinConexion = useSinRed();
  const parametros = useParametros();

  const ficha = consulta.estado === 'listo' ? consulta.datos.rifa : null;
  const rifa = ficha ? conConteos(ficha, conteos) : null;
  const rifador = consulta.estado === 'listo' ? consulta.datos.rifador : null;
  // «Tu boleto» solo se muestra con las ventas cerradas: solo entonces se piden los boletos.
  const conBoleto = Boolean(comprador) && rifa !== null && rifa.estado !== 'en_venta';
  const tuBoleto = useConsulta(
    async (r) => (await r.boletos()).find((b) => b.rifa.id === id) ?? null,
    [id, comprador?.id],
    { activa: conBoleto },
  );
  const sigue = siguiendo ?? Boolean(rifador && comprador?.siguiendo.includes(rifador.id));

  const { compartir, dialogo } = useCompartir({
    titulo: 'Compartir esta rifa',
    texto: rifa ? textoCompartirRifa({ rifa }) : '',
    ruta: `/rifas/${id}`,
  });

  const seguir = async () => {
    if (!rifador) return;
    if (!comprador) return router.push(`/ingresar?volver=${encodeURIComponent(`/rifas/${id}`)}`);
    setSiguiendo(!sigue);
    try {
      await repo.seguir(rifador.id, !sigue);
      void refrescar();
    } catch {
      setSiguiendo(sigue);
    }
  };

  const [guardada, setGuardada] = useState(false);
  const guardar = async () => {
    if (!comprador) return router.push(`/ingresar?volver=${encodeURIComponent(`/rifas/${id}`)}`);
    setGuardada(!guardada);
    try {
      await repo.guardarRifa(id, !guardada);
    } catch {
      setGuardada(guardada);
    }
  };

  const noDisponible =
    (consulta.estado === 'error' && consulta.error instanceof ErrorDatos && consulta.error.codigo === 'no_encontrado') ||
    rifa?.estado === 'cancelada';

  const acciones = (
    <button className="cl-btn-icono" type="button" aria-label="Compartir" onClick={compartir}>
      <Icono nombre="compartir" />
    </button>
  );

  let cuerpo: React.ReactNode;
  if (noDisponible) {
    cuerpo = (
      <div className="cw-pagina">
        <div className="cw-contenedor cw-f1-estado-zona">
          <span className="cl-icono-caja">
            <Icono nombre="rifas" />
          </span>
          <h1 className="cl-h3">Esta rifa ya no está disponible</h1>
          <p className="cl-cuerpo cl-texto-2">Si compraste un boleto, lo encuentras en Boletos con su estado.</p>
          <Link className="cl-btn cl-btn--secundario" href="/rifas">
            Ver rifas
          </Link>
        </div>
      </div>
    );
  } else if (consulta.estado === 'error') {
    cuerpo = (
      <div className="cw-pagina">
        <div className="cw-contenedor cw-f1-estado-zona" role="alert">
          <span className="cl-icono-caja">
            <Icono nombre="alerta" />
          </span>
          <h1 className="cl-h3">No pudimos cargar esta rifa</h1>
          <p className="cl-cuerpo cl-texto-2">Revisa tu conexión e inténtalo de nuevo.</p>
          <button className="cl-btn cl-btn--secundario" type="button" onClick={consulta.recargar}>
            Reintentar
          </button>
        </div>
      </div>
    );
  } else if (!rifa || !rifador) {
    cuerpo = <Cargando />;
  } else {
    const cerrada = rifa.estado !== 'en_venta';
    // Ventas en pausa (A-14): el botón queda a la vista, deshabilitado, con la explicación.
    const pausa = cerrada ? null : pausaDeVentas(rifa, conteos, parametros);
    const desde = encodeURIComponent(`/rifas/${rifa.id}`);
    const boletoCompacto =
      cerrada && tuBoleto.estado === 'listo' && tuBoleto.datos ? (
        <Link className="cw-f1-boleto-compacto" href={`/boletos/${tuBoleto.datos.boleto.id}`}>
          <Icono nombre="boleto" />
          <span>
            Tu boleto · <b className="cl-dato">{tuBoleto.datos.boleto.numero}</b> · {cerrada ? 'Sorteo pendiente' : 'En venta'}
          </span>
          <Icono nombre="adelante" />
        </Link>
      ) : null;
    const botonCompra = cerrada ? (
      <div className="cw-f1-col cw-f1-m24" style={{ gap: 12 }}>
        <p className="cl-cuerpo-fuerte">Ventas cerradas</p>
        <Link className="cl-btn cl-btn--principal cl-btn--bloque" href={hrefGrupo(rifa)}>
          Ver rifas parecidas
        </Link>
      </div>
    ) : pausa ? (
      <div className="cw-f1-col cw-f1-m24" style={{ gap: 12 }}>
        <AvisoVentasEnPausa pausa={pausa} id="c2-pausa" />
        <button className="cl-btn cl-btn--bloque cw-f1-btn-52" type="button" disabled aria-describedby="c2-pausa">
          Elegir números
        </button>
      </div>
    ) : (
      <Link className="cl-btn cl-btn--compra cl-btn--bloque cw-f1-m24 cw-f1-btn-52" href={`/rifas/${rifa.id}/numeros?desde=${desde}`}>
        Elegir números
      </Link>
    );

    cuerpo = (
      <>
        <div className="cw-pagina cw-f1-c2">
          <div className="cw-contenedor">
            <Migas
              pasos={[
                { texto: 'Rifas', href: '/rifas' },
                { texto: rifa.categoria, href: hrefGrupo(rifa) },
                { texto: rifa.nombre },
              ]}
            />
            <div className="cw-reticula cw-f1-c2-reticula">
              <div className="cw-c7 cw-f1-col cw-f1-c2-izq">
                <div className="cw-f1-c2-ancha">
                  <Galeria rifa={rifa} />
                </div>
                <div className="cw-f1-c2-angosta">
                  <Galeria rifa={rifa} movil />
                  <div className="cw-f1-col cw-f1-c2-cabeza">
                    <EtiquetaRifa rifa={rifa} className="cw-f1-alinear-inicio" />
                    <h1 className="cl-h2 cw-f1-m8">{rifa.nombre}</h1>
                    <RifadorPie rifador={rifador} className="cw-f1-m4" />
                    {boletoCompacto && <div className="cw-f1-m16">{boletoCompacto}</div>}
                    <p className="cl-pie cl-texto-2 cw-f1-m16">Valor del premio</p>
                    <p className="cw-f1-mono20">{pesos(rifa.valorPremio)}</p>
                    {sinConexion && (
                      <Aviso className="cw-f1-m16">Los boletos disponibles pueden no estar actualizados. Reconectando…</Aviso>
                    )}
                    <div className="cw-f1-m16">
                      <CajaPrecio rifa={rifa} vivo={enVivo} />
                    </div>
                    {pausa && <AvisoVentasEnPausa pausa={pausa} id="c2-pausa-movil" className="cw-f1-m16" />}
                  </div>
                </div>
                <div className="cw-f1-m48 cw-f1-c2-ancha">
                  <Secciones rifa={rifa} rifador={rifador} siguiendo={sigue} alSeguir={seguir} ahora={ahora} />
                </div>
                <div className="cw-f1-m48 cw-f1-c2-angosta cw-f1-c2-secciones">
                  <Secciones rifa={rifa} rifador={rifador} siguiendo={sigue} alSeguir={seguir} ahora={ahora} movil />
                </div>
              </div>
              <aside className="cw-c5 cw-columna cw-fija cw-f1-compra cw-f1-c2-ancha" aria-label="Comprar boletos">
                <div className="cw-f1-entre">
                  <EtiquetaRifa rifa={rifa} />
                  <span className="cw-f1-fila" style={{ gap: 0 }}>
                    <button className={`cl-btn-icono${guardada ? ' is-guardada' : ''}`} type="button" aria-label="Guardar" aria-pressed={guardada} onClick={guardar}>
                      <Icono nombre="guardar" />
                    </button>
                    <button className="cl-btn-icono" type="button" aria-label="Compartir" onClick={compartir}>
                      <Icono nombre="compartir" />
                    </button>
                  </span>
                </div>
                <h1 className="cl-h2 cw-f1-m16">{rifa.nombre}</h1>
                <RifadorPie rifador={rifador} className="cw-f1-m4" />
                {boletoCompacto && <div className="cw-f1-m16">{boletoCompacto}</div>}
                <p className="cl-pie cl-texto-2 cw-f1-m16">Valor del premio</p>
                <p className="cw-f1-mono20">{pesos(rifa.valorPremio)}</p>
                {sinConexion && <Aviso className="cw-f1-m16">Los boletos disponibles pueden no estar actualizados. Reconectando…</Aviso>}
                <div className="cw-f1-m16">
                  <CajaPrecio rifa={rifa} vivo={enVivo} />
                </div>
                <div className="cw-f1-m16">
                  <FilasSorteo rifa={rifa} ahora={ahora} />
                </div>
                <div className="cw-f1-m16">
                  <SelloCompacto rifa={rifa} href={`/rifas/${rifa.id}/garantias`} />
                </div>
                {botonCompra}
                <div className="cw-f1-m12">
                  <Responsable />
                </div>
              </aside>
            </div>
          </div>
        </div>
        <div className={`cw-f1-barra-fija cw-f1-c2-angosta${comprador ? ' is-con-pestanas' : ''}`}>
          <div className="cw-f1-barra__fila">
            {cerrada ? (
              <p className="cl-cuerpo-fuerte">Ventas cerradas</p>
            ) : (
              <div className="cw-f1-col" style={{ minWidth: 0 }}>
                {/* En anchos angostos «por boleto» baja de línea en vez de quedar bajo el botón */}
                <p className="cw-f1-precio__linea" style={{ columnGap: 6, flexWrap: 'wrap' }}>
                  <span className="cw-f1-mono20">{pesos(rifa.precioBoleto)}</span>
                  <span className="cl-pie cl-texto-2">por boleto</span>
                </p>
                <span className="cw-f1-mono12 cl-texto-2">Sorteo {fecha(rifa.fechaSorteo)}</span>
              </div>
            )}
            {cerrada ? (
              <Link className="cl-btn cl-btn--principal" href={hrefGrupo(rifa)}>
                Ver rifas parecidas
              </Link>
            ) : pausa ? (
              <button className="cl-btn cw-f1-barra__boton" type="button" disabled aria-describedby="c2-pausa-movil">
                Elegir números
              </button>
            ) : (
              <Link className="cl-btn cl-btn--compra cw-f1-barra__boton" href={`/rifas/${rifa.id}/numeros?desde=${desde}`}>
                Elegir números
              </Link>
            )}
          </div>
          <Responsable />
        </div>
      </>
    );
  }

  return (
    <Marco activa="rifas" pie invitacion celular={{ acciones }}>
      {cuerpo}
      {dialogo}
    </Marco>
  );
}
