'use client';

/** R7 · Premio: fotos, nombre, categoría, valor, descripción y video. Estados: `borrador`, `sin-cupo`; `?foco=valor`. */
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type DragEvent, type ReactNode, type RefObject } from 'react';
import { agruparMiles, calcularCupo, formatearFecha, formatearHora, HOY, LIMITES_ARCHIVO, type BorradorRifa, type Categoria } from '@clover/datos-rifadores';
import { Boton, Icono, Ilustracion } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo, dibujoCategoria, useCelular } from '@/locales/kit';
import { useVariante } from '@/locales/variante';
import { AsistentePasos, useAbrirAsistente } from './asistente-pasos';
import { CamaraDocumento, PERMISO_PREMIO } from './camara-documento';
import { formatearMB, leerPesos, mensajeSubida, revisarArchivo } from './comun';
import { useAsistente, type Cupo } from './contexto';
import { archivoListo, nuevaClave, type ArchivoLocal } from './ejemplo';
import { FotoBorrador, BotonElegir, CampoForm, describe, Enlace, ErrorTexto, ListaOpciones, Nota, TarjetaFila, useFija, VistaPrevia } from './piezas';
import { PortadaPremio } from '@/locales/kit/miniatura';

export const MAX_NOMBRE = 60;
const MAX_DESCRIPCION = 600;
export const MAX_FOTOS = 8;
export const MIN_FOTOS = 3;
export const MAX_VIDEO_S = 60;
export const MAX_MB = LIMITES_ARCHIVO.foto_premio.mb;
/** «JPG, PNG o WEBP»: los tipos que acepta `POST /archivos` para las fotos del premio. */
const unir = (t: readonly string[], y: string) => (t.length < 2 ? (t[0] ?? '') : `${t.slice(0, -1).join(', ')} ${y} ${t[t.length - 1]}`);
export const TIPOS_FOTO = unir(LIMITES_ARCHIVO.foto_premio.tipos, 'o');
export const TIPOS_FOTO_NI = unir(LIMITES_ARCHIVO.foto_premio.tipos, 'ni');

const NO_SE_PUEDE = [
  'Dinero en efectivo, bonos, tarjetas de regalo ni criptomonedas',
  'Bienes usados, reacondicionados o de exhibición',
  'Armas, municiones y explosivos',
  'Bebidas alcohólicas',
  'Tabaco, vapeadores y sus accesorios',
  'Medicamentos',
  'Animales',
  'Vivienda sin certificado de tradición a tu nombre, o con hipoteca o embargos',
  'Boletos de otras rifas o loterías',
];

/** En celular, la lista corta de la app. */
const NO_SE_PUEDE_APP = ['Dinero, bonos o criptomonedas', 'Bienes usados o remanufacturados', 'Armas y municiones', 'Alcohol, tabaco y vapeadores', 'Medicamentos y sustancias', 'Animales', 'Réplicas o marcas falsas', 'Bienes con deuda o embargo', 'Inmuebles sin póliza de una aseguradora'];

type Campo = 'fotos' | 'nombre' | 'categoria' | 'valor' | 'descripcion' | 'video';

/** Texto del cupo agotado, en dos líneas: qué pasó y qué puedes hacer. */
export function textoSinCupo(c: Cupo): { titulo: string; detalle: string } {
  return {
    titulo: `Ya creaste ${c.maximo} ${c.maximo === 1 ? 'rifa' : 'rifas'} en ${c.mes}`,
    detalle: c.proximaFecha ? `Déjala lista como borrador y envíala desde el ${formatearFecha(c.proximaFecha)}.` : 'Déjala lista como borrador y envíala cuando se renueve tu cupo.',
  };
}

/** Cupo agotado de la variante `?estado=sin-cupo`, calculado con la lógica del paquete. */
export function cupoAgotado(c: Cupo, hoy: string): Cupo {
  const r = calcularCupo(Array.from({ length: c.maximo }, () => hoy), hoy, c.maximo);
  return { ...c, usadas: r.usadas, ...(r.proximaFecha ? { proximaFecha: r.proximaFecha } : {}) };
}

/** Texto de la opción: las categorías «por validar» llevan su marca. */
export function textoCategoria(c: Pick<Categoria, 'nombre' | 'estado'>): string {
  return c.estado === 'por validar' ? `${c.nombre} · por validar` : c.nombre;
}

