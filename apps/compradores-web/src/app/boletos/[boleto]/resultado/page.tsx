'use client';

/**
 * C11 · Resultado del sorteo (tableros Ganador, NoGano, ResultadoEvidencia, ResultadoPendiente y los de tableta).
 * Mientras no hay resultado publicado, dice en qué va.
 */
import { EnlaceDocumento } from '@/datos/documentos';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { avancePremio, ErrorDatos, fecha, fechaHora, hora, nombreLoteria, numeroGanador, type BoletoConRifa, type Reclamo, type ResultadoSorteo } from '@clover/datos-compradores';
import { BotonIcono, Etiqueta, Logo } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { Icono, Marco, Migas, Pagina } from '@/locales';
import { Cargando, Dialogo, Esqueleto, EstadoCentrado, EstadoErrorCarga, EstadoSinConexion, FotoRifa, Tarjeta } from '@/locales/kit';
import { useSinRed } from '@/locales/f1/comun';
import { esCombo } from '@/locales/compra2026/combo';
import { GanasteElCombo } from '@/locales/compra2026/resultado-combo';
import { EnlaceDato } from '@/locales/sorteo/comun';
import { EnlaceSorteo } from '@/locales/sorteo/enlace';
import { CasillasResultado, ComoSeEligio, Datos as DatosColumna, Ficha, Filas, LineaResultado, useAviso, useRecordar, useRequiereSesion } from '@/locales/f2';
import { useCelular } from '@/locales/f2/celular';
import { InvitaCelular, useInvitar } from '@/locales/f2/sin-sesion';
import { ResultadoCelular, ResultadoCelularCargando } from '@/locales/f2/resultado-celular';

interface Datos {
  actual: BoletoConRifa;
  mios: BoletoConRifa[];
  resultado: ResultadoSorteo | null;
  reclamo: Reclamo | null;
  /** Si ya pidió el aviso de la nueva fecha (solo con un número sin vender). */
  avisar: boolean;
}

export default function PaginaResultado() {
  const celular = useCelular();
  const conSesion = useRequiereSesion(celular);
  const invitar = useInvitar();
  const sinRed = useSinRed();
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
      const suyos = todos.filter((b) => b.rifa.id === actual.rifa.id);
      const mios = suyos.some((b) => b.boleto.id === actual.boleto.id) ? suyos : [actual, ...suyos];
      const ganador = mios.find((m) => m.boleto.estado === 'ganador');
      const reclamo = ganador ? await repo.reclamo(ganador.boleto.id).catch(() => null) : null;
      const avisar = resultado?.sinVender ? ((await repo.sorteo(actual.rifa.id).catch(() => null))?.recordatorio?.activo ?? false) : false;
      return { actual, mios, resultado, reclamo, avisar };
    },
    [id, conSesion],
  );

  if (invitar) return <InvitaCelular texto="Ingresa para ver tu boleto." />;
  if (celular)
    return consulta.estado === 'listo' ? (
      <ResultadoCelular key={id} datos={consulta.datos} />
    ) : (
      <ResultadoCelularCargando boletoId={id} {...(consulta.estado === 'error' ? { alReintentar: consulta.recargar } : {})} />
    );

  return (
    <Marco activa="boletos" pie celular={{ titulo: 'Resultado', atras: `/boletos/${id}` }}>
      {consulta.estado === 'error' ? (
        <Pagina className="cw-llena">
          {sinRed ? <EstadoSinConexion alReintentar={consulta.recargar} /> : <EstadoErrorCarga titulo="No pudimos cargar el resultado" alReintentar={consulta.recargar} />}
        </Pagina>
      ) : consulta.estado === 'cargando' ? (
        <Pagina className="cw-resultado">
          <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: 'Resultado' }]} />
          <Cargando etiqueta="Cargando el resultado">
            <div className="cw-resultado__esqueleto">
              <Esqueleto alto={470} />
              <Esqueleto alto={250} />
              <Esqueleto alto={250} />
            </div>
          </Cargando>
        </Pagina>
      ) : consulta.datos.resultado ? (
        <Resultado datos={consulta.datos} resultado={consulta.datos.resultado} />
      ) : (
        <SinResultado rifa={consulta.datos.actual.rifa} />
      )}
    </Marco>
  );
}

