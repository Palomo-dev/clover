'use client';

/**
 * TC4 · Sorteo en vivo (`/rifas/[rifa]/sorteo`): antes (cuenta regresiva y «Avisarme 15 minutos antes»), en vivo
 * (suscrito al sorteo; se cancela al salir), se cayó la señal (alterna), resultado (amplía C11), número sin vender
 * (nuevo intento) y, si la rifa usa lotería, la alternativa sin transmisión de Clover (TC4f).
 * Celular: el orden de las mesas de 390. Escritorio: el video y lo que pasa a la izquierda, y a la derecha (fija) los
 * pasos, tu boleto y el aviso, como en la página pública (TC5a).
 * Revisión: `?estado=antes|en_vivo|numero_recibido|senal_caida|resultado|sin_vender`.
 */
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { fecha, fechaHora, hora, huellaCorta, miles, nombreLoteria, numeroAleatorioCorto, type SorteoRifa } from '@clover/datos-compradores';
import { Cargando, Esqueleto, Icono, Marco, Migas, Pagina } from '@/locales';
import { ErrorZona, useAvisoBreve } from '@/locales/f2';
import { EnlaceDato, useEstadoRevision } from '@/locales/sorteo/comun';
import {
  AnuncioSorteo,
  BotonRecordar,
  CuentaSorteo,
  ESCENARIOS,
  NumeroDestacado,
  PasosSorteo,
  RedesSorteo,
  TuBoletoSorteo,
  VideoSorteo,
  diaSemana,
  useCompartirSorteo,
  useConEstado,
  useSorteoEnVivo,
} from '@/locales/sorteo/sorteo';

export default function PaginaSorteo() {
  const { rifa: rifaId } = useParams<{ rifa: string }>();
  const router = useRouter();
  const simular = useEstadoRevision(ESCENARIOS);
  const vivo = useSorteoEnVivo(rifaId, simular);
  const { mostrar, aviso } = useAvisoBreve();
  const sorteo = vivo.estado === 'listo' ? vivo.sorteo : null;
  const compartir = useCompartirSorteo(sorteo, mostrar);

  const titulo = !sorteo
    ? 'Sorteo en vivo'
    : sorteo.tipo === 'loteria'
      ? 'El sorteo'
      : sorteo.momento === 'resultado' || sorteo.momento === 'sin_vender'
        ? 'Resultado del sorteo'
        : 'Sorteo en vivo';
  const conCompartir = sorteo && sorteo.tipo !== 'loteria' && (sorteo.momento === 'antes' || sorteo.momento === 'en_vivo');

  return (
    <Marco
      activa={sorteo?.tusBoletos.length ? 'boletos' : 'rifas'}
      celular={{
        titulo,
        atras: () => (window.history.length > 1 ? router.back() : router.push('/rifas')),
        acciones: conCompartir ? (
          <button type="button" className="cl-btn-icono" aria-label="Compartir" onClick={() => void compartir()}>
            <Icono nombre="compartir" />
          </button>
        ) : undefined,
      }}
    >
      <Pagina className="cw-s-pagina">
        <Migas pasos={[{ texto: 'Rifas', href: '/rifas' }, { texto: sorteo?.rifa.nombre ?? 'La rifa' }, { texto: titulo }]} />
        {vivo.estado === 'listo' && sorteo ? (
          <>
            <AnuncioSorteo sorteo={sorteo} />
            {sorteo.tipo === 'loteria' ? (
              <ConLoteria sorteo={sorteo} alAviso={mostrar} />
            ) : (
              <Aleatorio sorteo={sorteo} titulo={titulo} alAviso={mostrar} alCompartir={() => void compartir()} />
            )}
          </>
        ) : vivo.estado === 'error' ? (
          <div className="cw-s-error">
            <ErrorZona titulo="No pudimos abrir el sorteo" texto="Revisa tu conexión e intenta de nuevo." alReintentar={vivo.recargar} />
          </div>
        ) : (
          <Cargando etiqueta="Cargando el sorteo">
            <div className="cw-s-dos" aria-hidden="true">
              <div className="cl-pila cl-pila--5">
                <Esqueleto ancho="100%" alto={220} />
                <Esqueleto ancho={260} alto={32} />
                <Esqueleto ancho="100%" alto={96} />
              </div>
              <Esqueleto ancho="100%" alto={260} />
            </div>
          </Cargando>
        )}
      </Pagina>
      {aviso}
    </Marco>
  );
}

