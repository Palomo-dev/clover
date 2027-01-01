'use client';

/**
 * R24 · Canal de la rifa: las novedades que les llegan a todos sus compradores y, aparte, donde se escribe una. Solo
 * publica el rifador y siempre ve cómo sale antes de publicar. Un teléfono o un enlace no se publican.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  cifrasEnPalabras,
  cifrasGanadoras,
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearHora,
  loteria,
  tamanoDe,
  ErrorRepositorio,
  type Conversacion,
  type EstadoRifa,
  type Mensaje,
  type Rifa,
  type Rifador,
} from '@clover/datos-rifadores';
import Link from 'next/link';
import { AreaTexto, Boton, BotonIcono, Campo, Icono, InsigniaVerificado } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { BarraAccion, Cargando, Columnas, Dialogo, EstadoCentrado, EsqueletoLista, Migas, useCelular } from '@/locales/kit';
import { CabeceraRifa, EsqueletoRifa } from '@/locales/kit/cabecera-rifa';
import { Marco } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { AvatarIA, Caja, Confirmar, HojaFilas, MenuMas, RifaCitada, cabezaCerrar, copiar, errorArchivo, errorContacto, inicialesNombre, plural, useAvisos, useEstable, useFoto } from './comun';
import { conCambios, useAjustar, useBandeja } from './estado-bandeja';

const MAXIMO = 500;

export const ERROR_NOVEDAD = {
  telefono: 'Quita el teléfono. Tus compradores te escriben por Clover.',
  'enlace-pago': 'Quita el enlace. Los boletos solo se pagan dentro de Clover.',
} as const;

/** Frases que apuran a comprar (revisión del asistente, guionizada). */
const PRESION = /quedan pocos|se acaban|compra ya|[úu]ltimos boletos/i;

/** Textos con los que arrancan las variantes. */
const EJEMPLO: Record<string, string> = {
  revision: '¡Quedan pocos, compra ya que se acaban!',
  error: 'Llegó la moto. Si tienes dudas, llámanos al 300 000 0000.',
};
const ESTADO_FORZADO: Record<string, EstadoRifa> = { cerradas: 'Ventas cerradas', liquidada: 'Liquidada' };
const TERMINADAS: readonly EstadoRifa[] = ['Premio entregado', 'Liquidada'];
const CERRADAS: readonly EstadoRifa[] = ['Ventas cerradas', 'Sorteada', 'Ganador no vendido'];

interface DatosCanal {
  rifa: Rifa;
  compradores: number;
  vendidos: number;
  disponibles: number;
  rifador: Rifador;
  mensajes: Mensaje[];
  /** «tres»; vacío si el tamaño no tiene regla. */
  cifras: string;
  resultado: { numero: string; alias: string | null; premioMayor: string } | null;
}

interface Novedad {
  id: string;
  texto: string;
  fecha: string;
  /** Dirección en este equipo de la que se acaba de subir. */
  foto?: string;
  /** Referencia de la que guarda el servidor. */
  fotoRef?: string;
  /** `null` mientras sale; luego, cuántos la vieron. Sin el dato, no se dice. */
  vistas?: number | null;
}

const cuandoLargo = (instante: string) => `${formatearFecha(instante)} · ${formatearHora(instante)}`;

/** Ideas del asistente: ponen un texto con las cifras de la rifa. No publican nada. */
function ideas(d: DatosCanal) {
  const fecha = formatearFecha(d.rifa.fechaSorteo);
  const lot = loteria(d.rifa.loteria).nombre;
  const total = formatearCantidad(d.rifa.boletos);
  const van = formatearCantidad(d.vendidos);
  const quedan = formatearCantidad(d.disponibles);
  return [
    {
      titulo: 'Cuántos boletos quedan',
      detalle: `Van ${van} vendidos de ${total}. Quedan ${quedan}.`,
      texto: `Van ${van} boletos vendidos de ${total}. Quedan ${quedan}. El sorteo es el ${fecha} a las ${d.rifa.horaSorteo} con la ${lot}.`,
    },
    { titulo: 'Recordar la fecha', detalle: `El sorteo es el ${fecha} a las ${d.rifa.horaSorteo}.`, texto: `El sorteo es el ${fecha} a las ${d.rifa.horaSorteo} con la ${lot}.` },
    ...(d.cifras
      ? [
          {
            titulo: 'Cómo se elige al ganador',
            detalle: `Cuentan las últimas ${d.cifras} cifras del premio mayor.`,
            texto: `Gana el boleto cuyas últimas ${d.cifras} cifras coincidan con las del premio mayor de la ${lot} del ${fecha}.`,
          },
        ]
      : []),
  ];
}