function SinResultado({ rifa }: { rifa: BoletoConRifa['rifa'] }) {
  const [ahora] = useState(() => Date.now());
  // Antes de la hora del sorteo no hay nada que confirmar (se llega aquí por la dirección directa).
  const antes = Date.parse(rifa.fechaSorteo) > ahora;
  const cuando = `el ${fecha(rifa.fechaSorteo)} a las ${hora(rifa.fechaSorteo)}`;
  return (
    <Pagina className="cw-llena">
      <EstadoCentrado
        tono="aviso"
        icono="reloj"
        nivel={1}
        titulo={antes ? 'El sorteo todavía no se juega' : 'Ya jugó. Estamos confirmando'}
        texto={
          !rifa.loteria
            ? antes
              ? `El número al azar se pide en vivo ${cuando}. El resultado aparece aquí y te avisamos.`
              : `El número al azar se pidió ${cuando}. Suele tardar menos de 1 hora y te avisamos.`
            : antes
            ? `La ${nombreLoteria(rifa.loteria)} juega ${cuando}. Cuando dos fuentes coincidan, el resultado aparece aquí y te avisamos.`
            : `La ${nombreLoteria(rifa.loteria)} jugó ${cuando}. Comparamos el premio mayor en dos fuentes. Suele tardar menos de 1 hora y te avisamos.`
        }
        acciones={
          <Link className="cl-btn" href="/boletos">
            Volver a mis boletos
          </Link>
        }
      />
    </Pagina>
  );
}

