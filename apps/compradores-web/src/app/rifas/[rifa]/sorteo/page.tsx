'use client';

/**
 * TC4 · El sorteo (tableros SorteoAntes, SorteoVivo, SorteoCaida, SorteoResultado, SorteoSinVender y SorteoLoteria, y
 * los de tableta). Se suscribe al sorteo y cancela al salir. Las piezas están en `src/locales/sorteo/sorteo.tsx`.
 * Revisión: `?estado=antes|en_vivo|numero_recibido|senal_caida|resultado|sin_vender`.
 */
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { avancePremio, fecha, fechaHora, hora, horaConSegundos, huellaCorta, miles, nombreLoteria, type SorteoRifa } from '@clover/datos-compradores';
import { BotonIcono } from '@clover/ui-web';
import { Icono, Marco, Migas, Pagina } from '@/locales';
import { useConsulta } from '@/datos/consulta';
import { Cargando, Columnas, Encabezado, Esqueleto, EstadoErrorCarga, EstadoSinConexion, Tarjeta } from '@/locales/kit';
import { useMedia, useSinRed } from '@/locales/f1/comun';
import { Datos, Filas, Franja, useAviso } from '@/locales/f2/comunes';
import { EnlaceDato, useEstadoRevision } from '@/locales/sorteo/comun';
import {
  AnuncioSorteo,
  BotonRecordar,
  ESCENARIOS,
  Marcador,
  MarcadorEnVivo,
  NumeroAzar,
  PasosSorteo,
  TambienEn,
  TusBoletos,
  VideoSorteo,
  useBoletosPorNumero,
  useCompartirSorteo,
  useConEstado,
  useNivelSorteo,
  useSorteoEnVivo,
} from '@/locales/sorteo/sorteo';
import { SorteoCelular } from '@/locales/sorteo/sorteo-celular';

export default function PaginaSorteo() {
  const { rifa: rifaId } = useParams<{ rifa: string }>();
  const router = useRouter();
  const sinRed = useSinRed();
  const simular = useEstadoRevision(ESCENARIOS);
  const vivo = useSorteoEnVivo(rifaId, simular);
  const { mostrar, aviso } = useAviso();
  const sorteo = vivo.estado === 'listo' ? vivo.sorteo : null;
  const { compartir, dialogo } = useCompartirSorteo(sorteo);
  const avisar = (texto: string) => mostrar(texto, 'info');

  const titulo = !sorteo
    ? 'Sorteo en vivo'
    : sorteo.tipo === 'loteria'
      ? 'El sorteo'
      : sorteo.momento === 'antes' || sorteo.momento === 'en_vivo'
        ? 'Sorteo en vivo'
        : 'Resultado del sorteo';
  const mios = Boolean(sorteo?.tusBoletos.length);
  const movil = useMedia('(max-width:767px)');

  if (movil)
    return (
      <SorteoCelular
        lectura={{ estado: vivo.estado, recargar: vivo.recargar }}
        sorteo={sorteo}
        rifaId={rifaId}
        alCompartir={() => void compartir()}
        alAviso={avisar}
        encima={
          <>
            {dialogo}
            {aviso}
          </>
        }
      />
    );

  return (
    <Marco
      activa={mios ? 'boletos' : 'rifas'}
      pie
      celular={{
        titulo,
        atras: () => (window.history.length > 1 ? router.back() : router.push('/rifas')),
        acciones: sorteo ? <BotonIcono icono="compartir" etiqueta="Compartir" onClick={() => void compartir()} /> : undefined,
      }}
    >
      {vivo.estado === 'error' ? (
        <Pagina className="cw-llena">
          {sinRed ? <EstadoSinConexion alReintentar={vivo.recargar} /> : <EstadoErrorCarga titulo="No pudimos abrir el sorteo" alReintentar={vivo.recargar} />}
        </Pagina>
      ) : (
        <Pagina className="cw-sorteo">
          <Migas
            pasos={[
              mios ? { texto: 'Boletos', href: '/boletos' } : { texto: 'Rifas', href: '/rifas' },
              { texto: sorteo?.rifa.nombre ?? 'La rifa', href: `/rifas/${encodeURIComponent(rifaId)}` },
              { texto: 'Sorteo' },
            ]}
          />
          {sorteo ? (
            <>
              <AnuncioSorteo sorteo={sorteo} />
              <Encabezado
                titulo={titulo}
                apoyo={`${sorteo.rifa.nombre} · ${fechaHora(sorteo.horaAutorizada)}, hora de Colombia`}
                acciones={
                  <button type="button" className="cl-btn cl-btn--secundario cw-solo-escritorio" onClick={() => void compartir()}>
                    <Icono nombre="compartir" />
                    Compartir
                  </button>
                }
              />
              {sorteo.tipo === 'loteria' ? <ConLoteria sorteo={sorteo} alAviso={avisar} /> : <Aleatorio sorteo={sorteo} alAviso={avisar} />}
            </>
          ) : (
            <Cargando etiqueta="Cargando el sorteo">
              <div className="cw-sorteo__esqueleto">
                <Esqueleto ancho={320} alto={44} />
                <div className="cw-columnas">
                  <div>
                    <Esqueleto alto={440} />
                    <Esqueleto alto={128} />
                  </div>
                  <div>
                    <Esqueleto alto={148} />
                    <Esqueleto alto={280} />
                  </div>
                </div>
              </div>
            </Cargando>
          )}
        </Pagina>
      )}
      {dialogo}
      {aviso}
    </Marco>
  );
}