/** Cabecera de celular: el ícono del canal, su título y cuántos lo leen. */
const cabezaCanal = { titulo: 'Canal de la rifa', atras: '/mensajes', inicio: <Caja icono="canal" tono="pino" lado={44} /> };

export function PantallaCanal({ conv }: { conv: Conversacion }) {
  const variante = useVariante();
  const celular = useCelular();
  const datos = useDatos<DatosCanal>(
    async (r) => {
      if (!conv.rifaId) throw new Error('Este canal no tiene rifa.');
      const [leida, ventas, rifador, mensajes, reglas, sorteo] = await Promise.all([
        r.obtenerRifa(conv.rifaId),
        r.obtenerVentas(conv.rifaId),
        r.obtenerRifador(),
        r.listarMensajes(conv.id),
        r.obtenerReglas(),
        r.obtenerResultado(conv.rifaId).catch(() => null),
      ]);
      const forzado = ESTADO_FORZADO[variante];
      const rifa = forzado ? { ...leida, estado: forzado } : leida;
      let cifras = '';
      try {
        cifras = cifrasEnPalabras(cifrasGanadoras(tamanoDe(rifa.boletos, reglas.tamanos)));
      } catch {
        cifras = '';
      }
      return {
        rifa,
        compradores: ventas.compradoresDistintos,
        vendidos: ventas.vendidos,
        disponibles: ventas.disponibles,
        rifador,
        mensajes,
        cifras,
        resultado:
          sorteo && TERMINADAS.includes(rifa.estado) ? { numero: formatearBoleto(sorteo.boletoGanador), alias: sorteo.ganador?.alias ?? sorteo.ganadorEntrega?.nombrePublico ?? null, premioMayor: sorteo.numeroPremioMayor } : null,
      };
    },
    [conv.id, conv.rifaId ?? '', variante in ESTADO_FORZADO ? variante : ''],
  );

  if (datos.estado !== 'listo' || variante === 'cargando' || variante === 'error-carga') {
    return (
      <Marco activo="rifas" sinBarra="celular" claseContenido="rw-cta" celular={cabezaCanal}>
        {datos.estado === 'error' || variante === 'error-carga' ? (
          <EstadoCentrado tono="error" {...(celular ? { icono: 'sin-red' as const } : {})} titulo="No pudimos cargar el canal" texto="Lo que publicaste sigue ahí. Vuelve a intentar." acciones={<Boton onClick={datos.recargar}>Reintentar</Boton>} />
        ) : (
          <Cargando etiqueta="Cargando el canal">
            <EsqueletoRifa />
            <EsqueletoLista filas={3} />
          </Cargando>
        )}
      </Marco>
    );
  }
  return <CanalListo conv={conv} d={datos.datos} variante={variante} />;
}

