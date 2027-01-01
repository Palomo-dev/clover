'use client';

/** C25 · Conversación uno a uno con un rifador o con un comprador. */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useState, type ReactNode } from 'react';
import {
  avisoBloqueo,
  fecha,
  hora,
  pesos,
  type BoletoConRifa,
  type Conversacion,
  type PerfilComprador,
  type Rifa,
  type Rifador,
  textoTusBoletos,
} from '@clover/datos-compradores';
import { Buscador, Casilla, Chip, Numero } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { Cargando, Esqueleto, Icono } from '@/locales';
import { FotoRifa } from '@/locales/kit';
import { Av, avisar, Confirmar, conPunto, FotoMini, Modal, Sello, sorteaEl } from './comunes';
import {
  AvisoBloqueo,
  Burbuja,
  CabeceraChat,
  conDias,
  FranjaSinEscribir,
  FranjaSinRed,
  Hilo,
  medirPie,
  PanelContexto,
  Redactar,
  useMensajes,
  type MensajeLocal,
} from './chat';
import { claveDe, useHilo, useSilenciar } from './hilo';
import { useAlBloquear, useReportar } from './reportar';
import { AvatarConversacion } from './bandeja';
import { VacioCentro } from './centro';
import { chipInteres, notaPrivacidad } from './perfil-publico';
import { mensajeError } from '../cuenta2026/regalo-piezas';
import { PieSolicitud } from '../cuenta2026/solicitudes';
import { Avatar, Fila, Grupo, NoCargo, NotaIcono, useCelular, Vacio } from './celular';

interface Contexto {
  rifa: Rifa | null;
  rifador: Rifador | null;
  perfil: PerfilComprador | null;
  boletos: BoletoConRifa[];
  bloqueadoPorMi: boolean;
}

const SUGERENCIAS = ['¿Cómo es la entrega?', '¿El premio es nuevo?', '¿Cuándo es el sorteo?'];

