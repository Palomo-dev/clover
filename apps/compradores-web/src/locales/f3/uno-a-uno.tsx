'use client';

/** C25 · Conversación uno a uno con un rifador o con un comprador. */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import {
  avisoBloqueo,
  fechaHora,
  hora,
  miles,
  type BoletoConRifa,
  type Conversacion,
  type PerfilComprador,
  type Rifa,
  type Rifador,
} from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { Cargando, Esqueleto, ErrorCarga, Icono, Responsable } from '@/locales';
import { avisar, Confirmar, Foto, iniciales, Insignia, MenuMas, Modal, SelloRes, TarjetaChatRifa, TarjetaRifa } from './comunes';
import {
  AvisoBloqueo,
  BotonIcono,
  Burbuja,
  CabeceraChat,
  conDias,
  FranjaSinEscribir,
  Hilo,
  PanelContexto,
  Redactar,
  type MensajeLocal,
} from './chat';
import { useHilo } from './hilo';
import { useReportar } from './reportar';
import { AvatarConversacion } from './bandeja';
import { chipInteres, notaPrivacidad } from './perfil-publico';

interface Contexto {
  rifa: Rifa | null;
  rifador: Rifador | null;
  perfil: PerfilComprador | null;
  boleto: BoletoConRifa | null;
  bloqueadoPorMi: boolean;
}

const SUGERENCIAS = ['¿Cómo es la entrega?', '¿El premio es nuevo?', '¿Cuándo es el sorteo?'];

