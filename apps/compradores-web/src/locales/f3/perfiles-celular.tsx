'use client';

/** Perfil de otro comprador y del rifador en celular, igual que la app. La página trae los datos y guarda los cambios. */
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { fecha, miles, type EntregaRifador, type PerfilComprador, type Rifa, type RifaPasada, type Rifador, type Video } from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Aviso, EstadoError, EstadoVacio, Pestanas, useIdioma } from '@clover/ui-web';
import { EnlaceDocumento } from '@/datos/documentos';
import { Icono, Marco, Pagina, type Pestana } from '@/locales';
import { FotoRifa, TarjetaDeRifa } from '@/locales/kit';
import { Avatar, CabezaPerfil, Cifras, Circulo, Esperando, Fila, Grupo, HojaOpciones, Nota, NotaIcono, Seccion, Vacio, useVolver } from './celular';
import { Avisos, conPunto, type OpcionMenu } from './comunes';
import { cifrasDePerfil, ContenidoPublico } from './perfil-celular';

/** Cabecera con atrás y, si hay perfil, sus círculos. */
export function MarcoPerfil({ activa, respaldo, acciones, sinPestanas, children }: { activa: Pestana; respaldo: string; acciones?: ReactNode; sinPestanas?: boolean; children: ReactNode }) {
  const volver = useVolver(respaldo);
  return (
    <Marco activa={activa} pie celular={{ atras: volver, ...(acciones ? { acciones } : {}) }} {...(sinPestanas ? { sinPestanas } : {})}>
      <Pagina className="cs-area">{children}</Pagina>
      <Avisos />
    </Marco>
  );
}

export const PerfilCargando = () => <Esperando etiqueta="Cargando perfil" altos={[88, 48, 56, 180]} />;

export const PerfilNoEsta = ({ texto }: { texto: string }) => (
  <>
    <h1 className="cs-lector">Perfil</h1>
    <EstadoVacio nivelTitulo={2} icono="perfil" titulo="Este perfil ya no está" detalle={texto} />
  </>
);

export function PerfilNoCargo({ alReintentar }: { alReintentar: () => void }) {
  const { t } = useIdioma();
  return (
    <>
      <h1 className="cs-lector">Perfil</h1>
      <EstadoError
        nivelTitulo={2}
        titulo={t('No pudimos cargar esto')}
        detalle={t('Revisa tu conexión e inténtalo de nuevo.')}
        accion={
          <button type="button" className="cl-btn" onClick={alReintentar}>
            {t('Reintentar')}
          </button>
        }
      />
    </>
  );
}

function Bloqueado({ texto, alDesbloquear }: { texto: string; alDesbloquear: () => void }) {
  const { t } = useIdioma();
  return (
    <div className="cs-pila" role="status">
      <Aviso icono="bloquear">{texto}</Aviso>
      <button type="button" className="cl-btn cl-btn--secundario cs-bloque" onClick={alDesbloquear}>
        {t('Desbloquear')}
      </button>
    </div>
  );
}

function MenuPerfil({ titulo, opciones }: { titulo: string; opciones: OpcionMenu[] }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Circulo icono="mas-opciones" etiqueta="Más opciones" hoja alTocar={() => setAbierto(true)} />
      <HojaOpciones abierto={abierto} alCerrar={() => setAbierto(false)} titulo={titulo} opciones={opciones} />
    </>
  );
}

/* --- Comprador ----------------------------------------------------------------- */

