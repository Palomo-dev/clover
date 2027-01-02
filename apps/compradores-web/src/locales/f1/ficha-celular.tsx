'use client';

/**
 * La rifa en celular (menos de 768), con el orden y las piezas de la app: la foto a sangre con sus botones encima,
 * boleto y fecha, valor y avance, cómo sale el ganador, garantías, premio, quién rifa, reglas y preguntas.
 * La página (`app/rifas/[rifa]/page.tsx`) trae los datos y decide; aquí solo se pinta.
 */
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { anchoAvance, diaMes, faltan, fecha, fechaHora, hora, miles, nivelDe, nombreLoteria, pesos, porcentaje, textoPorcentaje, type Boleto, type LugarVenta, type ParametrosCompra, type Pregunta, type Rifa, type Rifador, type VideoFicha } from '@clover/datos-compradores';
import { Aviso, Avatar, BotonIcono, Etiqueta, FRASE_SIN_AUTORIZACION, Icono, InsigniaVerificado, useIdioma } from '@clover/ui-web';
import { CambioDeFecha } from '@/locales/cambio-fecha';
import { EntradaEnVivo } from '@/locales/vivo/lista';
import { EnlaceSorteo } from '@/locales/sorteo/enlace';
import { RegalosDeLaRifa } from '@/locales/cuenta2026/regalo-entradas';
import type { Ciudad } from '../compra2026/ciudad';
import { PremiosDelCombo, UnaPersonaGana } from '../compra2026/combo';
import { FilaLugar, LineaLugar } from '../compra2026/ficha-lugar';
import { FilaMinimo } from '../compra2026/minimo';
import { Datos, EstadoCelular, Fila, Grupo, Seccion } from './celular-piezas';
import { AsiSaleElGanador, GaleriaCelular, Plegable } from './ficha';
import { garantiasCelular } from './garantias-celular';

/** Desde cuánto se baja para que la cabecera deje de ir sobre la foto: su alto menos la cabecera y su aire. */
const PASA_LA_FOTO = 244;

export interface DatosFichaCelular {
  rifa: Rifa;
  rifador: Rifador;
  video: VideoFicha | null;
  pregunta: Pregunta | null;
  parametros: ParametrosCompra | null;
  ciudad: Ciudad | null;
  combo: number;
  minimo: number;
  libres: number;
  ahora: Date;
  sinConexion: boolean;
  /** Ventas en pausa: el aviso con su explicación. */
  pausa: ReactNode;
  boleto: Boleto | null;
  cuantos: number;
  /** Con cuenta se ven los regalos de la rifa. */
  conCuenta: boolean;
  /** Las reglas que se leen aquí mismo, sin abrir el reglamento. */
  reglas: { titulo: string; texto: string; abierta?: boolean }[];
  guardada: boolean;
  sigue: boolean;
  alCompartir: () => void;
  alGuardar: () => void;
  alSeguir: () => void;
  alReglamento: () => void;
}

/** Atrás, compartir y guardar: sobre la foto y, al pasarla, en una barra de vidrio con el nombre. */
export function CabeceraFicha({ nombre, guardada, alCompartir, alGuardar, clara }: { nombre?: string; /** Sin foto detrás: botones blancos. */ clara?: boolean; guardada?: boolean; alCompartir?: () => void; alGuardar?: () => void }) {
  const { t } = useIdioma();
  const router = useRouter();
  const [abajo, setAbajo] = useState(false);
  useEffect(() => {
    const mirar = () => setAbajo(window.scrollY > PASA_LA_FOTO);
    mirar();
    window.addEventListener('scroll', mirar, { passive: true });
    return () => window.removeEventListener('scroll', mirar);
  }, []);
  const barra = abajo && Boolean(nombre);
  const variante = barra || clara ? 'relleno' : 'sobre-video';
  return (
    <div className={`ca-cabeza${barra ? ' is-barra cl-vidrio cl-vidrio--claro' : ''}`}>
      <BotonIcono icono="atras" variante={variante} etiqueta={t('Atrás')} onClick={() => (window.history.length > 1 ? router.back() : router.push('/rifas'))} />
      <span className="ca-cabeza__titulo" aria-hidden="true">
        {barra && nombre ? t(nombre) : null}
      </span>
      {alCompartir && <BotonIcono icono="compartir" variante={variante} etiqueta={t('Compartir')} onClick={alCompartir} />}
      {alGuardar && <BotonIcono icono="guardar" variante={variante} etiqueta={t('Guardar')} presionado={guardada} onClick={alGuardar} />}
    </div>
  );
}