/** «Empezar otra rifa» descarta el borrador; si el repositorio no lo deja, se muestra su mensaje y nada cambia. */
function DialogoBorrador({ b, alSeguir, alOtra }: { b: BorradorRifa; alSeguir: () => void; alOtra: () => Promise<string | null> }) {
  const [error, setError] = useState<string | null>(null);
  const [descartando, setDescartando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const nombre = b.premio.nombre?.trim() || 'Rifa sin nombre';
  const seguir = useFija(alSeguir);
  const otra = async () => {
    setDescartando(true);
    setError(null);
    const e = await alOtra();
    setDescartando(false);
    setError(e);
  };
  return confirmar ? (
    <Dialogo
      key="otra"
      abierto
      alCerrar={seguir}
      titulo="¿Empezar otra rifa?"
      className="rw-c-apilado"
      pie={
        <>
          <Boton variante="secundario" onClick={alSeguir}>
            Seguir con el borrador
          </Boton>
          <Boton variante="destructivo" cargando={descartando} {...(error ? { 'aria-describedby': 'r7-error-descartar' } : {})} onClick={() => void otra()}>
            Borrar y empezar
          </Boton>
        </>
      }
    >
      <p>Se borra el borrador de «{nombre}». No se puede recuperar.</p>
      <ErrorTexto id="r7-error-descartar">{error}</ErrorTexto>
    </Dialogo>
  ) : (
    <Dialogo
      key="borrador"
      abierto
      alCerrar={seguir}
      titulo="Tienes una rifa sin terminar"
      className="rw-c-apilado"
      pie={
        <>
          <Boton variante="secundario" onClick={() => setConfirmar(true)}>
            Empezar otra rifa
          </Boton>
          <Boton variante="compra" onClick={alSeguir}>
            Seguir con el borrador
          </Boton>
        </>
      }
    >
      <div className="rw-crear__borrador rw-c-borrador">
        <span className="rw-crear__foto">
          <PortadaPremio premio={b.premio} />
        </span>
        <div>
          <b>{nombre}</b>
          <p>
            Borrador guardado el {formatearFecha(b.actualizado)} · {formatearHora(b.actualizado)}
          </p>
        </div>
      </div>
    </Dialogo>
  );
}

function DialogoSinCupo({ cupo, alPreparar, alCerrar }: { cupo: Cupo; alPreparar: () => void; alCerrar: () => void }) {
  const t = textoSinCupo(cupo);
  return (
    <Dialogo
      abierto
      alCerrar={useFija(alCerrar)}
      className="rw-c-apilado"
      titulo={t.titulo}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            Entendido
          </Boton>
          <Boton variante="compra" onClick={alPreparar}>
            Preparar un borrador
          </Boton>
        </>
      }
    >
      <p>{t.detalle}</p>
    </Dialogo>
  );
}

function DialogoNoSePuede({ alCerrar }: { alCerrar: () => void }) {
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo="No se puede rifar"
      ancho={600}
      className="rw-c-no"
      pie={
        <>
          <Boton bloque onClick={alCerrar}>
            Entendido
          </Boton>
          <Enlace href="/historial?seccion=soporte">Escribir a soporte</Enlace>
        </>
      }
    >
      <ul>
        {(useCelular() ? NO_SE_PUEDE_APP : NO_SE_PUEDE).map((t) => (
          <li key={t}>
            <Icono nombre="cerrar" tamano={20} />
            {t}
          </li>
        ))}
      </ul>
      <p className="rw-c-pequeno">Si tu premio no encaja en ninguna categoría, escríbenos antes de crear la rifa.</p>
    </Dialogo>
  );
}

/** Un archivo que se elige con la cámara, de las fotos o arrastrándolo. */
export function Archivo({ referencia, etiqueta, accept, varios, camara, alElegir, ...resto }: { referencia: RefObject<HTMLInputElement | null>; etiqueta: string; accept: string; varios?: boolean; camara?: boolean; alElegir: (f: FileList) => void; 'aria-describedby'?: string }) {
  return (
    <input
      ref={referencia}
      className="cl-solo-lector"
      type="file"
      tabIndex={-1}
      accept={accept}
      multiple={varios ?? false}
      aria-label={etiqueta}
      {...(camara ? { capture: 'environment' as const } : {})}
      {...resto}
      onChange={(e) => {
        if (e.target.files?.length) alElegir(e.target.files);
        e.target.value = '';
      }}
    />
  );
}

interface PropsFotos {
  fotos: ArchivoLocal[];
  categoria?: string | undefined;
  error?: string | undefined;
  alPedir: () => void;
  alAgregar: (f: FileList) => void;
  alQuitar: (i: number) => void;
  alMover: (de: number, a: number) => void;
  /** En un combo: el dibujo propio del premio, «4 fotos» en vez de «Portada» y las fotos ya aprobadas, sin cambios. */
  dibujar?: (f: ArchivoLocal) => ReactNode;
  cuenta?: boolean;
  bloqueadas?: boolean;
  id?: string;
}