export function CompradorCelular({
  perfil,
  activa,
  sigue,
  bloqueado,
  alSeguir,
  alDejar,
  alEscribir,
  alInvitar,
  alCompartir,
  alReportar,
  alBloquear,
  alDesbloquear,
  capas,
}: {
  perfil: PerfilComprador;
  activa: Pestana;
  sigue: boolean;
  bloqueado: boolean;
  alSeguir: () => void;
  alDejar: () => void;
  alEscribir: () => void;
  alInvitar: () => void;
  alCompartir: () => void;
  alReportar: () => void;
  alBloquear: () => void;
  alDesbloquear: () => void;
  capas: ReactNode;
}) {
  const { t } = useIdioma();
  const { alias, aceptaMensajes, meSigue } = perfil;
  const texto = sigue ? (meSigue ? 'Amigos' : 'Siguiendo') : meSigue ? 'Seguir también' : 'Seguir';
  const escribir = (
    <button type="button" className={`cl-btn${sigue ? '' : ' cl-btn--secundario'}`} onClick={alEscribir}>
      {sigue && <Icono nombre="mensajes" tam={20} />}
      {t('Escribirle')}
    </button>
  );
  return (
    <MarcoPerfil
      activa={activa}
      respaldo={`/${activa}`}
      sinPestanas
      acciones={
        <MenuPerfil
          titulo={alias}
          opciones={[
            { texto: 'Compartir perfil', icono: 'compartir', alElegir: alCompartir },
            { texto: 'Reportar perfil', icono: 'reportar', alElegir: alReportar },
            bloqueado ? { texto: 'Desbloquear', icono: 'bloquear', alElegir: alDesbloquear } : { texto: 'Bloquear', apoyo: 'No podrá escribirte ni ver tu perfil', icono: 'bloquear', alElegir: alBloquear },
          ]}
        />
      }
    >
      <div className="cs-pila">
        <CabezaPerfil avatar={<Avatar nombre={alias} tam={88} foto={perfil.foto ?? null} apagado={bloqueado} />} nombre={alias} detalle={perfil.ciudad} apagado={bloqueado} />
        {!bloqueado && <Cifras cifras={cifrasDePerfil(perfil)} />}
      </div>
      {bloqueado ? (
        <Bloqueado texto={`Bloqueaste a ${alias}. No puede escribirte ni ver tu perfil.`} alDesbloquear={alDesbloquear} />
      ) : (
        <>
          <div className="cs-pila cs-pila--12">
            <div className="cs-par cs-par--igual">
              {sigue && aceptaMensajes && escribir}
              {sigue ? (
                <button type="button" className="cl-btn cl-btn--secundario" aria-label={`${t(texto)}. Dejar de seguir a ${alias}`} onClick={alDejar}>
                  <Icono nombre="siguiendo" tam={20} />
                  {t(texto)}
                </button>
              ) : (
                <button type="button" className={`cl-btn${meSigue ? ' cl-btn--mas' : ''}`} onClick={alSeguir}>
                  {!meSigue && <Icono nombre="seguir" tam={20} />}
                  {t(texto)}
                </button>
              )}
              {!sigue && aceptaMensajes && escribir}
              {aceptaMensajes && <Circulo icono="usuarios" etiqueta={`Invitar a ${alias} a un grupo`} hoja alTocar={alInvitar} />}
            </div>
            {aceptaMensajes && perfil.notaMensajes && <p className="cs-aparte">{perfil.notaMensajes}</p>}
            {!aceptaMensajes && (
              <Aviso icono="candado" titulo={t('Prefiere la reserva')}>
                {perfil.notaMensajes ?? `${alias} solo recibe mensajes de quien sigue.`}
              </Aviso>
            )}
          </div>
          {perfil.enComun && (
            <NotaIcono menta icono="usuarios">
              {perfil.enComun}
            </NotaIcono>
          )}
          <ContenidoPublico perfil={perfil} conFoto={Boolean(perfil.intereses?.length)} />
        </>
      )}
      {capas}
    </MarcoPerfil>
  );
}

/* --- Rifador -------------------------------------------------------------------- */

type SeccionRifador = 'rifas' | 'videos' | 'entregas';