function Resultado({ datos, resultado }: { datos: Datos; resultado: ResultadoSorteo }) {
  const { actual, mios, reclamo, avisar } = datos;
  const { rifa, rifador } = actual;
  const params = useSearchParams();
  const [evidencia, setEvidencia] = useState(params.get('dialogo') === 'evidencia');
  const { mostrar, aviso } = useAviso();

  const ganadorNum = numeroGanador(resultado.premioMayor, resultado.serie, rifa.reglaSorteo.cifrasQueCuentan, rifa.cifras);
  const ordenados = [...mios].sort((a, b) => Number(esGanador(b, ganadorNum)) - Number(esGanador(a, ganadorNum)));
  const ganadora = ordenados.find((m) => esGanador(m, ganadorNum));
  const otros = ordenados.filter((m) => m !== ganadora);
  // Nadie compró el número que salió: nadie ganó y los boletos siguen en juego.
  const sinVender = ganadora ? undefined : resultado.sinVender;
  const varios = mios.length > 1;
  const avance = avancePremio(reclamo);
  const fichas = varios && (
    <div className="cw-resultado__tuyos">
      <span>{ganadora ? 'Tus otros boletos' : 'Tus boletos'}</span>
      <div className="cw-boletos__fichas">
        {otros.map((m) => (
          <Ficha key={m.boleto.id} numero={m.boleto.numero} tono={sinVender ? 'tuyo' : 'no'} href={`/boletos/${m.boleto.id}`} />
        ))}
      </div>
    </div>
  );

  return (
    <Pagina className="cw-resultado">
      <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: ganadora && esCombo(rifa) ? ganadora.boleto.numero : rifa.nombre, href: `/boletos/${actual.boleto.id}` }, { texto: 'Resultado' }]} />

      {ganadora && esCombo(rifa) ? (
        <GanasteElCombo rifa={rifa} boletoId={ganadora.boleto.id} numero={ganadorNum} reclamo={reclamo} resultado={resultado} />
      ) : ganadora ? (
        <section className="cw-gano cl-bloque--trebol" aria-live="polite" aria-label="Resultado">
          <div className="cw-gano__texto">
            <div className="cw-gano__titulo">
              <span className="cw-gano__simbolo" aria-hidden="true">
                <Logo variante="simbolo_negativo_sinfondo" alto={44} alt="" />
              </span>
              <h1>¡Ganaste!</h1>
            </div>
            <p className="cw-gano__numero">{ganadorNum}</p>
            <p className="cw-gano__coincide">{varios ? `Tu boleto ${ganadorNum} coincide con el número ganador` : 'Tu boleto coincide con el número ganador'}</p>
            {fichas}
          </div>
          <div className="cw-gano__premio">
            <div className="cw-foto">
              <FotoRifa rifa={rifa} />
            </div>
            <h2>{rifa.nombre}</h2>
            <p>{rifador.nombre}</p>
            <Link className="cl-btn" href={`/boletos/${ganadora.boleto.id}/premio`}>
              {avance === 'por_reclamar' ? 'Reclamar mi premio' : 'Ver tu premio'}
              <Icono nombre="adelante" />
            </Link>
            <small>{avance === 'entregado' ? 'Ya te lo entregaron. Guardamos el acta de la entrega' : reclamo ? `Tienes hasta el ${fecha(reclamo.plazo)} para empezar. Reclamar no tiene costo` : 'Reclamar no tiene costo'}</small>
          </div>
        </section>
      ) : sinVender ? (
        <SinVender rifa={rifa} numero={ganadorNum} nuevaFecha={sinVender.nuevaFecha} varios={varios} avisar={avisar} boletoId={actual.boleto.id}>
          {fichas}
        </SinVender>
      ) : (
        <section className="cw-no-gano" aria-live="polite" aria-label="Resultado">
          <div className="cw-foto">
            <FotoRifa rifa={rifa} />
          </div>
          <div>
            <h1>Esta vez no ganaste</h1>
            <p>
              {varios ? `Ninguno de tus ${mios.length} boletos coincide.` : `Tu boleto fue el ${actual.boleto.numero}.`} Ganó el {ganadorNum}.
            </p>
            {fichas}
            <div className="cw-no-gano__acciones">
              <Link className="cl-btn" href="/rifas">
                Ver más rifas
              </Link>
              <Link className="cl-btn cl-btn--secundario" href={varios ? '/boletos' : `/boletos/${actual.boleto.id}`}>
                {varios ? 'Volver a mis boletos' : 'Ver mi boleto'}
              </Link>
            </div>
          </div>
        </section>
      )}

      <div className="cw-resultado__pareja">
        <Tarjeta>
          <div className="cw-resultado__cabeza">
            <h2>{sinVender ? 'Número sorteado' : 'Número ganador'}</h2>
            <Etiqueta tono="exito">{nombreLoteria(resultado.loteria)}</Etiqueta>
          </div>
          <div className="cw-resultado__numero">
            <b>{ganadorNum}</b>
            <CasillasResultado resultado={resultado} rifa={rifa} />
          </div>
          <p className="cw-apoyo">
            <LineaResultado resultado={resultado} rifa={rifa} />
          </p>
          <button className="cl-btn cl-btn--secundario cl-btn--bloque" type="button" onClick={() => setEvidencia(true)}>
            <Icono nombre="verificado" />
            Ver la evidencia
          </button>
        </Tarjeta>
        <Tarjeta>
          <h2>Cómo se eligió</h2>
          <p className="cw-resultado__como">
            <ComoSeEligio resultado={resultado} rifa={rifa} />
          </p>
          <DatosColumna
            columnas={2}
            datos={[
              ['Se jugó el', fecha(resultado.fechaSorteo)],
              ['Confirmado', fechaHora(resultado.confirmadoEn)],
            ]}
          />
          {!ganadora && !sinVender && <p className="cw-apoyo">{rifador.nombre} coordina la entrega con la persona ganadora. Cuando la registre, la verás en tu boleto.</p>}
          <EnlaceSorteo rifaId={rifa.id} />
        </Tarjeta>
      </div>

      <Dialogo
        abierto={evidencia}
        alCerrar={() => setEvidencia(false)}
        titulo={resultado.loteria ? `Resultado de la ${nombreLoteria(resultado.loteria)}` : 'Resultado del sorteo'}
        className="cw-dialogo--600"
        pie={
          <>
            {resultado.acta && (
              <EnlaceDocumento className="cl-btn cl-btn--secundario" ejemplo={resultado.acta} api={`/rifas/${rifa.id}/acta-resultado.pdf`}>
                <Icono nombre="descargar" />
                Descargar el acta
              </EnlaceDocumento>
            )}
            {resultado.loteria && <EnlaceDato className="cl-btn" {...(resultado.resultadosUrl ? { url: resultado.resultadosUrl } : {})} siempre alNoDisponible={(t) => mostrar(t, 'info')}>
              Ver en la lotería
            </EnlaceDato>}
          </>
        }
      >
        <Publicacion resultado={resultado} />
        <Filas datos={resultado.fuentes.map((f) => [f.rotulo, f.valor] as const)} />
      </Dialogo>
      {aviso}
    </Pagina>
  );
}

