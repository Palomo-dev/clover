'use client';

/** C26 · Grupo, con sus miembros y sus rifas compartidas al lado. */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ErrorDatos, fecha, pesos, type Conversacion, type Grupo, type Rifa } from '@clover/datos-compradores';
import { Buscador } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Esqueleto, Icono, Responsable } from '@/locales';
import { Av, avisar, compartir, Confirmar, copiar, FotoMini, MenuMas, miembrosDe, Modal, puedeCompartir, type OpcionMenu } from './comunes';
import { CabeceraChat, conDias, FranjaSinEscribir, FranjaSinRed, Hilo, PanelContexto, Redactar, useMensajes } from './chat';
import { claveDe, useHilo, useSilenciar } from './hilo';
import { useAlBloquear, useReportar } from './reportar';
import { useMiFoto } from '@/datos/foto-propia';
import { AvatarConversacion } from './bandeja';
import { ElegirRifa, ErrorHilo, EsqueletoHilo, MensajeConAviso } from './uno-a-uno';
import { InvitarAlGrupo } from './seguidos';
import { NotaIcono, useCelular } from './celular';
import { GrupoListoCelular, MiembrosCelular, RifasGrupoCelular } from './grupo-celular';
import { QuierenEntrar } from '../cuenta2026/solicitudes';

interface DatosGrupo {
  grupo: Grupo;
  rifas: Record<string, Rifa>;
}

