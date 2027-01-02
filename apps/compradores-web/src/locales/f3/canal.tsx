'use client';

/** C28 · Canal de la rifa: publicaciones del rifador (y datos de Clover), solo lectura. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { anchoAvance, boletoPrincipal, faltan, fecha, hora, miles, porcentaje, textoPorcentaje, textoTusBoletos, type BoletoConRifa, type Conversacion, type Mensaje, type Rifa, type Rifador } from '@clover/datos-compradores';
import { Etiqueta } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { Esqueleto, Icono, Responsable } from '@/locales';
import { FotoRifa } from '@/locales/kit';
import { Av, AvatarAsistente } from './comunes';
import { CabeceraChat, FranjaSinRed, Hilo, medirPie, PanelContexto, textoDia } from './chat';
import { useHilo, useSilenciar } from './hilo';
import { useReportar } from './reportar';
import { AvatarConversacion } from './bandeja';
import { ErrorHilo, EsqueletoHilo, FranjaRifa, TarjetaRifaLado } from './uno-a-uno';
import { Avatar, NotaIcono, sinSociedad, useCelular, Vacio } from './celular';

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
  const celular = useCelular();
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

  const numeros = datos?.boletos.map((b) => b.boleto.numero) ?? [];
  const silenciar = { texto: 'Silenciar', icono: 'silencio' as const, apoyo: 'Igual te avisamos el resultado del sorteo', activo: silenciado, alElegir: alternarSilencio };
  // En celular lo más reciente va arriba, como en la app.
  const publicaciones = celular ? [...hilo.todos].sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha)) : hilo.todos;

  return (
    <>
      <section className="cw-m-chat" aria-label="Canal">
        <CabeceraChat
          avatar={<AvatarConversacion c={conv} tam={42} />}
          nombre={conv.nombre}
          silenciado={silenciado && 'Silenciado'}
          {...(rifa ? { href: `/rifas/${rifa.id}` } : {})}
          subtitulo={`Canal${datos ? ` · ${celular ? sinSociedad(datos.rifador.nombre) : datos.rifador.nombre}` : ''}`}
          textoPanel="Sobre esta rifa"
          tituloMenu="Canal de la rifa"
          hrefCelular={null}
          opciones={[
            silenciar,
            ...(rifa ? [{ texto: 'Ver la rifa', icono: 'rifas' as const, alElegir: () => router.push(`/rifas/${rifa.id}`) }] : []),
            ...(rifadorId ? [{ texto: 'Ver perfil del rifador', icono: 'perfil' as const, alElegir: () => router.push(`/rifadores/${rifadorId}?desde=mensajes`) }] : []),
            { texto: celular ? 'Reportar el canal' : 'Reportar canal', icono: 'reportar', alElegir: () => reportar('conversacion', conv.id) },
          ]}
        />
        <FranjaSinRed />
        {celular && rifa && datos && (
          <FranjaRifa
            rifa={rifa}
            numeros={numeros}
            titulo={`${enVenta ? 'Sortea' : 'Se sorteó'} el ${fecha(rifa.fechaSorteo)}`}
            detalle={principal ? `${textoTusBoletos(numeros)}${principal.boleto.estado === 'ganador' ? ' · Ganador' : ''}` : datos.rifador.nombre}
          />
        )}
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
          <Hilo etiqueta="Publicaciones del canal" rol="feed" clase="cw-m-hilo--canal" {...(celular ? { desdeArriba: true } : {})} cuenta={hilo.todos.length}>
            {celular && silenciado && <NotaIcono icono="silencio">Silenciaste este canal. Igual te avisamos el resultado del sorteo.</NotaIcono>}
            <p className="cw-m-seguridad">Estás aquí porque compraste un boleto. Solo {(datos && (celular ? sinSociedad(datos.rifador.nombre) : datos.rifador.nombre)) ?? 'el rifador'} publica.</p>
            {celular && hilo.todos.length === 0 && <Vacio icono="canal" titulo="Todavía no hay novedades" texto={`Aquí verás lo que publique ${datos?.rifador.nombre ?? 'el rifador'} sobre esta rifa.`} />}
            {!celular && hilo.todos.length === 0 && <p className="cw-m-seguridad">Todavía no hay novedades. Aquí verás lo que publique sobre esta rifa.</p>}
            {publicaciones.map((m) =>
              celular ? <PublicacionCelular key={m.id} m={m} rifa={rifa} rifador={datos?.rifador} ahora={ahora} /> : <Publicacion key={m.id} m={m} rifa={rifa} rifador={datos?.rifador} ahora={ahora} />,
            )}
          </Hilo>
        )}
        <div className="cw-m-pie-canal" ref={medirPie}>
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

/** Barra de ventas: «640 vendidos de 1.000» en el hilo; «64 %» y «640 de 1.000 boletos» en el lateral. */
function Vendido({ rifa, conCifra }: { rifa: Rifa; conCifra?: boolean }) {
  return (
    <div className="cw-m-vendido">
      {conCifra && <b>{textoPorcentaje(rifa.vendidos, rifa.cantidadBoletos)}</b>}
      <div className="cl-progreso">
        <div
          className="cl-progreso__barra"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={porcentaje(rifa.vendidos, rifa.cantidadBoletos)}
          aria-label={`${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} boletos vendidos`}
        >
          <span style={{ ['--valor' as string]: `${anchoAvance(rifa.vendidos, rifa.cantidadBoletos)}%` }} />
        </div>
      </div>
      <small>{conCifra ? `${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} boletos` : `${miles(rifa.vendidos)} vendidos de ${miles(rifa.cantidadBoletos)}`}</small>
    </div>
  );
}