/** Salió un número que nadie compró: se sortea de nuevo con los mismos boletos. */
function SinVender({ rifa, numero, nuevaFecha, varios, avisar, boletoId, children }: { rifa: BoletoConRifa['rifa']; numero: string; nuevaFecha: string | undefined; varios: boolean; avisar: boolean; boletoId: string; children: ReactNode }) {
  const { encendido, ocupado, alternar, avisaEn } = useRecordar(rifa.id, avisar);
  const [error, setError] = useState<string | null>(null);
  const [ahora] = useState(() => Date.now());
  const proxima = nuevaFecha && Date.parse(nuevaFecha) > ahora ? nuevaFecha : undefined;
  return (
    <section className="cw-no-gano" aria-live="polite" aria-label="Resultado">
      <div className="cw-foto">
        <FotoRifa rifa={rifa} />
      </div>
      <div>
        <h1>No hubo ganador en este intento</h1>
        <p>
          El {numero} no se vendió. {varios ? 'Tus boletos siguen participando.' : 'Tu boleto sigue participando.'} {proxima ? `Se sortea de nuevo el ${fecha(proxima)}.` : nuevaFecha ? 'Ya se sorteó de nuevo. Estamos confirmando el resultado.' : 'Se fija una nueva fecha y te avisamos.'}
        </p>
        {children}
        <div className="cw-no-gano__acciones">
          {(proxima || !nuevaFecha) && (
            <button
              type="button"
              className="cl-btn"
              aria-pressed={encendido}
              disabled={ocupado}
              onClick={() => {
                setError(null);
                void alternar().then((r) => setError(typeof r === 'string' ? r : null));
              }}
            >
              <Icono nombre={encendido ? 'check' : 'notificaciones'} />
              {encendido ? (avisaEn ? `Te avisamos el ${fecha(avisaEn)}` : 'Te avisamos') : proxima ? 'Recordarme el sorteo' : 'Avisarme la nueva fecha'}
            </button>
          )}
          <Link className="cl-btn cl-btn--secundario" href={varios ? '/boletos' : `/boletos/${boletoId}`}>
            {varios ? 'Volver a mis boletos' : 'Ver mi boleto'}
          </Link>
        </div>
        <p className="cw-apoyo" role="status">
          {error ?? (encendido ? 'Toca de nuevo para quitar el aviso.' : '')}
        </p>
      </div>
    </section>
  );
}

/** La publicación de la lotería, con zoom. Mientras el servidor no mande la imagen, muestra el dato publicado. */
function Publicacion({ resultado }: { resultado: ResultadoSorteo }) {
  const [zoom, setZoom] = useState(1);
  return (
    <figure className="cw-publicacion">
      <div className="cw-publicacion__marco" tabIndex={zoom > 1 ? 0 : -1} role="group" aria-label={resultado.loteria ? 'Publicación de la lotería' : 'Número al azar del sorteo'}>
        {/* El zoom es una medida calculada. */}
        <div style={{ zoom }}>
          <p>Sorteo del {fecha(resultado.fechaSorteo)}</p>
          <b>{resultado.loteria ? resultado.premioMayor : `…${resultado.premioMayor}`}</b>
          {resultado.serie && <p>Serie {resultado.serie}</p>}
        </div>
      </div>
      <figcaption>
        <span>{resultado.loteria ? `Publicación de la ${nombreLoteria(resultado.loteria)}` : 'Número al azar del sorteo'}</span>
        <BotonIcono icono="menos" etiqueta="Alejar" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} deshabilitado={zoom <= 1} />
        <BotonIcono icono="mas" etiqueta="Acercar" onClick={() => setZoom((z) => Math.min(3, z + 0.5))} deshabilitado={zoom >= 3} />
      </figcaption>
    </figure>
  );
}

/**
 * Ganador (norma, A-10): el estado G de la fuente si viene; si no, el número que coincide con el resultado.
 * Los demás quedan «No ganador»: es el resultado del boleto (su número fue V, Vendido).
 */
function esGanador(m: BoletoConRifa, ganadorNum: string): boolean {
  return m.boleto.estadoColjuegos === 'G' || m.boleto.numero === ganadorNum;
}