export function RifadorCelular({
  rifador,
  activa,
  seguidores,
  siguiendo,
  bloqueado,
  ocupado,
  alSeguir,
  alDejar,
  alEscribir,
  alCompartir,
  alReportar,
  alBloquear,
  alDesbloquear,
  alVerRevision,
  secciones,
  capas,
}: {
  rifador: Rifador;
  activa: Pestana;
  seguidores: number;
  siguiendo: boolean;
  bloqueado: boolean;
  ocupado: boolean;
  alSeguir: () => void;
  alDejar: () => void;
  alEscribir: () => void;
  alCompartir: () => void;
  alReportar: () => void;
  alBloquear: () => void;
  alDesbloquear: () => void;
  alVerRevision: () => void;
  secciones: ReactNode;
  capas: ReactNode;
}) {
  const { t } = useIdioma();
  return (
    <MarcoPerfil
      activa={activa}
      respaldo={`/${activa}`}
      acciones={
        <>
          <Circulo icono="compartir" etiqueta="Compartir perfil" alTocar={alCompartir} />
          <MenuPerfil
            titulo={rifador.nombre}
            opciones={[
              { texto: 'Compartir perfil', icono: 'compartir', alElegir: alCompartir },
              { texto: 'Reportar perfil', icono: 'reportar', alElegir: alReportar },
              bloqueado
                ? { texto: 'Desbloquear', icono: 'bloquear', alElegir: alDesbloquear }
                : { texto: 'Bloquear', apoyo: 'No podrá escribirte. Tus boletos siguen vigentes.', icono: 'bloquear', alElegir: alBloquear },
            ]}
          />
        </>
      }
    >
      <div className="cs-pila cs-pila--20">
        <CabezaPerfil
          avatar={<Avatar nombre={rifador.nombre} iniciales={rifador.iniciales} tam={88} rifador verificado={rifador.verificado} foto={rifador.foto ?? null} apagado={bloqueado} />}
          nombre={rifador.nombre}
          detalle={rifador.ciudad}
          apagado={bloqueado}
        />
        {bloqueado ? (
          <Bloqueado texto={`${conPunto(`Bloqueaste a ${rifador.nombre}`)} No puede escribirte.`} alDesbloquear={alDesbloquear} />
        ) : (
          <>
            <Cifras
              columnas={2}
              cifras={[
                { valor: miles(rifador.rifasRealizadas), texto: 'Rifas realizadas' },
                { valor: miles(rifador.premiosEntregados), texto: 'Premios entregados' },
                ...(rifador.entregasATiempo ? [{ valor: `${miles(rifador.entregasATiempo.cuantos)} de ${miles(rifador.entregasATiempo.total)}`, texto: 'Entregas a tiempo' }] : []),
                ...(rifador.reclamosResueltos ? [{ valor: `${miles(rifador.reclamosResueltos.cuantos)} de ${miles(rifador.reclamosResueltos.total)}`, texto: 'Reclamos resueltos' }] : []),
                { valor: miles(seguidores), texto: 'Seguidores' },
                { valor: rifador.enCloverDesde.slice(-4), texto: 'En Clover desde' },
              ]}
            />
            {rifador.descripcion && <p>{rifador.descripcion}</p>}
            <div className="cs-par cs-par--igual">
              <button type="button" className={`cl-btn${siguiendo ? ' cl-btn--secundario' : ''}`} disabled={ocupado} onClick={siguiendo ? alDejar : alSeguir}>
                <Icono nombre={siguiendo ? 'siguiendo' : 'seguir'} tam={20} />
                {t(siguiendo ? 'Siguiendo' : 'Seguir')}
              </button>
              <button type="button" className={`cl-btn${siguiendo ? '' : ' cl-btn--secundario'}`} onClick={alEscribir}>
                <Icono nombre="mensajes" tam={20} />
                {t('Escribirle')}
              </button>
            </div>
            {rifador.verificado && (
              <button type="button" className="cs-tarjeta cs-verificado" aria-haspopup="dialog" onClick={alVerRevision}>
                <span className="cl-icono-caja" aria-hidden="true">
                  <Icono nombre="verificado" tam={20} />
                </span>
                <span className="cs-fila__texto">
                  <b>{t('Rifador verificado por Clover')}</b>
                  <small>{t('Mira qué revisamos')}</small>
                </span>
                <Icono nombre="adelante" tam={20} />
              </button>
            )}
          </>
        )}
      </div>
      {!bloqueado && secciones}
      {capas}
    </MarcoPerfil>
  );
}

