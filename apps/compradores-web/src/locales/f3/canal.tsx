'use client';

/** C28 · Canal de la rifa: publicaciones del rifador (y datos de Clover), solo lectura. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  fechaHora,
  nombreLoteria,
  pesos,
  type BoletoConRifa,
  type Conversacion,
  type Mensaje,
  type Rifa,
  type Rifador,
} from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { Esqueleto, ErrorCarga, Icono, Progreso, Responsable } from '@/locales';
import { avisar, AvatarAsistente, diasHasta, Foto, iniciales, Insignia, MenuMas, SelloRes, TarjetaRifa } from './comunes';
import { BotonIcono, CabeceraChat, Hilo, PanelContexto } from './chat';
import { useHilo } from './hilo';
import { useReportar } from './reportar';
import { AvatarConversacion } from './bandeja';
import { EsqueletoHilo } from './uno-a-uno';

interface DatosCanal {
  rifa: Rifa;
  rifador: Rifador;
  boleto: BoletoConRifa | null;
  conversacionRifador: string | null;
}

const ETIQUETA_ESTADO: Record<Rifa['estado'], { texto: string; clase: string }> = {
  en_venta: { texto: 'En venta', clase: 'cl-etiqueta--activa' },
  sorteo_pendiente: { texto: 'Sorteo pendiente', clase: 'cl-etiqueta--pendiente' },
  sorteada: { texto: 'Sorteada', clase: 'cl-etiqueta--neutra' },
  cancelada: { texto: 'Cancelada', clase: 'cl-etiqueta--neutra' },
};

export function Canal({ conv }: { conv: Conversacion }) {
  const router = useRouter();
  const reportar = useReportar();
  const hilo = useHilo(conv.id);
  const [silenciado, setSilenciado] = useState(false);
  const d = useConsulta<DatosCanal | null>(
    async (r) => {
      if (!conv.rifaId) return null;
      const [{ rifa, rifador }, boletos, convs] = await Promise.all([r.rifa(conv.rifaId), r.boletos().catch(() => []), r.conversaciones().catch(() => [])]);
      return {
        rifa,
        rifador,
        boleto: boletos.find((b) => b.rifa.id === rifa.id) ?? null,
        conversacionRifador: convs.find((c) => c.tipo === 'rifador' && c.contraparteId === rifador.id)?.id ?? null,
      };
    },
    [conv.id],
  );
  const datos = d.datos;
  const rifa = datos?.rifa;
  const enVenta = rifa?.estado === 'en_venta';
  const ahora = new Date();

  const silenciar = () => {
    if (!silenciado) avisar('Silenciaste este canal. Igual te avisamos del resultado del sorteo.', 'info');
    setSilenciado((s) => !s);
  };

  return (
    <>
      <section className="cw-conversacion" aria-label="Canal">
        <CabeceraChat
          avatar={<AvatarConversacion c={conv} tam="s" />}
          nombre={conv.nombre}
          silenciado={silenciado}
          href={rifa ? `/rifas/${rifa.id}` : undefined}
          subtitulo={<span className="cl-pie cl-texto-2">Canal · {datos?.rifador.nombre ?? ''}</span>}
          acciones={
            <>
              <BotonIcono icono={silenciado ? 'silencio' : 'notificaciones'} etiqueta={silenciado ? 'Quitar el silencio' : 'Silenciar'} alElegir={silenciar} />
              <BotonIcono icono="reportar" etiqueta="Reportar el canal" alElegir={() => reportar('conversacion', conv.id)} />
              <MenuMas
                opciones={[
                  { texto: 'Ver perfil del rifador', alElegir: () => datos && router.push(`/rifadores/${datos.rifador.id}?desde=mensajes`) },
                ]}
              />
            </>
          }
        />
        {rifa && (
          <div className="cw-franja-rifa cw-f3-franja">
            <Foto tam={16} />
            <span className="cw-f3-corta cl-pie">
              Premio de <span className="cw-f3-mono">{pesos(rifa.valorPremio)}</span> · Sorteo{' '}
              <span className="cw-f3-mono">{fechaHora(rifa.fechaSorteo)}</span> · {nombreLoteria(rifa.loteria)}
            </span>
            {datos?.boleto && (
              <span className="cw-f3-franja__lado">
                Tu boleto: <span className="cw-f3-mono">{datos.boleto.boleto.numero}</span>
              </span>
            )}
          </div>
        )}
        {hilo.consulta.estado === 'error' || d.estado === 'error' ? (
          <div className="cw-vacio-centro">
            <ErrorCarga
              titulo="No pudimos cargar el canal."
              alReintentar={() => {
                hilo.consulta.recargar();
                d.recargar();
              }}
            />
          </div>
        ) : hilo.consulta.estado === 'cargando' ? (
          <EsqueletoHilo />
        ) : (
          <Hilo etiqueta="Publicaciones del canal" rol="feed" clase="cw-f3-hilo--canal" cuenta={hilo.todos.length}>
            <p className="cw-f3-sistema" style={{ maxWidth: 560 }}>
              Estás en este canal porque compraste un boleto. Solo {datos?.rifador.nombre ?? 'el rifador'} publica aquí.
            </p>
            {hilo.todos.length === 0 && (
              <div className="cw-f3-vacio cw-f3-vacio--hilo">
                <p className="cl-cuerpo cl-texto-2">
                  Aún no hay novedades. Aquí verás lo que publique {datos?.rifador.nombre ?? 'el rifador'} sobre esta rifa.
                </p>
              </div>
            )}
            {hilo.todos.map((m) => (
              <Publicacion key={m.id} m={m} rifa={rifa} rifador={datos?.rifador} ahora={ahora} />
            ))}
          </Hilo>
        )}
        <div className="cw-f3-pie-canal">
          <div className="cw-f3-fila">
            <span className="cw-f3-nota" style={{ alignItems: 'center' }}>
              <Icono nombre="candado" />
              Canal de solo lectura.
            </span>
            <span style={{ marginLeft: 'auto' }} className="cw-f3-fila">
              {datos?.conversacionRifador && (
                <Link className="cl-btn cl-btn--texto" href={`/mensajes/${datos.conversacionRifador}`}>
                  Escribirle al rifador
                </Link>
              )}
              {rifa &&
                (enVenta || !datos?.boleto ? (
                  <Link className="cl-btn" href={`/rifas/${rifa.id}`}>
                    Ver la rifa
                  </Link>
                ) : (
                  <Link className="cl-btn" href={`/boletos/${datos.boleto.boleto.id}`}>
                    Ver mi boleto
                  </Link>
                ))}
            </span>
          </div>
          {enVenta && <Responsable />}
        </div>
      </section>

      <PanelContexto titulo="Sobre esta rifa">
        {d.estado === 'cargando' && <Esqueleto alto={240} />}
        {rifa && (
          <>
            <TarjetaRifa
              rifa={rifa}
              progresoCorto
              etiqueta={
                <span className={`cl-etiqueta ${ETIQUETA_ESTADO[rifa.estado].clase}`} style={{ alignSelf: 'flex-start' }}>
                  {ETIQUETA_ESTADO[rifa.estado].texto}
                </span>
              }
            />
            <div className="cw-f3-pila" style={{ gap: 4 }}>
              {Date.parse(rifa.fechaSorteo) > ahora.getTime() && (
                <span className="cl-cuenta">
                  <Icono nombre="reloj" tam={20} />
                  Faltan {diasHasta(ahora, rifa.fechaSorteo)}
                </span>
              )}
              <p className="cl-dato">
                Sorteo {fechaHora(rifa.fechaSorteo)}
                <br />
                {nombreLoteria(rifa.loteria)}
              </p>
              {enVenta && <p className="cl-pie cl-texto-2">Las ventas cierran el {fechaHora(rifa.cierreVentas).replace(' · ', ' a las ')}.</p>}
            </div>
            <SelloRes rifa={rifa} />
            {datos?.boleto && (
              <Link className="cw-f3-boleto" href={`/boletos/${datos.boleto.boleto.id}`}>
                <span className="cw-f3-boleto__numero">{datos.boleto.boleto.numero}</span>
                <span className="cl-cuerpo">Tu boleto</span>
                <span className={`cl-etiqueta ${datos.boleto.boleto.estado === 'ganador' ? 'cl-etiqueta--ganador' : ETIQUETA_ESTADO[rifa.estado].clase}`}>
                  {datos.boleto.boleto.estado === 'ganador' ? 'Ganador' : ETIQUETA_ESTADO[rifa.estado].texto}
                </span>
              </Link>
            )}
          </>
        )}
      </PanelContexto>
    </>
  );
}

function Publicacion({ m, rifa, rifador, ahora }: { m: Mensaje; rifa?: Rifa; rifador?: Rifador; ahora: Date }) {
  const deClover = m.autor === 'sistema';
  const progreso = deClover && rifa && /vendid/.test(m.texto) && rifa.estado === 'en_venta';
  const recordatorio = m.titulo && /sorteo/i.test(m.titulo) && rifa && Date.parse(rifa.fechaSorteo) > ahora.getTime();
  const poliza = m.titulo && /p[oó]liza/i.test(m.titulo) && rifa;
  return (
    <article className="cw-f3-publicacion">
      <div className="cw-f3-publicacion__autor">
        {deClover ? (
          <>
            <AvatarAsistente tam={24} />
            Clover
            <span className="cl-etiqueta">Dato de Clover</span>
          </>
        ) : (
          <>
            <span className="cl-avatar cw-f3-avatar-24 cl-avatar--rifador" aria-hidden="true">
              {iniciales(m.nombreAutor ?? rifador?.nombre ?? '')}
            </span>
            {m.nombreAutor ?? rifador?.nombre}
            {rifador?.verificado && <Insignia />}
          </>
        )}
        <time className="cw-f3-hora" dateTime={m.fecha}>
          {fechaHora(m.fecha)}
        </time>
      </div>
      {m.videoId ? (
        <Link className="cw-f3-publicacion__video" href={`/descubrir?v=${m.videoId}`}>
          <Foto icono="reproducir" />
          <div className="cw-f3-pila">
            <h3 className="cl-cuerpo-fuerte">{m.texto}</h3>
            {rifa && <span className="cw-f3-res">{rifa.garantias.autorizacion}</span>}
          </div>
        </Link>
      ) : (
        <>
          {m.titulo && <h3 className="cl-cuerpo-fuerte">{m.titulo}</h3>}
          <p className="cl-cuerpo">{m.texto}</p>
        </>
      )}
      {recordatorio && (
        <span className="cl-cuenta">
          <Icono nombre="reloj" tam={20} />
          Faltan {diasHasta(ahora, rifa.fechaSorteo)}
        </span>
      )}
      {progreso && <Progreso vendidos={rifa.vendidos} total={rifa.cantidadBoletos} />}
      {poliza && (
        <Link className="cl-btn cl-btn--texto cw-f3-plano" href={`/rifas/${rifa.id}/garantias`} style={{ alignSelf: 'flex-start' }}>
          Ver la póliza
        </Link>
      )}
    </article>
  );
}
