'use client';

/** Mensajes en celular, igual que la app: bandeja, solicitudes y «Nuevo». Escritorio y tableta siguen en `bandeja.tsx`. */
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { fecha, fechaBandeja, type Conversacion } from '@clover/datos-compradores';
import { Buscador, Chip, useIdioma } from '@clover/ui-web';
import { useRouter } from 'next/navigation';
import { Icono } from '@/locales';
import { useSinRed } from '@/locales/f1/comun';
import { AvatarAsistente, Modal, type OpcionMenu } from './comunes';
import { textoPlano, type Filtro } from './chat';
import { Aparte, Avatar, AvatarGrupo, Centrado, Circulo, Esperando, Fila, Grupo, HojaOpciones, NoCargo, Nota, NotaIcono, Seccion, sinSociedad, useLargo, Vacio, type MedidaAvatar } from './celular';

/** La foto de con quién se habla: el grupo en círculo, el canal en cuadro Pino, la persona o el rifador. */
export function AvatarDe({ c, tam = 48 }: { c: Pick<Conversacion, 'tipo' | 'nombre' | 'verificado' | 'foto'>; tam?: MedidaAvatar }) {
  if (c.tipo === 'grupo') return <AvatarGrupo nombre={c.nombre} foto={c.foto} tam={tam} />;
  if (c.tipo === 'canal') return <Avatar nombre={c.nombre} tam={tam} rifador icono="canal" />;
  return <Avatar nombre={c.nombre} tam={tam} foto={c.foto ?? null} rifador={c.tipo === 'rifador'} verificado={c.tipo === 'rifador' && Boolean(c.verificado)} />;
}

const VACIOS: Record<Filtro, { titulo: string; texto: string; accion: { texto: string; href: string } }> = {
  todos: {
    titulo: 'Todavía no tienes conversaciones',
    texto: 'Aquí verás tus chats con rifadores y compradores, tus grupos y los canales de tus rifas.',
    accion: { texto: 'Crear un grupo', href: '/mensajes/nuevo-grupo' },
  },
  grupo: { titulo: 'Todavía no hay grupos', texto: 'Crea uno con compradores que sigues.', accion: { texto: 'Crear un grupo', href: '/mensajes/nuevo-grupo' } },
  rifador: { titulo: 'Todavía no hay chats con rifadores', texto: 'Escríbele a un rifador desde su perfil o su rifa.', accion: { texto: 'Ver rifas', href: '/rifas' } },
  comprador: {
    titulo: 'Todavía no hay chats con compradores',
    texto: 'Escríbele a alguien desde su perfil o desde un grupo.',
    accion: { texto: 'Crear un grupo', href: '/mensajes/nuevo-grupo' },
  },
  canal: { titulo: 'Todavía no hay canales', texto: 'Cuando compres un boleto, te unimos al canal de esa rifa.', accion: { texto: 'Ver rifas', href: '/rifas' } },
};

function FilaChat({ c, callada, alMantener }: { c: Conversacion; callada: boolean; alMantener: () => void }) {
  const { t } = useIdioma();
  const largo = useLargo(alMantener);
  const sinLeer = c.noLeidos > 0;
  return (
    <li className="cs-chat">
      <Link className="cs-chat__fila" href={`/mensajes/${c.id}`} {...largo}>
        <AvatarDe c={c} />
        <span className="cs-chat__texto">
          <b>{c.tipo === 'rifador' ? sinSociedad(c.nombre) : c.nombre}</b>
          <small className={sinLeer ? 'is-nuevo' : undefined}>
            {c.tipo === 'canal' ? `${t('Canal')} · ` : ''}
            {textoPlano(c.vistaPrevia)}
          </small>
        </span>
        <span className="cs-chat__lado">
          {c.fecha && <time dateTime={c.fecha}>{fechaBandeja(c.fecha, new Date())}</time>}
          {sinLeer ? (
            <span className="cw-m-cuenta" aria-label={`${c.noLeidos} ${t('sin leer')}`}>
              {c.noLeidos > 99 ? '99+' : c.noLeidos}
            </span>
          ) : (
            callada && <Icono nombre="silencio" tam={16} etiqueta={t('Silenciado')} />
          )}
        </span>
      </Link>
      {/* Con teclado o lector de pantalla no se puede mantener presionado. */}
      <button type="button" className="cs-al-foco" onClick={alMantener}>
        {t('Opciones de')} {c.nombre}
      </button>
    </li>
  );
}

