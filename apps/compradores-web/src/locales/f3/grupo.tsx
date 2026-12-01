'use client';

/** C26 · Grupo, con miembros y rifas compartidas en el panel. */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { fecha, miles, pesos, type Conversacion, type Grupo, type Rifa } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Esqueleto, ErrorCarga, Icono, Responsable } from '@/locales';
import { avisar, compartir, Confirmar, copiar, Foto, iniciales, MenuMas, Modal, puedeCompartir } from './comunes';
import { BotonIcono, CabeceraChat, conDias, FranjaSinEscribir, Hilo, PanelContexto, Redactar } from './chat';
import { useHilo } from './hilo';
import { useReportar } from './reportar';
import { AvatarConversacion } from './bandeja';
import { EsqueletoHilo, ElegirRifa, MensajeConAviso } from './uno-a-uno';
import { InvitarSeguidos } from './seguidos';

interface DatosGrupo {
  grupo: Grupo;
  rifas: Record<string, Rifa>;
}

/** El enlace del ejemplo usa el dominio marcador de la web (cweb/f3.md, decisión 24). */
export const enlaceWeb = (enlace: string) => enlace.replace(/^clover\.co\//, 'clover.example/');

export function ChatGrupo({ conv }: { conv: Conversacion }) {
  const router = useRouter();
  const params = useSearchParams();
  const reportar = useReportar();
  const repo = useRepositorio();
  const { comprador } = useSesion();
  const hilo = useHilo(conv.id);
  const g = useConsulta<DatosGrupo>(
    async (r) => {
      const grupo = await r.grupo(conv.id);
      const fichas = await Promise.all(grupo.rifas.map((id) => r.rifa(id).catch(() => null)));
      const rifas: Record<string, Rifa> = {};
      fichas.forEach((f) => {
        if (f) rifas[f.rifa.id] = f.rifa;
      });
      // También las rifas compartidas en el hilo.
      return { grupo, rifas };
    },
    [conv.id],
  );

  const creado = params.get('creado') === '1';
  const [reglas, setReglas] = useState(true);
  const [silenciado, setSilenciado] = useState(false);
  const [salir, setSalir] = useState(params.get('dialogo') === 'salir');
  const [fuera, setFuera] = useState(false);
  const [enlaceAbierto, setEnlaceAbierto] = useState(creado && params.get('enlace') === '1');
  const [invitarSeguidos, setInvitarSeguidos] = useState(false);
  const [compartirRifa, setCompartirRifa] = useState(false);
  const [busca, setBusca] = useState('');

  const grupo = g.datos?.grupo;
  const enlace = grupo ? enlaceWeb(grupo.enlaceInvitacion) : '';
  const miembros = conv.miembros ?? grupo?.miembros.length ?? 0;
  const yo = comprador?.id;
  const soyAdmin = Boolean(grupo?.miembros.find((m) => m.id === yo)?.admin);

  const opcionesInvitar = [
    { texto: 'Desde a quién sigues', alElegir: () => setInvitarSeguidos(true) },
    { texto: 'Copiar enlace', alElegir: () => void copiar(enlace) },
    ...(puedeCompartir() ? [{ texto: 'Compartir enlace', alElegir: () => void compartir(`/g/${enlace.split('/').pop() ?? ''}`, conv.nombre) }] : []),
  ];

  const silenciar = () => {
    setSilenciado((s) => !s);
    if (!silenciado) avisar('Silenciaste el grupo.', 'info');
  };

  const filtrados = useMemo(
    () => (grupo?.miembros ?? []).filter((m) => m.alias.toLowerCase().includes(busca.trim().toLowerCase())),
    [grupo, busca],
  );

  const autor = (alias?: string) =>
    alias ? (
      <span className="cw-f3-autor">
        <span className="cl-avatar cw-f3-avatar-24" aria-hidden="true">
          {iniciales(alias)}
        </span>
        <Link href={`/compradores/${encodeURIComponent(alias)}?desde=mensajes`}>{alias}</Link>
      </span>
    ) : undefined;

  return (
    <>
      <section className="cw-conversacion" aria-label="Grupo">
        <CabeceraChat
          avatar={<AvatarConversacion c={conv} tam="s" />}
          nombre={conv.nombre}
          silenciado={silenciado}
          subtitulo={
            <span className="cl-pie cl-texto-2">
              <span className="cw-f3-mono">{miles(miembros)}</span> miembros
            </span>
          }
          acciones={
            <>
              <BotonIcono icono="reportar" etiqueta="Reportar el grupo" alElegir={() => reportar('grupo', conv.id)} />
              <MenuMas
                opciones={[
                  { texto: 'Invitar', alElegir: () => setInvitarSeguidos(true) },
                  { texto: 'Silenciar', alElegir: silenciar },
                  { texto: 'Salir del grupo', alElegir: () => setSalir(true) },
                ]}
              />
            </>
          }
        />
        <div className={`cw-f3-reglas${reglas ? '' : ' is-plegada'}`} role="note">
          <Icono nombre="info" tam={20} />
          <span className={reglas ? undefined : 'cl-oculto'}>Reglas del grupo: nada de ventas por fuera de Clover, teléfonos ni enlaces de pago.</span>
          <button
            type="button"
            className="cl-btn-icono"
            aria-label={reglas ? 'Plegar las reglas' : 'Mostrar las reglas'}
            aria-expanded={reglas}
            onClick={() => setReglas((r) => !r)}
          >
            <Icono nombre={reglas ? 'arriba' : 'abajo'} tam={20} />
          </button>
        </div>
        {hilo.consulta.estado === 'error' ? (
          <div className="cw-vacio-centro">
            <ErrorCarga titulo="No pudimos cargar el grupo." alReintentar={hilo.consulta.recargar} />
          </div>
        ) : hilo.consulta.estado === 'cargando' ? (
          <EsqueletoHilo />
        ) : (
          <Hilo etiqueta="Mensajes del grupo" cuenta={hilo.todos.length}>
            {conDias(
              hilo.todos,
              (m) => (
                <MensajeConAviso
                  key={m.id}
                  m={m}
                  rifas={g.datos?.rifas}
                  autor={m.autor === 'otro' ? autor(m.nombreAutor) : undefined}
                  alReportar={() => reportar('mensaje', m.id)}
                  alReintentar={() => void hilo.enviar(m.original ?? m.texto, m.id)}
                />
              ),
              (m) => m.id,
            )}
            {creado && (
              <button type="button" className="cl-btn cl-btn--secundario cw-f3-centro" onClick={() => setEnlaceAbierto(true)}>
                Invitar con enlace
              </button>
            )}
          </Hilo>
        )}
        {fuera ? (
          <FranjaSinEscribir texto="Ya no eres parte de este grupo." />
        ) : (
          <Redactar
            marcador="Escribe al grupo"
            alEnviar={(t) => void hilo.enviar(t)}
            adjuntar={{
              alElegirFoto: (f) => hilo.agregar({ autor: 'yo', tipo: 'texto', texto: f.name, imagen: URL.createObjectURL(f), estado: 'enviado' }),
              alCompartirRifa: () => setCompartirRifa(true),
            }}
          />
        )}
      </section>

      <PanelContexto titulo={conv.nombre} className="cw-f3-panel-grupo">
        <div className="cw-f3-fila" style={{ alignItems: 'baseline', gap: 8 }}>
          <h3 className="cl-h3">Miembros</h3>
          <span className="cl-dato cl-texto-2">{miles(miembros)}</span>
        </div>
        <MenuMas
          etiqueta="Invitar"
          className="cw-f3-menu-bloque"
          boton={{ contenido: 'Invitar', clase: 'cl-btn cl-btn--secundario cl-btn--bloque' }}
          opciones={opcionesInvitar}
        />
        <label className="cl-entrada">
          <Icono nombre="buscar" tam={20} />
          <input type="search" placeholder="Busca un miembro" aria-label="Busca un miembro" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </label>
        {g.estado === 'cargando' && <Esqueleto alto={200} />}
        <div>
          {filtrados.slice(0, 5).map((m) => {
            const esYo = m.id === yo;
            const fila = (
              <>
                <span className="cl-avatar cl-avatar--s" aria-hidden="true">
                  {iniciales(m.alias)}
                </span>
                <span className="cl-cuerpo">{esYo ? `${m.alias} (tú)` : m.alias}</span>
                {m.admin && <span className="cl-etiqueta">Administrador</span>}
              </>
            );
            return esYo ? (
              <div key={m.id} className="cw-f3-miembro">
                {fila}
              </div>
            ) : (
              <MenuMas
                key={m.id}
                etiqueta={`Opciones de ${m.alias}`}
                className="cw-f3-menu-bloque"
                boton={{ contenido: fila, clase: 'cw-f3-miembro cw-f3-miembro--boton' }}
                opciones={[
                  { texto: 'Ver perfil', alElegir: () => router.push(`/compradores/${encodeURIComponent(m.alias)}?desde=mensajes`) },
                  {
                    texto: 'Escribirle',
                    alElegir: async () => {
                      const lista = await repo.conversaciones().catch(() => []);
                      const c = lista.find((x) => x.tipo === 'comprador' && x.contraparteId === m.id);
                      router.push(c ? `/mensajes/${c.id}` : `/mensajes/nueva?comprador=${m.id}`);
                    },
                  },
                  {
                    texto: 'Bloquear',
                    alElegir: async () => {
                      await repo.bloquear(m.id).catch(() => undefined);
                      avisar(`Bloqueaste a ${m.alias}.`);
                    },
                  },
                  { texto: 'Reportar', alElegir: () => reportar('perfil', m.id) },
                  ...(soyAdmin ? [{ texto: 'Quitar del grupo', alElegir: () => avisar(`Quitaste a ${m.alias} del grupo.`) }] : []),
                ]}
              />
            );
          })}
        </div>
        {miembros > 5 && (
          <button type="button" className="cl-btn cl-btn--texto cw-f3-plano" style={{ alignSelf: 'flex-start' }}>
            Ver los {miembros} miembros
          </button>
        )}
        <h3 className="cl-h3" style={{ marginTop: 8 }}>
          Rifas compartidas en el grupo
        </h3>
        {grupo && grupo.rifas.length === 0 && <p className="cl-cuerpo cl-texto-2">Todavía nadie ha compartido una rifa.</p>}
        {grupo?.rifas.map((id) => {
          const r = g.datos?.rifas[id];
          if (!r) return null;
          const venta = r.estado === 'en_venta';
          return (
            <Link key={id} className="cw-f3-compacta" href={`/rifas/${id}`}>
              <Foto />
              <div className="cw-f3-pila" style={{ gap: 0 }}>
                <p className="cl-cuerpo-fuerte cw-f3-corta">{r.nombre}</p>
                <p className="cl-pie cl-mono">
                  {venta
                    ? `${pesos(r.precioBoleto)} · Sorteo ${fecha(r.fechaSorteo)} · ${miles(r.vendidos)} de ${miles(r.cantidadBoletos)} vendidos`
                    : `Ventas cerradas · Sorteo ${fecha(r.fechaSorteo)}`}
                </p>
                {grupo.compartidasPor?.[id] && <p className="cl-pie cl-texto-2">Compartida por {grupo.compartidasPor[id]}</p>}
              </div>
              <span />
            </Link>
          );
        })}
        {grupo && grupo.rifas.length > 0 && <Responsable />}
      </PanelContexto>

      <Confirmar
        abierto={salir}
        alCerrar={() => setSalir(false)}
        titulo={`¿Salir de ${conv.nombre}?`}
        texto="Dejarás de ver sus mensajes. Puedes volver si alguien te invita."
        confirmar={{
          texto: 'Salir',
          alElegir: () => {
            setSalir(false);
            setFuera(true);
          },
        }}
      />
      <Modal
        abierto={enlaceAbierto}
        alCerrar={() => setEnlaceAbierto(false)}
        titulo="Comparte el enlace del grupo"
        pie={
          <>
            <button type="button" className="cl-btn" onClick={() => void copiar(enlace)}>
              Copiar enlace
            </button>
            {puedeCompartir() && (
              <button type="button" className="cl-btn cl-btn--secundario" onClick={() => void compartir(`/g/${enlace.split('/').pop() ?? ''}`, conv.nombre)}>
                Compartir
              </button>
            )}
            <button type="button" className="cl-btn cl-btn--texto" onClick={() => setEnlaceAbierto(false)}>
              Ahora no
            </button>
          </>
        }
      >
        <p className="cl-cuerpo cl-texto-2">Quien tenga el enlace puede pedir entrar al grupo.</p>
        <div className="cl-campo">
          <label className="cl-campo__etiqueta" htmlFor="f3-enlace-grupo">
            Enlace del grupo
          </label>
          <div className="cl-entrada cl-entrada--mono">
            <input id="f3-enlace-grupo" type="text" value={enlace} readOnly onFocus={(e) => e.target.select()} />
          </div>
        </div>
      </Modal>
      <InvitarSeguidos abierto={invitarSeguidos} alCerrar={() => setInvitarSeguidos(false)} />
      <ElegirRifa
        abierto={compartirRifa}
        alCerrar={() => setCompartirRifa(false)}
        alElegir={(r) => {
          setCompartirRifa(false);
          hilo.agregar({ autor: 'yo', tipo: 'rifa', texto: r.nombre, rifaId: r.id, estado: 'enviado' });
        }}
      />
    </>
  );
}

