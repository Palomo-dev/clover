'use client';

/**
 * C11 · Resultado del sorteo (`/boletos/[boleto]/resultado`). Variante A (ganaste) y B (no ganaste),
 * «Confirmando el resultado» mientras no hay dato, y la evidencia en un diálogo de 792.
 */
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ErrorDatos, fecha, fechaHora, hora, nombreLoteria, numeroGanador, type BoletoConRifa, type Reclamo, type ResultadoSorteo } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { Cargando, Esqueleto, Firma, Icono, Marco, Migas, Pagina } from '@/locales';
import { EnlaceSorteo } from '@/locales/sorteo/enlace';
import { ComoSeEligio, ErrorZona, EtiquetaBoleto, Modal, PremioMayorResaltado, useRequiereSesion } from '@/locales/f2';

interface Datos {
  actual: BoletoConRifa;
  mios: BoletoConRifa[];
  resultado: ResultadoSorteo | null;
  reclamo: Reclamo | null;
}

export default function PaginaResultado() {
  const conSesion = useRequiereSesion();
  const { boleto: id } = useParams<{ boleto: string }>();
  const consulta = useConsulta<Datos>(
    async (repo) => {
      const actual = await repo.boleto(id);
      const [todos, resultado] = await Promise.all([
        repo.boletos(),
        repo.resultado(actual.rifa.id).catch((e: unknown) => {
          if (e instanceof ErrorDatos && e.codigo === 'no_encontrado') return null;
          throw e;
        }),
      ]);
      const mios = todos.filter((b) => b.rifa.id === actual.rifa.id);
      const ganador = mios.find((m) => m.boleto.estado === 'ganador');
      const reclamo = ganador ? await repo.reclamo(ganador.boleto.id).catch(() => null) : null;
      return { actual, mios, resultado, reclamo };
    },
    [id, conSesion],
  );

  return (
    <Marco activa="boletos" celular={{ titulo: 'Resultado del sorteo', atras: `/boletos/${id}` }}>
      <Pagina className="cw-f2-pagina--migas cw-f2-c11">
        {consulta.estado === 'listo' ? (
          <Resultado datos={consulta.datos} />
        ) : (
          <>
            <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: 'Resultado del sorteo' }]} />
            {consulta.estado === 'error' ? (
              <div className="cw-f2-zona-error">
                <ErrorZona titulo="No pudimos cargar el resultado" texto="Revisa tu conexión e intenta de nuevo." alReintentar={consulta.recargar} />
              </div>
            ) : (
              <Cargando etiqueta="Cargando el resultado">
                <div className="cw-reticula" aria-hidden="true">
                  <div className="cw-c7 cl-pila cl-pila--5">
                    <Esqueleto ancho="100%" alto={74} />
                    <Esqueleto ancho={320} alto={43} />
                    <Esqueleto ancho="100%" alto={168} />
                    <Esqueleto ancho={333} alto={250} />
                  </div>
                  <div className="cw-f2-derecha">
                    <Esqueleto ancho="100%" alto={220} />
                  </div>
                </div>
              </Cargando>
            )}
          </>
        )}
      </Pagina>
    </Marco>
  );
}