/** La portada en grande y las demás en una rejilla de cinco, con «+» al final. Vacía, el bloque Menta que las pide. */
export function SeccionFotos({ fotos, categoria, error, alPedir, alAgregar, alQuitar, alMover, dibujar, cuenta, bloqueadas, id = 'r7' }: PropsFotos) {
  const [encima, setEncima] = useState(false);
  /** La foto que se está moviendo: al arrastrarla, o al tocarla (celular y teclado). */
  const [moviendo, setMoviendo] = useState<number | null>(null);
  const subiendo = fotos.filter((f) => f.subiendo).length;
  const zona = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer.types.includes('Files')) setEncima(true);
    },
    onDragLeave: () => setEncima(false),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setEncima(false);
      if (e.dataTransfer.files.length) alAgregar(e.dataTransfer.files);
    },
  };
  const mover = (a: number) => {
    if (moviendo !== null && moviendo !== a) alMover(moviendo, a);
    setMoviendo(null);
  };
  return (
    <section className={`rw-c-fotos${encima ? ' is-encima' : ''}${error ? ' is-error' : ''}`} id={`${id}-fotos`} tabIndex={-1} aria-label="Fotos" {...(error ? { 'aria-describedby': `${id}-error-fotos` } : {})} {...(bloqueadas ? {} : zona)}>
      {fotos.length === 0 ? (
        <button type="button" className="rw-c-fotos__vacia" onClick={alPedir}>
          <span className="rw-c-fotos__camara">
            <Icono nombre="camara" tamano={32} />
          </span>
          <b>Agrega fotos de tu premio</b>
          <span>
            De {MIN_FOTOS} a {MAX_FOTOS}. La primera es la portada.
          </span>
        </button>
      ) : (
        <div className="rw-c-fotos__rejilla">
          {fotos.map((f, i) => (
            <div
              key={f.clave ?? f.referencia ?? `${f.nombre}-${i}`}
              className={`rw-c-foto${i === 0 ? ' rw-c-foto--portada' : ''}${moviendo === i ? ' is-moviendo' : ''}${f.noSirve ? ' is-mala' : ''}`}
              draggable={!bloqueadas}
              onDragStart={() => setMoviendo(i)}
              onDragEnd={() => setMoviendo(null)}
              onDrop={(e) => {
                if (moviendo === null) return;
                e.preventDefault();
                e.stopPropagation();
                mover(i);
              }}
            >
              <div className="rw-c-foto__imagen" role="img" aria-label={`Foto ${i + 1} del premio${i === 0 ? ', portada' : ''}${f.subiendo ? ', subiendo' : ''}${f.noSirve ? ', no sirve' : ''}`}>
                {dibujar ? dibujar(f) : <FotoBorrador foto={f} categoria={categoria} />}
              </div>
              {fotos.length > 1 && !bloqueadas ? (
                <button
                  type="button"
                  className="rw-c-foto__mover"
                  aria-pressed={moviendo === i}
                  aria-label={moviendo === null || moviendo === i ? `Mover la foto ${i + 1}` : `Poner la foto ${moviendo + 1} en el lugar ${i + 1}`}
                  onClick={() => (moviendo === null ? setMoviendo(i) : mover(i))}
                />
              ) : null}
              {f.noSirve || f.subiendo || f.progreso !== undefined ? <span className="rw-c-foto__velo">{f.noSirve ?? (f.progreso !== undefined ? `${f.progreso} %` : 'Subiendo…')}</span> : null}
              {i === 0 && !f.noSirve && !f.subiendo ? <span className="rw-c-foto__portada">{cuenta ? `${fotos.length} ${fotos.length === 1 ? 'foto' : 'fotos'}` : 'Portada'}</span> : null}
              {bloqueadas ? null : (
                <button className="rw-c-foto__quitar" type="button" aria-label={`Quitar foto ${i + 1}`} onClick={() => alQuitar(i)}>
                  <span>
                    <Icono nombre="cerrar" tamano={16} />
                  </span>
                </button>
              )}
            </div>
          ))}
          {fotos.length < MAX_FOTOS && !bloqueadas ? (
            <button className="rw-c-foto rw-c-foto--mas" type="button" aria-label="Agregar foto" onClick={alPedir}>
              <Icono nombre="mas" />
            </button>
          ) : null}
        </div>
      )}
      {fotos.length && cuenta ? (
        error ? null : <p className="rw-c-fotos__pie" aria-live="polite">{moviendo === null ? `De ${MIN_FOTOS} a ${MAX_FOTOS}. Toca una para moverla.` : 'Toca el lugar donde va'}</p>
      ) : fotos.length ? (
        <p className="rw-c-fotos__pie">
          <span>
            {fotos.length} de {MAX_FOTOS} fotos · mínimo {MIN_FOTOS}
          </span>
          <span aria-live="polite">{moviendo === null ? <span className="rw-c-mover" /> : 'Toca el lugar donde va'}</span>
        </p>
      ) : null}
      <p className="cl-solo-lector" role="status" aria-live="polite">
        {subiendo ? (subiendo === 1 ? 'Subiendo… Falta 1 foto.' : `Subiendo… Faltan ${subiendo} fotos.`) : ''}
      </p>
      <ErrorTexto id={`${id}-error-fotos`}>{error}</ErrorTexto>
    </section>
  );
}

