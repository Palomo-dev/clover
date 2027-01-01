'use client';

/** «Tus regalos» (tableros Regalos, RegalosVacio, RegalosCargando y RegalosError). */
import Link from 'next/link';
import { agruparRegalos, etapaRegalo, fecha, type EtapaRegalo, type Regalo } from '@clover/datos-compradores';
import { Etiqueta, Icono } from '@clover/ui-web';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useSesion } from '@/datos/proveedor';
import { TituloGrande, useCelular } from '../f2/celular';
import { Avisos } from '../f3/comunes';
import { useRequiereSesion } from '../f2/piezas';
import { InvitaCelular, useInvitar } from '../f2/sin-sesion';
import { Cargando, Encabezado, Esqueleto, EsqueletoLista, EstadoCentrado } from '../kit';
import { MarcoAjustes } from './marco-ajustes';
import { CentradoCelular, EsperandoCelular, NoCargoCelular, PantallaRegalo, RegalosCelular } from './regalo-celular';
import { FilaRegalo, Lista, enFrase, nombreCorto, pegarPesos, rutaRegalo, tituloMio } from './regalo-piezas';

/** Qué se le pide o se le cuenta en el bloque de arriba. */
export function llamado(r: Regalo, etapa: EtapaRegalo): { etiqueta: string; titulo: string; accion: string } {
  const que = enFrase(r.mio?.que ?? r.que);
  switch (etapa) {
    case 'llego':
      return { etiqueta: 'Falta que confirmes', titulo: `¿Ya te llegó tu ${que}?`, accion: 'Responder' };
    case 'falta':
      return { etiqueta: 'Último aviso', titulo: `Deja tus datos antes del ${fecha(r.mio?.datosHasta ?? r.eligeEn)}`, accion: 'Dejar mis datos' };
    case 'ganaste':
      return { etiqueta: 'Te salió un regalo', titulo: tituloMio(r.mio?.que ?? r.que), accion: 'Dejar mis datos' };
    case 'tarde':
      return { etiqueta: 'Atrasado', titulo: `Tu ${que} se pasó del plazo`, accion: 'Ver qué pasa' };
    case 'revision':
      return { etiqueta: 'En revisión', titulo: `Estamos pendientes de tu ${que}`, accion: 'Ver cómo va' };
    case 'persona':
      return { etiqueta: 'Con Clover', titulo: `Revisamos tu ${que}`, accion: 'Ver cómo va' };
    default:
      return { etiqueta: 'En camino', titulo: `Tu ${que} va en camino`, accion: 'Ver cómo va' };
  }
}

/** La etiqueta de los que ya pasaron. */
const FIN: Partial<Record<EtapaRegalo, string>> = { recibido: 'Recibido', no_saliste: 'No saliste', vencio: 'Se venció', cancelado: 'Cancelado' };

function Vista({ lista }: { lista: Regalo[] }) {
  const ahora = new Date();
  const { pendientes, pronto, anteriores } = agruparRegalos(lista, ahora);
  const [primero, ...otros] = pendientes;
  const bloque = primero && llamado(primero, etapaRegalo(primero, ahora));
  return (
    <>
      <Encabezado titulo="Tus regalos" apoyo="Los que te salieron y los que vienen." soloEscritorio />
      {primero && bloque && (
        <Link className="cw-regalos__pide cl-bloque cl-bloque--trebol" href={rutaRegalo(primero.id)}>
          <span>
            <span className="cw-rgl__etiqueta">
              <Icono nombre="notificaciones" tamano={16} />
              {bloque.etiqueta}
            </span>
            <h2>{pegarPesos(bloque.titulo)}</h2>
            <small>{primero.rifador}</small>
          </span>
          <span className="cl-btn cw-solo-escritorio">
            {bloque.accion}
            <Icono nombre="adelante" tamano={20} />
          </span>
          <Icono nombre="adelante" className="cw-solo-celular" />
        </Link>
      )}
      {otros.length > 0 && (
        <section className="cw-regalos__grupo" aria-labelledby="regalos-otros">
          <h2 id="regalos-otros">También están pendientes</h2>
          <Lista>
            {otros.map((r) => (
              <FilaRegalo key={r.id} icono="regalo" titulo={tituloMio(r.mio?.que ?? r.que)} apoyo={nombreCorto(r.rifador)} href={rutaRegalo(r.id)} derecha={<Etiqueta tono="activa">{llamado(r, etapaRegalo(r, ahora)).etiqueta}</Etiqueta>} />
            ))}
          </Lista>
        </section>
      )}
      <div className="cw-regalos__dos">
        {pronto.length > 0 && (
          <section className="cw-regalos__grupo" aria-labelledby="regalos-pronto">
            <h2 id="regalos-pronto">Vienen pronto</h2>
            <Lista>
              {pronto.map((r) => (
                <FilaRegalo
                  key={r.id}
                  icono="regalo"
                  titulo={r.que}
                  apoyo={`${fecha(r.eligeEn)} · ${r.rifa.nombre}`}
                  href={rutaRegalo(r.id)}
                  derecha={<Etiqueta tono="exito">{etapaRegalo(r, ahora) === 'eligiendo' ? 'Eligiendo' : 'Participas'}</Etiqueta>}
                />
              ))}
            </Lista>
          </section>
        )}
        {anteriores.length > 0 && (
          <section className="cw-regalos__grupo" aria-labelledby="regalos-antes">
            <h2 id="regalos-antes">Anteriores</h2>
            <Lista>
              {anteriores.map((r) => (
                <FilaRegalo
                  key={r.id}
                  icono="regalo"
                  titulo={r.mio ? tituloMio(r.mio.que) : r.que}
                  apoyo={`${nombreCorto(r.rifador)} · ${fecha(r.eligeEn)}`}
                  href={rutaRegalo(r.id)}
                  derecha={<Etiqueta tono="pendiente">{FIN[etapaRegalo(r, ahora)] ?? 'Terminó'}</Etiqueta>}
                />
              ))}
            </Lista>
          </section>
        )}
      </div>
      <p className="cw-regalos__nota">Solo tú ves esta lista.</p>
    </>
  );
}

