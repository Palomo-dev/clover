'use client';

/** C28 · Canal de la rifa: publicaciones del rifador (y datos de Clover), solo lectura. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { boletoPrincipal, faltan, fecha, hora, miles, type BoletoConRifa, type Conversacion, type Mensaje, type Rifa, type Rifador } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { Esqueleto, Icono, Responsable } from '@/locales';
import { FotoRifa } from '@/locales/kit';
import { Av, AvatarAsistente } from './comunes';
import { CabeceraChat, FranjaSinRed, Hilo, PanelContexto, textoDia } from './chat';
import { useHilo, useSilenciar } from './hilo';
import { useReportar } from './reportar';
import { AvatarConversacion } from './bandeja';
import { ErrorHilo, EsqueletoHilo, TarjetaRifaLado } from './uno-a-uno';

interface DatosCanal {
  rifa: Rifa;
  rifador: Rifador;
  boletos: BoletoConRifa[];
  conversacionRifador: string | null;
}

export function Canal({ conv }: { conv: Conversacion }) {
  const router = useRouter();
  const reportar = useReportar();
  const hilo = useHilo(conv.id);
  const [silenciado, alternarSilencio] = useSilenciar(conv);
  const d = useConsulta<DatosCanal | null>(
    async (r) => {
      if (!conv.rifaId) return null;
      const [{ rifa, rifador }, boletos, convs] = await Promise.all([r.rifa(conv.rifaId), r.boletos().catch(() => []), r.conversaciones().catch(() => [])]);
      return {
        rifa,
        rifador,
        boletos: boletos.filter((b) => b.rifa.id === rifa.id),
        conversacionRifador: convs.find((c) => c.tipo === 'rifador' && c.contraparteId === rifador.id)?.id ?? null,
      };
    },
    [conv.id],
  );
  const datos = d.datos;
  const rifa = datos?.rifa;
  const principal = boletoPrincipal(datos?.boletos ?? []);
  const enVenta = rifa?.estado === 'en_venta';
  const ahora = new Date();

  const rifadorId = datos?.rifador.id;
  const escribirle = datos ? (datos.conversacionRifador ? `/mensajes/${datos.conversacionRifador}` : `/mensajes/nueva?rifador=${datos.rifador.id}`) : null;

  return (
    <>
      <section className="cw-m-chat" aria-label="Canal">
        <CabeceraChat
          avatar={<AvatarConversacion c={conv} tam={42} />}
          nombre={conv.nombre}
          silenciado={silenciado}
          {...(rifa ? { href: `/rifas/${rifa.id}` } : {})}
          subtitulo={`Canal${datos ? ` · ${datos.rifador.nombre}` : ''}`}
          textoPanel="Sobre esta rifa"
          opciones={[
            { texto: 'Silenciar', icono: 'silencio', apoyo: 'Igual te avisamos el resultado del sorteo', activo: silenciado, alElegir: alternarSilencio },
            ...(rifa ? [{ texto: 'Ver la rifa', icono: 'rifas' as const, alElegir: () => router.push(`/rifas/${rifa.id}`) }] : []),
            ...(rifadorId ? [{ texto: 'Ver perfil del rifador', icono: 'perfil' as const, alElegir: () => router.push(`/rifadores/${rifadorId}?desde=mensajes`) }] : []),
            { texto: 'Reportar canal', icono: 'reportar', alElegir: () => reportar('conversacion', conv.id) },
          ]}
        />
        <FranjaSinRed />
        {hilo.consulta.estado === 'error' || d.estado === 'error' ? (
          <ErrorHilo
            titulo="No cargó el canal"
            alReintentar={() => {
              hilo.consulta.recargar();
              d.recargar();
            }}
          />
        ) : hilo.consulta.estado === 'cargando' ? (
          <EsqueletoHilo />
        ) : (
          <Hilo etiqueta="Publicaciones del canal" rol="feed" clase="cw-m-hilo--canal" cuenta={hilo.todos.length}>
            <p className="cw-m-seguridad">Estás aquí porque compraste un boleto. Solo {datos?.rifador.nombre ?? 'el rifador'} publica.</p>
            {hilo.todos.length === 0 && <p className="cw-m-seguridad">Todavía no hay novedades. Aquí verás lo que publique sobre esta rifa.</p>}
            {hilo.todos.map((m) => (
              <Publicacion key={m.id} m={m} rifa={rifa} rifador={datos?.rifador} ahora={ahora} />
            ))}
          </Hilo>
        )}
        <div className="cw-m-pie-canal">
          <p>Canal de solo lectura</p>
          <div>
            {escribirle && (
              <Link className="cl-btn cl-btn--secundario" href={escribirle}>
                Escribirle
              </Link>
            )}
            {principal ? (
              <Link className="cl-btn" href={`/boletos/${principal.boleto.id}`}>
                {datos && datos.boletos.length > 1 ? 'Ver mis boletos' : 'Ver mi boleto'}
              </Link>
            ) : (
              rifa && (
                <Link className="cl-btn" href={`/rifas/${rifa.id}`}>
                  Ver la rifa
                </Link>
              )
            )}
          </div>
        </div>
      </section>

      <PanelContexto titulo="Sobre esta rifa">
        {d.estado === 'cargando' && <Esqueleto alto={240} />}
        {rifa && (
          <>
            <TarjetaRifaLado rifa={rifa} numeros={datos?.boletos.map((b) => b.boleto.numero) ?? []} />
            <div className="cw-m-tarjeta">
              <small>{enVenta ? 'Vendido' : rifa.estado === 'sorteo_pendiente' ? 'Ventas cerradas' : rifa.estado === 'sorteada' ? 'Sorteada' : 'Cancelada'}</small>
              <Vendido rifa={rifa} conCifra />
              {enVenta && <Responsable />}
            </div>
          </>
        )}
      </PanelContexto>
    </>
  );
}

const porciento = (r: Rifa) => (r.cantidadBoletos > 0 ? Math.floor((r.vendidos / r.cantidadBoletos) * 100) : 0);

/** Barra de ventas: «640 vendidos de 1.000» en el hilo; «64 %» y «640 de 1.000 boletos» en el lateral. */
function Vendido({ rifa, conCifra }: { rifa: Rifa; conCifra?: boolean }) {
  const pct = porciento(rifa);
  return (
    <div className="cw-m-vendido">
      {conCifra && <b>{pct} %</b>}
      <div className="cl-progreso">
        <div
          className="cl-progreso__barra"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label={`${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} boletos vendidos`}
        >
          <span style={{ ['--valor' as string]: `${pct}%` }} />
        </div>
      </div>
      <small>{conCifra ? `${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} boletos` : `${miles(rifa.vendidos)} vendidos de ${miles(rifa.cantidadBoletos)}`}</small>
    </div>
  );
}