/** La publicación de la app: una tarjeta con quién, cuándo y lo que cuenta. */
function PublicacionCelular({ m, rifa, rifador, ahora }: { m: Mensaje; rifa?: Rifa; rifador?: Rifador; ahora: Date }) {
  const deClover = m.autor === 'sistema';
  const recordatorio = m.titulo === 'Recordatorio del sorteo' && rifa?.estado === 'en_venta';
  const avance = m.titulo === 'Avance de ventas' && rifa;
  const poliza = m.titulo === 'Póliza al día' && rifa && rifa.garantias.polizaVigente && !rifa.garantias.respaldo;
  // A veces el título es el comienzo del mismo texto: no se dice dos veces.
  const conTitulo = m.titulo && !m.texto.startsWith(m.titulo.replace(/…$/, ''));
  const autor = sinSociedad(m.nombreAutor ?? rifador?.nombre ?? '');
  return (
    <article className="cs-tarjeta cs-publicacion">
      <header>
        {deClover ? (
          <span className="cs-av" style={{ '--cs-a': '40px' } as React.CSSProperties}>
            <AvatarAsistente tam={42} />
          </span>
        ) : (
          <Avatar nombre={autor} tam={40} rifador verificado={rifador?.verificado ?? false} foto={rifador?.foto ?? null} />
        )}
        <span className="cs-fila__texto">
          <b>{deClover ? 'Clover' : autor}</b>
          <small>
            <time dateTime={m.fecha}>
              {fecha(m.fecha)} · {hora(m.fecha)}
            </time>
          </small>
        </span>
        {deClover && <Etiqueta tono="activa">{recordatorio ? 'Recordatorio' : 'Dato de Clover'}</Etiqueta>}
      </header>
      {avance ? (
        <>
          <h2>Vamos en {textoPorcentaje(rifa.vendidos, rifa.cantidadBoletos).toLowerCase()} vendido</h2>
          <Vendido rifa={rifa} />
        </>
      ) : recordatorio && rifa ? (
        <>
          <h2>Faltan {faltan(ahora, rifa.fechaSorteo)} para el sorteo</h2>
          <p>{m.texto}</p>
        </>
      ) : (
        <>
          {conTitulo && <h2>{m.titulo}</h2>}
          <p>{m.texto}</p>
        </>
      )}
      {m.videoId && (
        <Link className="cs-publicacion__video" href={`/descubrir?v=${m.videoId}`} aria-label={`Ver el video: ${m.texto}`}>
          {rifa && <FotoRifa rifa={rifa} />}
          <span>
            <Icono nombre="reproducir" />
          </span>
        </Link>
      )}
      {poliza && (
        <Link className="cl-btn cl-btn--secundario cl-btn--compacto" href={`/rifas/${rifa.id}/garantias`}>
          <Icono nombre="poliza" tam={20} />
          Ver la póliza
        </Link>
      )}
    </article>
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