export function ChatGrupo({ conv }: { conv: Conversacion }) {
  const router = useRouter();
  const params = useSearchParams();
  const reportar = useReportar();
  const repo = useRepositorio();
  const { comprador } = useSesion();
  const { refrescarBandeja } = useMensajes();
  const hilo = useHilo(conv.id);
  const celular = useCelular();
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
  const invitados = Number(params.get('invitados') ?? 0);
  const [silenciado, alternarSilencio] = useSilenciar(conv);
  const [salir, setSalir] = useState(params.get('dialogo') === 'salir');
  const [fuera, setFuera] = useState(false);
  // Salió desde el reporte.
  useAlBloquear(conv.id, () => setFuera(true));
  const [listo, setListo] = useState(creado);
  // La marca de «recién creado» sale de la dirección: al recargar no vuelve el aviso.
  const cerrarListo = () => {
    setListo(false);
    router.replace(`/mensajes/${conv.id}`, { scroll: false });
  };
  const [invitar, setInvitar] = useState(false);
  const [verMiembros, setVerMiembros] = useState(false);
  const [compartirRifa, setCompartirRifa] = useState(false);
  const [busca, setBusca] = useState('');
  const [quitados, setQuitados] = useState<string[]>([]);

  const grupo = g.datos?.grupo;
  const enlace = grupo?.enlaceInvitacion ?? '';
  const conEnlace = params.get('enlace') === '1';
  const miembros = (conv.miembros ?? grupo?.miembros.length ?? 0) - quitados.length;
  const yo = comprador?.id;
  const miFoto = useMiFoto();
  const soyAdmin = grupo?.soyAdmin ?? Boolean(grupo?.miembros.find((m) => m.id === yo)?.admin);
  const pidenEntrar = soyAdmin && (grupo?.solicitudesPendientes ?? 0) > 0 ? <QuierenEntrar grupoId={conv.id} alCambiar={g.recargar} /> : null;
  const lista = (grupo?.miembros ?? []).filter((m) => !quitados.includes(m.id));
  const filtrados = lista.filter((m) => m.alias.toLowerCase().includes(busca.trim().toLowerCase()));

  const perfilDe = (alias: string) => `/compradores/${encodeURIComponent(alias)}?desde=mensajes`;
  const escribirle = async (id: string) => {
    const todas = await repo.conversaciones().catch(() => []);
    const c = todas.find((x) => x.tipo === 'comprador' && x.contraparteId === id);
    router.push(c ? `/mensajes/${c.id}` : `/mensajes/nueva?comprador=${id}`);
  };
  const bloquear = async (id: string, alias: string) => {
    try {
      await repo.bloquear(id);
      avisar(`Bloqueaste a ${alias}.`);
    } catch {
      avisar('No pudimos bloquear. Intenta de nuevo.', 'error');
    }
  };

  const quitar = async (id: string, alias: string) => {
    try {
      await repo.quitarMiembro(conv.id, id);
      setQuitados((q) => [...q, id]);
      avisar(`Quitaste a ${alias} del grupo.`);
    } catch (e) {
      avisar(e instanceof ErrorDatos && e.message ? e.message : 'No pudimos quitar a esa persona. Intenta de nuevo.', 'error');
    }
  };
  const opcionesDe = (m: Grupo['miembros'][number], alBloquear: () => void): OpcionMenu[] => [
    { texto: 'Ver perfil', icono: 'perfil', alElegir: () => router.push(perfilDe(m.alias)) },
    { texto: 'Escribirle', icono: 'mensajes', alElegir: () => void escribirle(m.id) },
    { texto: 'Bloquear', icono: 'bloquear', alElegir: alBloquear },
    {
      texto: 'Reportar',
      icono: 'reportar',
      alElegir: () => {
        setVerMiembros(false);
        reportar('perfil', m.id);
      },
    },
    ...(soyAdmin ? [{ texto: 'Quitar del grupo', icono: 'salir' as const, alElegir: () => void quitar(m.id, m.alias) }] : []),
  ];
  const salirse = async () => {
    setSalir(false);
    try {
      await repo.salirDeGrupo(conv.id);
      setFuera(true);
      refrescarBandeja();
    } catch (e) {
      avisar(e instanceof ErrorDatos && e.message ? e.message : 'No pudimos sacarte del grupo. Intenta de nuevo.', 'error');
    }
  };

  const miembro = (m: Grupo['miembros'][number], conMenu: boolean) => {
    const esYo = m.id === yo;
    return (
      <li key={m.id} className="cw-m-miembro">
        {esYo ? (
          <span className="cw-m-miembro__quien">
            <Av nombre={m.alias} tam={40} imagen={miFoto} />
            <span className="cw-m-fila__texto">
              <b>{m.alias} (tú)</b>
              {m.admin && <small>Administra el grupo</small>}
            </span>
          </span>
        ) : (
          <Link className="cw-m-miembro__quien" href={perfilDe(m.alias)}>
            <Av nombre={m.alias} tam={40} imagen={m.foto ?? null} />
            <span className="cw-m-fila__texto">
              <b>{m.alias}</b>
              {m.admin && <small>Administra el grupo</small>}
            </span>
          </Link>
        )}
        {conMenu && !esYo && (
          <MenuMas
            etiqueta={`Opciones de ${m.alias}`}
            ancho={240}
            opciones={opcionesDe(m, () => void bloquear(m.id, m.alias))}
          />
        )}
      </li>
    );
  };

  const verMiembrosHref = `/mensajes/${conv.id}?ver=miembros`;
  const enCelular: OpcionMenu[] = [
    ...(fuera ? [] : [{ texto: 'Invitar', apoyo: 'A quienes sigues o con un enlace', icono: 'seguir' as const, alElegir: () => setInvitar(true) }]),
    { texto: 'Ver miembros y rifas', icono: 'usuarios', alElegir: () => router.push(verMiembrosHref) },
    { texto: 'Silenciar', apoyo: 'No te avisamos de mensajes nuevos', icono: 'silencio', activo: silenciado, alElegir: alternarSilencio },
    { texto: 'Reportar grupo', icono: 'reportar', alElegir: () => reportar('grupo', conv.id) },
    ...(fuera ? [] : [{ texto: 'Salir del grupo', icono: 'salir' as const, alElegir: () => setSalir(true) }]),
  ];
  // En celular, los miembros y las rifas son sus propias pantallas.
  const pantalla = celular ? params.get('ver') : null;
  const rifasDelGrupo = g.datos?.rifas ?? {};

  return (
    <>
      {pantalla === 'miembros' ? (
        <MiembrosCelular
          conv={conv}
          grupo={grupo}
          rifas={rifasDelGrupo}
          lista={lista}
          total={miembros}
          yo={yo}
          miFoto={miFoto}
          fuera={fuera}
          quierenEntrar={pidenEntrar}
          opcionesGrupo={enCelular.filter((o) => o.icono !== 'usuarios')}
          opcionesDe={opcionesDe}
          alInvitar={() => setInvitar(true)}
          alBloquear={(m) => void bloquear(m.id, m.alias)}
        />
      ) : pantalla === 'rifas' ? (
        <RifasGrupoCelular conv={conv} grupo={grupo} rifas={rifasDelGrupo} opcionesGrupo={enCelular} />
      ) : (
      <section className="cw-m-chat" aria-label="Grupo">
        <CabeceraChat
          avatar={<AvatarConversacion c={grupo?.foto ? { ...conv, foto: grupo.foto } : conv} tam={42} />}
          nombre={conv.nombre}
          silenciado={silenciado && 'Silenciado'}
          subtitulo={miembrosDe(miembros)}
          textoPanel="Miembros y rifas"
          hrefCelular={verMiembrosHref}
          enCelular={enCelular}
          opciones={[
            { texto: 'Invitar', icono: 'seguir', alElegir: () => setInvitar(true) },
            { texto: 'Silenciar', icono: 'silencio', activo: silenciado, alElegir: alternarSilencio },
            { texto: 'Reportar grupo', icono: 'reportar', alElegir: () => reportar('grupo', conv.id) },
            ...(fuera ? [] : [{ texto: 'Salir del grupo', icono: 'salir' as const, alElegir: () => setSalir(true) }]),
          ]}
        />
        <FranjaSinRed />
        {!celular && (
          <p className="cw-m-reglas" role="note">
            <Icono nombre="info" tam={20} />
            Nada de ventas por fuera de Clover, teléfonos ni enlaces de pago.
          </p>
        )}
        {/* Sin panel al lado, quien administra las ve encima del chat. En celular están en «Miembros». */}
        {pidenEntrar && !celular && <div className="cw-m-entran26">{pidenEntrar}</div>}
        {hilo.consulta.estado === 'error' ? (
          <ErrorHilo titulo="No cargó el grupo" alReintentar={hilo.consulta.recargar} />
        ) : hilo.consulta.estado === 'cargando' ? (
          <EsqueletoHilo />
        ) : (
          <Hilo etiqueta="Mensajes del grupo" cuenta={hilo.todos.length} enviados={hilo.enviados}>
            {celular && <NotaIcono icono="info">Nada de ventas por fuera de Clover, teléfonos ni enlaces de pago.</NotaIcono>}
            {conDias(
              hilo.todos,
              (m) => {
                const alias = m.autor === 'otro' ? m.nombreAutor : undefined;
                return (
                  <MensajeConAviso
                    key={claveDe(m)}
                    m={m}
                    {...(g.datos ? { rifas: g.datos.rifas } : {})}
                    {...(alias ? { avatar: <Av nombre={alias} tam={32} imagen={m.fotoAutor ?? null} />, autor: <Link href={perfilDe(alias)}>{alias}</Link> } : {})}
                    alReportar={() => reportar('mensaje', m.id)}
                    alReintentar={() => void hilo.enviar(m.original ?? m.texto, m.id)}
                  />
                );
              },
              claveDe,
            )}
          </Hilo>
        )}
        {fuera ? (
          <FranjaSinEscribir texto="Ya no eres parte de este grupo." />
        ) : (
          <Redactar
            marcador={celular ? 'Escribe al grupo' : 'Escribe un mensaje'}
            alEnviar={(t) => void hilo.enviar(t)}
            adjuntar={{
              alElegirFoto: (f) => void hilo.adjuntar({ tipo: 'texto', texto: f.name, imagen: URL.createObjectURL(f) }, (idCliente) => repo.enviarMensaje(conv.id, '', { fotos: [f], idCliente })),
              alCompartirRifa: () => setCompartirRifa(true),
            }}
          />
        )}
      </section>
      )}

      <PanelContexto titulo={conv.nombre}>
        {pidenEntrar}
        <div className="cw-m-tarjeta">
          <div className="cw-m-tarjeta__cabeza">
            <h2>{miembrosDe(miembros)}</h2>
            <button type="button" className="cl-enlace" onClick={() => setInvitar(true)}>
              Invitar
            </button>
          </div>
          {g.estado === 'cargando' && <Esqueleto alto={200} />}
          <ul className="cw-m-miembros">{lista.slice(0, 4).map((m) => miembro(m, false))}</ul>
          {lista.length > 0 && (
            <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto cl-btn--bloque" onClick={() => setVerMiembros(true)}>
              Ver todos
            </button>
          )}
        </div>
        <div className="cw-m-tarjeta">
          <h2>Rifas compartidas</h2>
          {grupo && grupo.rifas.length === 0 && <small>Todavía nadie ha compartido una rifa.</small>}
          {grupo?.rifas.map((id) => {
            const r = g.datos?.rifas[id];
            if (!r) return null;
            return (
              <Link key={id} className="cw-m-compartida" href={`/rifas/${id}`}>
                <FotoMini rifa={r} />
                <span className="cw-m-fila__texto">
                  <b>{r.nombre}</b>
                  <small>{r.estado === 'en_venta' ? `${pesos(r.precioBoleto, r.moneda)} · Sortea ${fecha(r.fechaSorteo)}` : `Ventas cerradas · ${fecha(r.fechaSorteo)}`}</small>
                  {grupo.compartidasPor?.[id] && <small>La compartió {grupo.compartidasPor[id]}</small>}
                </span>
              </Link>
            );
          })}
          {grupo && grupo.rifas.length > 0 && <Responsable />}
        </div>
      </PanelContexto>

      <Modal
        abierto={verMiembros}
        alCerrar={() => setVerMiembros(false)}
        titulo={conv.nombre}
        pie={
          <button type="button" className="cl-btn" onClick={() => setVerMiembros(false)}>
            Listo
          </button>
        }
      >
        <div className="cw-m-buscar-miembro">
          <Buscador valor={busca} alCambiar={setBusca} etiqueta={`Buscar entre ${miembrosDe(miembros)}`} />
          <button
            type="button"
            className="cl-btn"
            onClick={() => {
              setVerMiembros(false);
              setInvitar(true);
            }}
          >
            <Icono nombre="seguir" tam={20} />
            Invitar
          </button>
        </div>
        <ul className="cw-m-miembros cw-m-miembros--dialogo">{filtrados.map((m) => miembro(m, true))}</ul>
        {filtrados.length === 0 && <p>No encontramos a «{busca.trim()}» en el grupo.</p>}
        {lista.length < miembros && !busca && <p className="cw-m-letra">Se muestran {lista.length} de {miembrosDe(miembros)}.</p>}
      </Modal>

      <Confirmar
        abierto={salir}
        alCerrar={() => setSalir(false)}
        titulo={`¿Salir de ${conv.nombre}?`}
        texto="Dejas de ver los mensajes. Para volver, alguien tiene que invitarte."
        peligro
        confirmar={{
          texto: 'Salir del grupo',
          alElegir: () => void salirse(),
        }}
      />
      {celular && <GrupoListoCelular abierto={listo} alCerrar={cerrarListo} nombre={conv.nombre} invitados={invitados} enlace={conEnlace ? enlace : undefined} />}
      <Modal abierto={listo && !celular} alCerrar={cerrarListo} titulo="Tu grupo está listo" ancho={480}>
        <p>
          {invitados > 0 && `Invitamos a ${invitados} ${invitados === 1 ? 'persona' : 'personas'}. `}
          {conEnlace
            ? `${invitados > 0 ? 'También puedes compartir' : 'Comparte'} el enlace: quien lo tenga puede pedir entrar.`
            : invitados > 0
              ? 'Entran al grupo solo si aceptan.'
              : 'Invita a quien quieras desde «Miembros».'}
        </p>
        {conEnlace && <output className="cw-m-enlace-grande">{enlace}</output>}
        <div className="cw-m-pila-botones">
          {conEnlace && (
            <button
              type="button"
              className="cl-btn cl-btn--bloque"
              onClick={() => void (puedeCompartir() ? compartir(`/g/${enlace.split('/').pop() ?? ''}`, conv.nombre) : copiar(enlace))}
            >
              <Icono nombre={puedeCompartir() ? 'compartir' : 'copiar'} tam={20} />
              {puedeCompartir() ? 'Compartir enlace' : 'Copiar enlace'}
            </button>
          )}
          <button type="button" className={`cl-btn cl-btn--bloque${conEnlace ? ' cl-btn--secundario' : ''}`} onClick={cerrarListo}>
            Ir al grupo
          </button>
        </div>
      </Modal>
      <InvitarAlGrupo abierto={invitar} alCerrar={() => setInvitar(false)} enlace={enlace} grupo={conv.nombre} grupoId={conv.id} miembros={lista.map((m) => m.id)} />
      <ElegirRifa
        abierto={compartirRifa}
        alCerrar={() => setCompartirRifa(false)}
        alElegir={(r) => {
          setCompartirRifa(false);
          void hilo.adjuntar({ tipo: 'rifa', texto: r.nombre, rifaId: r.id }, (idCliente) => repo.compartirRifaEnGrupo(conv.id, r.id, idCliente).then(() => undefined)).then(() => g.recargar());
        }}
      />
    </>
  );
}