/** `conv` puede ser una conversación nueva que aún no existe en el repositorio (eco local). */
export function ChatUnoAUno({ conv, nueva }: { conv: Conversacion; nueva?: boolean }) {
  const repo = useRepositorio();
  const router = useRouter();
  const params = useSearchParams();
  const reportar = useReportar();
  const hilo = useHilo(conv.id, { soloLocal: nueva });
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
        boleto: boletos.find((b) => b.rifa.id === conv.rifaId) ?? null,
        bloqueadoPorMi: Boolean(priv?.bloqueados.some((b) => b.id === conv.contraparteId)),
      };
    },
    [conv.id],
  );

  const [bloqueadoElegido, setBloqueado] = useState<boolean | null>(null);
  const [preguntaBloquear, setPreguntaBloquear] = useState(params.get('dialogo') === 'bloquear');
  const [reportarTambien, setReportarTambien] = useState(false);
  const [silenciado, setSilenciado] = useState(false);
  const [compartirRifa, setCompartirRifa] = useState(false);
  const bloqueado = bloqueadoElegido ?? Boolean(ctx.datos?.bloqueadoPorMi);

  const rifa = ctx.datos?.rifa ?? null;
  const rifador = ctx.datos?.rifador ?? null;
  const boleto = ctx.datos?.boleto ?? null;
  const perfilHref = esRifador ? `/rifadores/${conv.contraparteId}?desde=mensajes` : `/compradores/${encodeURIComponent(conv.nombre)}?desde=mensajes`;

  const bloquear = async () => {
    setPreguntaBloquear(false);
    if (!conv.contraparteId) return;
    try {
      await repo.bloquear(conv.contraparteId);
      setBloqueado(true);
      avisar(`Bloqueaste a ${conv.nombre}.`);
      if (reportarTambien) reportar('conversacion', conv.id);
    } catch {
      avisar('No pudimos bloquear. Intenta de nuevo.', 'error');
    }
  };
  const desbloquear = async () => {
    if (!conv.contraparteId) return;
    await repo.desbloquear(conv.contraparteId).catch(() => undefined);
    setBloqueado(false);
    avisar(`Desbloqueaste a ${conv.nombre}.`);
  };

  const enviar = (texto: string) => {
    void hilo.enviar(texto).then((r) => {
      if (r === 'bloqueado') avisar('No puedes enviar mensajes en esta conversación.', 'error');
    });
  };

  const textoBloqueo = esRifador
    ? `No podrá escribirte.${boleto ? ` Tu boleto ${boleto.boleto.numero} sigue vigente y seguirás viendo el canal de la rifa.` : ''}`
    : 'No podrá escribirte, ver tu perfil ni invitarte a grupos. No le avisamos.';

  const mensajes = hilo.todos;
  const vacio = hilo.consulta.estado === 'listo' && mensajes.length === 0;

  return (
    <>
      <section className="cw-conversacion" aria-label="Conversación">
        <CabeceraChat
          avatar={<AvatarConversacion c={conv} tam="s" />}
          href={perfilHref}
          silenciado={silenciado}
          nombre={
            <>
              {conv.nombre}
              {conv.verificado && <Insignia decorativo={esRifador} />}
            </>
          }
          subtitulo={esRifador ? <span className="cl-pie cl-texto-2">Rifador verificado</span> : undefined}
          acciones={
            <>
              <BotonIcono icono="reportar" etiqueta="Reportar" alElegir={() => reportar('conversacion', conv.id)} />
              <BotonIcono icono="bloquear" etiqueta="Bloquear" alElegir={() => setPreguntaBloquear(true)} />
              <MenuMas
                opciones={[
                  { texto: 'Ver perfil', alElegir: () => router.push(perfilHref) },
                  { texto: 'Silenciar', alElegir: () => setSilenciado((s) => !s) },
                ]}
              />
            </>
          }
        />
        {esRifador && rifa && (
          <div className="cw-franja-rifa cw-f3-franja">
            <Foto icono="premio" tam={16} />
            <span className="cw-f3-corta">
              {rifa.nombre}
              {boleto && (
                <>
                  {' · Tu boleto '}
                  <span className="cw-f3-mono">{boleto.boleto.numero}</span>
                </>
              )}
            </span>
            <Link className="cl-btn cl-btn--texto" href={`/rifas/${rifa.id}`}>
              Ver la rifa
            </Link>
          </div>
        )}
        {hilo.consulta.estado === 'error' ? (
          <div className="cw-vacio-centro">
            <ErrorCarga titulo="No pudimos cargar la conversación." alReintentar={hilo.consulta.recargar} />
          </div>
        ) : hilo.consulta.estado === 'cargando' ? (
          <EsqueletoHilo />
        ) : (
          <Hilo etiqueta={`Mensajes con ${conv.nombre}`} cuenta={mensajes.length}>
            <p className="cw-f3-seguridad">
              <Icono nombre="candado" />
              Por tu seguridad, aquí no se comparten teléfonos ni enlaces de pago. Los boletos se compran solo en Clover.
            </p>
            {vacio && (
              <div className="cw-f3-vacio cw-f3-vacio--hilo">
                <span className="cl-icono-caja cl-icono-caja--l">
                  <Icono nombre="mensajes" />
                </span>
                <p className="cl-cuerpo">Escríbele a {conv.nombre} sobre esta rifa.</p>
              </div>
            )}
            {conDias(
              mensajes,
              (m) => (
                <MensajeConAviso
                  key={m.id}
                  m={m}
                  rifaId={rifa?.id}
                  alReportar={() => reportar('mensaje', m.id)}
                  alReintentar={() => void hilo.enviar(m.original ?? m.texto, m.id)}
                />
              ),
              (m) => m.id,
            )}
          </Hilo>
        )}
        {bloqueado ? (
          <FranjaSinEscribir
            texto={`Bloqueaste a ${conv.nombre}. No puede escribirte.`}
            accion={
              <button type="button" className="cl-btn cl-btn--texto" onClick={() => void desbloquear()}>
                Desbloquear
              </button>
            }
          />
        ) : conv.bloqueada ? (
          <FranjaSinEscribir texto="No puedes enviar mensajes en esta conversación." />
        ) : (
          <>
            {vacio && (
              <div className="cw-f3-sugerencias" role="group" aria-label="Sugerencias">
                {SUGERENCIAS.map((s) => (
                  <button key={s} type="button" className="cl-chip" onClick={() => enviar(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
            <Redactar
              marcador="Escribe un mensaje"
              alEnviar={enviar}
              adjuntar={{
                alElegirFoto: (f) => hilo.agregar({ autor: 'yo', tipo: 'texto', texto: f.name, imagen: URL.createObjectURL(f), estado: 'enviado' }),
                alCompartirRifa: () => setCompartirRifa(true),
              }}
            />
          </>
        )}
      </section>

      {esRifador ? (
        <PanelContexto titulo="Sobre esta rifa">
          {ctx.estado === 'cargando' && <Esqueleto alto={240} />}
          {rifa && (
            <>
              <TarjetaRifa rifa={rifa} progresoCorto tuBoleto={boleto?.boleto.numero} />
              <SelloRes rifa={rifa} />
              <Link className="cl-btn cl-btn--bloque" href={`/rifas/${rifa.id}`}>
                Ver la rifa
              </Link>
              {rifa.estado === 'en_venta' && <Responsable />}
            </>
          )}
          {rifador && (
            <div className="cw-f3-rifador">
              <p className="cl-rotulo">Rifador</p>
              <div className="cw-f3-fila">
                <span className="cl-avatar cl-avatar--rifador" aria-hidden="true">
                  {iniciales(rifador.nombre)}
                </span>
                <div className="cw-f3-pila" style={{ gap: 0 }}>
                  <b className="cw-f3-fila" style={{ gap: 6 }}>
                    {rifador.nombre}
                    {rifador.verificado && <Insignia />}
                  </b>
                  <span className="cl-pie cl-texto-2">
                    {rifador.ciudad} · En Clover desde <span className="cw-f3-mono">{rifador.enCloverDesde}</span>
                  </span>
                </div>
              </div>
              <div className="cl-perfil__cifras">
                <div>
                  <b>{miles(rifador.rifasRealizadas)}</b>
                  <span>rifas realizadas</span>
                </div>
                <div>
                  <b>{miles(rifador.premiosEntregados)}</b>
                  <span>premios entregados</span>
                </div>
                <div>
                  <b>{miles(rifador.seguidores)}</b>
                  <span>seguidores</span>
                </div>
              </div>
              <Link className="cl-btn cl-btn--texto cw-f3-plano" href={perfilHref} style={{ alignSelf: 'flex-start' }}>
                Ver perfil
              </Link>
            </div>
          )}
        </PanelContexto>
      ) : (
        <PanelContexto titulo={conv.nombre}>
          {ctx.datos?.perfil && <PanelComprador perfil={ctx.datos.perfil} href={perfilHref} alBloquear={() => setPreguntaBloquear(true)} />}
        </PanelContexto>
      )}

      <Confirmar
        abierto={preguntaBloquear}
        alCerrar={() => setPreguntaBloquear(false)}
        titulo={`¿Bloquear a ${conv.nombre}?`}
        texto={textoBloqueo}
        confirmar={{ texto: 'Bloquear', alElegir: () => void bloquear() }}
      >
        <label className="cl-casilla">
          <input type="checkbox" checked={reportarTambien} onChange={(e) => setReportarTambien(e.target.checked)} />
          <span className="cl-casilla__texto">Reportar también esta conversación</span>
        </label>
      </Confirmar>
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

/** Mensaje con su Aviso de bloqueo debajo cuando el rifador escribió un dato que ocultamos. */
export function MensajeConAviso({
  m,
  rifaId,
  autor,
  alReportar,
  alReintentar,
  rifas,
}: {
  m: MensajeLocal;
  rifaId?: string;
  autor?: ReactNode;
  alReportar: () => void;
  alReintentar: () => void;
  rifas?: Record<string, Rifa>;
}) {
  if (m.tipo === 'sistema') return <p className="cw-f3-sistema">{m.texto}</p>;
  if (m.tipo === 'rifa' && m.rifaId) {
    const r = rifas?.[m.rifaId];
    return (
      <div className={`cw-f3-msj cw-f3-msj--ancha${m.autor === 'yo' ? ' cw-f3-msj--propia' : ''}`}>
        {autor}
        {r ? <TarjetaChatRifa rifa={r} /> : <RifaPorId id={m.rifaId} />}
        <span className="cw-f3-hora">{hora(m.fecha)}</span>
      </div>
    );
  }
  const ajeno = m.autor !== 'yo';
  return (
    <>
      <Burbuja m={m} autor={autor} alReportar={alReportar} alReintentar={alReintentar} />
      {ajeno && m.ocultos?.includes('telefono') && <AvisoBloqueo texto={avisoBloqueo('telefono')} />}
      {ajeno && m.ocultos?.includes('enlace_pago') && (
        <AvisoBloqueo
          texto={avisoBloqueo('enlace_pago')}
          acciones={
            <>
              {rifaId && (
                <Link className="cl-btn cl-btn--texto cw-f3-plano" href={`/rifas/${rifaId}`}>
                  Ver la rifa
                </Link>
              )}
              <button type="button" className="cl-btn cl-btn--texto cw-f3-plano" onClick={alReportar}>
                Reportar
              </button>
            </>
          }
        />
      )}
    </>
  );
}

function RifaPorId({ id }: { id: string }) {
  const c = useConsulta((r) => r.rifa(id), [id]);
  return c.datos ? <TarjetaChatRifa rifa={c.datos.rifa} /> : <Esqueleto alto={132} ancho={480} />;
}

function PanelComprador({ perfil, href, alBloquear }: { perfil: PerfilComprador; href: string; alBloquear: () => void }) {
  const reportar = useReportar();
  return (
    <>
      <div className="cw-f3-fila">
        <span className="cl-avatar cw-f3-avatar-56" aria-hidden="true">
          {perfil.iniciales}
        </span>
        <b className="cl-cuerpo-fuerte">{perfil.alias}</b>
      </div>
      {perfil.intereses && perfil.intereses.length > 0 && (
        <div className="cl-chips cw-f3-chips-lectura">
          {perfil.intereses.map((i) => (
            <span key={i} className="cl-chip">
              {chipInteres(i)}
            </span>
          ))}
        </div>
      )}
      <p className="cw-f3-nota">
        <Icono nombre="candado" />
        {notaPrivacidad(perfil)}
      </p>
      <div className="cl-grupo-botones" style={{ gap: 16 }}>
        <Link className="cl-btn cl-btn--texto cw-f3-plano" href={href}>
          Ver perfil
        </Link>
        <button type="button" className="cl-btn cl-btn--texto cw-f3-plano" onClick={alBloquear}>
          Bloquear
        </button>
        <button type="button" className="cl-btn cl-btn--texto cw-f3-plano" onClick={() => reportar('perfil', perfil.id)}>
          Reportar
        </button>
      </div>
    </>
  );
}

/** «Compartir una rifa» desde la Barra de escritura. */
export function ElegirRifa({ abierto, alCerrar, alElegir }: { abierto: boolean; alCerrar: () => void; alElegir: (r: Rifa) => void }) {
  const c = useConsulta(async (r) => (abierto ? r.rifas() : []), [abierto]);
  return (
    <Modal abierto={abierto} alCerrar={alCerrar} titulo="Compartir una rifa">
      {c.estado === 'cargando' && <Esqueleto alto={72} />}
      {c.datos?.map((r) => (
        <button key={r.id} type="button" className="cw-f3-compacta cw-f3-compacta--boton" onClick={() => alElegir(r)}>
          <Foto />
          <span className="cw-f3-pila" style={{ gap: 2, textAlign: 'left' }}>
            <span className="cl-cuerpo-fuerte">{r.nombre}</span>
            <span className="cl-pie cl-texto-2">{fechaHora(r.fechaSorteo)}</span>
          </span>
          <span />
        </button>
      ))}
    </Modal>
  );
}

export function EsqueletoHilo() {
  return (
    <div className="cw-conversacion__hilo cw-f3-hilo">
      <Cargando etiqueta="Cargando la conversación">
        <div className="cw-f3-pila" style={{ gap: 16 }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`cw-f3-msj${i % 2 ? ' cw-f3-msj--propia' : ''}`}>
              <span className="cl-esqueleto" style={{ width: i % 2 ? 220 : 320, height: 48, borderRadius: 16 }} />
            </div>
          ))}
        </div>
      </Cargando>
    </div>
  );
}