/** Mide un video sin subirlo. Null si el navegador no lo sabe leer: ahí decide la revisión de Clover. */
function medirVideo(url: string): Promise<{ segundos: number; vertical: boolean } | null> {
  return new Promise((listo) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => listo(Number.isFinite(v.duration) && v.videoWidth ? { segundos: v.duration, vertical: v.videoHeight > v.videoWidth } : null);
    v.onerror = () => listo(null);
    v.src = url;
  });
}
const minutos = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** El video del premio: se revisa, se mide y se sube al elegirlo. Lo usan la rifa de un premio y el combo. */
export function useVideoPremio(alElegir?: () => void): { errorVideo: string | undefined; elegirVideo: (f: File) => void; limpiarVideo: () => void } {
  const a = useAsistente();
  const repo = useRepositorio();
  const [errorVideo, setErrorVideo] = useState<string | undefined>();
  const { borrador: b, locales: l } = a;
  const cambiarPremio = (cambios: Partial<BorradorRifa['premio']>) => a.cambiar((x) => ({ ...x, premio: { ...x.premio, ...cambios } }));

  /** El video se sube al elegirlo; el borrador cambia solo cuando la subida sale bien. */
  const elegirVideo = (f: File) => {
    const e = revisarArchivo('video_premio', f);
    setErrorVideo(e ?? undefined);
    alElegir?.();
    if (e) return;
    const anterior = l.video;
    const antes = { tieneVideo: b.premio.tieneVideo, videoRef: b.premio.videoRef };
    const clave = nuevaClave();
    const url = URL.createObjectURL(f);
    let rechazado = false;
    a.cambiarLocales((x) => ({ ...x, video: { nombre: f.name, bytes: f.size, url, subiendo: true, clave } }));
    const devolver = (mensaje: string) => {
      rechazado = true;
      a.cambiarLocales((x) => (x.video?.clave === clave ? { ...x, video: anterior } : x));
      setErrorVideo(mensaje);
    };
    void medirVideo(url).then((m) => {
      if (!m || rechazado) return;
      if (m.segundos >= MAX_VIDEO_S + 1 || !m.vertical) {
        devolver(m.vertical ? `El video dura ${minutos(m.segundos)}. Súbelo de hasta ${MAX_VIDEO_S} segundos.` : 'El video debe ser vertical.');
        cambiarPremio(antes);
      } else a.cambiarLocales((x) => (x.video?.clave === clave ? { ...x, video: { ...x.video, duracion: minutos(m.segundos) } } : x));
    });
    repo.subirArchivo('video_premio', f, f.name).then(
      (s) => {
        if (rechazado) return;
        const actual = a.cambiarLocales((x) => (x.video?.clave === clave ? { ...x, video: { ...x.video, subiendo: false, referencia: s.referencia, ...(s.simulado ? { simulado: true } : {}) } } : x));
        if (actual.video?.clave === clave) cambiarPremio({ tieneVideo: true, videoRef: s.referencia });
      },
      (err: unknown) => {
        if (!rechazado) devolver(mensajeSubida(err));
      },
    );
  };
  return { errorVideo, elegirVideo, limpiarVideo: () => setErrorVideo(undefined) };
}