function Aleatorio({ sorteo, alAviso }: { sorteo: SorteoRifa; alAviso: (t: string) => void }) {
  const conEstado = useConEstado();
  const nivel = useNivelSorteo(sorteo.rifa.id);
  const base = `/rifas/${encodeURIComponent(sorteo.rifa.id)}/sorteo`;
  const antes = sorteo.momento === 'antes';
  const minutos = sorteo.transmision?.duracionAproximadaMinutos;

  if (!antes && sorteo.momento !== 'en_vivo') return <Resultado sorteo={sorteo} base={base} alAviso={alAviso} />;

  return (
    <Columnas
      className="cw-sorteo__columnas"
      etiquetaLateral="Tus boletos y los pasos del sorteo"
      lateral={
        <>
          <TusBoletos sorteo={sorteo} />
          {antes && <BotonRecordar sorteo={sorteo} texto="Recordarme el sorteo" className="cl-btn cl-btn--compra cl-btn--bloque" />}
          <Tarjeta className="cw-sorteo__pasos">
            <h2>{antes ? 'Qué vas a ver' : 'Qué está pasando'}</h2>
            <PasosSorteo sorteo={sorteo} />
            {antes && minutos && <p className="cw-apoyo">Dura unos {minutos} minutos.</p>}
          </Tarjeta>
          {antes && (
            <Link className="cw-enlace" href={conEstado(`${base}/como`)}>
              Cómo se elige al ganador
            </Link>
          )}
          <TambienEn sorteo={sorteo} alAviso={alAviso} />
        </>
      }
    >
      <VideoSorteo sorteo={sorteo} nivel={nivel} alAviso={alAviso} />
      <MarcadorEnVivo sorteo={sorteo} />
      {sorteo.falla && (
        <Franja icono="info" tono="ambar" className="cw-sorteo__falla">
          {sorteo.falla}
        </Franja>
      )}
      {!antes && <p className="cw-apoyo cw-sorteo__nota">{sorteo.notaVideo}</p>}
    </Columnas>
  );
}