function FilaSolicitudesCelular({ solicitudes }: { solicitudes: Conversacion[] }) {
  const { t } = useIdioma();
  const [primera] = solicitudes;
  if (!primera) return null;
  const n = solicitudes.length;
  return (
    <li className="cs-chat">
      <Link className="cs-chat__fila" href="/mensajes?ver=solicitudes">
        <span className="cs-av__dibujo cs-chat__solicitudes" aria-hidden="true">
          <Icono nombre="seguir" tam={24} />
        </span>
        <span className="cs-chat__texto">
          <b>{t('Solicitudes')}</b>
          <small>
            {n === 1 ? t('{nombre} quiere escribirte').replace('{nombre}', primera.nombre) : t('{nombre} y {n} más quieren escribirte').replace('{nombre}', primera.nombre).replace('{n}', String(n - 1))}
          </small>
        </span>
        <span className="cw-m-cuenta" aria-label={`${n} ${t('por responder')}`}>
          {n}
        </span>
      </Link>
    </li>
  );
}

export interface PropsBandejaCelular {
  estado: 'cargando' | 'listo' | 'error';
  filas: Conversacion[];
  silenciados: Conversacion[];
  solicitudes: Conversacion[];
  filtros: { id: Filtro; texto: string }[];
  filtro: Filtro;
  alFiltrar: (f: Filtro) => void;
  busqueda: string;
  alBuscar: (t: string) => void;
  alReintentar: () => void;
  excluida: boolean;
  estaCallada: (c: Conversacion) => boolean;
  opciones: (c: Conversacion) => OpcionMenu[];
  abrirNuevo: () => void;
  /** La tarjeta que ofrece prender los avisos, si hace falta. */
  permiso: ReactNode;
}

export function BandejaCelular({ estado, filas, silenciados, solicitudes, filtros, filtro, alFiltrar, busqueda, alBuscar, alReintentar, excluida, estaCallada, opciones, abrirNuevo, permiso }: PropsBandejaCelular) {
  const { t } = useIdioma();
  const sinRed = useSinRed();
  const [menu, setMenu] = useState<Conversacion | null>(null);
  const q = busqueda.trim();
  const buscando = q.length > 0;
  const conSolicitudes = !excluida && filtro === 'todos' && !buscando && solicitudes.length > 0;
  const vacio = VACIOS[excluida ? 'todos' : filtro];
  return (
    <div className="cw-m-bandeja cs-area cs-bandeja">
      <div className="cs-bandeja__titulo">
        <h1>{t('Mensajes')}</h1>
        {!excluida && <Circulo tinta hoja icono="mas" etiqueta="Nuevo mensaje" alTocar={abrirNuevo} />}
      </div>
      <Buscador valor={busqueda} alCambiar={alBuscar} etiqueta={t('Busca por nombre o mensaje')} />
      {!excluida && (
        <div className="cs-chips" role="group" aria-label={t('Filtrar conversaciones')}>
          {filtros.map((f) => (
            <Chip key={f.id} seleccionado={filtro === f.id} alPresionar={() => alFiltrar(f.id)}>
              {t(f.texto)}
            </Chip>
          ))}
        </div>
      )}
      {sinRed && <NotaIcono icono="sin-red">Sin conexión. Esto es lo último que cargó.</NotaIcono>}
      {!buscando && (
        <Link className="cs-asistente" href="/mensajes/asistente">
          <span className="cs-av" style={{ '--cs-a': '48px' } as React.CSSProperties}>
            <AvatarAsistente />
          </span>
          <span>
            <b>{t('Asistente de Clover')}</b>
            <small>{t('Inteligencia artificial')}</small>
          </span>
          <Icono nombre="adelante" />
        </Link>
      )}
      {!buscando && permiso}
      {estado === 'listo' && !buscando && filtro === 'canal' && filas.length > 0 && <Nota>Te unimos al canal de cada rifa en la que compras.</Nota>}
      {estado === 'listo' && buscando && filas.length + silenciados.length > 0 && (
        <Nota>{`${filas.length + silenciados.length} ${t(filas.length + silenciados.length === 1 ? 'conversación' : 'conversaciones')}`}</Nota>
      )}
      {estado === 'cargando' && (
        <div role="status" aria-busy="true">
          <span className="cl-oculto">{t('Cargando tus mensajes')}</span>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="cs-chat__fila" aria-hidden="true">
              <span className="cl-esqueleto cs-chat__esqueleto" />
              <span className="cs-chat__texto">
                <span className="cl-esqueleto" style={{ width: '55%', height: 16 }} />
                <span className="cl-esqueleto" style={{ width: '85%', height: 14 }} />
              </span>
            </div>
          ))}
        </div>
      )}
      {estado === 'error' && <NoCargo titulo="No cargaron tus mensajes" alReintentar={alReintentar} />}
      {estado === 'listo' && (filas.length > 0 || conSolicitudes) && (
        <ul className="cs-grupo">
          {conSolicitudes && <FilaSolicitudesCelular solicitudes={solicitudes} />}
          {filas.map((c) => (
            <FilaChat key={c.id} c={c} callada={estaCallada(c)} alMantener={() => setMenu(c)} />
          ))}
        </ul>
      )}
      {estado === 'listo' && filas.length === 0 && silenciados.length === 0 && buscando && (
        <Vacio
          icono="buscar"
          titulo="No encontramos nada"
          texto={t('Ninguna conversación tiene “{q}”.').replace('{q}', q)}
          acciones={
            <button type="button" className="cl-btn cl-btn--secundario" onClick={() => alBuscar('')}>
              {t('Limpiar la búsqueda')}
            </button>
          }
        />
      )}
      {estado === 'listo' && filas.length === 0 && !buscando && !conSolicitudes && (
        <Vacio
          icono="mensajes"
          titulo={vacio.titulo}
          texto={excluida ? 'Aquí siguen tus chats sobre boletos y premios, y soporte.' : vacio.texto}
          {...(excluida
            ? {}
            : {
                acciones: (
                  <Link className="cl-btn cl-btn--secundario" href={vacio.accion.href}>
                    {t(vacio.accion.texto)}
                  </Link>
                ),
              })}
        />
      )}
      {silenciados.length > 0 && (
        <Seccion titulo="Silenciados">
          <Grupo>
            {silenciados.map((c) => (
              <Fila
                key={c.id}
                icono={c.tipo === 'grupo' ? 'usuarios' : 'canal'}
                titulo={c.nombre}
                detalle={c.tipo === 'grupo' ? 'Puedes leerlo. No llegan avisos' : 'No se muestra mientras dure la autoexclusión'}
                {...(c.tipo === 'grupo' ? { href: `/mensajes/${c.id}` } : {})}
              />
            ))}
          </Grupo>
        </Seccion>
      )}
      <HojaOpciones abierto={menu !== null} alCerrar={() => setMenu(null)} titulo={menu?.nombre ?? ''} opciones={menu ? opciones(menu) : []} />
    </div>
  );
}