function CanalListo({ conv, d, variante }: { conv: Conversacion; d: DatosCanal; variante: string }) {
  const repo = useRepositorio();
  const celular = useCelular();
  const { mostrar, dibujo } = useAvisos();
  const lista = ideas(d);
  const [editor, setEditor] = useState<{ texto: string; sugerido: boolean } | null>(
    EJEMPLO[variante] ? { texto: EJEMPLO[variante], sugerido: false } : variante === 'confirmar' ? { texto: lista[0]?.texto ?? '', sugerido: true } : variante === 'escribir' ? { texto: '', sugerido: false } : null,
  );
  const [nuevas, setNuevas] = useState<Novedad[]>([]);
  const [borradas, setBorradas] = useState<string[]>([]);
  const [borrar, setBorrar] = useState<Novedad | null>(null);
  const [borrando, setBorrando] = useState(false);
  const actual = conCambios(conv, useBandeja());
  const silenciado = Boolean(actual.silenciada);
  const ajustar = useAjustar(useCallback((m: string) => mostrar(m, { icono: 'alerta' }), [mostrar]));
  const { rifa, compradores, rifador } = d;
  const terminada = TERMINADAS.includes(rifa.estado);
  const cerradas = CERRADAS.includes(rifa.estado);
  const gente = `${formatearCantidad(compradores)} ${compradores === 1 ? 'comprador' : 'compradores'}`;

  const novedades = useMemo<Novedad[]>(
    () =>
      variante === 'vacio'
        ? nuevas
        : [
            ...nuevas,
            ...d.mensajes
              .filter((m) => m.autor === 'rifador' && !nuevas.some((n) => n.id === m.id))
              .map((m) => ({ id: m.id, texto: m.texto, fecha: cuandoLargo(m.instante), ...(m.vistas === undefined ? {} : { vistas: m.vistas }), ...(m.fotos?.[0] ? { fotoRef: m.fotos[0].referencia } : {}) }))
              .reverse(),
          ],
    [variante, nuevas, d.mensajes],
  ).filter((n) => !borradas.includes(n.id));

  const publicar = async (texto: string, foto: FotoElegida | null) => {
    const m = await repo.enviarMensaje(conv.id, texto, foto ? { foto: foto.archivo } : {});
    const ahora = new Date();
    const hora = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;
    setNuevas((ns) => [{ id: m.id, texto: m.texto, fecha: `Hoy · ${hora}`, vistas: null, ...(foto ? { foto: foto.url } : {}) }, ...ns]);
    setEditor(null);
    mostrar('Tu novedad ya les llegó.');
    window.setTimeout(() => setNuevas((ns) => ns.map((n) => (n.id === m.id ? { ...n, vistas: 0 } : n))), 1500);
  };

  const quitar = async (n: Novedad) => {
    setBorrando(true);
    try {
      await repo.borrarNovedad(rifa.id, n.id);
      setBorradas((b) => [...b, n.id]);
      mostrar('Borraste la novedad.', { icono: 'eliminar' });
    } catch (e) {
      // `NOVEDAD_NO_SE_BORRA`: la rifa ya terminó o esa la escribió Clover. Lo dice el servidor.
      mostrar(e instanceof ErrorRepositorio && e.codigoApi && e.codigo !== 'red' ? e.message : 'No pudimos borrar la novedad. Inténtalo de nuevo.', { icono: 'alerta' });
    }
    setBorrando(false);
    setBorrar(null);
  };

  const compartir =
    rifa.estado === 'En venta' ? (
      <Link className="cl-btn cl-btn--compra" href={`/rifas/${encodeURIComponent(rifa.id)}?pestana=compartir`}>
        <Icono nombre="compartir" tamano={20} />
        Compartir
      </Link>
    ) : undefined;
  const cabecera = <CabeceraRifa rifa={rifa} activa="canal" vendidos={d.vendidos} canal={`/mensajes/${conv.id}`} acciones={compartir} />;

  if (editor)
    return (
      <Marco activo="rifas" sinBarra="celular" claseContenido="rw-cta" celular={cabezaCerrar(() => document.getElementById('rw-cancelar-novedad')?.click(), { titulo: 'Novedad' })} capas={dibujo}>
        {celular ? null : cabecera}
        <EscribirNovedad
          key={editor.texto}
          d={d}
          gente={gente}
          inicial={editor.texto}
          sugeridoInicial={editor.sugerido}
          confirmando={variante === 'confirmar'}
          lista={lista}
          alCerrar={() => setEditor(null)}
          alPublicar={publicar}
          alFallar={(e) => mostrar(e instanceof ErrorRepositorio && e.codigoApi && e.codigo !== 'red' ? e.message : 'No pudimos publicar. Tu texto sigue aquí.', { icono: 'alerta' })}
        />
      </Marco>
    );

  const menu = (
    <MenuMas
      etiqueta="Más opciones del canal"
      titulo="Canal de la rifa"
      filas={[
        { icono: celular ? 'usuarios' : 'perfil', texto: 'Ver compradores', ...(celular ? (compradores ? { apoyo: plural(compradores, 'persona', 'personas') } : {}) : { apoyo: gente }), href: `/rifas/${rifa.id}?pestana=compradores` },
        {
          icono: silenciado ? 'volumen' : 'silencio',
          texto: silenciado ? 'Volver a avisarme' : 'Silenciar',
          alElegir: () => {
            void ajustar(actual, { silenciada: !silenciado });
            mostrar(silenciado ? 'Ya te avisamos de este canal.' : 'Silenciaste el canal.', { icono: silenciado ? 'volumen' : 'silencio' });
          },
        },
        { icono: 'rifas', texto: 'Ir a la rifa', href: `/rifas/${rifa.id}` },
      ]}
    />
  );
  const escribir = (
    <Boton bloque icono="editar" onClick={() => setEditor({ texto: '', sugerido: false })}>
      Escribir una novedad
    </Boton>
  );

  return (
    <Marco activo="rifas" sinBarra="celular" claseContenido="rw-cta rw-cta--canal" celular={{ ...cabezaCanal, subtitulo: compradores ? gente : 'Aún sin compradores', acciones: menu }} capas={dibujo}>
      {celular ? null : cabecera}
      <Columnas
        ancho={424}
        etiquetaLateral="Escribir en el canal"
        lateral={
          <div className="rw-m-canal__lado rw-solo-escritorio">
            {terminada ? (
              <div className="rw-m-tarjeta">
                <h2>Esta rifa terminó</h2>
                <p>Ya no puedes publicar, pero las novedades quedan para consulta.</p>
              </div>
            ) : (
              <>
                <div className="rw-m-tarjeta">
                  <h2>Escribe una novedad</h2>
                  <p>{compradores ? `Les llega a los ${gente}.` : 'Les llega a todos los que compren.'}</p>
                  <button type="button" className="rw-m-falso" onClick={() => setEditor({ texto: '', sugerido: false })}>
                    Escribe aquí…
                  </button>
                </div>
                {cerradas ? null : <Ideas lista={lista} alElegir={(texto) => setEditor({ texto, sugerido: true })} />}
              </>
            )}
          </div>
        }
      >
        <section aria-labelledby="rw-canal">
          {celular ? (
            <h1 id="rw-canal" className="cl-solo-lector">
              Canal de la rifa
            </h1>
          ) : (
            <div className="rw-m-canal__cabeza">
              <Caja icono="canal" tono="pino" lado={44} />
              <div>
                <h2 id="rw-canal">Canal de la rifa</h2>
                <p>{gente}</p>
              </div>
              {menu}
            </div>
          )}
          {terminada && d.resultado ? (
            <div className="rw-m-gano">
              <b>Publicado por Clover</b>
              <strong>{d.resultado.numero.replace('N.º ', '')}</strong>
              {d.resultado.alias ? <h3>Ganó {d.resultado.alias}</h3> : null}
              <p>
                Premio mayor {d.resultado.premioMayor} · {loteria(rifa.loteria).nombre}
              </p>
            </div>
          ) : (
            <div className="rw-solo-celular">
              <RifaCitada rifa={rifa} />
            </div>
          )}
          {!terminada && !cerradas && novedades.length ? <p className="rw-m-apoyo">Solo publicas tú. Les llega como notificación a todos los compradores de esta rifa.</p> : null}
          {cerradas ? (
            <article className="rw-m-novedad">
              <Firma nombre="Clover" verificado clover {...(rifa.cierreVentas ? { fecha: cuandoLargo(rifa.cierreVentas) } : {})} />
              <p>
                Se cerraron las ventas: {formatearCantidad(d.vendidos)} boletos vendidos de {formatearCantidad(rifa.boletos)}. El sorteo es el {formatearFecha(rifa.fechaSorteo)} a las {rifa.horaSorteo}.
              </p>
            </article>
          ) : null}
          {novedades.length
            ? novedades.map((n) => (
                <article key={n.id} className="rw-m-novedad">
                  <Firma nombre={rifador.nombre} verificado={rifador.verificado} fecha={n.fecha}>
                    <MenuMas
                      etiqueta={`Opciones de la novedad: ${n.fecha}`}
                      titulo="Esta novedad"
                      variante="normal"
                      {...(celular && typeof n.vistas === 'number' ? { antes: <DatoVistas vistas={n.vistas} compradores={compradores} /> } : {})}
                      {...(n.vistas && !celular ? { nota: `La vieron ${formatearCantidad(n.vistas)} de ${formatearCantidad(compradores)}.` } : {})}
                      filas={[
                        {
                          icono: 'copiar',
                          texto: 'Copiar el texto',
                          alElegir: () => void copiar(n.texto).then((si) => mostrar(si ? 'Copiaste el texto.' : 'Tu navegador no dejó copiar el texto.', { icono: si ? 'copiar' : 'alerta' })),
                        },
                        ...(terminada ? [] : [{ icono: 'eliminar' as const, texto: 'Borrar', alElegir: () => setBorrar(n) }]),
                      ]}
                    />
                  </Firma>
                  {n.foto ? <FotoNovedad src={n.foto} /> : n.fotoRef ? <FotoGuardada referencia={n.fotoRef} /> : null}
                  <p>{n.texto}</p>
                  {n.vistas !== undefined ? (
                    <small role="status">
                      <Icono nombre={n.vistas === null ? 'reloj' : 'ojo'} tamano={16} />
                      {n.vistas === null ? `Enviando a ${gente}…` : n.vistas === 0 ? 'Aún nadie la ha visto' : celular ? `Lo ${n.vistas === 1 ? 'vio' : 'vieron'} ${plural(n.vistas, 'comprador', 'compradores')}` : `La ${n.vistas === 1 ? 'vio 1 persona' : `vieron ${formatearCantidad(n.vistas)} personas`}`}
                    </small>
                  ) : null}
                </article>
              ))
            : (cerradas || terminada) && !celular
              ? null
              : <EstadoCentrado nivel={2} icono="canal" titulo="Cuéntales cómo va la rifa" texto={terminada ? 'No publicaste novedades en esta rifa.' : 'Lo que publiques aquí les llega a todos los que compraron.'} />}
          {terminada && !celular ? <p className="rw-m-cerrada">Este canal está cerrado. Tus compradores pueden seguir leyéndolo.</p> : null}
        </section>
      </Columnas>
      {celular ? <BarraAccion etiqueta="Escribir en el canal" accion={terminada ? <p className="rw-m-apoyo">Este canal está cerrado. Tus compradores pueden seguir leyéndolo.</p> : escribir} /> : null}
      {borrar ? (
        <Confirmar
          titulo="¿Borrar esta novedad?"
          texto={borrar.vistas ? `Deja de verse para todos. ${borrar.vistas === 1 ? '1 persona ya la vio.' : `${formatearCantidad(borrar.vistas)} personas ya la vieron.`}` : borrar.vistas === undefined ? 'Deja de verse para todos. Quienes ya la leyeron no la vuelven a ver.' : 'Deja de verse para todos.'}
          si="Borrar"
          peligro
          ocupado={borrando}
          alNo={() => setBorrar(null)}
          alSi={() => void quitar(borrar)}
        />
      ) : null}
    </Marco>
  );
}

