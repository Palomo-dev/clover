'use client';

/**
 * Piezas comunes de Mensajes, canal, grupos, preguntas y asistente (R22 a R28): las tres columnas, avatares,
 * menús, confirmaciones, elegir una, lo que se oculta y las fechas cortas.
 */
import Link from 'next/link';
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { fotoEnAncho } from '@clover/tokens/fotos';
import type { NombreIcono } from '@clover/tokens/iconos';
import { formatearCantidad, formatearFecha, formatearHora, ocultarContactos, validarArchivo, type AvisoOcultado, type Grupo, type PropositoArchivo, type Rifa } from '@clover/datos-rifadores';
import { Boton, BotonIcono, Icono, InsigniaVerificado } from '@clover/ui-web';
import { useEstable, useFoto } from '@/datos/foto-propia';
import { AvisoFlotante, CerrarMenu, Dialogo, EstadoCentrado, EstadoErrorCarga, FilaMenu, MenuEmergente, MiniaturaPremio, useCelular } from '@/locales/kit';

/** Lo que `ocultarContactos` deja en lugar de un teléfono o un enlace. */
export const MARCA_OCULTO = '••••';

/* --- Fechas y nombres ------------------------------------------------------ */

const diaAntes = (dia: string) => new Date(Date.parse(`${dia}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/** `09:34` si es de hoy, «Ayer», o `28/11/2026`. Vacío si todavía no hay ningún mensaje. */
export function cuandoCorto(instante: string, hoy: string): string {
  if (!instante) return '';
  const dia = instante.slice(0, 10);
  return dia === hoy ? formatearHora(instante) : dia === diaAntes(hoy) ? 'Ayer' : formatearFecha(instante);
}

/** «Hoy», «Ayer» o la fecha, para separar los días de una conversación. */
export const diaCorto = (dia: string, hoy: string): string => (dia === hoy ? 'Hoy' : dia === diaAntes(hoy) ? 'Ayer' : formatearFecha(dia));

/** Iniciales de un alias: «laura.r» → LR, «juanca88» → JU. */
export function iniciales(texto: string): string {
  const partes = texto.split(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]+/).filter(Boolean);
  const [a = '', b = ''] = partes;
  return (b ? `${a.charAt(0)}${b.charAt(0)}` : a.slice(0, 2)).toUpperCase() || '?';
}

/** Iniciales de un nombre propio, con las palabras en mayúscula: «Motos del Valle S.A.S.» → MV. */
export function inicialesNombre(nombre: string): string {
  const palabras = nombre.split(/\s+/).filter((p) => /^[A-ZÁÉÍÓÚÑ]/.test(p));
  return palabras.length >= 2 ? palabras.slice(0, 2).map((p) => p[0]).join('') : iniciales(nombre);
}

export const plural = (n: number, uno: string, varios: string) => `${formatearCantidad(n)} ${n === 1 ? uno : varios}`;

/* --- Avatares y cajas ------------------------------------------------------ */

export function Av({ alias, foto, lado = 48, pino }: { alias: string; foto?: string | undefined; lado?: 32 | 44 | 48 | 72 | 76; pino?: boolean }) {
  // Las iniciales están debajo hasta que la foto carga: si tarda o falla, nunca queda un hueco.
  const [rota, setRota] = useState<string>();
  return (
    <span className={`rw-m-av rw-m-av--${lado}${pino ? ' is-pino' : ''}`} aria-hidden="true">
      {pino ? inicialesNombre(alias) : iniciales(alias)}
      {foto && foto !== rota ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={fotoEnAncho(foto, lado * 3)} alt="" loading="lazy" decoding="async" onError={() => setRota(foto)} />
      ) : null}
    </span>
  );
}

export { useEstable, useFoto };

/** El asistente siempre es el trébol sobre negro. */
export function AvatarIA({ lado = 48 }: { lado?: 20 | 22 | 32 | 44 | 48 | 64 }) {
  return (
    <span className={`rw-m-ia rw-m-ia--${lado}`} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/marca/clover_simbolo_negativo_sinfondo.svg" alt="" />
    </span>
  );
}

export function Caja({ icono, tono = 'menta', lado = 48, className }: { icono: NombreIcono; tono?: 'menta' | 'pino'; lado?: 44 | 48 | 52 | 76; className?: string }) {
  return (
    <span className={`rw-m-caja rw-m-caja--${lado}${tono === 'pino' ? ' is-pino' : ''}${className ? ` ${className}` : ''}`} aria-hidden="true">
      <Icono nombre={icono} tamano={lado === 76 ? 32 : 24} />
    </span>
  );
}

/** Por qué no sirve un archivo (tipo o tamaño), o `null`. */
export const errorArchivo = (proposito: PropositoArchivo, f: File): string | null => validarArchivo(proposito, { nombre: f.name, tipo: f.type, tamano: f.size })?.mensaje ?? null;

/** La foto del grupo o, si no tiene, su ícono. */
export function CajaGrupo({ grupo, lado }: { grupo?: Pick<Grupo, 'id' | 'foto' | 'conFoto'> | undefined; lado: 44 | 48 | 52 | 76 }) {
  const { url } = useFoto(grupo?.conFoto ? `${grupo.id}:${grupo.foto ?? ''}` : null, (r) => r.leerFotoGrupo(grupo?.id ?? '', grupo?.foto));
  if (!url) return <Caja icono="usuarios" lado={lado} />;
  return (
    <span className={`rw-m-caja rw-m-caja--${lado} rw-m-caja--foto`} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" />
    </span>
  );
}

/* --- Las tres columnas ----------------------------------------------------- */

/**
 * Lista, centro y, desde 1024, el lateral. En celular se ve una sola: `panel` dice cuál, y con «centro»
 * la conversación ocupa toda la pantalla.
 */
export function Trio({ panel, lista, etiquetaLista, centro, etiquetaCentro, lado, etiquetaLado, className }: {
  panel: 'lista' | 'centro';
  lista: ReactNode;
  etiquetaLista: string;
  centro: ReactNode;
  etiquetaCentro: string;
  lado?: ReactNode;
  etiquetaLado?: string;
  className?: string;
}) {
  return (
    <main className="rw-contenedor rw-m-pagina">
      <div className={`rw-m${lado ? ' con-lado' : ''}${className ? ` ${className}` : ''}`} data-panel={panel}>
        <section className="rw-m__lista" aria-label={etiquetaLista}>
          {lista}
        </section>
        <section className="rw-m__centro" aria-label={etiquetaCentro}>
          {centro}
        </section>
        {lado ? (
          <aside className="rw-m__lado" aria-label={etiquetaLado}>
            {lado}
          </aside>
        ) : null}
      </div>
    </main>
  );
}

/** Barra de arriba de una conversación. En celular trae volver. */
export function BarraHilo({ volver, etiquetaVolver = 'Volver a Mensajes', alVolver, inicio, titulo, apoyo, acciones, nivel = 1, cierra }: {
  volver?: string;
  etiquetaVolver?: string;
  alVolver?: () => void;
  inicio?: ReactNode;
  /** Sin él, solo el círculo de volver (una página que ya tiene su título grande). */
  titulo?: ReactNode;
  apoyo?: ReactNode;
  acciones?: ReactNode;
  nivel?: 1 | 2;
  /** Una X en lugar de la flecha: la página se cierra. */
  cierra?: boolean;
}) {
  const Titulo = nivel === 1 ? 'h1' : 'h2';
  return (
    <header className="rw-m-barra">
      {alVolver ? (
        <span className="rw-solo-celular">
          <BotonIcono icono={cierra ? 'cerrar' : 'atras'} etiqueta={etiquetaVolver} onClick={alVolver} />
        </span>
      ) : volver ? (
        <Link className="cl-btn-icono rw-solo-celular" href={volver} aria-label={etiquetaVolver}>
          <Icono nombre="atras" />
        </Link>
      ) : null}
      {inicio}
      <div className="rw-m-barra__texto">
        {titulo ? <Titulo>{titulo}</Titulo> : null}
        {apoyo ? <p>{apoyo}</p> : null}
      </div>
      {acciones}
    </header>
  );
}

/** Cabecera de celular de una página que se cierra: solo el círculo con la X. */
export const cabezaCerrar = (alCerrar: () => void, mas: { titulo?: string; acciones?: ReactNode } = {}) => ({
  titulo: ' ',
  inicio: <BotonIcono icono="cerrar" etiqueta="Cerrar" variante="relleno" onClick={alCerrar} />,
  ...mas,
});

/* --- Menú de opciones ------------------------------------------------------ */

export interface FilaMas {
  icono: NombreIcono;
  texto: ReactNode;
  apoyo?: ReactNode;
  href?: string;
  alElegir?: () => void;
  deshabilitada?: boolean;
}

/** Coloca el menú junto a su botón, por encima de lo que recorta, y lo sube si abajo no cabe. */
function Colocar({ lado }: { lado: 'derecha' | 'izquierda' }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const pop = ref.current?.closest<HTMLElement>('.rw-pop');
    const ancla = pop?.parentElement;
    if (!pop || !ancla) return;
    const poner = () => {
      const a = ancla.getBoundingClientRect();
      const x = Math.max(16, Math.min(lado === 'derecha' ? a.right - pop.offsetWidth : a.left, window.innerWidth - pop.offsetWidth - 16));
      const abajo = a.bottom + 8;
      const y = abajo + pop.offsetHeight <= window.innerHeight - 16 ? abajo : Math.max(16, a.top - 8 - pop.offsetHeight);
      pop.style.setProperty('--x', `${x}px`);
      pop.style.setProperty('--y', `${y}px`);
    };
    // En celular el menú es una hoja: tocar el velo (que es del ancla) la cierra.
    const velo = (e: MouseEvent) => {
      if (e.target === ancla) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    };
    poner();
    pop.querySelector<HTMLElement>('.rw-pop__fila')?.focus({ preventScroll: true });
    window.addEventListener('resize', poner);
    document.addEventListener('scroll', poner, true);
    ancla.addEventListener('mousedown', velo);
    return () => {
      window.removeEventListener('resize', poner);
      document.removeEventListener('scroll', poner, true);
      ancla.removeEventListener('mousedown', velo);
    };
  }, [lado]);
  return <span ref={ref} hidden />;
}

/** «…» con sus opciones. En celular sube como hoja, con `titulo`. Las flechas pasan de una fila a otra. */
export function MenuMas({ etiqueta, titulo, filas, antes, nota, icono = 'mas-opciones', variante = 'relleno', lado = 'derecha', ancho, className }: {
  etiqueta: string;
  titulo: ReactNode;
  filas: FilaMas[];
  /** Encima de las filas: un dato que no se toca. */
  antes?: ReactNode;
  nota?: ReactNode;
  icono?: NombreIcono;
  variante?: 'normal' | 'relleno';
  lado?: 'derecha' | 'izquierda';
  /** 340 para adjuntar; 320 los demás. */
  ancho?: 340;
  className?: string;
}) {
  const flechas = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const todas = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('.rw-pop__fila:not(:disabled)'));
    if (!todas.length) return;
    e.preventDefault();
    const i = todas.indexOf(document.activeElement as HTMLElement);
    todas[(i + (e.key === 'ArrowDown' ? 1 : -1) + todas.length) % todas.length]?.focus();
  };
  return (
    <div className="rw-m-ancla" onKeyDown={flechas}>
      <MenuEmergente
        etiqueta={etiqueta}
        lado={lado}
        className={`rw-m-menu${ancho ? ' rw-m-menu--340' : ''}${className ? ` ${className}` : ''}`}
        boton={(p) => <BotonIcono icono={icono} etiqueta={etiqueta} variante={variante} {...p} />}
      >
        <Colocar lado={lado} />
        <div className="rw-m-menu__cabeza rw-solo-celular">
          <b>{titulo}</b>
          <CerrarMenu />
        </div>
        {antes}
        {filas.map((f, i) => (
          <FilaMenu
            key={i}
            icono={f.icono}
            {...(f.apoyo ? { apoyo: f.apoyo } : {})}
            {...(f.href ? { href: f.href } : {})}
            {...(f.alElegir ? { alElegir: f.alElegir } : {})}
            {...(f.deshabilitada ? { deshabilitada: true } : {})}
          >
            {f.texto}
          </FilaMenu>
        ))}
        {nota ? <p className="rw-m-menu__nota">{nota}</p> : null}
      </MenuEmergente>
    </div>
  );
}

/** Hoja de abajo con filas que se tocan. Solo en celular: en escritorio esas opciones van en un menú o en la página. */
export function HojaFilas({ titulo, filas, alCerrar, antes, nota }: { titulo: string; filas: FilaMas[]; alCerrar: () => void; antes?: ReactNode; nota?: ReactNode }) {
  const cerrar = useEstable(alCerrar);
  return (
    <Dialogo abierto alCerrar={cerrar} titulo={titulo}>
      {antes}
      <ul className="rw-m-hoja">
        {filas.map((f, i) => {
          const dentro = (
            <>
              <Caja icono={f.icono} lado={44} />
              <span>
                <b>{f.texto}</b>
                {f.apoyo ? <small>{f.apoyo}</small> : null}
              </span>
              <Icono nombre="adelante" tamano={20} />
            </>
          );
          return (
            <li key={i}>
              {f.href ? (
                <Link href={f.href}>{dentro}</Link>
              ) : (
                <button
                  type="button"
                  disabled={f.deshabilitada}
                  onClick={() => {
                    alCerrar();
                    f.alElegir?.();
                  }}
                >
                  {dentro}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {nota ? <p className="rw-m-apoyo">{nota}</p> : null}
    </Dialogo>
  );
}

/** No cargó: en celular, con el ícono y las palabras de la app. */
export function ErrorPagina({ alReintentar, nivel = 1, titulo = 'No pudimos cargar esto', corto = titulo, texto = 'Revisa tu conexión e intenta de nuevo.', escritorio }: { alReintentar: () => void; nivel?: 1 | 2; titulo?: string; /** El título en celular, si es otro. */ corto?: string; texto?: string; /** En computador y tableta, si no es el texto de siempre. */ escritorio?: string }) {
  const celular = useCelular();
  const acciones = <Boton onClick={alReintentar}>Reintentar</Boton>;
  if (!celular) return escritorio ? <EstadoCentrado tono="error" nivel={nivel} titulo={titulo} texto={escritorio} acciones={acciones} /> : <EstadoErrorCarga nivel={nivel} titulo={titulo} alReintentar={alReintentar} />;
  return <EstadoCentrado tono="error" icono="sin-red" nivel={nivel} titulo={corto} texto={texto} acciones={acciones} />;
}

/* --- Diálogos -------------------------------------------------------------- */

/** Una pregunta y dos salidas. `peligro`: borra, bloquea o cierra algo. */
export function Confirmar({ titulo, texto, si, no = 'Cancelar', alSi, alNo, peligro, compra, ocupado, ancho, hoja, children }: {
  titulo: string;
  texto?: ReactNode;
  si: string;
  no?: string;
  alSi: () => void;
  alNo: () => void;
  peligro?: boolean;
  /** La acción principal de la vista: publicar, crear. */
  compra?: boolean;
  ocupado?: boolean;
  ancho?: 440 | 520 | 600;
  /** En celular sube desde abajo: lo que se confirma hay que leerlo, no solo decir que sí. */
  hoja?: boolean;
  children?: ReactNode;
}) {
  const cerrar = useEstable(alNo);
  return (
    <Dialogo
      abierto
      alCerrar={cerrar}
      titulo={titulo}
      {...(hoja ? {} : { className: 'rw-cta-centro' })}
      {...(ancho ? { ancho } : {})}
      pie={
        <>
          <Boton variante="secundario" onClick={alNo}>
            {no}
          </Boton>
          <Boton variante={peligro ? 'destructivo' : compra ? 'compra' : 'principal'} cargando={ocupado ?? false} onClick={alSi}>
            {si}
          </Boton>
        </>
      }
    >
      {texto ? <p>{texto}</p> : null}
      {children}
    </Dialogo>
  );
}

/** Elegir una sola, con el círculo a la derecha. */
export function Radios<V extends string>({ etiqueta, valor, alCambiar, opciones }: {
  etiqueta: string;
  valor: V | null;
  alCambiar: (v: V) => void;
  opciones: readonly { valor: V; texto: ReactNode; apoyo?: ReactNode }[];
}) {
  const nombre = useId();
  return (
    <div className="rw-m-radios" role="radiogroup" aria-label={etiqueta}>
      {opciones.map((o) => (
        <label key={o.valor}>
          <span>
            <b>{o.texto}</b>
            {o.apoyo ? <small>{o.apoyo}</small> : null}
          </span>
          <input type="radio" className="rw-radio" name={nombre} checked={valor === o.valor} onChange={() => alCambiar(o.valor)} />
        </label>
      ))}
    </div>
  );
}

/* --- Avisos cortos --------------------------------------------------------- */

export interface Aviso {
  texto: string;
  icono?: NombreIcono;
  deshacer?: () => void;
}

/** El aviso negro de abajo, con «Deshacer» si se puede. */
export function useAvisos() {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const cerrar = useCallback(() => setAviso(null), []);
  const mostrar = useCallback((texto: string, mas: Omit<Aviso, 'texto'> = {}) => setAviso({ texto, ...mas }), []);
  const dibujo = aviso ? (
    <AvisoFlotante
      texto={aviso.texto}
      alCerrar={cerrar}
      {...(aviso.icono ? { icono: aviso.icono } : {})}
      {...(aviso.deshacer
        ? {
            accion: {
              etiqueta: 'Deshacer',
              alPresionar: () => {
                aviso.deshacer?.();
                cerrar();
              },
            },
          }
        : {})}
    />
  ) : null;
  return { mostrar, dibujo };
}

/** Copia un texto; `false` si el navegador no deja. */
export async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return false;
  }
}

/* --- Lo que se oculta ------------------------------------------------------ */

const ETIQUETA_OCULTO: Record<AvisoOcultado, string> = { telefono: 'Teléfono oculto', 'enlace-pago': 'Enlace oculto' };

/**
 * Texto de un mensaje con lo oculto dibujado como píldora: «Teléfono oculto» o «Enlace oculto». Lo original nunca llega
 * a la pantalla; la marca `••••` del repositorio queda dentro de la píldora para lectores y copias.
 */
export function TextoConOcultos({ texto, avisos }: { texto: string; avisos?: AvisoOcultado[] | undefined }) {
  const trozos = texto.split(MARCA_OCULTO);
  if (trozos.length === 1) return <>{texto}</>;
  const tipos = avisos?.length ? avisos : (['telefono'] as AvisoOcultado[]);
  return (
    <>
      {trozos.map((t, i) => (
        <Fragment key={i}>
          {t}
          {i < trozos.length - 1 ? (
            <span className="rw-m-oculto">
              <Icono nombre="ojo-tachado" tamano={16} />
              <span className="cl-solo-lector">{MARCA_OCULTO} </span>
              {ETIQUETA_OCULTO[tipos[Math.min(i, tipos.length - 1)] ?? 'telefono']}
            </span>
          ) : null}
        </Fragment>
      ))}
    </>
  );
}

/** Qué lleva este texto que no se puede compartir. */
export const detectarContactos = (texto: string): AvisoOcultado[] => (texto.trim() ? ocultarContactos(texto).avisos : []);

/** Error de un texto público (novedad, respuesta): el teléfono primero. */
export function errorContacto(texto: string, mensajes: Record<AvisoOcultado, string>): string | null {
  const a = detectarContactos(texto);
  return a.includes('telefono') ? mensajes.telefono : a.includes('enlace-pago') ? mensajes['enlace-pago'] : null;
}

/** Cómo se dice el nivel de garantías de una rifa: sale de sus datos, nunca se supone. */
export const selloDe = (rifa: Rifa): string => (rifa.autorizacion ? '5 garantías' : 'Verificada por Clover');

const ESTADO_CITA: Partial<Record<Rifa['estado'], string>> = {
  'Ventas cerradas': 'Ventas cerradas',
  Sorteada: 'Sorteada',
  'Ganador no vendido': 'Ganador no vendido',
  'Premio entregado': 'Premio entregado',
  Liquidada: 'Terminada',
};

/** La rifa de la que se habla: lleva a su página. */
export function RifaCitada({ rifa, className }: { rifa: Rifa; className?: string }) {
  return (
    <Link className={`rw-m-rifa${className ? ` ${className}` : ''}`} href={`/rifas/${rifa.id}`}>
      <RifaCitadaContenido rifa={rifa} />
    </Link>
  );
}

export function RifaCitadaContenido({ rifa }: { rifa: Rifa }) {
  // La app siempre dice qué la respalda; su estado ya lo cuenta el canal.
  const estado = useCelular() ? undefined : ESTADO_CITA[rifa.estado];
  return (
    <>
      <MiniaturaPremio premio={rifa.premio} tono="pino" className="rw-m-rifa__foto" />
      <span className="rw-m-rifa__texto">
        <b>{rifa.titulo}</b>
        <span>
          {estado ? (
            estado
          ) : (
            <>
              <InsigniaVerificado tamano={16} /> {selloDe(rifa)}
            </>
          )}
        </span>
      </span>
      <Icono nombre="adelante" tamano={20} />
    </>
  );
}

/** Campo de texto que crece con lo escrito, hasta `max` líneas de 22. */
export function useCrece(ref: React.RefObject<HTMLTextAreaElement | null>, valor: string, max = 5) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(max * 22 + 22, el.scrollHeight)}px`;
  }, [ref, valor, max]);
}

/** Baja al final cuando llega algo nuevo. Con `piezas`, si la última no cabe entera, se ve desde su comienzo. */
export function useAlFinal(cuantos: number, piezas?: string) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Vacío se ve desde el comienzo. Con mensajes, lo último, aunque la letra o una foto lleguen después y lo empujen.
    const bajar = () => {
      el.scrollTop = cuantos ? el.scrollHeight : 0;
      const ultima = piezas ? [...el.querySelectorAll(piezas)].at(-1) : undefined;
      if (!cuantos || !ultima) return;
      const sobra = el.getBoundingClientRect().top + 12 - ultima.getBoundingClientRect().top;
      if (sobra > 0) el.scrollTop -= sobra;
    };
    bajar();
    if (!cuantos || typeof ResizeObserver === 'undefined') return;
    const mira = new ResizeObserver(bajar);
    for (const hijo of el.children) mira.observe(hijo);
    const fin = setTimeout(() => mira.disconnect(), 1500);
    return () => {
      clearTimeout(fin);
      mira.disconnect();
    };
  }, [cuantos, piezas]);
  return ref;
}