function Aleatorio({ sorteo, titulo, alAviso, alCompartir }: { sorteo: SorteoRifa; titulo: string; alAviso: (t: string) => void; alCompartir: () => void }) {
  const conEstado = useConEstado();
  const base = `/rifas/${encodeURIComponent(sorteo.rifa.id)}/sorteo`;
  const m = sorteo.momento;
  const vendidos = sorteo.listaSellada?.vendidos ?? sorteo.rifa.vendidos;

  if (m === 'resultado' || m === 'sin_vender' || m === 'reprogramar') {
    return <Resultado sorteo={sorteo} titulo={titulo} base={base} alAviso={alAviso} />;
  }

  const tusNumeros = sorteo.tusBoletos;
  const encabezado = (
    <div className="cw-s-encabezado cw-solo-escritorio">
      <div className="cl-pila" style={{ gap: 4 }}>
        <h1 className="cl-h1">{titulo}</h1>
        <p className="c2-meta">
          {sorteo.rifa.nombre} · {fechaHora(sorteo.horaAutorizada)} · {sorteo.rifa.rifador}
        </p>
      </div>
      <button type="button" className="cl-btn cl-btn--secundario" onClick={alCompartir}>
        <Icono nombre="compartir" />
        Compartir
      </button>
    </div>
  );

  if (m === 'antes') {
    return (
      <>
        {encabezado}
        <div className="cw-s-dos">
          <div className="c2-secciones cw-s-col">
            <VideoSorteo sorteo={sorteo} />
            <div className="cl-pila" style={{ gap: 8 }}>
              <h2 className="cl-h2">Empieza en</h2>
              <CuentaSorteo horaSorteo={sorteo.horaAutorizada} />
              <p className="c2-meta cl-centrado">
                {diaSemana(sorteo.horaAutorizada)} <b>{fechaHora(sorteo.horaAutorizada)}</b>, hora de Colombia
              </p>
            </div>
            <div className="cw-s-angosto-flex cl-pila cl-pila--5">
              <TuBoletoSorteo numeros={tusNumeros}>
                <p className="cl-cuerpo-fuerte">{tusNumeros.length > 1 ? 'Tus boletos participan' : 'Tu boleto participa'}</p>
                <p className="cl-pie cl-texto-2">
                  Ventas cerradas el {fechaHora(sorteo.rifa.cierreVentas)} · <span className="cl-dato">{miles(vendidos ?? 0)}</span> de{' '}
                  <span className="cl-dato">{miles(sorteo.rifa.cantidadBoletos)}</span> vendidos
                </p>
              </TuBoletoSorteo>
              <BotonRecordar sorteo={sorteo} texto="Avisarme 15 minutos antes" className="cl-btn cl-btn--bloque" />
            </div>
            <section className="c2-seccion" aria-labelledby="donde-verlo">
              <h2 className="cl-h3" id="donde-verlo">
                Dónde verlo
              </h2>
              <p className="cl-cuerpo">{sorteo.transmision?.dondeVerlo}</p>
              <RedesSorteo sorteo={sorteo} conPagina alAviso={alAviso} />
            </section>
            <section className="c2-seccion" aria-labelledby="que-vas-a-ver">
              <h2 className="cl-h3" id="que-vas-a-ver">
                Qué vas a ver
              </h2>
              <p className="cl-cuerpo">{sorteo.transmision?.queVasAVer}</p>
              <Link className="cl-btn cl-btn--texto cw-s-texto-izq" href={conEstado(`${base}/como`)}>
                Cómo se elige al ganador
              </Link>
            </section>
          </div>
          <aside className="cw-s-lado cw-s-ancho-flex" aria-label="Tu boleto y el aviso">
            <div className="s-caja">
              <TuBoletoSorteo numeros={tusNumeros}>
                <p className="cl-cuerpo-fuerte">{tusNumeros.length > 1 ? 'Tus boletos participan' : 'Tu boleto participa'}</p>
                <p className="cl-pie cl-texto-2">
                  Ventas cerradas el {fechaHora(sorteo.rifa.cierreVentas)} · <span className="cl-dato">{miles(vendidos ?? 0)}</span> de{' '}
                  <span className="cl-dato">{miles(sorteo.rifa.cantidadBoletos)}</span> vendidos
                </p>
              </TuBoletoSorteo>
              <BotonRecordar sorteo={sorteo} texto="Avisarme 15 minutos antes" className="cl-btn cl-btn--bloque" />
            </div>
            <div className="s-caja">
              <h2 className="cl-h3">Así va a ser</h2>
              <PasosSorteo sorteo={sorteo} />
            </div>
          </aside>
        </div>
      </>
    );
  }

  // En vivo (TC4b), número recibido y señal caída (TC4d).
  const corte = sorteo.transmision?.estado === 'reconectando' ? sorteo.transmision.corte : undefined;
  return (
    <>
      {encabezado}
      <div className="cw-s-dos">
        <div className="c2-secciones cw-s-col">
          <VideoSorteo sorteo={sorteo} controles />
          {corte && (
            <div className="cl-aviso cl-aviso--tinta" role="status">
              <Icono nombre="info" />
              <div>
                <p className="cl-cuerpo-fuerte">{corte.titulo}</p>
                <p className="cl-pie">{corte.texto}</p>
              </div>
            </div>
          )}
          {sorteo.falla && (
            <div className="cl-aviso" role="status">
              <Icono nombre="info" />
              <p className="cl-pie">{sorteo.falla}</p>
            </div>
          )}
          <section className="c2-seccion cw-s-angosto-flex" aria-labelledby="que-pasa">
            <h2 className="cl-h3" id="que-pasa">
              Qué está pasando
            </h2>
            <PasosSorteo sorteo={sorteo} />
          </section>
          {corte && <RedesSorteo sorteo={sorteo} alAviso={alAviso} />}
          <div className="cw-s-angosto">
            <TuBoletoSorteo numeros={tusNumeros}>
              <p className="cl-cuerpo">{tusNumeros.length > 1 ? 'Tus boletos.' : 'Tu boleto.'} Te avisamos aquí apenas se conozca el ganador.</p>
            </TuBoletoSorteo>
          </div>
          <p className="cl-pie cl-texto-2">{sorteo.notaVideo}</p>
        </div>
        <aside className="cw-s-lado cw-s-ancho-flex" aria-label="Qué está pasando">
          <div className="s-caja">
            <h2 className="cl-h3">Qué está pasando</h2>
            <PasosSorteo sorteo={sorteo} />
          </div>
          <div className="s-caja">
            <TuBoletoSorteo numeros={tusNumeros}>
              <p className="cl-cuerpo">{tusNumeros.length > 1 ? 'Tus boletos.' : 'Tu boleto.'} Te avisamos aquí apenas se conozca el ganador.</p>
            </TuBoletoSorteo>
            {!tusNumeros.length && <p className="cl-pie cl-texto-2">Ingresa para ver tus boletos.</p>}
          </div>
        </aside>
      </div>
    </>
  );
}

