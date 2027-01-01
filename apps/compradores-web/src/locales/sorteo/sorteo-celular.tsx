'use client';

/**
 * El sorteo, cómo se elige y la prueba en celular (menos de 768), igual que la app: caja negra de la transmisión, bloque
 * de color pegado debajo, tu boleto, los pasos y el botón en la barra de abajo. Sus estilos están en
 * estilos/celular-compra.css, con el prefijo «ca-sor».
 */
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  avancePremio,
  cantidad,
  fecha,
  fechaHora,
  hora,
  horaConSegundos,
  huellaEnGrupos,
  miles,
  nivelDe,
  pasosDelSorteo,
  pesos,
  relojSorteo,
  type PaginaPublicaSorteo,
  type Rifa,
  type SorteoRifa,
} from '@clover/datos-compradores';
import { BotonIcono, Etiqueta, Icono, TEXTO_NIVEL, useIdioma } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useSesion } from '@/datos/proveedor';
import { Boton, Centrado, Enlace, Esperando, Hoja, MarcoApp, NoCargo, TituloGrande } from '@/locales/cuenta-celular/piezas';
import { AsiSaleElGanador } from '@/locales/f1/ficha';
import { Datos, Fila, Grupo, Seccion } from '@/locales/f1/celular-piezas';
import { FichaChica, PasosCelular } from '@/locales/f2/celular';
import { useRecordar } from '@/locales/f2/comunes';
import { EnlaceDato, enlaceAbrible } from './comun';
import { AnuncioSorteo, DialogoDetallesTecnicos, NumeroAzar, PuntosNumero, descargarPrueba, useBoletosPorNumero, useConEstado } from './sorteo';
import { usePresencia, VideoEnVivo } from './video-en-vivo';

/** Con muchos boletos se muestran unos pocos y el paso a la lista completa. */
const MAXIMO_A_LA_VISTA = 12;
const CUANTOS = ['', 'Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis', 'Siete', 'Ocho', 'Nueve', 'Diez'];

type Lectura = { estado: 'cargando' | 'error' | 'listo'; recargar: () => void };
const irAtras = (router: ReturnType<typeof useRouter>, respaldo: string) => () => (window.history.length > 1 ? router.back() : router.push(respaldo));