/** Quiénes quieren escribirle y todavía no siguen hablando. Es su propia pantalla. */
export function SolicitudesCelular({ estado, solicitudes, alReintentar }: { estado: 'cargando' | 'listo' | 'error'; solicitudes: Conversacion[]; alReintentar: () => void }) {
  const { t } = useIdioma();
  return (
    <div className="cw-m-bandeja cs-area cs-solicitudes">
      <div className="cs-cabecera">
        <Circulo icono="atras" etiqueta="Volver a Mensajes" href="/mensajes" />
      </div>
      <h1>{t('Solicitudes')}</h1>
      {estado === 'cargando' ? (
        <Esperando etiqueta="Cargando tus solicitudes" altos={[180]} />
      ) : estado === 'error' ? (
        <NoCargo titulo="No cargaron tus solicitudes" alReintentar={alReintentar} />
      ) : solicitudes.length === 0 ? (
        <Centrado icono="mensajes" titulo="Nada por responder" texto="No tienes solicitudes por responder." />
      ) : (
        <>
          <Grupo>
            {solicitudes.map((s) => (
              <Fila
                key={s.id}
                izquierda={<Avatar nombre={s.nombre} foto={s.foto ?? null} />}
                titulo={s.nombre}
                detalle={`${textoPlano(s.vistaPrevia)} · ${fecha(s.fecha)}`}
                href={`/mensajes/${s.id}?ver=solicitudes`}
              />
            ))}
          </Grupo>
          <Aparte>No saben que los leíste hasta que aceptes.</Aparte>
        </>
      )}
    </div>
  );
}

/** «Nuevo»: a quién escribirle. */
export function NuevoCelular({ abierto, alCerrar }: { abierto: boolean; alCerrar: () => void }) {
  const router = useRouter();
  const ir = (ruta: string) => () => router.push(ruta);
  return (
    <HojaOpciones
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="Nuevo"
      opciones={[
        { texto: 'Escribirle a un rifador', apoyo: 'Desde su perfil o su rifa', icono: 'rifas', alElegir: ir('/rifas') },
        { texto: 'Crear un grupo', apoyo: 'Con compradores que sigues', icono: 'usuarios', alElegir: ir('/mensajes/nuevo-grupo') },
        { texto: 'Preguntarle al Asistente', apoyo: 'Inteligencia artificial de Clover', icono: 'asistente', alElegir: ir('/mensajes/asistente') },
      ]}
    />
  );
}

/** Las tres reglas de un grupo. */
export function ReglasComunidad({ abierto, alCerrar }: { abierto: boolean; alCerrar: () => void }) {
  const { t } = useIdioma();
  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      titulo={t('Reglas de la comunidad')}
      pie={
        <button type="button" className="cl-btn" onClick={alCerrar}>
          {t('Entendido')}
        </button>
      }
    >
      <ul className="cs-reglas">
        {[
          'Nada de ventas por fuera de Clover: los boletos se compran solo en Clover.',
          'No compartas teléfonos, correos ni enlaces de pago. Los ocultamos.',
          'Respeto: nada de insultos, acoso ni amenazas.',
        ].map((r) => (
          <li key={r}>{t(r)}</li>
        ))}
      </ul>
    </Modal>
  );
}