/** Dato grande en su bloque de color: precio y fecha, lo primero que se busca. */
function Losa({ tono, rotulo, valor, detalle, fechaHtml }: { tono: 'negro' | 'menta'; rotulo: string; valor: string; detalle: string; fechaHtml?: string }) {
  const { t } = useIdioma();
  const texto = t(valor);
  // En otra moneda, el código va chico: «USD 20».
  const partes = /^([A-Z]{3})[ \u00A0](.+)$/.exec(texto);
  const cifra = partes?.[2] ?? texto;
  return (
    <div className={`ca-losa cl-bloque cl-bloque--${tono}`}>
      <span className="ca-losa__rotulo">{t(rotulo)}</span>
      <b style={{ ['--n' as string]: cifra.length + (partes ? 2 : 0) }}>
        {partes && <small>{partes[1]} </small>}
        {fechaHtml ? <time dateTime={fechaHtml}>{cifra}</time> : cifra}
      </b>
      <span className="ca-losa__detalle">{t(detalle)}</span>
    </div>
  );
}

/** Cuánto vale lo que se rifa y cómo va la venta. */
function TarjetaValor({ rifa, libres, combo, abiertas }: { rifa: Rifa; libres: number; combo: boolean; abiertas: boolean }) {
  const { t } = useIdioma();
  const pct = porcentaje(rifa.vendidos, rifa.cantidadBoletos);
  return (
    <div className="ca-tarjeta ca-valor">
      <div className="ca-valor__arriba">
        <p>
          <span>{t(combo ? 'Suman' : 'Valor del premio')}</span>
          <b>{t(pesos(rifa.valorPremio, rifa.moneda))}</b>
        </p>
        <strong aria-hidden="true" className={pct === 0 && rifa.vendidos > 0 ? 'is-texto' : undefined}>
          {t(textoPorcentaje(rifa.vendidos, rifa.cantidadBoletos))}
        </strong>
      </div>
      <div className="ca-valor__barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t(`${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} boletos vendidos`)}>
        <span style={{ width: `${anchoAvance(rifa.vendidos, rifa.cantidadBoletos)}%` }} />
      </div>
      <p className="ca-valor__pie">
        <span>
          {t(`${miles(rifa.vendidos)} vendidos`)}
          {abiertas && rifa.reservados > 0 && t(` · ${miles(rifa.reservados)} en reserva`)}
        </span>
        <span aria-live="polite">{t(abiertas ? `${miles(libres)} disponibles` : 'Ventas cerradas')}</span>
      </p>
    </div>
  );
}

function TuBoleto({ boleto, cuantos, paso }: { boleto: Boleto; cuantos: number; paso: boolean }) {
  const { t } = useIdioma();
  const texto = boleto.estado === 'ganador' ? 'Este boleto ganó' : boleto.estado === 'no_ganador' ? (cuantos > 1 ? 'Esta vez no ganaste' : 'Este boleto no ganó') : paso ? 'Confirmando el resultado' : 'Sorteo pendiente';
  return (
    <Link className="ca-tuboleto cl-bloque cl-bloque--negro" href={`/boletos/${boleto.id}`}>
      <span>
        <span>{t(cuantos > 1 ? `Tienes ${cuantos} boletos` : 'Tu boleto')}</span>
        <b>{t(boleto.numero)}</b>
        <span>{t(texto)}</span>
      </span>
      <Icono nombre="adelante" />
    </Link>
  );
}