/** `conv` puede ser una conversación nueva que aún no existe en el repositorio (eco local). */
export function ChatUnoAUno({ conv: inicial }: { conv: Conversacion }) {
  /** Con el primer mensaje, un chat nuevo recibe su id. */
  const [creado, setCreado] = useState<string>();
  const conv = creado ? { ...inicial, id: creado } : inicial;
  const repo = useRepositorio();
  const router = useRouter();
  const params = useSearchParams();
  const reportar = useReportar();
  const celular = useCelular();
  const { refrescarBandeja } = useMensajes();
  // Es el mismo chat, que ya existe: cambia la dirección sin volver a cargar la conversación.
  const alCrear = useCallback((id: string) => {
    setCreado(id);
    window.history.replaceState(null, '', `/mensajes/${id}`);
  }, []);
  const hilo = useHilo(inicial.id, { alCrear });
  const esRifador = conv.tipo === 'rifador';

  const ctx = useConsulta<Contexto>(
    async (r) => {
      const [ficha, rifador, perfil, boletos, priv] = await Promise.all([
        conv.rifaId ? r.rifa(conv.rifaId).catch(() => null) : Promise.resolve(null),
        esRifador && conv.contraparteId ? r.rifador(conv.contraparteId).catch(() => null) : Promise.resolve(null),
        !esRifador && conv.contraparteId ? r.perfilComprador(conv.contraparteId).catch(() => null) : Promise.resolve(null),
        r.boletos().catch(() => []),
        r.privacidad().catch(() => null),
      ]);
      return {
        rifa: ficha?.rifa ?? null,
        rifador: rifador ?? ficha?.rifador ?? null,
        perfil,
        boletos: boletos.filter((b) => b.rifa.id === conv.rifaId),
        bloqueadoPorMi: Boolean(priv?.bloqueados.some((b) => b.id === conv.contraparteId)),
      };
    },
    [inicial.id],
  );

  const [bloqueadoElegido, setBloqueado] = useState<boolean | null>(null);
  const [preguntaBloquear, setPreguntaBloquear] = useState(params.get('dialogo') === 'bloquear');
  const [reportarTambien, setReportarTambien] = useState(false);
  const [silenciado, alternarSilencio] = useSilenciar(conv);
  const [compartirRifa, setCompartirRifa] = useState(false);
  const [solicitud, setSolicitud] = useState(conv.solicitud);
  const [respondiendo, setRespondiendo] = useState(false);
  useAlBloquear(conv.contraparteId, () => setBloqueado(true));
  const bloqueado = bloqueadoElegido ?? Boolean(ctx.datos?.bloqueadoPorMi);

  const rifa = ctx.datos?.rifa ?? null;
  const rifador = ctx.datos?.rifador ?? null;
  const numeros = ctx.datos?.boletos.map((b) => b.boleto.numero) ?? [];
  const siguen = numeros.length > 1 ? 'Tus boletos siguen vigentes' : numeros.length === 1 ? `${textoTusBoletos(numeros)} sigue vigente` : '';
  const perfilHref = esRifador ? `/rifadores/${conv.contraparteId}?desde=mensajes` : `/compradores/${encodeURIComponent(conv.nombre)}?desde=mensajes`;

  const bloquear = async () => {
    setPreguntaBloquear(false);
    if (!conv.contraparteId) return;
    try {
      await repo.bloquear(conv.contraparteId);
      setBloqueado(true);
      if (solicitud === 'recibida') {
        await repo.responderSolicitudMensaje(conv.id, false).catch(() => undefined);
        setSolicitud(undefined);
        refrescarBandeja();
      }
      if (reportarTambien) reportar('conversacion', conv.id);
    } catch {
      avisar('No pudimos bloquear. Intenta de nuevo.', 'error');
    }
  };
  const desbloquear = async () => {
    if (!conv.contraparteId) return;
    await repo.desbloquear(conv.contraparteId).catch(() => undefined);
    setBloqueado(false);
    avisar(conPunto(`Desbloqueaste a ${conv.nombre}`));
  };

  const responder = async (aceptar: boolean) => {
    setRespondiendo(true);
    try {
      await repo.responderSolicitudMensaje(conv.id, aceptar);
      refrescarBandeja();
      if (aceptar) setSolicitud(undefined);
      else {
        avisar('Quitaste la solicitud.');
        router.push('/mensajes');
      }
    } catch (e) {
      avisar(mensajeError(e, 'No pudimos guardar tu respuesta. Intenta de nuevo.'), 'error');
    } finally {
      setRespondiendo(false);
    }
  };

  const enviar = (texto: string) => {
    void hilo.enviar(texto).then((r) => {
      if (r === 'bloqueado') avisar('No puedes enviar mensajes en esta conversación.', 'error');
    });
  };

  const textoBloqueo = esRifador
    ? `No podrá escribirte.${siguen ? ` ${siguen} y seguirás viendo el canal de la rifa.` : ''}`
    : 'No podrá escribirte, ver tu perfil ni invitarte a grupos. No le avisamos.';

  const mensajes = hilo.todos;
  const mandado = mensajes.some((m) => m.autor === 'yo' && !(m as MensajeLocal).fallido);
  const espera = solicitud === 'enviada' && mandado;
  const comun = ctx.datos?.perfil?.rifas?.find((r) => r.tuTambien)?.nombre;
  const enComun = comun ? `Van por la misma rifa: ${comun}` : ctx.datos?.perfil?.enComun;
  const quien = esRifador ? (conv.verificado ? 'Rifador verificado' : 'Rifador') : solicitud === 'recibida' ? 'Quiere escribirte' : solicitud === 'enviada' ? 'Todavía no te sigue' : celular && !conv.id.startsWith('nueva-') && ctx.datos?.perfil?.esAmigo ? 'Amigos' : 'Comprador';
  // Como en la app, «Visto» va solo en el último que mandó.
  const ultimoMio = mensajes.findLast((m) => m.autor === 'yo');
  const conVisto = (m: MensajeLocal): MensajeLocal => (celular && m.estado === 'visto' && m !== ultimoMio ? { ...m, estado: 'enviado' } : m);
  const vacio = hilo.consulta.estado === 'listo' && mensajes.length === 0;
  const preguntar = () => setPreguntaBloquear(true);
  // Quien todavía no tiene alias propio no tiene perfil: no se ofrece un enlace que no abre.
  const sinPerfil = !esRifador && ctx.estado === 'listo' && !ctx.datos.perfil;

  return (
    <>
      <section className="cw-m-chat" aria-label="Conversación">
        <CabeceraChat
          avatar={<AvatarConversacion c={conv} tam={42} />}
          href={perfilHref}
          silenciado={silenciado}
          nombre={conv.nombre}
          subtitulo={quien}
          opciones={[
            ...(sinPerfil ? [] : [{ texto: 'Ver perfil', icono: 'perfil' as const, alElegir: () => router.push(perfilHref) }]),
            { texto: 'Silenciar', icono: 'silencio', apoyo: 'No te avisamos de mensajes nuevos', activo: silenciado, alElegir: alternarSilencio },
            { texto: 'Reportar conversación', icono: 'reportar', alElegir: () => reportar('conversacion', conv.id) },
            bloqueado
              ? { texto: 'Desbloquear', icono: 'bloquear', alElegir: () => void desbloquear() }
              : {
                  texto: 'Bloquear',
                  icono: 'bloquear',
                  ...(siguen ? { apoyo: siguen } : {}),
                  alElegir: preguntar,
                },
          ]}
        />
        <FranjaSinRed />
        {esRifador && rifa && !(celular && conv.id.startsWith('nueva-')) && <FranjaRifa rifa={rifa} numeros={numeros} />}
        {hilo.consulta.estado === 'error' ? (
          <ErrorHilo titulo="No cargó la conversación" alReintentar={hilo.consulta.recargar} />
        ) : hilo.consulta.estado === 'cargando' ? (
          <EsqueletoHilo />
        ) : (
          <Hilo etiqueta={`Mensajes con ${conv.nombre}`} {...(celular && solicitud ? { clase: 'cs-hilo--arriba' } : {})} cuenta={mensajes.length} enviados={hilo.enviados}>
            {vacio && celular && (
              <div className="cs-escribele">
                <Avatar nombre={conv.nombre} tam={72} rifador={esRifador} verificado={esRifador && Boolean(conv.verificado)} foto={conv.foto ?? null} />
                <h2>Escríbele a {conv.nombre}</h2>
              </div>
            )}
            {solicitud === 'recibida' && enComun && celular ? (
              <NotaIcono menta icono="usuarios">
                {enComun}
              </NotaIcono>
            ) : solicitud === 'recibida' && enComun ? (
              <p className="cw-p-comun cw-m-comun26">
                <Icono nombre="usuarios" tam={20} />
                {enComun}
              </p>
            ) : (
              <p className="cw-m-seguridad">Por tu seguridad, aquí no se comparten teléfonos ni enlaces de pago. Los boletos se compran solo en Clover.</p>
            )}
            {conDias(
              mensajes,
              (m) => (
                <MensajeConAviso
                  key={claveDe(m)}
                  m={conVisto(m)}
                  rifaId={rifa?.id}
                  alReportar={() => reportar('mensaje', m.id)}
                  alReintentar={() => void hilo.enviar(m.original ?? m.texto, m.id)}
                />
              ),
              claveDe,
            )}
            {vacio && celular && esRifador && <p className="cs-para-empezar">Para empezar</p>}
            {solicitud === 'enviada' && (
              <div className="cw-m-llego26" role="status">
                <b>{espera ? 'Le llegó como solicitud' : 'Tu primer mensaje le llega como solicitud'}</b>
                <p>Cuando la acepte, podrán seguir hablando.</p>
              </div>
            )}
          </Hilo>
        )}
        {bloqueado ? (
          <FranjaSinEscribir
            texto={`${conPunto(`Bloqueaste a ${conv.nombre}`)} No puede escribirte.`}
            accion={
              <button type="button" className="cl-btn cl-btn--secundario" onClick={() => void desbloquear()}>
                Desbloquear
              </button>
            }
          />
        ) : solicitud === 'recibida' ? (
          <PieSolicitud
            nombre={conv.nombre}
            ocupado={respondiendo}
            alResponder={(si) => void responder(si)}
            alReportar={() => {
              setReportarTambien(true);
              preguntar();
            }}
          />
        ) : espera ? (
          <p className="cw-m-espera26" ref={medirPie}>Esperando a que {conv.nombre} acepte</p>
        ) : conv.bloqueada || conv.noPuedeEscribir ? (
          <FranjaSinEscribir texto={conv.noPuedeEscribir ?? 'No puedes enviar mensajes en esta conversación.'} />
        ) : (
          <Redactar
            marcador="Escribe un mensaje"
            alEnviar={enviar}
            // En celular, a quien no la sigue primero se le escribe: las fotos y las rifas van cuando acepte, como en la app.
            adjuntar={
              celular && solicitud === 'enviada'
                ? undefined
                : {
                    alElegirFoto: (f) => void hilo.adjuntar({ tipo: 'texto', texto: f.name, imagen: URL.createObjectURL(f) }, (idCliente) => repo.enviarMensaje(conv.id, '', { fotos: [f], idCliente })),
                    alCompartirRifa: () => setCompartirRifa(true),
                  }
            }
            sugerencias={
              vacio && esRifador ? (
                <div className={`cw-m-sugerencias${celular ? ' cs-chips' : ''}`} role="group" aria-label="Para empezar">
                  {!celular && <p>Para empezar</p>}
                  {SUGERENCIAS.map((s) => (
                    <Chip key={s} alPresionar={() => enviar(s)}>
                      {s}
                    </Chip>
                  ))}
                </div>
              ) : undefined
            }
          />
        )}
      </section>

      <PanelContexto titulo={esRifador ? 'Sobre esta conversación' : `Sobre ${conv.nombre}`}>
        <div className="cw-m-tarjeta cw-m-tarjeta--persona">
          <Av
            nombre={conv.nombre}
            tam={76}
            rifador={esRifador}
            verificado={conv.verificado ?? false}
            imagen={conv.foto ?? null}
            {...(ctx.datos?.perfil?.iniciales ? { siglas: ctx.datos.perfil.iniciales } : {})}
          />
          <b>{conv.nombre}</b>
          <small>{esRifador ? (rifador?.verificado ? 'Rifador verificado' : 'Rifador') : (ctx.datos?.perfil?.ciudad ?? 'Comprador')}</small>
          {ctx.datos?.perfil?.intereses && ctx.datos.perfil.intereses.length > 0 && (
            <ul className="cw-p-pildoras">
              {ctx.datos.perfil.intereses.map((i) => (
                <li key={i}>{chipInteres(i)}</li>
              ))}
            </ul>
          )}
          {ctx.datos?.perfil && <small>{notaPrivacidad(ctx.datos.perfil)}</small>}
          {!sinPerfil && (
            <Link className="cl-btn cl-btn--secundario cl-btn--compacto cl-btn--bloque" href={perfilHref}>
              Ver perfil
            </Link>
          )}
        </div>
        {esRifador && ctx.estado === 'cargando' && <Esqueleto alto={240} />}
        {rifa && <TarjetaRifaLado rifa={rifa} numeros={numeros} />}
        {(esRifador || solicitud) && (
          <p className="cw-m-seg">
            <Icono nombre="candado" tam={20} />
            No pagues ni compartas teléfonos por el chat. Los boletos se compran solo en Clover.
          </p>
        )}
      </PanelContexto>

      <Confirmar
        abierto={preguntaBloquear}
        alCerrar={() => setPreguntaBloquear(false)}
        titulo={`¿Bloquear a ${conv.nombre}?`}
        texto={textoBloqueo}
        peligro
        confirmar={{ texto: 'Bloquear', alElegir: () => void bloquear() }}
      >
        <Casilla marcada={reportarTambien} alCambiar={setReportarTambien}>
          Reportar también esta conversación
        </Casilla>
      </Confirmar>
      <ElegirRifa
        abierto={compartirRifa}
        alCerrar={() => setCompartirRifa(false)}
        alElegir={(r) => {
          setCompartirRifa(false);
          void hilo.adjuntar({ tipo: 'rifa', texto: r.nombre, rifaId: r.id }, (idCliente) => repo.enviarMensaje(conv.id, '', { rifaId: r.id, idCliente }));
        }}
      />
    </>
  );
}