/** Al entrar a «Crear rifa»: el borrador sin terminar o el cupo agotado (de verdad o en la variante de revisión). */
export function useDialogoEntrada(): { dialogo: ReactNode; cupoAgotado: Cupo | null } {
  const a = useAsistente();
  const router = useRouter();
  const variante = useVariante();
  // En celular, como en la app, el cupo agotado se dice en la página y no tapa el formulario.
  const celular = useCelular();
  const [cerradoVariante, setCerradoVariante] = useState(false);
  const { borrador: b } = a;
  const listo = a.estado === 'listo';
  const cupo = a.cupo;
  const sinCupoReal = cupo ? cupo.usadas >= cupo.maximo : false;
  const cupoMostrado = cupo ? (variante === 'sin-cupo' && !sinCupoReal ? cupoAgotado(cupo, HOY) : cupo) : null;
  const sinCupo = sinCupoReal || variante === 'sin-cupo';
  const dialogo = !listo ? null : a.entrada === 'borrador' && a.guardadoAlEntrar ? (
    <DialogoBorrador b={a.guardadoAlEntrar} alSeguir={a.cerrarEntrada} alOtra={a.empezarOtra} />
  ) : variante === 'borrador' && !cerradoVariante && (b.premio.nombre || b.combo) ? (
    <DialogoBorrador
      b={b}
      alSeguir={() => setCerradoVariante(true)}
      alOtra={async () => {
        const e = await a.empezarOtra();
        if (!e) setCerradoVariante(true);
        return e;
      }}
    />
  ) : !celular && (a.entrada === 'sin-cupo' || (variante === 'sin-cupo' && !cerradoVariante)) && cupoMostrado ? (
    <DialogoSinCupo
      cupo={cupoMostrado}
      alPreparar={() => {
        a.cerrarEntrada();
        setCerradoVariante(true);
      }}
      alCerrar={() => router.push('/inicio')}
    />
  ) : null;
  return { dialogo, cupoAgotado: sinCupo ? cupoMostrado : null };
}