function GarantiasEnFicha({ rifa, rifador, parametros }: { rifa: Rifa; rifador: Rifador; parametros: ParametrosCompra | null }) {
  const { t } = useIdioma();
  const cinco = nivelDe(rifa) === 'cinco';
  const ruta = `/rifas/${rifa.id}/garantias`;
  return (
    <Seccion id="sec-garantias" titulo={cinco ? '5 garantías' : 'Garantías'} accion={{ texto: 'Ver comprobantes', href: ruta }}>
      <Grupo>
        {garantiasCelular(rifa, rifador, parametros)
          .filter((g) => g.cumplida)
          .map((g) => {
            const respaldo = g.tipo === 'poliza' ? rifa.garantias.respaldo : undefined;
            return (
              <Fila
                key={g.tipo}
                icono={g.icono}
                titulo={g.titulo}
                detalle={g.corto}
                href={respaldo ? `/respaldos/${encodeURIComponent(respaldo)}` : ruta}
                {...(respaldo ? {} : { derecha: <Icono nombre="check" className="ca-si" /> })}
              />
            );
          })}
      </Grupo>
      {!cinco && <Aviso>{t(FRASE_SIN_AUTORIZACION)}</Aviso>}
    </Seccion>
  );
}

function QuienRifa({ rifador, sigue, alSeguir }: { rifador: Rifador; sigue: boolean; alSeguir: () => void }) {
  const { t } = useIdioma();
  return (
    <Seccion id="sec-rifador" titulo="Quién rifa">
      <div className="ca-tarjeta ca-quien">
        <div className="ca-quien__arriba">
          <Avatar nombre={rifador.nombre} iniciales={rifador.iniciales} {...(rifador.foto ? { imagen: rifador.foto } : {})} rifador decorativo />
          <span>
            <b>
              {t(rifador.nombre)}
              {rifador.verificado && <InsigniaVerificado tamano={20} />}
            </b>
            <small>{t(`${rifador.ciudad} · En Clover desde ${rifador.enCloverDesde}`)}</small>
          </span>
        </div>
        <p>
          {t(`${miles(rifador.rifasRealizadas)} ${rifador.rifasRealizadas === 1 ? 'rifa realizada' : 'rifas realizadas'} · ${miles(rifador.premiosEntregados)} ${rifador.premiosEntregados === 1 ? 'premio entregado' : 'premios entregados'}`)}
          {' · '}
          {t(`${miles(rifador.seguidores)} ${rifador.seguidores === 1 ? 'seguidor' : 'seguidores'}`)}
        </p>
        <div className="ca-quien__botones">
          <button className="cl-btn cl-btn--secundario cl-btn--compacto" type="button" aria-pressed={sigue} onClick={alSeguir}>
            <Icono nombre={sigue ? 'siguiendo' : 'seguir'} tamano={20} />
            {t(sigue ? 'Siguiendo' : 'Seguir')}
          </button>
          <Link className="cl-btn cl-btn--suave cl-btn--compacto" href={`/rifadores/${rifador.id}`}>
            {t('Ver perfil')}
          </Link>
        </div>
      </div>
    </Seccion>
  );
}

const esLocal = (lugar: LugarVenta | undefined): lugar is LugarVenta => lugar !== undefined && lugar.tipo !== 'pais';