/** «$ 80.000 · Sortea 15/01/2027», como en la app. */
export const lineaRifa = (r: Rifa) => (r.estado === 'en_venta' ? `${pesos(r.precioBoleto, r.moneda)} · Sortea ${fecha(r.fechaSorteo)}` : `Ventas cerradas · ${fecha(r.fechaSorteo)}`);

/** Renglón bajo la cabecera con la rifa de la que se habla. */
export function FranjaRifa({ rifa, numeros, titulo = rifa.nombre, detalle }: { rifa: Rifa; numeros: string[]; /** En celular, el canal dice aquí cuándo se sortea. */ titulo?: string; detalle?: string }) {
  const celular = useCelular();
  return (
    <Link className="cw-m-franja" href={`/rifas/${rifa.id}`} aria-label={`Ver la rifa ${rifa.nombre}`}>
      <FotoMini rifa={rifa} />
      <span className="cw-m-fila__texto">
        <b>{titulo}</b>
        <small>{detalle ?? (textoTusBoletos(numeros) || (celular ? lineaRifa(rifa) : `${pesos(rifa.precioBoleto, rifa.moneda)} · ${sorteaEl(rifa)}`))}</small>
      </span>
      <Icono nombre="adelante" tam={20} />
    </Link>
  );
}

/** La rifa en el lateral: foto, fecha, tus números y el sello que sale de sus datos. */
export function TarjetaRifaLado({ rifa, numeros, children }: { rifa: Rifa; numeros: string[]; children?: ReactNode }) {
  return (
    <div className="cw-m-tarjeta">
      <div className="cw-m-tarjeta__foto">
        <FotoRifa rifa={rifa} />
      </div>
      <b>{rifa.nombre}</b>
      <small>{sorteaEl(rifa)}</small>
      {numeros.length > 0 && (
        <p className="cw-m-numeros">
          {numeros.map((n) => (
            <Numero key={n} numero={n} estado="tuyo" estatico />
          ))}
        </p>
      )}
      <Sello rifa={rifa} />
      {children}
      <Link className="cl-btn cl-btn--secundario cl-btn--compacto cl-btn--bloque" href={`/rifas/${rifa.id}`}>
        Ver la rifa
      </Link>
    </div>
  );
}