export function SeccionesRifador<T extends SeccionRifador>({
  opciones,
  seccion,
  alCambiar,
  rifador,
  activas,
  pasadas,
  videos,
  entregas,
  guardada,
  alGuardar,
}: {
  opciones: readonly { clave: T; etiqueta: string }[];
  seccion: T;
  alCambiar: (s: T) => void;
  /** La tarjeta dice de quién es la rifa, como en la app. */
  rifador: Rifador;
  activas: Rifa[];
  pasadas: RifaPasada[];
  videos: Video[];
  entregas: EntregaRifador[];
  guardada: (id: string) => boolean;
  alGuardar: (id: string) => void;
}) {
  const { t } = useIdioma();
  return (
    <div className="cs-pila">
      <Pestanas className="cs-pestanas" etiqueta="Secciones del perfil" pestanas={opciones} activa={seccion} alCambiar={alCambiar} idPanel={() => 'panel-rifador'} />
      <div id="panel-rifador" role="tabpanel" className="cs-pila" aria-label={opciones.find((s) => s.clave === seccion)?.etiqueta}>
        {seccion === 'rifas' && (
          <>
            {activas.length > 0 ? (
              <ul className="cs-rifas">
                {activas.map((r, i) => (
                  <li key={r.id}>
                    <TarjetaDeRifa rifa={{ ...r, rifadorNombre: rifador.nombre, rifadorVerificado: rifador.verificado }} destacada={i === 0} guardada={guardada(r.id)} alGuardar={() => alGuardar(r.id)} />
                  </li>
                ))}
              </ul>
            ) : (
              <Vacio icono="rifas" titulo="Sin rifas en venta" texto="Síguelo y te avisamos cuando publique la próxima." />
            )}
            {pasadas.length > 0 && (
              <div className="cs-pasadas">
                <Seccion titulo="Pasadas">
                  <Grupo>
                    {pasadas.map((p) => (
                      <Fila key={p.id} icono="premio" titulo={p.nombre} detalle={`Ganó el ${p.numeroGanador} · ${fecha(p.fechaSorteo)}`} href={`/rifas/${p.id}`} />
                    ))}
                  </Grupo>
                </Seccion>
              </div>
            )}
          </>
        )}
        {seccion === 'videos' &&
          (videos.length > 0 ? (
            <ul className="cs-videos">
              {videos.map((v) => {
                const r = activas.find((x) => x.id === v.rifaId);
                return (
                  <li key={v.id}>
                    <Link href={`/descubrir?v=${v.id}`} aria-label={`${v.titulo}, ${miles(v.vistas)} vistas`}>
                      <span className="cs-videos__foto">
                        {r && <FotoRifa rifa={r} />}
                        <span>
                          <Icono nombre="reproducir" tam={16} />
                          {miles(v.vistas)}
                        </span>
                      </span>
                      <b>{v.titulo}</b>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Vacio icono="video" titulo="Todavía no hay videos" texto="Aquí verás los videos de sus rifas en venta." />
          ))}
        {seccion === 'entregas' &&
          (entregas.length > 0 ? (
            <>
              {entregas.map((e) => (
                <article key={e.rifaId} className="cs-tarjeta cs-entrega">
                  <div className="cs-entrega__arriba">
                    <span className="cl-icono-caja" aria-hidden="true">
                      <Icono nombre="entregas" tam={20} />
                    </span>
                    <h3>{e.premio}</h3>
                  </div>
                  <dl className="cs-datos">
                    {[
                      ['Boleto ganador', e.numeroGanador],
                      ['Sorteo', fecha(e.fechaSorteo)],
                      ['Entregada', fecha(e.entregadoEn)],
                      ...(e.ciudad ? [['Ciudad', e.ciudad]] : []),
                    ].map(([rotulo, valor]) => (
                      <div key={rotulo}>
                        <dt>{t(rotulo as string)}</dt>
                        <dd>{valor}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="cs-entrega__botones">
                    <EnlaceDocumento className="cl-btn cl-btn--secundario cl-btn--compacto" ejemplo={`/actas/${e.rifaId}.pdf`} api={`/rifas/${e.rifaId}/acta-resultado.pdf`}>
                      <Icono nombre="documento" tam={20} />
                      {t('Ver el acta')}
                    </EnlaceDocumento>
                    <Link className="cl-btn cl-btn--secundario cl-btn--compacto" href={`/rifas/${e.rifaId}`}>
                      <Icono nombre="sorteo" tam={20} />
                      {t('Ver el resultado oficial')}
                    </Link>
                  </div>
                </article>
              ))}
              <Nota>Mostramos el número ganador, no el nombre de quien ganó.</Nota>
            </>
          ) : (
            <Vacio icono="entregas" titulo="Todavía no hay entregas" texto="Aquí verás cada premio entregado, con su acta." />
          ))}
      </div>
    </div>
  );
}

/** «Qué revisamos», en filas de tarjeta. */
export const FilasRevision = ({ filas }: { filas: { icono: NombreIcono; titulo: string; apoyo: string }[] }) => (
  <>
    <Grupo>
      {filas.map((f) => (
        <Fila key={f.titulo} icono={f.icono} titulo={f.titulo} detalle={f.apoyo} />
      ))}
    </Grupo>
    <div className="cs-aire">
      <Nota>La insignia la pone Clover; el rifador no puede agregarla ni quitarla.</Nota>
    </div>
  </>
);