export function TusRegalos() {
  const celular = useCelular();
  useRequiereSesion(celular);
  const { comprador } = useSesion();
  const invitar = useInvitar();
  const demo = useDemo();
  const c = useConsulta((r) => r.regalos(), [comprador?.id], { activa: Boolean(comprador) });
  const lista = c.estado === 'listo' && demo !== 'vacio' ? c.datos : [];
  const { pendientes, pronto, anteriores } = agruparRegalos(lista, new Date());
  const vacio = pendientes.length + pronto.length + anteriores.length === 0;
  if (invitar) return <InvitaCelular texto="Tus regalos están en tu cuenta. Con tu celular basta." />;
  if (celular)
    return (
      <PantallaRegalo atras="/perfil" centrada={c.estado === 'error' || (c.estado === 'listo' && vacio)} fuera={<Avisos />}>
        {c.estado === 'error' ? (
          <NoCargoCelular titulo="No pudimos cargar tus regalos" texto="Lo que te salió sigue siendo tuyo. Revisa tu conexión e intenta otra vez." alReintentar={c.recargar} />
        ) : c.estado !== 'listo' ? (
          <>
            <TituloGrande detalle="Los que te salieron y los que vienen.">Tus regalos</TituloGrande>
            <EsperandoCelular etiqueta="Cargando tus regalos" altos={[180, 76, 76, 76]} />
          </>
        ) : vacio ? (
          <CentradoCelular icono="regalo" titulo="Aquí van tus regalos" texto="Algunos rifadores regalan bonos o productos entre quienes ya les compraron. Si te sale uno, te avisamos.">
            <Link className="cl-btn" href="/perfil">
              Volver a mi perfil
            </Link>
          </CentradoCelular>
        ) : (
          <RegalosCelular lista={lista} llamado={llamado} />
        )}
      </PantallaRegalo>
    );
  return (
    <MarcoAjustes activa="regalos" titulo="Tus regalos" className="cw-regalos">
      {c.estado === 'error' ? (
        <EstadoCentrado
          tono="aviso"
          icono="alerta"
          titulo="No pudimos cargar tus regalos"
          texto="Lo que te salió sigue siendo tuyo. Revisa tu conexión e intenta otra vez."
          acciones={
            <button type="button" className="cl-btn" onClick={c.recargar}>
              Intentar de nuevo
            </button>
          }
        />
      ) : c.estado !== 'listo' ? (
        <>
          <Encabezado titulo="Tus regalos" soloEscritorio />
          <Cargando etiqueta="Cargando tus regalos">
            <Esqueleto alto={170} className="cw-esq-bloque" />
            <div className="cw-regalos__esq">
              <EsqueletoLista filas={3} />
            </div>
          </Cargando>
        </>
      ) : vacio ? (
        <EstadoCentrado
          icono="regalo"
          titulo="Aquí van tus regalos"
          texto="Algunos rifadores regalan bonos o productos entre quienes ya les compraron. Si te sale uno, te avisamos."
          acciones={
            <Link className="cl-btn" href="/perfil">
              Volver a mi perfil
            </Link>
          }
        />
      ) : (
        <Vista lista={lista} />
      )}
    </MarcoAjustes>
  );
}