/** Cuántos la vieron, encima de las opciones de la novedad. */
function DatoVistas({ vistas, compradores }: { vistas: number; compradores: number }) {
  const ahora = new Date();
  const verbo = vistas === 1 ? 'vio' : 'vieron';
  return (
    <div className="rw-m-menu__dato">
      <Caja icono="ojo" lado={44} />
      <span>
        <b>{!vistas ? 'Aún nadie la ha visto' : compradores >= vistas ? `Lo ${verbo} ${formatearCantidad(vistas)} de ${formatearCantidad(compradores)}` : `Lo ${verbo} ${plural(vistas, 'persona', 'personas')}`}</b>
        <small>
          Hasta hoy a las {String(ahora.getHours()).padStart(2, '0')}:{String(ahora.getMinutes()).padStart(2, '0')}
        </small>
      </span>
    </div>
  );
}

function Firma({ nombre, verificado, clover, fecha, children }: { nombre: string; verificado: boolean; clover?: boolean; fecha?: string; children?: ReactNode }) {
  return (
    <header>
      {clover ? <Caja icono="autorizacion" lado={44} className="rw-m-firma is-clover" /> : <span className="rw-m-firma" aria-hidden="true">{inicialesNombre(nombre)}</span>}
      <div>
        <b>
          {nombre} {verificado ? <InsigniaVerificado tamano={16} /> : null}
        </b>
        {fecha ? <span>{fecha}</span> : null}
      </div>
      {children}
    </header>
  );
}