/** TC4c (hay ganador, amplía C11) y TC4e (el número cayó en un boleto sin vender). */
function Resultado({ sorteo, titulo, base, alAviso }: { sorteo: SorteoRifa; titulo: string; base: string; alAviso: (t: string) => void }) {
  const conEstado = useConEstado();
  const r = sorteo.resultado;
  const t = sorteo.transmision;
  const mios = sorteo.tusBoletos;
  const gano = r?.vendido ? mios.includes(r.numero) : false;
  const corto = r ? numeroAleatorioCorto(r.numeroAleatorio.valor, r.numeroAleatorio.cifras) : null;

  if (!r) {
    return (
      <div className="cl-estado" role="status">
        <span className="cl-icono-caja">
          <Icono nombre="sorteo" />
        </span>
        <h1 className="cl-estado__titulo">{sorteo.reprogramacion?.estadoTexto ?? sorteo.estadoTexto}</h1>
        <p className="cl-estado__texto">{sorteo.reprogramacion?.aviso}</p>
      </div>
    );
  }

  const encabezado = (
    <h1 className="cl-h1 cw-solo-escritorio cw-s-titulo-escritorio">
      {titulo} · {sorteo.rifa.nombre}
    </h1>
  );

  if (!r.vendido) {
    return (
      <>
        {encabezado}
        <div className="cw-s-una c2-secciones">
          <NumeroDestacado rotulo="Número sorteado" numero={r.numero}>
            <span className="cl-etiqueta cl-etiqueta--neutra">Boleto sin vender</span>
          </NumeroDestacado>
          <div className="cl-pila" style={{ gap: 8 }}>
            <h2 className="cl-h3">No hubo ganador en este intento</h2>
            <p className="cl-cuerpo">{r.explicacion}</p>
          </div>
          {mios.length > 0 && (
            <div className="cl-aviso cl-aviso--exito">
              <Icono nombre="check-circulo" />
              <div>
                <p className="cl-cuerpo-fuerte">
                  {mios.length > 1 ? `Tus boletos ${mios.join(', ')} siguen participando` : `Tu boleto ${mios[0]} sigue participando`}
                </p>
                <p className="cl-pie">{sorteo.reprogramacion?.aviso}</p>
              </div>
            </div>
          )}
          <dl className="c2-datos">
            <div>
              <dt>Estado</dt>
              <dd>{sorteo.reprogramacion?.estadoTexto ?? sorteo.estadoTexto}</dd>
            </div>
            <div>
              <dt>Nueva fecha</dt>
              {sorteo.reprogramacion?.nuevaFecha ? (
                <dd className="cl-dato">{fechaHora(sorteo.reprogramacion.nuevaFecha)}</dd>
              ) : (
                <dd className="cl-texto-2">{sorteo.reprogramacion?.nuevaFechaTexto}</dd>
              )}
            </div>
          </dl>
          <Link className="cl-btn cl-btn--secundario cl-btn--bloque" href={conEstado(`${base}/prueba`)}>
            <Icono nombre="verificado" />
            Ver la prueba de este intento
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      {encabezado}
      <div className="cw-s-una c2-secciones">
        <NumeroDestacado rotulo="Número ganador" numero={r.numero}>
          <span className="c2-meta">
            {fecha(r.numeroAleatorio.recibidoEn)} · {hora(r.numeroAleatorio.recibidoEn)} · número aleatorio
          </span>
        </NumeroDestacado>
        <div className="cl-pila" style={{ gap: 8 }}>
          <h2 className="cl-h3">
            {mios.length === 0
              ? `Ganó el boleto ${r.numero}`
              : gano
                ? `¡Tu boleto ${r.numero} ganó!`
                : mios.length > 1
                  ? `Tus boletos ${mios.join(', ')} no ganaron esta vez`
                  : `Tu boleto ${mios[0]} no ganó esta vez`}
          </h2>
          <p className="cl-cuerpo">{r.explicacion}</p>
        </div>
        <div className="cl-grupo-botones cl-grupo-botones--apilado">
          <Link className="cl-btn cl-btn--secundario cl-btn--bloque" href={conEstado(`${base}/prueba`)}>
            <Icono nombre="verificado" />
            Ver la prueba del sorteo
          </Link>
          <EnlaceDato url={t?.grabacion?.enlace} className="cl-btn cl-btn--secundario cl-btn--bloque" alEnsayo={alAviso}>
            <Icono nombre="reproducir" />
            Ver la grabación
          </EnlaceDato>
        </div>
        <section className="c2-seccion" aria-labelledby="resumen">
          <h2 className="cl-h3" id="resumen">
            Resumen
          </h2>
          <dl className="c2-datos">
            <div>
              <dt>Boletos vendidos</dt>
              <dd className="cl-dato">
                {miles(sorteo.listaSellada?.vendidos ?? sorteo.rifa.vendidos ?? 0)} de {miles(sorteo.rifa.cantidadBoletos)}
              </dd>
            </div>
            {corto && (
              <div>
                <dt>Número al azar</dt>
                <dd className="cl-dato">
                  {corto.inicio}
                  <b className="cw-s-b">{corto.ultimas}</b>
                </dd>
              </div>
            )}
            {r.numeroAleatorio.fuente.transaccion && (
              <div>
                <dt>Transacción</dt>
                <dd className="cl-dato" title={r.numeroAleatorio.fuente.transaccion}>
                  {huellaCorta(r.numeroAleatorio.fuente.transaccion)}
                </dd>
              </div>
            )}
            {t?.inicio && t.fin && (
              <div>
                <dt>Transmisión</dt>
                <dd>
                  En vivo de {hora(t.inicio)} a {hora(t.fin)}
                </dd>
              </div>
            )}
            <div>
              <dt>Entrega del premio</dt>
              <dd>{r.entregaPremio === 'entregado' ? 'Entregado' : 'Pendiente'}</dd>
            </div>
          </dl>
        </section>
        <p className="cl-pie cl-texto-2">{sorteo.notaVideo}</p>
      </div>
    </>
  );
}

/** TC4f · Rifa con lotería: el sorteo lo hace y lo transmite la lotería, no Clover. */
function ConLoteria({ sorteo, alAviso }: { sorteo: SorteoRifa; alAviso: (t: string) => void }) {
  const l = sorteo.conLoteria;
  if (!l) return null;
  return (
    <div className="cw-s-una c2-secciones">
      <div className="cw-s-rifa-fila">
        <span className="cl-icono-caja cl-icono-caja--tinta">
          <Icono nombre="sorteo" />
        </span>
        <div style={{ minWidth: 0 }}>
          <p className="cl-cuerpo-fuerte">{sorteo.rifa.nombre}</p>
          <p className="c2-meta">
            <b>{miles(sorteo.rifa.cantidadBoletos)}</b> boletos · <b>{fechaHora(sorteo.horaAutorizada)}</b>
          </p>
        </div>
      </div>
      <div className="cl-pila" style={{ gap: 8 }}>
        <h1 className="cl-h2">{l.titulo}</h1>
        <p className="cl-cuerpo">{l.explicacion}</p>
      </div>
      <div className="s-redes">
        <EnlaceDato url={l.enlaceResultados.url} className="s-red" alEnsayo={alAviso} siempre>
          <Icono nombre="enlace" />
          {l.enlaceResultados.texto}
        </EnlaceDato>
      </div>
      {l.numeroGanador && (
        <NumeroDestacado rotulo="Número ganador" numero={l.numeroGanador}>
          <span className="c2-meta">{nombreLoteria(l.loteria)}</span>
        </NumeroDestacado>
      )}
      <section className="c2-seccion" aria-labelledby="despues">
        <h2 className="cl-h3" id="despues">
          Después del sorteo verás
        </h2>
        <dl className="c2-datos">
          {l.despues.map((d) => (
            <div key={d.dato}>
              <dt>{d.dato}</dt>
              <dd>{d.valor}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