/** Rifa compartida dentro del hilo. */
export function TarjetaRifaHilo({ rifa }: { rifa: Rifa }) {
  const celular = useCelular();
  return (
    <div className="cw-m-rifa">
      <div className="cw-m-rifa__arriba">
        <FotoMini rifa={rifa} tam={56} />
        <span className="cw-m-fila__texto">
          <b>{rifa.nombre}</b>
          <small>{celular ? lineaRifa(rifa) : rifa.estado === 'en_venta' ? `${pesos(rifa.precioBoleto, rifa.moneda)} · Sortea ${fecha(rifa.fechaSorteo)}` : `Ventas cerradas · Sorteo ${fecha(rifa.fechaSorteo)}`}</small>
        </span>
      </div>
      <Link className="cl-btn cl-btn--compacto cl-btn--bloque" href={`/rifas/${rifa.id}`}>
        Ver la rifa
      </Link>
    </div>
  );
}

/** Mensaje con su aviso debajo cuando la otra persona escribió un dato que ocultamos. */
export function MensajeConAviso({
  m,
  rifaId,
  avatar,
  autor,
  alReportar,
  alReintentar,
  rifas,
}: {
  m: MensajeLocal;
  rifaId?: string;
  avatar?: ReactNode;
  autor?: ReactNode;
  alReportar: () => void;
  alReintentar: () => void;
  rifas?: Record<string, Rifa>;
}) {
  const celular = useCelular();
  if (m.tipo === 'sistema') return <p className="cw-m-sistema">{m.texto}</p>;
  if (m.tipo === 'rifa' && m.rifaId) {
    const r = rifas?.[m.rifaId];
    return (
      <div className={`cw-m-msj${m.autor === 'yo' ? ' is-propia' : ''}`}>
        {autor && <span className={`cw-m-autor cw-m-autor--${celular ? 'rifa' : 'sangria'}`}>{autor}</span>}
        <div className="cw-m-msj__fila">
          {avatar}
          {r ? <TarjetaRifaHilo rifa={r} /> : <RifaPorId id={m.rifaId} />}
        </div>
        <span className="cw-m-hora">{hora(m.fecha)}</span>
      </div>
    );
  }
  const ajeno = m.autor !== 'yo';
  const reporte = (
    <button type="button" className="cl-enlace" onClick={alReportar}>
      Reportar
    </button>
  );
  return (
    <>
      <Burbuja m={m} avatar={avatar} autor={autor} alReportar={alReportar} alReintentar={alReintentar} />
      {ajeno && m.ocultos?.includes('telefono') && <AvisoBloqueo texto="Ocultamos un dato de contacto." acciones={reporte} />}
      {ajeno && m.ocultos?.includes('enlace_pago') && (
        <AvisoBloqueo
          texto={celular ? 'Ocultamos un enlace de pago.' : avisoBloqueo('enlace_pago')}
          acciones={
            <>
              {celular && <>{reporte} </>}
              {rifaId && (
                <Link className="cl-enlace" href={`/rifas/${rifaId}`}>
                  Ver la rifa
                </Link>
              )}{' '}
              {!celular && reporte}
            </>
          }
        />
      )}
    </>
  );
}