/** La hora, cada medio minuto. */
function useAhora(): Date {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setAhora(new Date()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  return ahora;
}

const useRifaDelSorteo = (id: string): Rifa | null => {
  const c = useConsulta((repo) => repo.rifa(id).then((r) => r.rifa, () => null), [id]);
  return c.estado === 'listo' ? c.datos : null;
};

/* ---------- La caja negra ---------- */

/** Qué dice la caja según cómo va la transmisión. `null`: manda el momento del sorteo. */
function letreroTransmision(s: SorteoRifa): [string, string] | null {
  const t = s.transmision;
  if (!t || s.tipo !== 'numero_aleatorio') return null;
  if (t.estado === 'reconectando') return ['La señal se cortó un momento', t.senal === 'alterna' ? 'El sorteo sigue. Pasamos a la señal alterna.' : 'El sorteo sigue'];
  if (t.estado !== 'en_vivo') return null;
  return [s.numeroAleatorio ? 'Llegó el número' : s.momento === 'antes' ? 'Ya casi empieza' : 'Esperando el número', t.conectados ? cantidad(t.conectados, 'persona conectada', 'personas conectadas') : ''];
}

function CajaTransmision({ sorteo, titulo, texto, franja, alAviso }: { sorteo: SorteoRifa; titulo: string; texto: string; franja: string; alAviso: (t: string) => void }) {
  const { t: tr } = useIdioma();
  const t = sorteo.transmision;
  const caja = useRef<HTMLDivElement>(null);
  const [silencio, setSilencio] = useState(true);
  const [seVe, setSeVe] = useState(false);
  usePresencia(sorteo.rifa.id, Boolean(t?.video));
  const enVivo = t?.estado === 'en_vivo';
  const reconectando = t?.estado === 'reconectando';
  const grabacion = !enVivo && !reconectando && sorteo.momento !== 'antes' && enlaceAbrible(t?.grabacion?.enlace) ? t?.grabacion : undefined;
  const minutos = grabacion ? Math.round(grabacion.duracionSegundos / 60) : 0;
  const pantallaCompleta = () => {
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void caja.current?.requestFullscreen?.();
  };
  return (
    <div ref={caja} className="ca-sor__caja cl-negativo" role="group" aria-label={tr('Transmisión del sorteo')}>
      {t?.video && <VideoEnVivo fuente={t.video} silencio={silencio} alCambiar={setSeVe} />}
      {t?.video && (
        <div className="ca-sor__controles">
          <BotonIcono icono={silencio ? 'silencio' : 'volumen'} etiqueta={silencio ? 'Activar el sonido' : 'Silenciar'} variante="sobre-video" presionado={silencio} onClick={() => setSilencio(!silencio)} />
          <button type="button" className="cl-btn-icono cl-vidrio cl-vidrio--oscuro cl-vidrio--circulo" aria-label={tr('Pantalla completa')} onClick={pantallaCompleta}>
            <svg className="cl-icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
            </svg>
          </button>
        </div>
      )}
      {(enVivo || reconectando || grabacion) && (
        <div className="ca-sor__etiqueta">
          {enVivo ? <Etiqueta tono="ganador">{tr('En vivo')}</Etiqueta> : reconectando ? <Etiqueta tono="pendiente" icono="sin-red">{tr('Reconectando')}</Etiqueta> : <Etiqueta tono="neutra">{tr('Terminó')}</Etiqueta>}
        </div>
      )}
      <div className="ca-sor__centro" hidden={Boolean(t?.video) && seVe && !grabacion}>
        {grabacion ? (
          <EnlaceDato url={grabacion.enlace} className="cl-btn cl-btn--secundario" alNoDisponible={alAviso}>
            <Icono nombre="reproducir" />
            {tr('Ver la grabación')}
            {minutos > 0 && <span className="cl-oculto">, {tr(cantidad(minutos, 'minuto'))}</span>}
          </EnlaceDato>
        ) : (
          <>
            <h2>{tr(titulo)}</h2>
            {texto && <p>{tr(texto)}</p>}
          </>
        )}
      </div>
      <p className="ca-sor__franja">{franja}</p>
    </div>
  );
}

/** Bloque de color pegado a la caja: qué es, la cifra en grande y un detalle. */
function Pegado({ tono, rotulo, detalle, children }: { tono: 'pino' | 'negro' | 'trebol' | 'menta'; rotulo: string; detalle: string; children: ReactNode }) {
  const { t } = useIdioma();
  return (
    <section className={`ca-sor__pegado cl-bloque cl-bloque--${tono}`}>
      <p>{t(rotulo)}</p>
      {children}
      <p>{t(detalle)}</p>
    </section>
  );
}

const Cifra = ({ children }: { children: string }) => <strong className={`ca-sor__cifra${children.length > 4 ? ' is-larga' : ''}`}>{children}</strong>;

/* ---------- El aviso ---------- */

function BotonRecordar({ sorteo, nuevaFecha }: { sorteo: SorteoRifa; nuevaFecha?: boolean }) {
  const { t } = useIdioma();
  const { comprador } = useSesion();
  const ruta = usePathname();
  const params = useSearchParams();
  const { encendido, ocupado, alternar, avisaEn = sorteo.recordatorio?.avisaEn } = useRecordar(sorteo.rifa.id, sorteo.recordatorio?.activo ?? false);
  const [error, setError] = useState<string | null>(null);
  const invita = nuevaFecha ? 'Avisarme la nueva fecha' : 'Recordarme el sorteo';
  const variante = nuevaFecha ? 'principal' : 'compra';
  if (!comprador)
    return (
      <Boton variante={variante} icono="notificaciones" href={`/ingresar?volver=${encodeURIComponent(`${ruta}${params.toString() ? `?${params.toString()}` : ''}`)}`}>
        {invita}
      </Boton>
    );
  return (
    <>
      <Boton
        variante={encendido ? 'secundario' : variante}
        icono={encendido ? 'check' : 'notificaciones'}
        cargando={ocupado}
        alTocar={() => {
          setError(null);
          void alternar().then((r) => setError(typeof r === 'string' ? r : null));
        }}
      >
        {encendido ? (avisaEn ? `Te avisamos el ${fecha(avisaEn)}` : nuevaFecha ? 'Te avisamos la nueva fecha' : 'Te lo recordamos') : invita}
      </Boton>
      <p className={`ca-sor__aviso${error ? ' is-error' : ''}`} role="status">
        {t(error ?? (encendido ? 'Toca de nuevo para quitar el aviso.' : ''))}
      </p>
    </>
  );
}

/* ---------- Cómo se elige ---------- */

/** Lo mismo en la hoja del sorteo y en su página. */
function ComoSeElige({ sorteo, rifa }: { sorteo: SorteoRifa; rifa: Rifa | null }) {
  const { t } = useIdioma();
  const c = sorteo.comoSeElige;
  if (!c)
    return (
      <div className="ca-sor__como">
        {sorteo.conLoteria && <p>{t(sorteo.conLoteria.explicacion)}</p>}
        {rifa && <AsiSaleElGanador rifa={rifa} celular />}
      </div>
    );
  return (
    <div className="ca-sor__como">
      <p>{t(c.explicacion)}</p>
      {c.pasos.map((p) => (
        <div key={p.titulo}>
          <b>{t(p.titulo)}</b>
          <small>{t(p.detalle)}</small>
        </div>
      ))}
      <small>{t(c.sinVender.texto)}</small>
    </div>
  );
}

/** La página `sorteo/como`. */
export function ComoCelular({ lectura, sorteo, rifaId, alAviso }: { lectura: Lectura; sorteo: SorteoRifa | null; rifaId: string; alAviso: (t: string) => void }) {
  const router = useRouter();
  const conEstado = useConEstado();
  const rifa = useRifaDelSorteo(rifaId);
  const [tecnicos, setTecnicos] = useState(false);
  const irAlSorteo = conEstado(`/rifas/${encodeURIComponent(rifaId)}/sorteo`);
  return (
    <MarcoApp
      titulo="Cómo se elige al ganador"
      activa={null}
      atras={irAtras(router, irAlSorteo)}
      centrada={lectura.estado === 'error'}
      {...(sorteo ? { dock: sorteo.momento === 'antes' ? <BotonRecordar sorteo={sorteo} /> : <Boton href={irAlSorteo}>{sorteo.momento === 'en_vivo' ? 'Ver el sorteo en vivo' : 'Ver el resultado'}</Boton> } : {})}
    >
      {lectura.estado === 'error' ? (
        <NoCargo titulo="No pudimos cargar el sorteo" alReintentar={lectura.recargar} />
      ) : !sorteo ? (
        <Esperando etiqueta="Cargando cómo se elige al ganador" altos={[120, 90, 90, 90]} />
      ) : (
        <>
          <ComoSeElige sorteo={sorteo} rifa={rifa} />
          {sorteo.tipo === 'numero_aleatorio' && <Enlace alTocar={() => setTecnicos(true)}>Ver los detalles técnicos</Enlace>}
          <DialogoDetallesTecnicos abierto={tecnicos} alCerrar={() => setTecnicos(false)} sorteo={sorteo} alAviso={alAviso} />
        </>
      )}
    </MarcoApp>
  );
}

/* ---------- El sorteo ---------- */

interface PropsSorteo {
  lectura: Lectura;
  sorteo: SorteoRifa | null;
  rifaId: string;
  /** La página pública del sorteo: suma los datos de la rifa. */
  publica?: PaginaPublicaSorteo | null;
  alCompartir: () => void;
  alAviso: (t: string) => void;
  /** El diálogo de compartir y los avisos. */
  encima: ReactNode;
}

export function SorteoCelular({ lectura, sorteo, rifaId, publica, alCompartir, alAviso, encima }: PropsSorteo) {
  const router = useRouter();
  const atras = irAtras(router, `/rifas/${encodeURIComponent(rifaId)}`);
  if (sorteo) return <Sorteo s={sorteo} publica={publica ?? null} atras={atras} alCompartir={alCompartir} alAviso={alAviso} encima={encima} />;
  const error = lectura.estado === 'error';
  return (
    <MarcoApp titulo="El sorteo" activa={null} atras={atras} centrada={error}>
      {error ? <NoCargo titulo="No pudimos abrir el sorteo" alReintentar={lectura.recargar} /> : <Esperando etiqueta="Cargando el sorteo" altos={[220, 172, 76, 240]} />}
      {encima}
    </MarcoApp>
  );
}

function Sorteo({ s, publica, atras, alCompartir, alAviso, encima }: { s: SorteoRifa; publica: PaginaPublicaSorteo | null; atras: () => void; alCompartir: () => void; alAviso: (t: string) => void; encima: ReactNode }) {
  const { t } = useIdioma();
  const ruta = usePathname();
  const router = useRouter();
  const { comprador } = useSesion();
  const conEstado = useConEstado();
  const ahora = useAhora();
  const ids = useBoletosPorNumero(s);
  const rifa = useRifaDelSorteo(s.rifa.id);
  const [como, setComo] = useState(false);

  const aleatorio = s.tipo === 'numero_aleatorio';
  const antes = s.momento === 'antes';
  const sinVender = s.momento === 'sin_vender' || s.momento === 'reprogramar';
  const salio = s.momento === 'resultado' ? s.resultado : undefined;
  const sinDueno = sinVender && s.resultado && !s.resultado.vendido ? s.resultado : undefined;
  const gane = Boolean(salio?.vendido && s.tusBoletos.includes(salio.numero));
  const mio = salio && gane ? ids[salio.numero] : undefined;
  const reclamo = useConsulta((repo) => repo.reclamo(mio ?? '').catch(() => null), [mio], { activa: mio !== undefined });
  const avance = avancePremio(reclamo.estado === 'listo' ? reclamo.datos : null);
  const enVivo = aleatorio && s.momento === 'en_vivo';
  const reconectando = enVivo && s.transmision?.estado === 'reconectando';
  const n = s.tusBoletos.length;

  // Con lotería, el resultado tiene su pantalla en el boleto de cada quien.
  const ganadorLoteria = !aleatorio && s.momento === 'resultado' ? s.conLoteria?.numeroGanador : undefined;
  const miBoleto = ids[s.tusBoletos[0] ?? ''];
  const irAlResultado = miBoleto ? `/boletos/${encodeURIComponent(miBoleto)}/resultado` : `/rifas/${encodeURIComponent(s.rifa.id)}`;

  // Con lotería y el resultado confirmado, quien tiene boleto va directo al suyo, como en la app.
  const directo = ganadorLoteria && !publica && miBoleto ? irAlResultado : null;
  useEffect(() => {
    if (directo) router.replace(directo);
  }, [directo, router]);

  const reloj = relojSorteo(ahora, s.horaAutorizada);
  const partes: [number | string, string][] = [
    ...(reloj.dias ? [[reloj.dias, 'd'] as [number, string]] : []),
    ...(reloj.dias || reloj.horas ? [[reloj.horas, 'h'] as [number, string]] : []),
    ...(reloj.dias ? [] : [[reloj.minutos || (reloj.horas ? 0 : '<1'), 'min'] as [number | string, string]]),
  ];
  const cuando = `${fechaHora(s.horaAutorizada)}, hora de Colombia`;
  const [titulo, texto] = letreroTransmision(s) ?? (salio || ganadorLoteria
    ? ['Terminó', cuando]
    : sinDueno
      ? ['Terminó', `${fechaHora(sinDueno.numeroAleatorio.recibidoEn)}, hora de Colombia`]
      : sinVender
        ? [s.reprogramacion?.estadoTexto ?? s.estadoTexto, s.reprogramacion?.nuevaFecha ? `Nueva fecha: ${fechaHora(s.reprogramacion.nuevaFecha)}` : (s.reprogramacion?.nuevaFechaTexto ?? '')]
        : [antes && !reloj.terminado ? 'Aún no empieza' : aleatorio ? 'Se está jugando' : 'Esperando el resultado', cuando]);

  const pasos = pasosDelSorteo(s, ahora);
  const redes = s.transmision?.redes ?? [];
  const dondeMas = redes.length > 0 && (
    <Seccion id="sor-redes" titulo={reconectando ? 'Míralo mientras tanto en' : 'También en'}>
      <div className="ca-sor__redes">
        {redes.map((r) => (
          <EnlaceDato key={r.red} url={r.enlace} className="cl-chip" alNoDisponible={alAviso} siempre>
            {r.nombre}
          </EnlaceDato>
        ))}
      </div>
    </Seccion>
  );
  const verComo = <Enlace alTocar={() => setComo(true)}>Cómo se elige al ganador</Enlace>;
  const pedido = s.pasos.find((p) => p.titulo.startsWith('Número pedido'))?.en;
  const c = s.confirmaciones;

  const dock =
    antes && !reloj.terminado ? (
      <BotonRecordar sorteo={s} />
    ) : sinDueno && !s.reprogramacion?.nuevaFecha ? (
      <BotonRecordar sorteo={s} nuevaFecha />
    ) : gane ? (
      <Boton href={mio ? `/boletos/${encodeURIComponent(mio)}/premio` : '/boletos'}>{avance === 'por_reclamar' ? 'Reclamar mi premio' : 'Ver mi premio'}</Boton>
    ) : aleatorio ? undefined : (
      <Boton href={irAlResultado}>Ver el resultado</Boton>
    );

  if (directo)
    return (
      <MarcoApp titulo="El sorteo" activa={null} atras={atras}>
        <Esperando etiqueta="Abriendo el resultado" altos={[220, 172, 76, 240]} />
      </MarcoApp>
    );

  return (
    <MarcoApp
      titulo={aleatorio ? 'Sorteo en vivo' : 'El sorteo'}
      subtitulo={s.rifa.nombre}
      activa={null}
      atras={atras}
      acciones={<BotonIcono icono="compartir" variante="relleno" etiqueta="Compartir" onClick={alCompartir} />}
      dock={dock}
      className="ca-sor"
    >
      <AnuncioSorteo sorteo={s} />
      <div className="ca-sor__arriba">
        <CajaTransmision sorteo={s} titulo={titulo ?? ''} texto={texto ?? ''} franja={[rifa ? t(TEXTO_NIVEL[nivelDe(rifa)]) : '', t(s.avisoLegal)].filter(Boolean).join(' · ')} alAviso={alAviso} />
        {antes && !reloj.terminado && (
          <Pegado tono="pino" rotulo="Empieza en" detalle={`Cierre de ventas: ${fechaHora(s.rifa.cierreVentas)}`}>
            <div className="ca-sor__cuenta" role="timer" aria-label={reloj.etiqueta}>
              {partes.map(([v, u]) => (
                <span key={u} aria-hidden="true">
                  {v}
                  <small>{u}</small>
                </span>
              ))}
            </div>
          </Pegado>
        )}
        {enVivo &&
          (s.numeroAleatorio ? (
            <Pegado tono="negro" rotulo="Verificando el boleto" detalle="Miramos si se vendió.">
              <Cifra>{s.numeroAleatorio.ultimasCifras}</Cifra>
            </Pegado>
          ) : (
            <Pegado
              tono="negro"
              rotulo="Número al azar"
              detalle={reconectando ? 'El número llega aquí aunque falle el video' : [pedido ? `Pedido a las ${horaConSegundos(pedido)}` : 'Ya lo pedimos', c ? `${miles(c.recibidas)} de ${miles(c.pedidas)} confirmaciones` : ''].filter(Boolean).join(' · ')}
            >
              <PuntosNumero cifras={s.rifa.cifras} />
            </Pegado>
          ))}
        {salio && (
          <Pegado
            tono={gane ? 'trebol' : 'pino'}
            rotulo="Ganó el boleto"
            detalle={`${gane ? '¡Es tuyo! · ' : n > 0 ? 'Esta vez no fue el tuyo · ' : ''}${fecha(salio.numeroAleatorio.recibidoEn)} · ${horaConSegundos(salio.numeroAleatorio.recibidoEn)}`}
          >
            <Cifra>{salio.numero}</Cifra>
          </Pegado>
        )}
        {ganadorLoteria && (
          <Pegado tono="pino" rotulo="Número ganador" detalle={s.conLoteria?.titulo ?? ''}>
            <Cifra>{ganadorLoteria}</Cifra>
          </Pegado>
        )}
        {sinDueno && (
          <Pegado tono="menta" rotulo="Número sorteado" detalle="Boleto sin vender">
            <Cifra>{sinDueno.numero}</Cifra>
          </Pegado>
        )}
      </div>
      {sinDueno ? (
        <>
          <TituloGrande
            nivel={2}
            detalle={`${n === 1 ? 'Tu boleto sigue participando.' : n > 1 ? 'Tus boletos siguen participando.' : 'Los boletos vendidos siguen participando.'} ${s.reprogramacion?.nuevaFecha ? 'Ya hay nueva fecha.' : 'Se fija una nueva fecha y te avisamos.'}`}
          >
            No hubo ganador en este intento
          </TituloGrande>
          <Datos
            pares={[
              { rotulo: 'Nueva fecha', valor: s.reprogramacion?.nuevaFecha ? fechaHora(s.reprogramacion.nuevaFecha) : 'Por definir' },
              { rotulo: 'Intento', valor: String(s.intento) },
            ]}
          />
        </>
      ) : (
        sinVender && s.reprogramacion && <p className="cc-cuerpo">{t(s.reprogramacion.aviso)}</p>
      )}
      {s.falla && <p className="cc-cuerpo">{t(s.falla)}</p>}
      {n > 0 && (
        <section className="ca-tarjeta ca-sor__tuyos">
          <div>
            <h2>{t(n === 1 ? 'Tu boleto' : 'Tus boletos')}</h2>
            <p>{t(salio ? (gane ? 'Uno ganó' : 'Esta vez no ganaste') : `${CUANTOS[n] ?? miles(n)} en juego`)}</p>
          </div>
          <div className="ca-sor__fichas">
            {s.tusBoletos.slice(0, MAXIMO_A_LA_VISTA).map((num) => {
              const id = ids[num];
              return <FichaChica key={num} numero={num} tono={!salio ? 'normal' : salio.vendido && num === salio.numero ? 'ganador' : 'apagado'} {...(id ? { href: `/boletos/${encodeURIComponent(id)}` } : {})} />;
            })}
            {n > MAXIMO_A_LA_VISTA && (
              <Enlace href="/boletos" etiqueta="Ver todos mis boletos">
                {`y ${miles(n - MAXIMO_A_LA_VISTA)} más`}
              </Enlace>
            )}
          </div>
        </section>
      )}
      {n === 0 && !comprador && <Enlace href={`/ingresar?volver=${encodeURIComponent(conEstado(ruta))}`}>¿Tienes un boleto? Ingresa para verlo aquí</Enlace>}
      {salio && (
        <Seccion id="sor-asi" titulo="Así salió">
          <div className="ca-tarjeta ca-sor__asi">
            <p>{t('Número al azar')}</p>
            <NumeroAzar valor={salio.numeroAleatorio.valor} cifras={salio.numeroAleatorio.cifras} />
            <p>{t(`Sus ${salio.numeroAleatorio.cifras} últimas cifras dan el boleto ${salio.numero}.`)}</p>
          </div>
        </Seccion>
      )}
      {aleatorio && s.resultado && (
        <Grupo>
          <Fila icono="verificado" titulo={salio ? 'Ver la prueba completa' : 'Ver la prueba de este intento'} detalle="Horas, número y huella de la lista" href={conEstado(`/rifas/${encodeURIComponent(s.rifa.id)}/sorteo/prueba`)} />
        </Grupo>
      )}
      {reconectando && dondeMas}
      {pasos.length > 0 ? (
        <Seccion id="sor-pasos" titulo={antes ? 'Qué vas a ver' : salio || sinDueno || ganadorLoteria ? 'Qué pasó' : 'Qué está pasando'}>
          <div className="ca-tarjeta">
            <PasosCelular pasos={pasos} etiqueta="Los pasos del sorteo" />
          </div>
          {verComo}
        </Seccion>
      ) : (
        verComo
      )}
      {!aleatorio && s.conLoteria && (
        <EnlaceDato url={s.conLoteria.enlaceResultados.url} className="cc-enlace" alNoDisponible={alAviso} siempre>
          <span>{t(s.conLoteria.enlaceResultados.texto)}</span>
        </EnlaceDato>
      )}
      {!reconectando && dondeMas}
      {publica && (
        <Seccion id="sor-rifa" titulo="La rifa" accion={{ texto: 'Ver la rifa', href: `/rifas/${encodeURIComponent(s.rifa.id)}` }}>
          <div className="ca-tarjeta">
            <Datos
              pares={[
                { rotulo: 'Boletos', valor: miles(s.rifa.cantidadBoletos) },
                ...((s.listaSellada?.vendidos ?? s.rifa.vendidos) !== undefined ? [{ rotulo: 'Vendidos', valor: miles(s.listaSellada?.vendidos ?? s.rifa.vendidos ?? 0) }] : []),
                { rotulo: 'Valor del boleto', valor: pesos(s.rifa.precioBoleto, s.rifa.moneda) },
                { rotulo: 'Premio', valor: pesos(s.rifa.valorPremio, s.rifa.moneda) },
                { rotulo: 'Autorización', valor: rifa && nivelDe(rifa) === 'cinco' && s.rifa.autorizacion ? s.rifa.autorizacion : 'Todavía no tiene' },
              ]}
            />
          </div>
        </Seccion>
      )}
      {como && (
        <Hoja titulo="Cómo se elige al ganador" alCerrar={() => setComo(false)}>
          <ComoSeElige sorteo={s} rifa={rifa} />
        </Hoja>
      )}
      {encima}
    </MarcoApp>
  );
}

/* ---------- La prueba ---------- */

const hay = (v: string | undefined): v is string => Boolean(v && v !== 'No disponible');

export function PruebaCelular({ lectura, sorteo, rifaId, alCompartir, alAviso, encima }: PropsSorteo) {
  const { t } = useIdioma();
  const router = useRouter();
  const conEstado = useConEstado();
  const [completo, setCompleto] = useState(false);
  const [tecnicos, setTecnicos] = useState(false);
  const irAlSorteo = conEstado(`/rifas/${encodeURIComponent(rifaId)}/sorteo`);
  const atras = irAtras(router, irAlSorteo);
  const r = sorteo?.resultado;
  const verSorteo = [{ texto: 'Ver el sorteo', href: irAlSorteo }];

  if (!sorteo && lectura.estado !== 'error')
    return (
      <MarcoApp titulo="La prueba" activa={null} atras={atras}>
        <Esperando etiqueta="Cargando la prueba del sorteo" altos={[90, 170, 260]} />
      </MarcoApp>
    );
  if (!sorteo || !r)
    return (
      <MarcoApp titulo="La prueba" activa={null} atras={atras} centrada>
        {!sorteo ? (
          <NoCargo titulo="No pudimos cargar la prueba" alReintentar={lectura.recargar} />
        ) : sorteo.tipo === 'numero_aleatorio' ? (
          <Centrado
            nivel={2}
            icono="reloj"
            tono="gris"
            titulo="La prueba sale con el número"
            texto={sorteo.momento === 'antes' ? `El número se pide el ${fecha(sorteo.horaAutorizada)} a las ${hora(sorteo.horaAutorizada)}. Apenas llegue, la ves aquí.` : 'Apenas llegue el número, la ves aquí.'}
            acciones={verSorteo}
          />
        ) : (
          <Centrado nivel={2} icono="info" tono="gris" titulo="Este sorteo va con una lotería" texto={`El resultado lo publica la lotería. Se juega el ${fechaHora(sorteo.horaAutorizada)}.`} acciones={verSorteo} />
        )}
      </MarcoApp>
    );

  const n = r.numeroAleatorio;
  const lista = sorteo.listaSellada;
  const hecho = <Icono nombre="check" tamano={20} className="ca-sor__hecho" />;
  const datos = (
    [
      ['Huella de la lista', lista ? huellaEnGrupos(lista.huella) : undefined],
      ['Transacción', n.fuente.ensayo ? undefined : n.fuente.transaccion],
      ['Servicio de azar', n.fuente.ensayo ? undefined : n.fuente.servicio],
      ['Red pública', n.fuente.ensayo ? undefined : n.fuente.red],
    ] as [string, string | undefined][]
  ).filter((d): d is [string, string] => hay(d[1]));
  return (
    <MarcoApp titulo="La prueba" activa={null} atras={atras} acciones={<BotonIcono icono="compartir" variante="relleno" etiqueta="Compartir" onClick={alCompartir} />} className="ca-sor">
      <TituloGrande nivel={2}>{r.vendido ? 'Así salió el número ganador' : 'Así salió el número de este intento'}</TituloGrande>
      <section className="ca-sor__pegado ca-sor__pegado--suelto cl-bloque cl-bloque--pino">
        <p>{t(r.vendido ? 'Ganó el boleto' : 'Número sorteado, sin vender')}</p>
        <Cifra>{r.numero}</Cifra>
        <p className="is-verde">{`${sorteo.rifa.nombre} · ${fecha(sorteo.horaAutorizada)}`}</p>
      </section>
      <Grupo>
        {lista && <Fila icono="candado" titulo="La lista se cerró antes" detalle={`${fecha(lista.cerradaEn)} · ${horaConSegundos(lista.cerradaEn)} · ${miles(lista.vendidos)} boletos`} derecha={hecho} />}
        <Fila icono="reloj" titulo="Se pidió el número" detalle={horaConSegundos(n.solicitadoEn)} derecha={hecho} />
        <Fila icono="azar" titulo="El número llegó de afuera" detalle={horaConSegundos(n.recibidoEn)} derecha={hecho} />
        <Fila icono={r.vendido ? 'ganador' : 'info'} titulo={r.vendido ? `Gana el boleto ${r.numero}` : 'Sin ganador en este intento'} detalle={r.vendido ? `Son las ${n.cifras} últimas cifras` : `El ${r.numero} no se vendió`} derecha={hecho} />
      </Grupo>
      <Seccion id="pru-azar" titulo="Número al azar">
        <div className="ca-tarjeta ca-sor__asi">
          {completo ? <p className="ca-sor__completo">{n.valor}</p> : <NumeroAzar valor={n.valor} cifras={n.cifras} />}
          <p>{t(`Sus ${n.cifras} últimas cifras dan el boleto ${r.numero}.`)}</p>
          {!completo && <Enlace alTocar={() => setCompleto(true)}>Ver el número completo</Enlace>}
        </div>
      </Seccion>
      {datos.length > 0 && (
        <Seccion id="pru-datos" titulo="Datos técnicos" accion={{ texto: 'Ver todos', alTocar: () => setTecnicos(true) }}>
          <dl className="ca-tarjeta ca-sor__datos">
            {datos.map(([rotulo, valor]) => (
              <div key={rotulo}>
                <dt>{t(rotulo)}</dt>
                <dd>{valor}</dd>
              </div>
            ))}
          </dl>
        </Seccion>
      )}
      <p className="cc-pie ca-sor__nota">{t('La lista se cierra antes de pedir el número y después ya no cambia.')}</p>
      <Boton variante="secundario" icono="descargar" alTocar={() => descargarPrueba(sorteo)}>
        Descargar la prueba
      </Boton>
      {!n.fuente.ensayo && enlaceAbrible(n.fuente.enlaceExplorador) && (
        <EnlaceDato url={n.fuente.enlaceExplorador} className="cc-enlace" alNoDisponible={alAviso}>
          <span>{t('Ver en el registro público')}</span>
        </EnlaceDato>
      )}
      <DialogoDetallesTecnicos abierto={tecnicos} alCerrar={() => setTecnicos(false)} sorteo={sorteo} alAviso={alAviso} />
      {encima}
    </MarcoApp>
  );
}