export function FichaCelular(d: DatosFichaCelular) {
  const { t } = useIdioma();
  const ruta = usePathname();
  const { rifa, rifador, combo, ahora } = d;
  const abiertas = rifa.estado === 'en_venta';
  const paso = new Date(rifa.fechaSorteo) <= ahora;
  const local = abiertas && esLocal(rifa.lugar);
  const quedan = faltan(ahora, rifa.fechaSorteo);
  const losas = abiertas && (
    <div className="ca-losas">
      <Losa tono="negro" rotulo="Boleto" valor={pesos(rifa.precioBoleto, rifa.moneda)} detalle={`${miles(rifa.cantidadBoletos)} boletos`} />
      <Losa tono="menta" rotulo="Sortea el" valor={diaMes(rifa.fechaSorteo)} detalle={`${hora(rifa.fechaSorteo)} · faltan ${quedan}`} fechaHtml={rifa.fechaSorteo} />
    </div>
  );
  return (
    <div className="ca-ficha">
      <CabeceraFicha nombre={rifa.nombre} guardada={d.guardada} alCompartir={d.alCompartir} alGuardar={d.alGuardar} />
      <GaleriaCelular rifa={rifa} video={d.video} />
      <div className="ca-ficha__cuerpo">
        <div className="ca-ficha__cabeza">
          <div className="ca-ficha__nombre">
            <p className="ca-ficha__chapas">
              {d.pausa ? <Etiqueta tono="pendiente">{t('Ventas en pausa')}</Etiqueta> : <Etiqueta tono={abiertas ? 'activa' : 'pendiente'}>{t(abiertas ? 'En venta' : paso ? 'Sorteada' : 'Sorteo pendiente')}</Etiqueta>}
              {combo > 0 ? (
                <Etiqueta tono="exito" icono="regalo">
                  {t(`${combo} premios`)}
                </Etiqueta>
              ) : (
                nivelDe(rifa) === 'cinco' && <Etiqueta tono="exito">{t('5 garantías')}</Etiqueta>
              )}
            </p>
            <h1>{t(rifa.nombre)}</h1>
            <Link className="ca-ficha__rifador" href={`/rifadores/${rifador.id}`}>
              {rifador.verificado && <InsigniaVerificado tamano={20} />}
              {t(rifador.nombre)}
            </Link>
            {rifa.lugar && abiertas && (!local || combo > 0) && <LineaLugar lugar={rifa.lugar} completa />}
          </div>
          <EntradaEnVivo rifaId={rifa.id} />
          <CambioDeFecha rifa={rifa} />
          {combo > 0 && (
            <>
              <UnaPersonaGana n={combo} />
              <Seccion id="sec-premios" titulo={`Los ${combo} premios`} className="ca-ficha__premios">
                <PremiosDelCombo rifa={rifa} />
              </Seccion>
            </>
          )}
          {d.boleto && <TuBoleto boleto={d.boleto} cuantos={d.cuantos} paso={paso} />}
          {!d.boleto && rifa.resultado && (
            <div className="ca-tuboleto cl-bloque cl-bloque--negro">
              <span>
                <span>{t('Número ganador')}</span>
                <b>{t(rifa.resultado.numeroGanador)}</b>
                <span>
                  {t(nombreLoteria(rifa.loteria))} · {t(fecha(rifa.fechaSorteo))}
                </span>
              </span>
            </div>
          )}
          {d.sinConexion && <Aviso>{t('Los boletos disponibles pueden no estar actualizados. Reconectando…')}</Aviso>}
          {d.pausa}
          {!combo && losas}
          {(rifa.compraMinima ?? 1) > 1 && d.minimo > 1 && abiertas && <FilaMinimo rifa={rifa} enGrupo />}
          {local && !combo && rifa.lugar && <FilaLugar lugar={rifa.lugar} ciudad={d.ciudad} />}
          <TarjetaValor rifa={rifa} libres={d.libres} combo={combo > 0} abiertas={abiertas} />
          {combo > 0 && losas}
        </div>

        <div className="ca-ficha__ganador">
          <AsiSaleElGanador rifa={rifa} cierre={abiertas} celular />
          <EnlaceSorteo rifaId={rifa.id} />
        </div>
        {d.conCuenta && <RegalosDeLaRifa rifaId={rifa.id} />}
        <GarantiasEnFicha rifa={rifa} rifador={rifador} parametros={d.parametros} />

        {!combo && (
          <Seccion id="sec-premio" titulo="El premio">
            <p className="ca-ficha__texto">{rifa.descripcion}</p>
            <Datos
              pares={[
                rifa.loteria ? { rotulo: 'Lotería', valor: rifa.loteria } : { rotulo: 'Sorteo', valor: 'Número aleatorio' },
                { rotulo: 'Fecha', valor: fechaHora(rifa.fechaSorteo) },
              ]}
            />
          </Seccion>
        )}

        <QuienRifa rifador={rifador} sigue={d.sigue} alSeguir={d.alSeguir} />

        <Seccion id="sec-reglas" titulo="Reglas" accion={{ texto: 'Reglamento', alTocar: d.alReglamento }}>
          <div className="ca-reglas">
            {d.reglas.map((r) => (
              <Plegable key={r.titulo} titulo={r.titulo} abierto={r.abierta}>
                {t(r.texto)}
              </Plegable>
            ))}
          </div>
        </Seccion>

        <Seccion
          id="sec-preguntas"
          titulo="Preguntas"
          {...(rifa.preguntas > 0 ? { accion: { texto: rifa.preguntas === 1 ? 'Ver la pregunta' : `Ver las ${miles(rifa.preguntas)}`, href: `/rifas/${rifa.id}/preguntas` } } : {})}
        >
          {d.pregunta ? (
            <div className="ca-tarjeta ca-pregunta">
              <b>{d.pregunta.texto}</b>
              <p>{d.pregunta.respuesta?.texto}</p>
            </div>
          ) : (
            <p className="ca-ficha__texto">{t(rifa.preguntas > 0 ? 'Todavía no hay respuestas.' : 'Todavía no hay preguntas. Puedes hacer la primera.')}</p>
          )}
          <Link className="cl-btn cl-btn--secundario cl-btn--bloque" href={`/rifas/${rifa.id}/preguntas`}>
            <Icono nombre="preguntar" tamano={20} />
            {t('Hacer una pregunta')}
          </Link>
          <Grupo>
            <Fila icono="asistente" titulo="Asistente de Clover" detalle="Inteligencia artificial. Te explica las reglas." href={`/mensajes/asistente?rifa=${rifa.id}`} />
          </Grupo>
        </Seccion>

        <Link className="ca-enlace ca-enlace--centro" href={`${ruta}?reportar=${encodeURIComponent(`rifa:${rifa.id}`)}`} scroll={false}>
          {t('Reportar esta rifa')}
        </Link>
      </div>
    </div>
  );
}