function Resultado({ datos }: { datos: Datos }) {
  const { actual, mios, resultado, reclamo } = datos;
  const { rifa, rifador } = actual;
  const params = useSearchParams();
  const [evidencia, setEvidencia] = useState(params.get('dialogo') === 'evidencia');
  const [ahora] = useState(() => Date.now());

  const migas = (
    <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: rifa.nombre, href: `/boletos/${actual.boleto.id}` }, { texto: 'Resultado del sorteo' }]} />
  );

  if (!resultado) {
    // Antes de la hora del sorteo no hay nada que confirmar (con la API se llega aquí por la dirección directa).
    // Texto nuevo de la construcción, pendiente de comp/.
    const antesDelSorteo = Date.parse(rifa.fechaSorteo) > ahora;
    return (
      <>
        {migas}
        <div className="cw-reticula">
          <div className="cw-c7">
            <div className="cl-estado cw-f2-confirmando" role="status">
              <span className="cl-icono-caja cw-f2-caja-48">
                <Icono nombre="sorteo" tam={48} />
              </span>
              {antesDelSorteo ? (
                <>
                  <h1 className="cl-estado__titulo">El sorteo todavía no se juega</h1>
                  <p className="cl-estado__texto">
                    La {nombreLoteria(rifa.loteria)} juega el {fecha(rifa.fechaSorteo)} a las {hora(rifa.fechaSorteo)}. Cuando confirmemos el premio mayor en dos fuentes
                    oficiales, el resultado aparece aquí y te avisamos.
                  </p>
                </>
              ) : (
                <>
                  <h1 className="cl-estado__titulo">Estamos confirmando el resultado</h1>
                  <p className="cl-estado__texto">
                    La {nombreLoteria(rifa.loteria)} jugó su sorteo el {fecha(rifa.fechaSorteo)} a las {hora(rifa.fechaSorteo)}. Comparamos el premio mayor en dos fuentes
                    oficiales antes de publicarlo. Suele tardar menos de 1 hora y te avisamos apenas esté.
                  </p>
                </>
              )}
              <Link className="cl-btn cl-btn--texto" href="/boletos">
                Volver a mis boletos
              </Link>
            </div>
          </div>
        </div>
      </>
    );
  }

  const ganadorNum = numeroGanador(resultado.premioMayor, resultado.serie, rifa.reglaSorteo.cifrasQueCuentan, rifa.cifras);
  const ordenados = [...mios].sort((a, b) => Number(esGanador(b, ganadorNum)) - Number(esGanador(a, ganadorNum)));
  const ganadora = ordenados.find((m) => esGanador(m, ganadorNum));
  const gano = Boolean(ganadora);
  const varios = mios.length > 1;

  return (
    <>
      {migas}
      <div className="cw-reticula">
        <div className="cw-c7">
          <div className="cw-f2-rifa-fila">
            <div className="cl-foto" aria-hidden="true">
              <Icono nombre="premio" tam={20} />
            </div>
            <div>
              <p className="cl-cuerpo-fuerte">{rifa.nombre}</p>
              <p className="cw-f2-ayuda">{rifador.nombre}</p>
            </div>
            <EtiquetaBoleto estado={gano ? 'ganador' : 'no_ganador'} />
          </div>

          <section aria-live="polite" aria-label="Resultado">
            <div className="cw-f2-revelado" style={{ marginTop: 32 }}>
              {gano && <Firma simbolo className="cw-f2-giro" />}
              <div>
                {gano ? (
                  <h1 className="cl-h1">{varios ? `Ganaste con el ${ganadorNum}` : 'Ganaste'}</h1>
                ) : (
                  <h1 className="cl-h2">Esta vez no ganaste</h1>
                )}
                <p className="cl-cuerpo" style={{ marginTop: 8 }}>
                  {gano ? (
                    <>
                      Tu boleto <span className="cl-mono">{ganadorNum}</span> coincide con el número ganador.
                    </>
                  ) : varios ? (
                    `Ninguno de tus ${mios.length} boletos coincide.`
                  ) : (
                    <>
                      El número ganador es el <span className="cl-mono">{ganadorNum}</span>. Tu boleto{' '}
                      <span className="cl-mono">{actual.boleto.numero}</span> no coincide.
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="cw-f2-numero-ganador" style={{ marginTop: 24 }}>
              <p className="cl-rotulo">Número ganador</p>
              <p className="cl-display">{ganadorNum}</p>
              <PremioMayorResaltado resultado={resultado} rifa={rifa} gano={gano} />
            </div>
          </section>

          <EnlaceSorteo rifaId={rifa.id} className="cw-s-enlaces--c11" />
          <section className="cw-f2-seccion" aria-label="Cómo se eligió">
            <h2 className="cl-h3">Cómo se eligió</h2>
            <ComoSeEligio resultado={resultado} rifa={rifa} />
          </section>

          <div className="cw-f2-hasta-1279" style={{ marginTop: 48 }}>
            <TusNumeros ordenados={ordenados} ganadorNum={ganadorNum} gano={gano} reclamo={reclamo} rifaRifador={rifador.nombre} alEvidencia={() => setEvidencia(true)} />
          </div>

          <section className="cw-f2-seccion" aria-label="Resultado oficial">
            <h2 className="cl-h3">Resultado oficial</h2>
            <div className="cw-f2-evidencia">
              <figure>
                <button className="cl-foto cw-f2-foto-boton" type="button" aria-label="Abrir la evidencia" onClick={() => setEvidencia(true)}>
                  <Icono nombre="sorteo" tam={48} />
                </button>
                <figcaption>
                  Publicación oficial de la {nombreLoteria(resultado.loteria)} · Sorteo del <span className="cl-mono">{fecha(resultado.fechaSorteo)}</span>
                </figcaption>
              </figure>
              <div className="cl-pila cl-pila--5">
                <dl className="cl-datos cl-datos--una">
                  <div>
                    <dt>Sorteo jugado</dt>
                    <dd className="cl-dato">{fechaHora(resultado.fechaSorteo)}</dd>
                  </div>
                  <div>
                    <dt>Lotería</dt>
                    <dd>{nombreLoteria(resultado.loteria)}</dd>
                  </div>
                  <div>
                    <dt>Premio mayor</dt>
                    <dd className="cl-dato">
                      {resultado.premioMayor}
                      {resultado.serie ? ` · Serie ${resultado.serie}` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt>Confirmado por Clover</dt>
                    <dd>
                      <span className="cl-mono" style={{ fontSize: 14 }}>
                        {fechaHora(resultado.confirmadoEn)}
                      </span>
                      , en dos fuentes oficiales
                    </dd>
                  </div>
                </dl>
                {gano && (
                  <div>
                    <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setEvidencia(true)}>
                      Ver la evidencia
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>

        <aside className="cw-f2-derecha cw-fija cw-f2-solo-1280" aria-label="Tus números">
          <TusNumeros ordenados={ordenados} ganadorNum={ganadorNum} gano={gano} reclamo={reclamo} rifaRifador={rifador.nombre} alEvidencia={() => setEvidencia(true)} />
        </aside>
      </div>

      <Modal abierto={evidencia} alCerrar={() => setEvidencia(false)} idTitulo="titulo-evidencia" className="cw-dialogo--ancho cw-f2-evidencia-dialogo">
        <div className="cw-dialogo__cabeza">
          <h2 className="cl-h2" id="titulo-evidencia">
            Evidencia del resultado
          </h2>
          <button type="button" className="cl-btn-icono" aria-label="Cerrar" onClick={() => setEvidencia(false)}>
            <Icono nombre="cerrar" />
          </button>
        </div>
        <VisorComprobante texto={`Publicación oficial de la ${nombreLoteria(resultado.loteria)} · Sorteo del ${fecha(resultado.fechaSorteo)}`} />
        <dl className="cl-datos cl-datos--una">
          {resultado.fuentes.map((f) => (
            <div key={f.rotulo}>
              <dt>{f.rotulo}</dt>
              <dd>{f.valor}</dd>
            </div>
          ))}
        </dl>
        <div className="cl-grupo-botones">
          {resultado.acta && (
            <a className="cl-btn cl-btn--secundario" href={resultado.acta} target="_blank" rel="noopener noreferrer">
              Ver el acta del sorteo (PDF)
            </a>
          )}
          <a className="cl-btn cl-btn--texto" href="#sitio-loteria" target="_blank" rel="noopener noreferrer">
            Abrir el sitio de la lotería
            <Icono nombre="enlace" tam={20} />
          </a>
        </div>
      </Modal>
    </>
  );
}

/**
 * Ganador (norma, A-10): el estado G de la fuente si viene; si no, el número que coincide con el resultado.
 * Los demás quedan «No ganador»: es el resultado del boleto (su número fue V, Vendido).
 */
function esGanador(m: BoletoConRifa, ganadorNum: string): boolean {
  return m.boleto.estadoColjuegos === 'G' || m.boleto.numero === ganadorNum;
}

function TusNumeros({
  ordenados,
  ganadorNum,
  gano,
  reclamo,
  rifaRifador,
  alEvidencia,
}: {
  ordenados: BoletoConRifa[];
  ganadorNum: string;
  gano: boolean;
  reclamo: Reclamo | null;
  rifaRifador: string;
  alEvidencia: () => void;
}) {
  const ganadora = ordenados.find((m) => esGanador(m, ganadorNum));
  return (
    <div className="cw-f2-tarjeta">
      <h2 className="cl-h3">Tus números en esta rifa</h2>
      {ordenados.map((m) => (
        <div className="cw-f2-fila" key={m.boleto.id}>
          <span className="cl-numero is-mio cw-f2-celda">
            <Icono nombre="check" tam={16} />
            {m.boleto.numero}
          </span>
          <EtiquetaBoleto estado={esGanador(m, ganadorNum) ? 'ganador' : 'no_ganador'} />
        </div>
      ))}
      {gano && ganadora ? (
        <>
          <Link className="cl-btn cl-btn--bloque" href={`/boletos/${ganadora.boleto.id}/premio`}>
            Reclamar mi premio
          </Link>
          {reclamo && (
            <p className="cw-f2-ayuda">
              Tienes hasta el <span className="cl-mono">{fecha(reclamo.plazo)}</span> para empezar. Reclamar no tiene costo.
            </p>
          )}
        </>
      ) : (
        <>
          <p className="cl-cuerpo">
            Gracias por participar. {rifaRifador} coordina la entrega con la persona ganadora; cuando la registre, la verás en tu boleto.
          </p>
          <button className="cl-btn cl-btn--bloque" type="button" onClick={alEvidencia}>
            Ver la evidencia
          </button>
          <Link className="cl-btn cl-btn--texto cw-f2-texto-izq" href="/boletos">
            Volver a mis boletos
          </Link>
        </>
      )}
    </div>
  );
}

/** Visor de comprobante (comp/FALTAN): la publicación oficial con zoom. Marcador de imagen. */
function VisorComprobante({ texto }: { texto: string }) {
  const [zoom, setZoom] = useState(1);
  return (
    <figure className="cw-f2-visor-comprobante">
      <div className="cw-f2-visor-comprobante__marco">
        <div className="cl-foto" style={{ transform: `scale(${zoom})` }} role="img" aria-label={texto}>
          <Icono nombre="sorteo" tam={48} />
        </div>
      </div>
      <figcaption className="cw-f2-fila" style={{ justifyContent: 'space-between' }}>
        <span className="cw-f2-ayuda">{texto}</span>
        <span className="cw-f2-fila" style={{ gap: 4 }}>
          <button type="button" className="cl-btn-icono" aria-label="Alejar" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} disabled={zoom <= 1}>
            <Icono nombre="menos" />
          </button>
          <button type="button" className="cl-btn-icono" aria-label="Acercar" onClick={() => setZoom((z) => Math.min(3, z + 0.5))} disabled={zoom >= 3}>
            <Icono nombre="mas" />
          </button>
        </span>
      </figcaption>
    </figure>
  );
}