export function R7Premio() {
  const a = useAsistente();
  const repo = useRepositorio();
  const foco = useSearchParams().get('foco');
  const categorias = useDatos((r) => r.obtenerCategorias(), []);
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({});
  const [errorArchivo, setErrorArchivo] = useState<string | undefined>();
  const [capa, setCapa] = useState<'agregar' | 'categoria' | 'no' | null>(null);
  const { dialogo, cupoAgotado: cupoMostrado } = useDialogoEntrada();
  const limpiar = (c: Campo) => setErrores((e) => (e[c] ? { ...e, [c]: undefined } : e));
  const { errorVideo, elegirVideo, limpiarVideo } = useVideoPremio(() => limpiar('video'));
  const camaraRef = useRef<HTMLInputElement>(null);
  const fotosRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const celular = useCelular();
  const [tomando, setTomando] = useState(false);
  const cerrarCapa = useFija(() => setCapa(null));
  const { borrador: b, locales: l } = a;
  const listo = a.estado === 'listo';

  // «Cambiar» del paso Números trae directo al valor.
  useEffect(() => {
    if (listo && foco === 'valor') document.getElementById('r7-valor')?.focus();
  }, [listo, foco]);

  const cambiarPremio = (cambios: Partial<BorradorRifa['premio']>) => a.cambiar((x) => ({ ...x, premio: { ...x.premio, ...cambios } }));

  /**
   * Cambia la lista local de fotos y deja el borrador al día: cuenta solo las que ya subieron y guarda
   * sus referencias en orden (la primera es la portada). Devuelve las fotos listas.
   */
  const ponerFotos = (fn: (f: ArchivoLocal[]) => ArchivoLocal[]): ArchivoLocal[] => {
    const fotos = a.cambiarLocales((x) => ({ ...x, fotos: fn(x.fotos) })).fotos;
    const listas = fotos.filter(archivoListo);
    const refs = listas.flatMap((f) => (f.referencia ? [f.referencia] : []));
    a.cambiar((x) => ({ ...x, premio: { ...x.premio, fotos: listas.length, fotosRef: refs } }));
    return listas;
  };

  /**
   * Cada foto se sube al elegirla. La que no cumple queda a la vista, marcada, con el porqué; si falla la subida,
   * sale de la lista y se muestra el mensaje de la API.
   */
  const agregarFotos = (lista: FileList | File[]) => {
    const buenas = l.fotos.filter((f) => !f.noSirve);
    const nuevas: { archivo: File; local: ArchivoLocal }[] = [];
    let error: string | undefined;
    for (const f of Array.from(lista).slice(0, MAX_FOTOS - buenas.length)) {
      const n = buenas.length + nuevas.length + 1;
      const local: ArchivoLocal = { nombre: f.name, bytes: f.size, clave: nuevaClave() };
      if (!revisarArchivo('foto_premio', f)) {
        nuevas.push({ archivo: f, local: { ...local, url: URL.createObjectURL(f), subiendo: true } });
        continue;
      }
      const pesa = f.size > MAX_MB * 1024 * 1024;
      const peso = formatearMB(f.size).replace(',0 ', ' ');
      error ??= pesa ? `Foto ${n}: pesa ${peso}. Súbela de hasta ${MAX_MB} MB.` : `Foto ${n}: no es ${TIPOS_FOTO_NI}. Elige otra.`;
      nuevas.push({ archivo: f, local: { ...local, ...(pesa ? { url: URL.createObjectURL(f) } : {}), noSirve: pesa ? peso : 'No es foto' } });
    }
    setErrorArchivo(error);
    if (!nuevas.length) return;
    ponerFotos(() => [...buenas, ...nuevas.map((n) => n.local)]);
    for (const { archivo, local } of nuevas) {
      if (local.noSirve) continue;
      repo.subirArchivo('foto_premio', archivo, archivo.name).then(
        (s) => {
          const listas = ponerFotos((fs) => fs.map((x) => (x.clave === local.clave ? { ...x, subiendo: false, referencia: s.referencia, ...(s.simulado ? { simulado: true } : {}) } : x)));
          if (listas.length >= MIN_FOTOS) limpiar('fotos');
        },
        (e: unknown) => {
          ponerFotos((fs) => fs.filter((x) => x.clave !== local.clave));
          setErrorArchivo(mensajeSubida(e));
        },
      );
    }
  };
  const quitarFoto = (i: number) => {
    if (l.fotos[i]?.noSirve) setErrorArchivo(undefined);
    ponerFotos((fs) => fs.filter((_, j) => j !== i));
  };
  const moverFoto = (de: number, aIndice: number) =>
    ponerFotos((fs) => {
      const fotos = [...fs];
      const [f] = fotos.splice(de, 1);
      if (f) fotos.splice(aIndice, 0, f);
      return fotos;
    });

  const validar = (): boolean => {
    const e: Partial<Record<Campo, string>> = {};
    const n = l.fotos.length ? (b.premio.fotos ?? 0) : 0;
    if (l.fotos.some((f) => f.subiendo)) e.fotos = 'Espera a que terminen de subir las fotos.';
    else if (n < MIN_FOTOS) e.fotos = `Agrega al menos ${MIN_FOTOS} fotos.${n ? ` Llevas ${n}.` : ''}`;
    if (!b.premio.nombre?.trim()) e.nombre = 'Escribe el nombre del premio.';
    if (!b.premio.categoria) e.categoria = 'Elige una categoría.';
    if (!b.premio.valor) e.valor = 'Escribe el valor del premio.';
    if (!b.premio.descripcion?.trim()) e.descripcion = 'Cuenta qué incluye el premio.';
    if (l.video?.subiendo) e.video = 'Espera a que termine de subir el video.';
    setErrores(e);
    const primero = (['fotos', 'nombre', 'categoria', 'valor', 'descripcion', 'video'] as const).find((k) => e[k]);
    if (primero) document.getElementById(`r7-${primero}`)?.focus();
    return !primero;
  };

  const categoria = b.premio.categoria ?? '';
  const opciones = categorias.estado === 'listo' ? categorias.datos.filter((c) => c.disponibleParaCrear) : [];
  const elegida = opciones.find((c) => c.nombre === categoria);
  const lista = opciones.map((c) => ({ clave: c.nombre, titulo: celular ? c.nombre : textoCategoria(c) }));
  // Un borrador viejo puede traer una categoría que ya no está en la lista: se muestra igual.
  if (categoria && categorias.estado === 'listo' && !elegida) lista.unshift({ clave: categoria, titulo: categoria });
  const video = l.video;
  const errorDelVideo = errorVideo ?? errores.video;
  const elegirCon = (r: RefObject<HTMLInputElement | null>) => {
    setCapa(null);
    r.current?.click();
  };

  return (
    <AsistentePasos
      paso={1}
      titulo="¿Qué vas a rifar?"
      apoyo="Así lo verán quienes te compran."
      validar={validar}
      alAtras={() => a.elegirTipo(false)}
      lateral={<VistaPrevia hasta="premio" borrador={b} />}
      capas={
        <>
          {dialogo}
          {celular && tomando ? <CamaraDocumento titulo="Foto del premio" permiso={PERMISO_PREMIO} alCerrar={() => setTomando(false)} alArchivo={() => (setTomando(false), fotosRef.current?.click())} alUsar={(f) => (setTomando(false), agregarFotos([f]))} /> : null}
          {capa === 'no' ? <DialogoNoSePuede alCerrar={cerrarCapa} /> : null}
          {capa === 'categoria' ? (
            <Dialogo abierto alCerrar={cerrarCapa} titulo="Categoría">
              <ListaOpciones
                etiqueta="Categoría"
                opciones={lista.map((o) => {
                  const dibujo = dibujoCategoria(o.clave);
                  return { ...o, figura: dibujo ? <Ilustracion categoria={dibujo} tamano={34} /> : <Icono nombre="premio" /> };
                })}
                elegida={categoria || null}
                alElegir={(nombre) => {
                  cambiarPremio({ categoria: nombre });
                  limpiar('categoria');
                  setCapa(null);
                }}
              />
              {celular ? null : <Enlace onClick={() => setCapa('no')}>Qué no se puede rifar</Enlace>}
            </Dialogo>
          ) : null}
          {capa === 'agregar' ? (
            <Dialogo abierto alCerrar={cerrarCapa} titulo="Agregar">
              <div className="rw-c-agregar">
                <FilaAgregar icono="camara" titulo="Tomar una foto" alElegir={() => (celular ? (setCapa(null), setTomando(true)) : elegirCon(camaraRef))} />
                <FilaAgregar icono="imagen" titulo="Elegir de mis fotos" detalle={`${TIPOS_FOTO} ${celular ? '' : 'de '}hasta ${MAX_MB} MB`} alElegir={() => elegirCon(fotosRef)} />
                <FilaAgregar icono="video" titulo={video ? 'Cambiar el video' : 'Agregar un video'} detalle={`MP4 o MOV, vertical, hasta ${MAX_VIDEO_S} s`} alElegir={() => elegirCon(videoRef)} />
              </div>
            </Dialogo>
          ) : null}
        </>
      }
    >
      {celular ? <TarjetaFila icono="ganador" titulo="¿Rifas varios premios?" detalle="Arma un combo para una sola persona" derecha={<Icono nombre="adelante" tamano={20} />} onClick={() => a.elegirTipo(false)} className="rw-c-fila--abre" /> : null}
      {cupoMostrado ? (
        <div className="rw-c-tarjeta rw-c-cupo" role="status">
          {celular ? (
            <span className="cl-icono-caja">
              <Icono nombre="fecha" />
            </span>
          ) : (
            <Icono nombre="fecha" />
          )}
          <div>
            <h2>{textoSinCupo(cupoMostrado).titulo}</h2>
            <p>{textoSinCupo(cupoMostrado).detalle}</p>
          </div>
        </div>
      ) : null}
      <Archivo referencia={camaraRef} etiqueta="Tomar una foto del premio" accept="image/*" camara alElegir={agregarFotos} />
      <Archivo referencia={fotosRef} etiqueta="Elegir fotos del premio" accept="image/jpeg,image/png,image/webp" varios alElegir={agregarFotos} />
      <SeccionFotos fotos={l.fotos} categoria={b.premio.categoria} error={errores.fotos ?? errorArchivo} alPedir={() => setCapa('agregar')} alAgregar={agregarFotos} alQuitar={quitarFoto} alMover={moverFoto} />
      <CampoForm id="r7-nombre" etiqueta="Nombre del premio" error={errores.nombre} ayuda="Sin precios ni promesas.">
        <span className="cl-entrada">
          <input
            id="r7-nombre"
            autoComplete="off"
            placeholder="Marca, modelo y año"
            value={b.premio.nombre ?? ''}
            maxLength={MAX_NOMBRE}
            {...describe('r7-nombre', errores.nombre, true)}
            onChange={(e) => {
              cambiarPremio({ nombre: e.target.value });
              limpiar('nombre');
            }}
          />
          <span className="rw-c-contador" aria-hidden="true">
            {(b.premio.nombre ?? '').length}/{MAX_NOMBRE}
          </span>
        </span>
      </CampoForm>
      <CampoForm
        id="r7-categoria"
        etiqueta="Categoría"
        error={errores.categoria}
        ayuda={
          categorias.estado === 'error' ? (
            <span role="alert">
              No pudimos cargar las categorías. <Enlace onClick={categorias.recargar}>Reintentar</Enlace>
            </span>
          ) : undefined
        }
      >
        <BotonElegir
          id="r7-categoria"
          valor={elegida && !celular ? textoCategoria(elegida) : categoria}
          marcador={categorias.estado === 'cargando' ? 'Cargando categorías…' : 'Elige una'}
          error={errores.categoria}
          deshabilitado={categorias.estado !== 'listo'}
          alAbrir={() => setCapa('categoria')}
        />
      </CampoForm>
      <CampoForm id="r7-valor" etiqueta="Valor del premio" error={errores.valor} ayuda="El valor de la factura, con IVA. Con él revisamos que alcance para tu rifa.">
        <span className="cl-entrada">
          <span className="cl-entrada__prefijo">$</span>
          <input
            id="r7-valor"
            inputMode="numeric"
            autoComplete="off"
            placeholder="0"
            value={b.premio.valor ? agruparMiles(b.premio.valor) : ''}
            {...describe('r7-valor', errores.valor, true)}
            onChange={(e) => {
              const v = leerPesos(e.target.value);
              limpiar('valor');
              a.cambiar((x) => ({
                ...x,
                premio: { ...x.premio, valor: v },
                ...(x.poliza && x.poliza.modo === 'aliada' ? { poliza: { ...x.poliza, valorAsegurado: v ?? 0 } } : {}),
              }));
            }}
          />
        </span>
      </CampoForm>
      <div>
        <CampoForm id="r7-descripcion" etiqueta="Descripción" error={errores.descripcion}>
          <span className="cl-entrada rw-c-area">
            <textarea
              id="r7-descripcion"
              placeholder="Qué incluye, estado y color"
              maxLength={MAX_DESCRIPCION}
              value={b.premio.descripcion ?? ''}
              {...describe('r7-descripcion', errores.descripcion)}
              onChange={(e) => {
                cambiarPremio({ descripcion: e.target.value });
                limpiar('descripcion');
              }}
            />
          </span>
        </CampoForm>
        <div className="rw-c-cabeza">
          <BotonRedactar />
          <span className="rw-c-contador" aria-hidden="true">
            {(b.premio.descripcion ?? '').length}/{MAX_DESCRIPCION}
          </span>
        </div>
      </div>
      <section aria-label="Video" id="r7-video" tabIndex={-1}>
        <Archivo referencia={videoRef} etiqueta="Elegir el video del premio" accept="video/mp4,video/quicktime" alElegir={(f) => f[0] && elegirVideo(f[0])} {...(errorDelVideo ? { 'aria-describedby': 'r7-error-video' } : {})} />
        <TarjetaVideo
          video={video}
          alElegir={() => videoRef.current?.click()}
          alQuitar={() => {
            a.cambiarLocales((x) => ({ ...x, video: null }));
            cambiarPremio({ tieneVideo: false, videoRef: undefined });
            limpiarVideo();
          }}
        />
        <ErrorTexto id="r7-error-video">{errorDelVideo}</ErrorTexto>
        {video ? <p className="rw-c-pequeno">Va en la ficha de la rifa. Los videos para Descubrir se suben aparte, cuando esté en venta.</p> : null}
      </section>
      <section className="rw-c-reglas">
        <h2>Reglas del premio</h2>
        <p>Nuevo, sin uso y con factura a nombre de {a.titular.nombre.replace(/\.$/, '')}.</p>
        <Enlace onClick={() => setCapa('no')}>Qué no se puede rifar</Enlace>
        {a.cupo && !cupoMostrado ? (
          <Nota>
            {a.cupo.maximo === 1 ? `Al enviarla a revisión, usas tu única rifa de ${a.cupo.mes}.` : `Al enviarla a revisión, usas 1 de tus ${a.cupo.maximo} rifas de ${a.cupo.mes}.`}
          </Nota>
        ) : null}
      </section>
    </AsistentePasos>
  );
}