function RifaPorId({ id }: { id: string }) {
  const c = useConsulta((r) => r.rifa(id), [id]);
  if (c.estado === 'error') return <span className="cl-burbuja cl-burbuja--ajena">Compartió una rifa que ya no está disponible.</span>;
  return c.datos ? <TarjetaRifaHilo rifa={c.datos.rifa} /> : <Esqueleto alto={132} ancho={320} />;
}

/** «Compartir una rifa» desde la barra de escribir. */
export function ElegirRifa({ abierto, alCerrar, alElegir }: { abierto: boolean; alCerrar: () => void; alElegir: (r: Rifa) => void }) {
  const c = useConsulta(async (r) => (abierto ? r.rifas() : []), [abierto]);
  const [busca, setBusca] = useState('');
  if (useCelular()) {
    const q = busca.trim().toLowerCase();
    const lista = (c.datos ?? []).filter((r) => !q || r.nombre.toLowerCase().includes(q)).slice(0, 6);
    return (
      <Modal abierto={abierto} alCerrar={alCerrar} titulo="Compartir una rifa">
        {c.estado === 'cargando' ? (
          <Cargando etiqueta="Cargando las rifas">
            <Esqueleto alto={72} />
          </Cargando>
        ) : c.estado === 'error' ? (
          <NoCargo titulo="No cargaron las rifas" alReintentar={c.recargar} />
        ) : (
          <div className="cs-elegir">
            <Buscador valor={busca} alCambiar={setBusca} etiqueta="Busca una rifa" />
            {lista.length === 0 ? (
              <Vacio icono="rifas" titulo={q ? 'No encontramos esa rifa' : 'Ahora no hay rifas en venta'} />
            ) : (
              <Grupo suelto>
                {lista.map((r) => (
                  <Fila key={r.id} izquierda={<FotoMini rifa={r} />} titulo={r.nombre} detalle={lineaRifa(r)} sinFlecha alTocar={() => alElegir(r)} />
                ))}
              </Grupo>
            )}
          </div>
        )}
      </Modal>
    );
  }
  return (
    <Modal abierto={abierto} alCerrar={alCerrar} titulo="Compartir una rifa">
      {c.estado === 'cargando' && <Esqueleto alto={72} />}
      <div className="cw-m-elegir">
        {c.datos?.map((r) => (
          <button key={r.id} type="button" className="cw-pop__fila cw-fila-opcion" onClick={() => alElegir(r)}>
            <FotoMini rifa={r} />
            <span className="cw-pop__texto">
              <b>{r.nombre}</b>
              <small>
                {pesos(r.precioBoleto, r.moneda)} · {sorteaEl(r)}
              </small>
            </span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

export function ErrorHilo({ titulo, alReintentar }: { titulo: string; alReintentar: () => void }) {
  return (
    <VacioCentro
      error
      icono="sin-red"
      titulo={titulo}
      texto="Revisa tu conexión. No se perdió ningún mensaje."
      acciones={
        <button type="button" className="cl-btn" onClick={alReintentar}>
          Reintentar
        </button>
      }
    />
  );
}

export function EsqueletoHilo() {
  return (
    <div className="cw-m-hilo">
      <Cargando etiqueta="Cargando la conversación">
        <div className="cw-m-esq">
          {[300, 220, 360, 180, 260].map((ancho, i) => (
            <span key={ancho} className={`cl-esqueleto cw-m-esq__burbuja${i % 2 ? ' is-propia' : ''}`} style={{ width: ancho }} />
          ))}
        </div>
      </Cargando>
    </div>
  );
}