/** Ya salió el número: hay ganador, o cayó en un boleto sin vender y hay otro intento. */
function Resultado({ sorteo, base, alAviso }: { sorteo: SorteoRifa; base: string; alAviso: (t: string) => void }) {
  const conEstado = useConEstado();
  const nivel = useNivelSorteo(sorteo.rifa.id);
  const ids = useBoletosPorNumero(sorteo);
  const r = sorteo.resultado;
  const t = sorteo.transmision;
  const mios = sorteo.tusBoletos;
  const gano = r?.vendido ? mios.includes(r.numero) : false;
  const n = r?.numeroAleatorio;
  const premio = r && ids[r.numero] ? `/boletos/${encodeURIComponent(ids[r.numero] ?? '')}/premio` : '/boletos';
  const nueva = sorteo.reprogramacion?.nuevaFecha;
  const ganadora = gano && r ? ids[r.numero] : undefined;
  const reclamo = useConsulta((repo) => repo.reclamo(ganadora ?? '').catch(() => null), [ganadora], { activa: ganadora !== undefined });
  const avance = avancePremio(reclamo.estado === 'listo' ? reclamo.datos : null);

  if (!r || !r.vendido) {
    return (
      <Columnas
        className="cw-sorteo__columnas"
        etiquetaLateral="Tus boletos y la prueba"
        lateral={
          <>
            <BotonRecordar sorteo={sorteo} texto="Avisarme la nueva fecha" encendido="Te avisamos la nueva fecha" className="cl-btn cl-btn--bloque" />
            <TusBoletos sorteo={sorteo} />
            {r && (
              <Link className="cl-btn cl-btn--secundario cl-btn--bloque" href={conEstado(`${base}/prueba`)}>
                <Icono nombre="verificado" />
                Ver la prueba de este intento
              </Link>
            )}
          </>
        }
      >
        <VideoSorteo sorteo={sorteo} nivel={nivel} alAviso={alAviso} />
        {r && (
          <Marcador tono="menta" titulo="Número sorteado" detalle="Boleto sin vender" grande>
            {r.numero}
          </Marcador>
        )}
        <div className="cw-sorteo__intento">
          <h2>No hubo ganador en este intento</h2>
          <p>
            {mios.length === 0
              ? 'Los boletos vendidos siguen participando.'
              : mios.length === 1
                ? `Tu boleto ${mios[0]} sigue participando.`
                : 'Tus boletos siguen participando.'}{' '}
            {nueva ? 'Ya hay nueva fecha.' : 'Se fija una nueva fecha y te avisamos.'}
          </p>
          <Datos
            columnas={3}
            datos={[
              ['Nueva fecha', nueva ? fechaHora(nueva) : 'Por definir'],
              ['Intento', miles(sorteo.intento)],
            ]}
          />
        </div>
      </Columnas>
    );
  }

  return (
    <Columnas
      className="cw-sorteo__columnas"
      etiquetaLateral="Tus boletos y la prueba"
      lateral={
        <>
          {gano && (
            <Link className="cl-btn cl-btn--bloque cw-sorteo__reclamar" href={premio}>
              {avance === 'por_reclamar' ? 'Reclamar mi premio' : 'Ver tu premio'}
              <Icono nombre="adelante" />
            </Link>
          )}
          <TusBoletos sorteo={sorteo} />
          <Tarjeta className="cw-sorteo__pasos">
            <h2>Qué pasó</h2>
            <PasosSorteo sorteo={sorteo} />
          </Tarjeta>
          <Link className="cl-btn cl-btn--secundario cl-btn--bloque" href={conEstado(`${base}/prueba`)}>
            <Icono nombre="verificado" />
            Ver la prueba completa
          </Link>
        </>
      }
    >
      <VideoSorteo sorteo={sorteo} nivel={nivel} alAviso={alAviso} />
      <Marcador
        tono={gano ? 'trebol' : 'negro'}
        titulo="Ganó el boleto"
        detalle={`${gano ? '¡Es tuyo! · ' : mios.length ? 'Esta vez no fue el tuyo · ' : ''}${fecha(r.numeroAleatorio.recibidoEn)} · ${horaConSegundos(r.numeroAleatorio.recibidoEn)}`}
        grande
      >
        {r.numero}
      </Marcador>
      {n && (
        <Tarjeta className="cw-sorteo__asi">
          <h2>Así salió</h2>
          <p className="cw-apoyo">Número al azar</p>
          <NumeroAzar valor={n.valor} cifras={n.cifras} />
          <p className="cw-apoyo">
            Sus {n.cifras} últimas cifras dan el boleto {r.numero}.
          </p>
        </Tarjeta>
      )}
      <Tarjeta className="cw-sorteo__resumen">
        <Filas
          datos={[
            ['Boletos vendidos', `${miles(sorteo.listaSellada?.vendidos ?? sorteo.rifa.vendidos ?? 0)} de ${miles(sorteo.rifa.cantidadBoletos)}`],
            r.numeroAleatorio.fuente.transaccion && [
              'Transacción',
              <span key="t" title={r.numeroAleatorio.fuente.transaccion}>
                {huellaCorta(r.numeroAleatorio.fuente.transaccion)}
              </span>,
            ],
            t?.inicio && t.fin && ['Transmisión', `De ${hora(t.inicio)} a ${hora(t.fin)}`],
            ['Entrega del premio', r.entregaPremio === 'entregado' ? 'Entregado' : 'Pendiente'],
          ]}
        />
      </Tarjeta>
      <p className="cw-apoyo cw-sorteo__nota">
        {gano ? '' : `${sorteo.rifa.rifador} contacta a quien ganó y aquí se publica cuando reciba el premio. `}
        {sorteo.notaVideo}
      </p>
    </Columnas>
  );
}

/** La rifa va con una lotería: el sorteo lo hace y lo transmite ella, no Clover. */
function ConLoteria({ sorteo, alAviso }: { sorteo: SorteoRifa; alAviso: (t: string) => void }) {
  const l = sorteo.conLoteria;
  if (!l) return null;
  const ganador = l.numeroGanador;
  const cuentan = ganador ? ganador.slice(-l.cifras) : '';
  const mio = ganador ? sorteo.tusBoletos.some((b) => b.endsWith(cuentan)) : false;
  return (
    <Columnas
      className="cw-sorteo__columnas"
      etiquetaLateral="Tus boletos"
      lateral={
        <>
          <TusBoletos sorteo={sorteo} />
          {sorteo.momento === 'antes' && (
            <BotonRecordar sorteo={sorteo} texto="Recordarme el sorteo" className="cl-btn cl-btn--compra cl-btn--bloque" />
          )}
        </>
      }
    >
      <div className="cw-loteria cl-bloque--pino">
        <h2>{l.titulo}</h2>
        <p>
          El sorteo lo hace y lo transmite la lotería, no Clover. Gana el boleto que coincide con las {l.cifras} últimas cifras del premio mayor.
        </p>
        <EnlaceDato url={l.enlaceResultados.url} className="cl-btn cl-btn--compra" alNoDisponible={alAviso} siempre>
          <Icono nombre="enlace" />
          {l.enlaceResultados.texto}
        </EnlaceDato>
      </div>
      {ganador && (
        <Marcador tono={mio ? 'trebol' : 'negro'} titulo="Número ganador" detalle={nombreLoteria(l.loteria)} grande>
          {ganador}
        </Marcador>
      )}
      <h2 className="cw-sorteo__titulo">Después del sorteo verás</h2>
      <Tarjeta>
        <Filas
          datos={[
            ['Número ganador', 'Apenas dos fuentes coincidan'],
            ['Enlace al resultado', 'La página de la lotería'],
            ['Evidencia', 'La publicación, con fecha y hora'],
          ]}
        />
      </Tarjeta>
    </Columnas>
  );
}