/** El video del premio: la invitación a agregarlo o el que ya está, con «Cambiar» y quitar. */
export function TarjetaVideo({ video, detalle = `Opcional. Vertical, hasta ${MAX_VIDEO_S} segundos`, alElegir, alQuitar }: { video: ArchivoLocal | null; detalle?: string; alElegir: () => void; alQuitar: () => void }) {
  if (!video) return <TarjetaFila icono="video" titulo="Agregar un video" detalle={detalle} derecha={<Icono nombre="mas" />} onClick={alElegir} className="rw-c-video" />;
  return (
    <TarjetaFila
      icono="video"
      className="rw-c-video"
      titulo={video.nombre}
      detalle={video.subiendo ? <span aria-live="polite">Subiendo…</span> : [video.duracion, video.bytes > 0 ? formatearMB(video.bytes) : ''].filter(Boolean).join(' · ') || 'Video del premio'}
      derecha={
        <>
          <Enlace onClick={alElegir} etiqueta="Cambiar el video">
            Cambiar
          </Enlace>
          <button className="cl-btn-icono" type="button" aria-label="Quitar video" onClick={alQuitar}>
            <Icono nombre="eliminar" />
          </button>
        </>
      }
    />
  );
}

export function FilaAgregar({ icono, titulo, detalle, alElegir }: { icono: 'camara' | 'imagen' | 'video' | 'documento'; titulo: string; detalle?: string; alElegir: () => void }) {
  return (
    <button type="button" onClick={alElegir}>
      <span className="cl-icono-caja">
        <Icono nombre={icono} />
      </span>
      <span className="rw-c-fila__texto">
        <b>{titulo}</b>
        {detalle ? <small>{detalle}</small> : null}
      </span>
      <Icono nombre="adelante" tamano={20} />
    </button>
  );
}

/** Abre el panel del asistente; va dentro del formulario, donde existe `useAbrirAsistente`. */
function BotonRedactar() {
  return <Enlace onClick={useAbrirAsistente()}>Redactar con el asistente</Enlace>;
}