/** No está o no cargó. */
export function FichaCelularEstado({ error, alReintentar }: { error?: boolean; alReintentar?: () => void }) {
  const { t } = useIdioma();
  return (
    <div className="ca-ficha">
      <CabeceraFicha clara />
      {error ? (
        <EstadoCelular error icono="alerta" titulo="No pudimos cargar esta rifa" texto="Revisa tu conexión e inténtalo de nuevo.">
          <button className="cl-btn" type="button" onClick={alReintentar}>
            {t('Reintentar')}
          </button>
        </EstadoCelular>
      ) : (
        <EstadoCelular icono="rifas" titulo="Esta rifa ya no está disponible" texto="Si compraste un boleto, lo encuentras en Boletos con su estado.">
          <Link className="cl-btn cl-btn--secundario" href="/rifas">
            {t('Ver rifas')}
          </Link>
        </EstadoCelular>
      )}
    </div>
  );
}

/** Mientras carga: la foto, el nombre, las dos losas y la tarjeta. */
export function FichaCelularCargando() {
  return (
    <div className="ca-ficha">
      <CabeceraFicha />
      <span className="cl-esqueleto ca-esq__foto" />
      <div className="ca-esq">
        <span className="cl-esqueleto" style={{ height: 24, width: 88 }} />
        <span className="cl-esqueleto" style={{ height: 34, width: '80%' }} />
        <span className="cl-esqueleto" style={{ height: 20, width: '50%' }} />
        <div className="ca-losas">
          <span className="cl-esqueleto" style={{ height: 112 }} />
          <span className="cl-esqueleto" style={{ height: 112 }} />
        </div>
        <span className="cl-esqueleto" style={{ height: 110 }} />
      </div>
    </div>
  );
}