function Publicacion({ m, rifa, rifador, ahora }: { m: Mensaje; rifa?: Rifa; rifador?: Rifador; ahora: Date }) {
  const deClover = m.autor === 'sistema';
  const porSortear = rifa && Date.parse(rifa.fechaSorteo) > ahora.getTime();
  const progreso = deClover && rifa && /vendid/.test(m.texto) && rifa.estado === 'en_venta';
  const recordatorio = m.titulo && /sorteo/i.test(m.titulo) && porSortear;
  // La póliza solo se enlaza si esta rifa la tiene.
  const poliza = m.titulo && /p[oó]liza/i.test(m.titulo) && rifa?.garantias.polizaVigente && !rifa.garantias.respaldo;
  const autor = deClover ? 'Clover' : (m.nombreAutor ?? rifador?.nombre ?? '');
  const esHoy = fecha(m.fecha) === fecha(ahora);
  return (
    <article className="cw-m-pub">
      <header>
        {deClover ? <AvatarAsistente tam={36} /> : <Av nombre={autor} tam={36} rifador verificado={rifador?.verificado ?? false} imagen={rifador?.foto ?? null} />}
        <span className="cw-m-fila__texto">
          <b>
            {autor}
            {deClover && <span className="cw-m-pub__dato">Dato de Clover</span>}
          </b>
          <time dateTime={m.fecha}>{esHoy ? `Hoy · ${hora(m.fecha)}` : textoDia(m.fecha)}</time>
        </span>
      </header>
      {m.titulo && <h3>{m.titulo}</h3>}
      <p>{m.texto}</p>
      {m.videoId && (
        <Link className="cw-m-pub__video" href={`/descubrir?v=${m.videoId}`} aria-label={`Ver el video: ${m.texto}`}>
          {rifa && <FotoRifa rifa={rifa} />}
          <span>
            <Icono nombre="reproducir" />
          </span>
        </Link>
      )}
      {recordatorio && rifa && (
        <span className="cw-m-pub__faltan">
          <Icono nombre="reloj" tam={16} />
          Faltan {faltan(ahora, rifa.fechaSorteo)}
        </span>
      )}
      {progreso && <Vendido rifa={rifa} />}
      {poliza && (
        <Link className="cl-enlace" href={`/rifas/${rifa.id}/garantias`}>
          Ver la póliza
        </Link>
      )}
    </article>
  );
}
