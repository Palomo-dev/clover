'use client';

/**
 * C2 · Ficha de la rifa (tableros Ficha, FichaCinco, FichaVisitante, FichaPausa, FichaCerrada, FichaSorteada y los de
 * tableta). Desde 1024, galería y secciones a la izquierda y la compra fija a la derecha; en tableta y celular, una
 * columna con la compra también en la barra de abajo.
 * Disponibles y reservas se actualizan solos con `suscribirConteos` (eventos del servidor, o consulta con ETag
 * si no hay); si la conexión falla se queda el último dato. Sin red, el aviso «Reconectando…».
 */
import Link from 'next/link';
import { useParams, usePathname, useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { anchoAvance, avancePremio, boletoPrincipal, ErrorDatos, diaMes, faltan, fecha, fechaHora, hora, miles, nombreLoteria, pesos, porcentaje, textoPorcentaje, type AvancePremio, type Boleto, type Rifa, frenoDe, videoDeFicha } from '@clover/datos-compradores';
import { Aviso, BotonIcono, Etiqueta, Icono, InsigniaVerificado, useIdioma } from '@clover/ui-web';
import { Marco, Migas } from '@/locales';
import { CambioDeFecha } from '@/locales/cambio-fecha';
import { BarraAccion, Cargando, Dialogo, Esqueleto, EstadoCentrado } from '@/locales/kit';
import { useConsulta } from '@/datos/consulta';
import { useControl } from '@/datos/control';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { RifaOculta, SinComprar } from '@/locales/control/en-compra';
import { useParametros } from '@/datos/parametros';
import { AvisoVentasEnPausa, pausaDeVentas } from '@/locales/ventas-pausa';
import { SelloYFrase, conConteos, disponibles, hrefGrupo, useAhora, useConteosEnVivo, useMedia, useSinRed } from '@/locales/f1/comun';
import { TarjetaCompartir, useCompartir } from '@/locales/f1/capas';
import { AsiSaleElGanador, Galeria, GarantiasFicha, Plegable, TarjetaRifador, TituloSeccion } from '@/locales/f1/ficha';
import { BarraCompra } from '@/locales/f1/celular-piezas';
import { FichaCelular, FichaCelularCargando, FichaCelularEstado } from '@/locales/f1/ficha-celular';
import { textoCompartirRifa } from '@/locales/f1/descubrir';
import { EnlaceSorteo } from '@/locales/sorteo/enlace';
import { EntradaEnVivo } from '@/locales/vivo/lista';
import { useLugar } from '@/locales/compra2026/ciudad';
import { PremiosDelCombo, UnaPersonaGana, cuantosPremios, esCombo } from '@/locales/compra2026/combo';
import { BandaLugar, LineaLugar } from '@/locales/compra2026/ficha-lugar';
import { nombreLugar, seCompraDesde } from '@/locales/compra2026/lugar-texto';
import { FilaMinimo, minimoDe } from '@/locales/compra2026/minimo';
import { RegalosDeLaRifa } from '@/locales/cuenta2026/regalo-entradas';
import { BarraOtroPais, TarjetaOtroPais } from '@/locales/cuenta2026/region';
import { usePaisApp } from '@/idiomas';

function Barra({ rifa }: { rifa: Rifa }) {
  const { t } = useIdioma();
  return (
    <div
      className="cl-progreso__barra"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={porcentaje(rifa.vendidos, rifa.cantidadBoletos)}
      aria-label={t(`${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} boletos vendidos`)}
    >
      <span style={{ ['--valor' as string]: `${anchoAvance(rifa.vendidos, rifa.cantidadBoletos)}%` }} />
    </div>
  );
}

/** Lo que se decide para comprar: precio, sorteo y cuántos quedan. */
function BloqueCompra({ rifa, vivo, ahora, fuera, children }: { rifa: Rifa; vivo: boolean; ahora: Date; fuera: boolean; children: ReactNode }) {
  const { t } = useIdioma();
  return (
    <div className="cw-compra cl-bloque cl-bloque--trebol">
      <div className="cw-compra__fila">
        <p>
          <span>{t('Boleto')}</span>
          <b className={`cw-compra__precio${t(pesos(rifa.precioBoleto, rifa.moneda)).length > 9 ? ' cw-compra__precio--largo' : ''}`}>{t(pesos(rifa.precioBoleto, rifa.moneda))}</b>
        </p>
        <p className="cw-compra__sorteo">
          <span>{t('Sortea el')}</span>
          <b>
            <time dateTime={rifa.fechaSorteo}>{t(diaMes(rifa.fechaSorteo))}</time>
          </b>
          <small>
            {t(`${hora(rifa.fechaSorteo)} · faltan ${faltan(ahora, rifa.fechaSorteo)}`)}
          </small>
        </p>
      </div>
      <div className={`cw-compra__avance${vivo ? ' is-vivo' : ''}`}>
        <Barra rifa={rifa} />
        <p>
          <span>
            {t(`${miles(rifa.vendidos)} vendidos`)}{rifa.reservados > 0 && t(` · ${miles(rifa.reservados)} en reserva`)}
          </span>
          <span aria-live="polite">{t(`${miles(disponibles(rifa))} disponibles`)}</span>
        </p>
      </div>
      {(rifa.compraMinima ?? 1) > 1 && <FilaMinimo rifa={rifa} />}
      <div className={fuera ? 'cw-compra__fuera' : 'cw-desde-1024'}>{children}</div>
    </div>
  );
}

/** Ventas cerradas o sorteada: tu boleto si tienes, y cómo cerró la venta. */
function Cierre({ rifa, boleto, avance, cuantos, ahora }: { rifa: Rifa; boleto: Boleto | null; avance: AvancePremio; cuantos: number; ahora: Date }) {
  const { t } = useIdioma();
  const gano = boleto?.estado === 'ganador';
  const paso = new Date(rifa.fechaSorteo) <= ahora;
  const texto = gano ? 'Este boleto ganó' : boleto?.estado === 'no_ganador' ? 'Este boleto no ganó' : paso ? 'Confirmando el resultado' : 'Sorteo pendiente';
  return (
    <>
      {boleto && (
        <div className={`cw-compra cl-bloque cl-bloque--${gano ? 'trebol' : 'negro'}`}>
          <p>
            <span>{t(cuantos > 1 ? `Tienes ${cuantos} boletos` : 'Tu boleto')}</span>
            <b className="cw-compra__numero">{t(boleto.numero)}</b>
            <span>{t(texto)}</span>
          </p>
          <Link className="cl-btn cl-btn--compra cl-btn--grande cl-btn--bloque" href={gano ? `/boletos/${boleto.id}/premio` : `/boletos/${boleto.id}`}>
            {t(!gano ? 'Ver mi boleto' : avance === 'por_reclamar' ? 'Reclamar mi premio' : 'Ver tu premio')}
            <Icono nombre="adelante" tamano={20} />
          </Link>
        </div>
      )}
      {!boleto && rifa.resultado && (
        <div className="cw-compra cl-bloque cl-bloque--negro">
          <p>
            <span>{t('Número ganador')}</span>
            <b className="cw-compra__numero">{t(rifa.resultado.numeroGanador)}</b>
            <span>
              {t(nombreLoteria(rifa.loteria))} · {t(fecha(rifa.fechaSorteo))}
            </span>
          </p>
        </div>
      )}
      <div className="cw-cierre">
        <div className="cw-compra__fila">
          <p>
            <span>{t('Boleto')}</span>
            <b>{t(pesos(rifa.precioBoleto, rifa.moneda))}</b>
          </p>
          <p>
            <span>{t('Vendidos')}</span>
            <b>
              {`${t(miles(rifa.vendidos))} ${t('de')} ${t(miles(rifa.cantidadBoletos))}`}
            </b>
          </p>
        </div>
        <div className="cl-progreso">
          <Barra rifa={rifa} />
        </div>
        <p className="cw-cierre__texto">{t('Ventas cerradas')}</p>
      </div>
      <Link className={`cl-btn cl-btn--bloque${boleto ? ' cl-btn--secundario' : ' cl-btn--grande'}`} href={hrefGrupo(rifa)}>
        {t('Ver rifas parecidas')}
      </Link>
    </>
  );
}

function FichaCargando() {
  const { t } = useIdioma();
  return (
    <div className="cw-pagina">
      <div className="cw-contenedor">
        <Cargando etiqueta={t('Cargando la rifa')}>
          <div className="cw-larifa-esq">
            <Esqueleto ancho={280} alto={16} className="cw-solo-escritorio" />
            <div className="cw-larifa-esq__izq">
              <span className="cl-esqueleto cw-larifa-esq__foto" />
              <div className="cw-galeria__minis">
                {[0, 1, 2, 3, 4].map((n) => (
                  <span key={n} className="cl-esqueleto" />
                ))}
              </div>
            </div>
            <div className="cw-larifa-esq__lado">
              <Esqueleto ancho={100} alto={24} />
              <Esqueleto ancho="90%" alto={38} />
              <Esqueleto ancho="60%" alto={18} />
              <span className="cl-esqueleto cw-larifa-esq__compra" />
            </div>
            <div className="cw-larifa-esq__texto">
              <Esqueleto ancho="40%" alto={26} />
              <Esqueleto ancho="90%" alto={16} />
              <Esqueleto ancho="75%" alto={16} />
            </div>
          </div>
        </Cargando>
      </div>
    </div>
  );
}

export default function PaginaFicha() {
  const { t } = useIdioma();
  const { rifa: id } = useParams<{ rifa: string }>();
  const ruta = usePathname();
  const repo = useRepositorio();
  const { comprador, cargando: cargandoSesion, refrescar } = useSesion();
  const ahora = useAhora(60000);
  const consulta = useConsulta((r) => r.rifa(id), [id]);
  const [siguiendo, setSiguiendo] = useState<boolean | null>(null);
  const [guardadaElegida, setGuardada] = useState<boolean | null>(null);
  // Desde el pago se llega con el reglamento abierto: `?ver=reglamento`.
  const [reglamento, setReglamento] = useState(useSearchParams().get('ver') === 'reglamento');
  const { conteos, enVivo } = useConteosEnVivo(repo, id, consulta.estado === 'listo');
  const sinConexion = useSinRed();
  const parametros = useParametros();
  const { ciudad: donde } = useLugar();
  // La de la conexión es aproximada: sirve para mirar, no para decirle a alguien que no puede comprar.
  const ciudad = donde?.origen === 'conexion' ? null : donde;
  // Hoy Clover solo vende en Colombia: desde otro país se mira, pero no se compra.
  const otroPais = usePaisApp() !== 'CO';
  // En pausa o con la autoexclusión activa la puede leer, no comprar.
  const { control } = useControl();
  const detenida = control !== null && control.estado !== 'libre';
  const celular = useMedia('(max-width:767px)');

  const ficha = consulta.estado === 'listo' ? consulta.datos.rifa : null;
  const rifa = ficha ? conConteos(ficha, conteos) : null;
  const rifador = consulta.estado === 'listo' ? consulta.datos.rifador : null;
  const rifadorId = rifador?.id;
  const conVideo = Boolean(ficha?.videoPremio);
  // El video y las preguntas acompañan: si fallan, la ficha sigue sin ellos.
  const extra = useConsulta(
    async (r) => {
      const [videos, preguntas] = await Promise.all([
        // Con el video del premio no hacen falta los de Descubrir.
        conVideo ? [] : r.videosDeRifador(rifadorId ?? '').catch(() => []),
        r.preguntas(id, { filtro: 'respondidas', primeras: true }).catch(() => []),
      ]);
      return { videos, pregunta: preguntas.find((p) => p.respuesta && !p.oculta) ?? null };
    },
    [id, rifadorId, conVideo],
    { activa: rifadorId !== undefined },
  );
  // «Tu boleto» solo se muestra con las ventas cerradas: solo entonces se piden los boletos.
  const conBoleto = Boolean(comprador) && rifa !== null && rifa.estado !== 'en_venta';
  const tuBoleto = useConsulta(
    async (r) => {
      const mios = (await r.boletos()).filter((b) => b.rifa.id === id);
      const boleto = boletoPrincipal(mios)?.boleto ?? null;
      const reclamo = boleto?.estado === 'ganador' ? await r.reclamo(boleto.id).catch(() => null) : null;
      return { boleto, avance: avancePremio(reclamo), cuantos: mios.length };
    },
    [id, comprador?.id],
    { activa: conBoleto },
  );
  // A quién sigue y qué guardó: de la cuenta o, sin ella, de este navegador.
  const suyo = useConsulta(
    async (r) => {
      const [perfil, guardadas] = await Promise.all([r.rifador(rifadorId ?? '').catch(() => null), r.rifasGuardadas().catch((): string[] => [])]);
      return { sigue: perfil?.loSigo ?? false, guardada: guardadas.includes(id) };
    },
    [id, rifadorId, comprador?.id],
    { activa: rifadorId !== undefined },
  );
  const sigue = siguiendo ?? suyo.datos?.sigue ?? false;
  const guardada = guardadaElegida ?? suyo.datos?.guardada ?? false;

  const { compartir, dialogo } = useCompartir({
    titulo: 'Compartir esta rifa',
    texto: rifa ? textoCompartirRifa({ rifa }) : '',
    ruta: `/rifas/${id}`,
    ...(rifa ? { tarjeta: <TarjetaCompartir rifa={rifa} /> } : {}),
  });
  const ingresar = `/ingresar?volver=${encodeURIComponent(`/rifas/${id}`)}`;

  const seguir = async () => {
    if (!rifador) return;
    setSiguiendo(!sigue);
    try {
      await repo.seguir(rifador.id, !sigue);
      void refrescar();
    } catch {
      setSiguiendo(sigue);
    }
  };
  const guardar = async () => {
    setGuardada(!guardada);
    try {
      await repo.guardarRifa(id, !guardada);
    } catch {
      setGuardada(guardada);
    }
  };

  // Con la autoexclusión activa solo se ven las rifas de las que ya tiene boletos: decide el servidor.
  if (consulta.estado === 'error' && frenoDe(consulta.error)?.tipo === 'autoexclusion') return <RifaOculta error={consulta.error} />;

  const noDisponible =
    (consulta.estado === 'error' && consulta.error instanceof ErrorDatos && consulta.error.codigo === 'no_encontrado') || rifa?.estado === 'cancelada';

  let cuerpo: ReactNode;
  let barra: ReactNode = null;
  if (celular && (noDisponible || consulta.estado === 'error')) {
    cuerpo = <FichaCelularEstado error={!noDisponible} alReintentar={consulta.recargar} />;
  } else if (noDisponible) {
    cuerpo = (
      <EstadoCentrado
        tono="error"
        icono="buscar"
        titulo={t('Esta rifa ya no está')}
        texto={t('El enlace está mal escrito o la rifa se retiró. Si compraste un boleto, sigue en Boletos.')}
        acciones={
          <>
            <Link className="cl-btn" href="/rifas">
              {t('Ver rifas')}
            </Link>
            <Link className="cl-btn cl-btn--secundario" href="/boletos">
              {t('Mis boletos')}
            </Link>
          </>
        }
      />
    );
  } else if (consulta.estado === 'error') {
    cuerpo = (
      <EstadoCentrado
        tono="error"
        titulo={t('No pudimos cargar esta rifa')}
        texto={t('Revisa tu conexión e inténtalo de nuevo.')}
        acciones={
          <button className="cl-btn" type="button" onClick={consulta.recargar}>
            {t('Reintentar')}
          </button>
        }
      />
    );
  } else if (!rifa || !rifador) {
    cuerpo = celular ? <FichaCelularCargando /> : <FichaCargando />;
  } else {
    const cerrada = rifa.estado !== 'en_venta';
    // Ventas en pausa (A-14): el botón queda a la vista, deshabilitado, con la explicación.
    const pausa = cerrada ? null : pausaDeVentas(rifa, conteos, parametros);
    const numeros = `/rifas/${rifa.id}/numeros?desde=${encodeURIComponent(`/rifas/${rifa.id}`)}`;
    const boleto = tuBoleto.estado === 'listo' ? tuBoleto.datos.boleto : null;
    const combo = esCombo(rifa) ? cuantosPremios(rifa) : 0;
    const libres = disponibles(rifa);
    const minimo = minimoDe(rifa, libres);
    // En otra ciudad se puede mirar, pero no comprar.
    const fuera = !cerrada && !otroPais && ciudad !== null && (!celular || ciudad.origen !== 'elegida') && seCompraDesde(rifa.lugar, ciudad.municipio) === false;
    const textoElegir = combo && rifa.cantidadBoletos > 1000 ? 'Elegir número' : 'Elegir números';
    const elegir = (clase: string, sinFlecha = false) =>
      otroPais ? (
        <button className={`cl-btn ${clase}`} type="button" disabled>
          {t('Solo se vende en Colombia')}
        </button>
      ) : fuera ? (
        <button className={`cl-btn ${clase}`} type="button" disabled>
          {t(`Desde ${ciudad.nombre} no la puedes comprar`)}
        </button>
      ) : detenida ? (
        <button className={`cl-btn ${clase}`} type="button" disabled>
          {t(control.estado === 'pausa' ? 'Estás en pausa' : 'Autoexclusión activa')}
        </button>
      ) : pausa ? (
        <button className={`cl-btn ${clase}`} type="button" disabled aria-describedby="c2-pausa">
          {t('Elegir números')}
        </button>
      ) : (
        <Link className={`cl-btn cl-btn--compra ${clase}`} href={numeros}>
          {t(minimo > 1 && clase && !celular ? `Elegir ${minimo} · ${pesos(minimo * rifa.precioBoleto, rifa.moneda)}` : textoElegir)}
          {!sinFlecha && <Icono nombre="adelante" tamano={20} />}
        </Link>
      );
    const { videos, pregunta } = extra.estado === 'listo' ? extra.datos : { videos: [], pregunta: null };
    const yaDice = (titulo: string) => rifa.reglasTituladas?.some((x) => x.titulo === titulo) ?? false;
  const noVendido = rifa.reglas.find((r) => r.startsWith('Si el número ganador no se vendió'))?.replace(/^Si el número ganador no se vendió, /, '');
    const estadoPremio = rifa.reglas.some((r) => r.startsWith('El premio es nuevo, con factura')) ? 'Nuevo, con factura' : null;

    // En celular, con las ventas cerradas la barra lleva a tu boleto o a otras rifas.
    barra = cerrada ? (
      celular && (
        <BarraCompra etiqueta={t('Qué sigue')}>
          <Link className="cl-btn cl-btn--grande" href={boleto ? `/boletos/${boleto.id}` : hrefGrupo(rifa)}>
            {t(boleto ? 'Ver mi boleto' : 'Ver rifas parecidas')}
          </Link>
        </BarraCompra>
      )
    ) : otroPais ? (
      celular && <BarraOtroPais />
    ) : fuera ? (
      celular && (
        <BarraAccion
          etiqueta={t('Comprar')}
          accion={
            <Link className="cl-btn cl-btn--bloque" href="/rifas">
              {t(`Ver rifas para ${ciudad.nombre}`)}
            </Link>
          }
        >
          <p className="cw-fuera-barra">
            <span className="cl-icono-caja">
              <Icono nombre="ubicacion" />
            </span>
            <span>
              <b>{t(`Desde ${ciudad.nombre} no la puedes comprar`)}</b>
              <small>{t(`Solo la compran quienes estén en ${rifa.lugar ? nombreLugar(rifa.lugar) : 'otra ciudad'}.`)}</small>
            </span>
          </p>
        </BarraAccion>
      )
    ) : detenida ? (
      <BarraAccion etiqueta={t('Comprar')} accion={null}>
        <SinComprar />
      </BarraAccion>
    ) : celular ? (
      <BarraCompra
        total={t(minimo > 1 ? `Desde ${pesos(rifa.pagoMinimo ?? minimo * rifa.precioBoleto, rifa.moneda)}` : `${miles(libres)} disponibles`)}
        detalle={t(minimo > 1 ? `${minimo} boletos de ${pesos(rifa.precioBoleto, rifa.moneda)}` : `${textoPorcentaje(rifa.vendidos, rifa.cantidadBoletos)} vendido`)}
      >
        {elegir('cl-btn--grande', minimo > 1)}
      </BarraCompra>
    ) : (
      <BarraAccion
        etiqueta={t('Comprar')}
        valor={t(minimo > 1 ? `Desde ${pesos(minimo * rifa.precioBoleto, rifa.moneda)}` : pesos(rifa.precioBoleto, rifa.moneda))}
        apoyo={t(minimo > 1 ? `${minimo} boletos de ${pesos(rifa.precioBoleto, rifa.moneda)}` : `por boleto · ${miles(libres)} disponibles`)}
        accion={elegir('')}
      />
    );

    const reglasDeEsta = [
      ...(rifa.reglasTituladas ?? []).map((r) => ({ ...r, abierta: true })),
      ...((rifa.compraMinima ?? 1) > 1
        ? [
            { titulo: 'Cuántos boletos puedo comprar', texto: `Desde ${rifa.compraMinima} en cada compra. Todos cuestan ${pesos(rifa.precioBoleto, rifa.moneda)}, compres los que compres.`, abierta: true },
            { titulo: 'Qué opciones tengo de ganar', texto: `Con ${rifa.compraMinima} boletos juegas con ${rifa.compraMinima} números de ${miles(rifa.cantidadBoletos)}. Todos los números tienen la misma opción.`, abierta: true },
          ]
        : []),
      ...(yaDice('Cómo se elige al ganador')
        ? []
        : [
            {
              titulo: 'Cómo se elige al ganador',
              texto: rifa.loteria
                ? `Con el premio mayor de la ${nombreLoteria(rifa.loteria)} del ${fecha(rifa.fechaSorteo)}. El resultado se publica aquí, con el enlace a la lotería.`
                : `Con un número al azar que se pide en vivo el ${fecha(rifa.fechaSorteo)}. El resultado se publica aquí.`,
              abierta: !combo && (rifa.compraMinima ?? 1) === 1,
            },
          ]),
      ...(rifa.reglasTituladas?.length ? [] : [{ titulo: 'Si el número ganador no se vendió', texto: noVendido ? noVendido.charAt(0).toUpperCase() + noVendido.slice(1) : 'Lo dice el reglamento de esta rifa.' }]),
      ...(rifa.reglasTituladas?.length ? [] : [{ titulo: 'Cómo se entrega el premio', texto: 'Si ganas, verificamos tu identidad y coordinamos la entrega con el rifador. Al recibirlo firmas un acta.' }]),
    ];

    cuerpo = celular ? (
      <FichaCelular
        rifa={rifa}
        rifador={rifador}
        video={videoDeFicha(rifa, videos)}
        pregunta={pregunta}
        parametros={parametros}
        ciudad={ciudad}
        combo={combo}
        minimo={minimo}
        libres={libres}
        ahora={ahora}
        sinConexion={sinConexion}
        pausa={pausa && <AvisoVentasEnPausa pausa={pausa} id="c2-pausa" />}
        boleto={boleto}
        cuantos={tuBoleto.datos?.cuantos ?? 0}
        conCuenta={Boolean(comprador)}
        reglas={reglasDeEsta}
        guardada={guardada}
        sigue={sigue}
        alCompartir={compartir}
        alGuardar={guardar}
        alSeguir={seguir}
        alReglamento={() => setReglamento(true)}
      />
    ) : (
      <div className="cw-pagina">
        <div className="cw-contenedor">
          <Migas pasos={[{ texto: t('Rifas'), href: '/rifas' }, combo ? { texto: t('Combos'), href: '/rifas?grupo=combos' } : { texto: t(rifa.categoria), href: hrefGrupo(rifa) }, { texto: rifa.nombre }]} />
          <div className="cw-larifa">
            <div className="cw-larifa__izq">
              <Galeria rifa={rifa} video={videoDeFicha(rifa, videos)} />
            </div>
            <aside className="cw-larifa__lado" aria-label={t(cerrada ? 'Sobre esta rifa' : 'Comprar boletos')}>
              <div className="cw-larifa__fijo">
                <div className="cw-larifa__cabeza">
                  <div className="cw-larifa__estado">
                    {pausa ? (
                      <Etiqueta tono="pendiente">{t('Ventas en pausa')}</Etiqueta>
                    ) : cerrada ? (
                      <Etiqueta tono="pendiente" icono="reloj">
                        {t(rifa.estado === 'sorteada' ? 'Sorteada' : 'Sorteo pendiente')}
                      </Etiqueta>
                    ) : (
                      <span className="cw-larifa__chapas">
                        <Etiqueta tono="activa">{t('En venta')}</Etiqueta>
                        {combo > 0 && (
                          <Etiqueta tono="exito" icono="premio" className="cw-solo-celular">
                            {t(`${combo} premios`)}
                          </Etiqueta>
                        )}
                      </span>
                    )}
                    <span>
                      <BotonIcono icono="compartir" variante="relleno" tamanoIcono={20} etiqueta={t('Compartir')} onClick={compartir} />
                      <BotonIcono icono="guardar" variante="relleno" tamanoIcono={20} etiqueta={t('Guardar')} presionado={guardada} onClick={guardar} />
                    </span>
                  </div>
                  <h1>{t(rifa.nombre)}</h1>
                  <Link className="cw-larifa__rifador" href={`/rifadores/${rifador.id}`}>
                    {rifador.verificado && <InsigniaVerificado tamano={18} />}
                    {t(rifador.nombre)}
                  </Link>
                  {rifa.lugar && !cerrada && <LineaLugar lugar={rifa.lugar} />}
                </div>
                <div className="cw-larifa__compra">
                  <EntradaEnVivo rifaId={rifa.id} />
                  <CambioDeFecha rifa={rifa} />
                  {sinConexion && <Aviso>{t('Los boletos disponibles pueden no estar actualizados. Reconectando…')}</Aviso>}
                  {cerrada ? (
                    <Cierre rifa={rifa} boleto={boleto} avance={tuBoleto.datos?.avance ?? 'por_reclamar'} cuantos={tuBoleto.datos?.cuantos ?? 0} ahora={ahora} />
                  ) : (
                    <BloqueCompra rifa={rifa} vivo={enVivo} ahora={ahora} fuera={fuera || otroPais}>
                      {elegir('cl-btn--grande cl-btn--bloque')}
                    </BloqueCompra>
                  )}
                  {rifa.lugar && !cerrada && !otroPais && <BandaLugar lugar={rifa.lugar} ciudad={ciudad} />}
                  {detenida && !cerrada && (
                    <div className="cw-tarjeta cw-solo-escritorio">
                      <SinComprar />
                    </div>
                  )}
                  {pausa && <AvisoVentasEnPausa pausa={pausa} id="c2-pausa" />}
                  <SelloYFrase rifa={rifa} extra={cerrada ? undefined : t(`${miles(rifa.cantidadBoletos)} boletos`)} />
                  {!comprador && !cargandoSesion && (
                    <div className="cw-larifa__cuenta cw-tarjeta">
                      <p>
                        <b>{t('¿Ya tienes cuenta?')}</b>
                        {t('También puedes elegir primero e ingresar después.')}
                      </p>
                      <Link className="cl-btn cl-btn--secundario cl-btn--compacto" href={ingresar}>
                        {t('Ingresar')}
                      </Link>
                    </div>
                  )}
                </div>
                {otroPais && !cerrada ? <TarjetaOtroPais /> : <TarjetaRifador rifador={rifador} siguiendo={sigue} alSeguir={seguir} />}
              </div>
            </aside>
            <div className="cw-larifa__resto">
              {combo > 0 && (
                <section className="cw-larifa__premio" aria-labelledby="sec-premios">
                  <TituloSeccion
                    id="sec-premios"
                    titulo={t(`Los ${combo} premios`)}
                    accion={
                      <p className="cw-larifa__suma">
                        {t('Suman')} <b>{t(pesos(rifa.valorPremio, rifa.moneda))}</b>
                      </p>
                    }
                  />
                  <PremiosDelCombo rifa={rifa} />
                  <UnaPersonaGana n={combo} />
                </section>
              )}
              {!(combo > 0 && !cerrada) && (
              <section className="cw-larifa__premio" aria-labelledby="sec-premio">
                <TituloSeccion id="sec-premio" titulo={t(cerrada ? 'Sorteo' : 'El premio')} />
                {!cerrada && <p>{rifa.descripcion}</p>}
                <dl className="cw-larifa__datos">
                  {cerrada && (
                    <div>
                      <dt>{t('Fecha')}</dt>
                      <dd>{t(fechaHora(rifa.fechaSorteo))}</dd>
                    </div>
                  )}
                  {cerrada && (
                    <div>
                      <dt>{t(rifa.loteria ? 'Lotería' : 'Se elige con')}</dt>
                      <dd>{t(rifa.loteria || 'Número aleatorio')}</dd>
                    </div>
                  )}
                  <div>
                    <dt>{t('Valor del premio')}</dt>
                    <dd>{t(pesos(rifa.valorPremio, rifa.moneda))}</dd>
                  </div>
                  {!cerrada && estadoPremio && (
                    <div>
                      <dt>{t('Estado')}</dt>
                      <dd>{t(estadoPremio)}</dd>
                    </div>
                  )}
                  {!cerrada && (
                    <div>
                      <dt>{t(rifa.loteria ? 'Lotería' : 'Se elige con')}</dt>
                      <dd>{t(rifa.loteria || 'Número aleatorio')}</dd>
                    </div>
                  )}
                </dl>
              </section>
              )}
              <div className="cw-larifa__ganador">
                <AsiSaleElGanador rifa={rifa} cierre={!cerrada} />
                <EnlaceSorteo rifaId={rifa.id} />
              </div>
              {!cerrada && !otroPais && !detenida && <RegalosDeLaRifa rifaId={rifa.id} />}
              <GarantiasFicha rifa={rifa} rifador={rifador} parametros={parametros} />
              <section className="cw-larifa__reglas" aria-labelledby="sec-reglas">
                <TituloSeccion
                  id="sec-reglas"
                  titulo={t('Reglas')}
                  accion={
                    <button type="button" className="cl-enlace" onClick={() => setReglamento(true)}>
                      {t('Reglamento')}
                    </button>
                  }
                />
                <div className="cw-plegables">
                  {rifa.reglasTituladas?.map((r) => (
                    <Plegable key={r.titulo} titulo={t(r.titulo)} abierto>
                      {t(r.texto)}
                    </Plegable>
                  ))}
                  {(rifa.compraMinima ?? 1) > 1 && (
                    <>
                      <Plegable titulo={t('Cuántos boletos puedo comprar')} abierto>
                        {t(`Desde ${rifa.compraMinima} en cada compra. Todos cuestan ${pesos(rifa.precioBoleto, rifa.moneda)}, compres los que compres.`)}
                      </Plegable>
                      <Plegable titulo={t('Qué opciones tengo de ganar')} abierto>
                        {t(`Con ${rifa.compraMinima} boletos juegas con ${rifa.compraMinima} números de ${miles(rifa.cantidadBoletos)}. Todos los números tienen la misma opción.`)}
                      </Plegable>
                    </>
                  )}
                  {/* Las de esta rifa ya dicen esto, con sus cifras: sin ellas, lo general. */}
                  {!yaDice('Cómo se elige al ganador') && (
                    <Plegable titulo={t('Cómo se elige al ganador')}>
                      {t(
                        rifa.loteria
                          ? `Con el premio mayor de la ${nombreLoteria(rifa.loteria)} del ${fecha(rifa.fechaSorteo)}. El resultado se publica aquí, con el enlace a la lotería.`
                          : `Con un número al azar que se pide en vivo el ${fecha(rifa.fechaSorteo)}. El resultado se publica aquí.`,
                      )}
                    </Plegable>
                  )}
                  {!rifa.reglasTituladas?.length && (
                    <Plegable titulo={t('Si el número ganador no se vendió')} abierto={(rifa.compraMinima ?? 1) === 1}>
                      {t(noVendido ? noVendido.charAt(0).toUpperCase() + noVendido.slice(1) : 'Lo dice el reglamento de esta rifa.')}
                    </Plegable>
                  )}
                  {!yaDice('Cómo se entrega el premio') && (
                    <Plegable titulo={t('Cómo se entrega el premio')}>
                      {t('Si ganas, verificamos tu identidad y coordinamos la entrega con el rifador. Al recibirlo firmas un acta.')}
                    </Plegable>
                  )}
                </div>
              </section>
              <section className="cw-larifa__preguntas" aria-labelledby="sec-preguntas">
                <TituloSeccion
                  id="sec-preguntas"
                  titulo={t('Preguntas')}
                  accion={
                    rifa.preguntas > 0 ? (
                      <Link className="cl-enlace" href={`/rifas/${rifa.id}/preguntas`}>
                        {t(rifa.preguntas === 1 ? 'Ver la pregunta' : `Ver las ${miles(rifa.preguntas)}`)}
                      </Link>
                    ) : null
                  }
                />
                {pregunta ? (
                  <div className="cw-tarjeta cw-larifa__pregunta">
                    <b>{pregunta.texto}</b>
                    <p>{pregunta.respuesta?.texto}</p>
                    <small>
                      {rifador.verificado && <InsigniaVerificado tamano={16} />}
                      {t(rifador.nombre)}
                    </small>
                  </div>
                ) : (
                  extra.estado === 'listo' && <p>{t(rifa.preguntas > 0 ? 'Todavía no hay respuestas.' : 'Todavía no hay preguntas. Puedes hacer la primera.')}</p>
                )}
                <div className="cw-larifa__acciones">
                  <Link className="cl-btn cl-btn--secundario" href={`/rifas/${rifa.id}/preguntas`}>
                    {t('Hacer una pregunta')}
                  </Link>
                  <Link className="cl-enlace" href={`/mensajes/asistente?rifa=${rifa.id}`}>
                    {t('Preguntarle al Asistente (inteligencia artificial)')}
                  </Link>
                  <Link className="cl-enlace" href={`${ruta}?reportar=${encodeURIComponent(`rifa:${rifa.id}`)}`} scroll={false}>
                    {t('Reportar esta rifa')}
                  </Link>
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Marco activa="rifas" pie atrasEncima="/rifas" sinPestanas={Boolean(barra) || (celular && !rifa)}>
      {cuerpo}
      {barra}
      {dialogo}
      {rifa && (
        <Dialogo
          abierto={reglamento}
          alCerrar={() => setReglamento(false)}
          titulo={t('Reglamento completo')}
          className="cw-reglamento"
          pie={
            <button type="button" className="cl-btn cl-btn--grande cl-btn--bloque" onClick={() => setReglamento(false)}>
              {t('Entendido')}
            </button>
          }
        >
          <ol>
            {rifa.reglas.map((r) => (
              <li key={r}>{t(r)}</li>
            ))}
          </ol>
        </Dialogo>
      )}
    </Marco>
  );
}