interface FotoElegida {
  archivo: File;
  url: string;
}

function FotoGuardada({ referencia }: { referencia: string }) {
  const { url, fallo } = useFoto(referencia, (r) => r.leerFotoMensaje(referencia));
  return url ? <FotoNovedad src={url} /> : <p className="rw-m-apoyo">{fallo ? 'No pudimos abrir la foto.' : 'Abriendo la foto…'}</p>;
}

function FotoNovedad({ src, children }: { src: string; children?: ReactNode }) {
  return (
    <div className="rw-m-foto-novedad">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="Foto de la novedad" />
      {children}
    </div>
  );
}

function Ideas({ lista, alElegir }: { lista: ReturnType<typeof ideas>; alElegir: (texto: string) => void }) {
  const celular = useCelular();
  return (
    <section className="rw-m-ideas" aria-labelledby="rw-ideas">
      {celular ? (
        <h2 id="rw-ideas" className="rw-m-firma-ia">
          <AvatarIA lado={22} />
          Ideas del asistente · Inteligencia artificial
        </h2>
      ) : (
        <h2 id="rw-ideas">Ideas del asistente</h2>
      )}
      <ul className="rw-m-lista">
        {lista.map((i) => (
          <li key={i.titulo}>
            <button type="button" onClick={() => alElegir(i.texto)}>
              <span>
                <b>{i.titulo}</b>
                <small>{i.detalle}</small>
              </span>
              <Icono nombre="adelante" tamano={20} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function EscribirNovedad({ d, gente, inicial, sugeridoInicial, confirmando, lista, alCerrar, alPublicar, alFallar }: {
  d: DatosCanal;
  gente: string;
  inicial: string;
  sugeridoInicial: boolean;
  confirmando: boolean;
  lista: ReturnType<typeof ideas>;
  alCerrar: () => void;
  alPublicar: (texto: string, foto: FotoElegida | null) => Promise<void>;
  alFallar: (e: unknown) => void;
}) {
  const celular = useCelular();
  const [texto, setTexto] = useState(inicial);
  const [sugerido, setSugerido] = useState(sugeridoInicial);
  const [ignorada, setIgnorada] = useState<string | null>(null);
  const [foto, setFoto] = useState<FotoElegida | null>(null);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState(confirmando);
  const [salir, setSalir] = useState(false);
  const [publicando, setPublicando] = useState(false);
  const [adjuntar, setAdjuntar] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);
  const camara = useRef<HTMLInputElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  // En celular el teclado taparía la mitad de la página: lo abre quien escribe.
  useEffect(() => {
    if (!window.matchMedia?.('(max-width: 767px)').matches) caja.current?.querySelector('textarea')?.focus({ preventScroll: true });
  }, []);

  const error = errorContacto(texto, ERROR_NOVEDAD);
  const presion = !error && PRESION.test(texto) && ignorada !== texto && d.disponibles > 0;
  const claro = `Quedan ${formatearCantidad(d.disponibles)} boletos de ${formatearCantidad(d.rifa.boletos)}. El sorteo es el ${formatearFecha(d.rifa.fechaSorteo)}.`;
  const cerrarConfirmar = useEstable(() => {
    if (!publicando) setConfirmar(false);
  });
  const elegirFoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const mal = errorArchivo('adjunto_mensaje', f);
    setErrorFoto(mal);
    if (!mal) setFoto({ archivo: f, url: URL.createObjectURL(f) });
  };
  const usar = (t: string) => {
    setTexto(t);
    setSugerido(true);
  };

  return (
    <>
      <div className="rw-solo-escritorio rw-m-canal__migas">
        <MigasEditor alVolver={() => (texto.trim() || foto ? setSalir(true) : alCerrar())} />
      </div>
      <Columnas ancho={424} etiquetaLateral="Ideas" lateral={<div className="rw-m-canal__lado rw-solo-escritorio"><Ideas lista={lista} alElegir={usar} /></div>}>
        <div className="rw-m-editor" ref={caja}>
          <p>{d.compradores ? `Llega a los ${gente}, con notificación.` : celular ? 'Les llega a tus compradores, con notificación.' : 'Aún no hay compradores: la leen quienes compren después.'}</p>
          <p className="cl-solo-lector" role="alert">
            {error}
          </p>
          <Campo etiqueta="Qué les quieres contar" {...(error ? { error } : { ayuda: `${texto.length} de ${MAXIMO}` })}>
            <AreaTexto
              valor={texto}
              alCambiar={(v) => {
                setTexto(v);
                if (!v) setSugerido(false);
              }}
              filas={5}
              maxLength={MAXIMO}
              placeholder="Escribe una novedad para tus compradores"
            />
          </Campo>
          {sugerido && texto ? (
            <p className="rw-m-sugerido">
              <AvatarIA lado={22} />
              Texto sugerido. Revísalo antes de publicar.
              <button
                type="button"
                onClick={() => {
                  setTexto('');
                  setSugerido(false);
                }}
              >
                Quitar
              </button>
            </p>
          ) : null}
          {foto ? (
            <FotoNovedad src={foto.url}>
              <BotonIcono icono="cerrar" etiqueta="Quitar la foto" className="cl-vidrio cl-vidrio--oscuro" onClick={() => setFoto(null)} />
            </FotoNovedad>
          ) : (
            <div className="rw-m-editor__foto">
              <Boton compacto variante="secundario" icono="imagen" onClick={() => (celular ? setAdjuntar(true) : archivo.current?.click())}>
                Agregar foto
              </Boton>
              {errorFoto ? <small role="alert">{errorFoto}</small> : <small>Sin menores, sin dinero en efectivo y sin datos de contacto.</small>}
            </div>
          )}
          <input
            ref={archivo}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={elegirFoto}
          />
          <input ref={camara} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden onChange={elegirFoto} />
          {presion ? (
            <div className="rw-m-consejo" role="status">
              <p className="rw-m-consejo__firma">
                <AvatarIA lado={22} />
                Asistente · Inteligencia artificial
              </p>
              <p>Quedan {formatearCantidad(d.disponibles)} boletos, no son los últimos. Así suena más claro:</p>
              <p>
                <b>«{claro}»</b>
              </p>
              <div>
                <Boton compacto onClick={() => usar(claro)}>
                  Usar este texto
                </Boton>
                <Boton compacto variante="secundario" onClick={() => setIgnorada(texto)}>
                  Dejar el mío
                </Boton>
              </div>
            </div>
          ) : null}
          {!texto.trim() ? (
            <div className="rw-solo-celular">
              <Ideas lista={lista} alElegir={usar} />
            </div>
          ) : null}
          <div className="rw-m-editor__pie">
            <Boton variante="compra" deshabilitado={!texto.trim() || Boolean(error)} onClick={() => setConfirmar(true)}>
              Publicar
            </Boton>
            <Boton id="rw-cancelar-novedad" variante="secundario" onClick={() => (texto.trim() || foto ? setSalir(true) : alCerrar())}>
              Cancelar
            </Boton>
          </div>
        </div>
      </Columnas>
      <Dialogo
        abierto={confirmar}
        alCerrar={cerrarConfirmar}
        titulo="Así saldrá"
        ancho={600}
        pie={
          <>
            <Boton variante="secundario" deshabilitado={publicando} onClick={() => setConfirmar(false)}>
              Seguir editando
            </Boton>
            <Boton
              variante="compra"
              cargando={publicando}
              onClick={async () => {
                setPublicando(true);
                try {
                  await alPublicar(texto.trim(), foto);
                } catch (e) {
                  setPublicando(false);
                  setConfirmar(false);
                  alFallar(e);
                }
              }}
            >
              Publicar ahora
            </Boton>
          </>
        }
      >
        <article className="rw-m-novedad rw-m-novedad--previa">
          <Firma nombre={d.rifador.nombre} verificado={d.rifador.verificado} {...(celular ? { fecha: 'Ahora' } : {})} />
          {foto ? <FotoNovedad src={foto.url} /> : null}
          <p>{texto}</p>
        </article>
        <p className="rw-m-apoyo">Les llega a {gente}. No se puede editar después; sí puedes borrarla.</p>
      </Dialogo>
      {adjuntar ? (
        <HojaFilas
          titulo="Adjuntar"
          alCerrar={() => setAdjuntar(false)}
          filas={[
            { icono: 'camara', texto: 'Tomar una foto', alElegir: () => camara.current?.click() },
            { icono: 'imagen', texto: 'Elegir de la galería', alElegir: () => archivo.current?.click() },
          ]}
          nota="Sin dinero en efectivo, sin menores y sin datos de contacto."
        />
      ) : null}
      {salir ? <Confirmar titulo="¿Salir sin publicar?" texto="Se borra lo que escribiste." si="Salir" no="Seguir editando" peligro alSi={alCerrar} alNo={() => setSalir(false)} /> : null}
    </>
  );
}

function MigasEditor({ alVolver }: { alVolver: () => void }) {
  return (
    <div
      onClickCapture={(e) => {
        if (!(e.target as HTMLElement).closest('a')) return;
        e.preventDefault();
        alVolver();
      }}
    >
      <Migas pasos={[{ texto: 'Canal', href: '#' }, { texto: 'Nueva novedad' }]} />
    </div>
  );
}
