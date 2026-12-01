'use client';

/** R7 · Premio (diseno/rweb/f5.md, rifa/f5.md). Mesa: R7-1440. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type DragEvent } from 'react';
import { agruparMiles, calcularCupo, formatearFecha, formatearHora, HOY, LIMITES_ARCHIVO, type BorradorRifa, type Categoria } from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo, PanelDerecho } from '@/locales/dialogo';
import { Icono } from '@/locales/icono';
import { useVariante } from '@/locales/variante';
import { AsistentePasos, useAbrirAsistente } from './asistente-pasos';
import { AvisoSimulado, formatearMB, leerPesos, M, mensajeSubida, Pct, revisarArchivo } from './comun';
import { useAsistente, type Cupo } from './contexto';
import { archivoListo, nuevaClave, type ArchivoLocal } from './ejemplo';
import { Simulador } from './simulador';

const MAX_NOMBRE = 60;
const MAX_DESCRIPCION = 600;
const MAX_FOTOS = 8;
const MIN_FOTOS = 3;
const MAX_MB = LIMITES_ARCHIVO.foto_premio.mb;
/** «JPG, PNG o WEBP»: los tipos que acepta `POST /archivos` para las fotos del premio. */
const TIPOS_FOTO = (() => {
  const t = LIMITES_ARCHIVO.foto_premio.tipos;
  return t.length < 2 ? (t[0] ?? '') : `${t.slice(0, -1).join(', ')} o ${t[t.length - 1]}`;
})();

const NO_SE_PUEDE = [
  'Dinero en efectivo, bonos, tarjetas de regalo ni criptomonedas',
  'Bienes usados, reacondicionados o de exhibición',
  'Armas, municiones y explosivos',
  'Bebidas alcohólicas',
  'Tabaco, vapeadores y sus accesorios',
  'Medicamentos',
  'Animales',
  'Inmuebles',
  'Boletos de otras rifas o loterías',
];

type Campo = 'nombre' | 'categoria' | 'descripcion' | 'valor' | 'fotos' | 'video';

/** Texto del cupo agotado (rifa/COMUN.md, «Cupo mensual»). */
export function textoSinCupo(c: Cupo): string {
  return `Ya creaste ${c.maximo} rifas en ${c.mes}. Podrás crear otra desde el ${c.proximaFecha ? formatearFecha(c.proximaFecha) : ''}.`;
}

/** Cupo agotado de la variante `?estado=sin-cupo`, calculado con la lógica del paquete. */
export function cupoAgotado(c: Cupo, hoy: string): Cupo {
  const r = calcularCupo(Array.from({ length: c.maximo }, () => hoy), hoy, c.maximo);
  return { ...c, usadas: r.usadas, ...(r.proximaFecha ? { proximaFecha: r.proximaFecha } : {}) };
}

function ErrorCampo({ id, texto }: { id: string; texto?: string | undefined }) {
  if (!texto) return null;
  return (
    <span className="cl-campo__error" id={id}>
      <Icono nombre="alerta" tamano={16} />
      <span>{texto}</span>
    </span>
  );
}

/** Texto de la opción: las categorías «por validar» llevan su marca. */
export function textoCategoria(c: Pick<Categoria, 'nombre' | 'estado'>): string {
  return c.estado === 'por validar' ? `${c.nombre} · por validar` : c.nombre;
}

/** «Empezar otra rifa» descarta el borrador; si el repositorio no lo deja, se muestra su mensaje y nada cambia. */
function DialogoBorrador({ b, alSeguir, alOtra }: { b: BorradorRifa; alSeguir: () => void; alOtra: () => Promise<string | null> }) {
  const [error, setError] = useState<string | null>(null);
  const [descartando, setDescartando] = useState(false);
  const otra = async () => {
    setDescartando(true);
    setError(null);
    const e = await alOtra();
    setDescartando(false);
    setError(e);
  };
  return (
    <Dialogo etiqueta="Tienes una rifa sin terminar" alCerrar={alSeguir} ancho={480}>
      <h2 className="cl-h3">Tienes una rifa sin terminar</h2>
      <div className="w5-fila" style={{ gap: 12 }}>
        <span className="w5-mini">
          <Icono nombre="premio" />
        </span>
        <div>
          <p className="w5-fuerte">{b.premio.nombre || 'Rifa sin nombre'}</p>
          <p className="w5-pie w5-gris">
            Borrador guardado el <M>{formatearFecha(b.actualizado)}</M> · <M>{formatearHora(b.actualizado)}</M>
          </p>
        </div>
      </div>
      {error ? (
        <p className="w5-error" id="r7-error-descartar" role="alert">
          <Icono nombre="alerta" tamano={16} />
          <span>{error}</span>
        </p>
      ) : null}
      <div className="w-dialogo__botones">
        <button
          className="cl-btn cl-btn--secundario"
          type="button"
          disabled={descartando}
          {...(error ? { 'aria-describedby': 'r7-error-descartar' } : {})}
          onClick={() => void otra()}
        >
          Empezar otra rifa
        </button>
        <button className="cl-btn" type="button" data-foco-inicial onClick={alSeguir}>
          Seguir con el borrador
        </button>
      </div>
    </Dialogo>
  );
}

function DialogoSinCupo({ cupo, alPreparar, alCerrar }: { cupo: Cupo; alPreparar: () => void; alCerrar: () => void }) {
  return (
    <Dialogo etiqueta="Cupo del mes" alCerrar={alCerrar} ancho={480}>
      <div className="w5-fila-sep" style={{ alignItems: 'flex-start' }}>
        <span className="cl-icono-caja">
          <Icono nombre="fecha" />
        </span>
        <button className="cl-btn-icono" type="button" aria-label="Cerrar" onClick={alCerrar}>
          <Icono nombre="cerrar" tamano={20} />
        </button>
      </div>
      <p className="w5-h4">{textoSinCupo(cupo)}</p>
      <p className="w5-gris">Puedes dejarla lista como borrador y enviarla desde esa fecha.</p>
      <div className="w-dialogo__botones">
        <button className="cl-btn" type="button" data-foco-inicial onClick={alPreparar}>
          Preparar un borrador
        </button>
      </div>
    </Dialogo>
  );
}

function SeccionFotos({ fotos, error, alAgregar, alQuitar, alMover }: { fotos: ArchivoLocal[]; error?: string | undefined; alAgregar: (f: FileList) => void; alQuitar: (i: number) => void; alMover: (de: number, a: number) => void }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [encima, setEncima] = useState(false);
  const [arrastrando, setArrastrando] = useState<number | null>(null);
  const soltar = (e: DragEvent) => {
    e.preventDefault();
    setEncima(false);
    if (e.dataTransfer.files.length) alAgregar(e.dataTransfer.files);
  };
  const vacios = Math.max(0, MAX_FOTOS - fotos.length - 1);
  const subiendo = fotos.filter((f) => f.subiendo).length;
  return (
    <section className="w5-pila-3" aria-label="Fotos" style={{ gap: 10 }}>
      <div className="w5-fila-sep">
        <h3 className="w5-h3">Fotos</h3>
        <span className="w5-gris">
          <span className="w5-dato">{fotos.length}</span> de <span className="w5-dato">{MAX_FOTOS}</span>
        </span>
      </div>
      <p className="w5-pie w5-gris" style={{ marginTop: -4 }}>
        Fotos reales del premio, sobre fondo limpio. Mínimo <M>{MIN_FOTOS}</M>, máximo <M>{MAX_FOTOS}</M>. {TIPOS_FOTO} de hasta <M>{MAX_MB}</M> MB cada una.
      </p>
      <div
        className={`w5-soltar${encima ? ' r5-encima' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setEncima(true);
        }}
        onDragLeave={() => setEncima(false)}
        onDrop={soltar}
      >
        <Icono nombre="subir" />
        <span>Arrastra las fotos aquí, varias a la vez</span>
        <button className="cl-btn cl-btn--secundario" type="button" onClick={() => entrada.current?.click()}>
          Elegir archivos
        </button>
        <input
          ref={entrada}
          className="cl-oculto"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          aria-label="Elegir fotos del premio"
          onChange={(e) => {
            if (e.target.files?.length) alAgregar(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
      <div className="w5-rejilla" aria-describedby={error ? 'r7-error-fotos' : undefined}>
        {fotos.map((f, i) => (
          <div
            key={f.clave ?? f.referencia ?? `${f.nombre}-${i}`}
            className={`w5-foto${arrastrando === i ? ' r5-arrastrando' : ''}`}
            role="img"
            aria-label={`Foto ${i + 1} del premio${i === 0 ? ', portada' : ''}${f.subiendo ? ', subiendo' : ''}`}
            {...(f.subiendo ? { style: { opacity: 0.6 } } : {})}
            draggable
            onDragStart={() => setArrastrando(i)}
            onDragEnd={() => setArrastrando(null)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (arrastrando !== null && arrastrando !== i) alMover(arrastrando, i);
              setArrastrando(null);
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {f.url ? <img className="r5-foto-img" src={f.url} alt="" /> : <Icono nombre="premio" tamano={32} />}
            {f.subiendo ? <span className="w5-foto__portada">Subiendo…</span> : i === 0 ? <span className="w5-foto__portada">Portada</span> : null}
            <button className="w5-foto__quitar" type="button" aria-label={`Quitar foto ${i + 1}`} onClick={() => alQuitar(i)}>
              <Icono nombre="cerrar" />
            </button>
          </div>
        ))}
        {fotos.length < MAX_FOTOS ? (
          <button className="w5-foto w5-foto--agregar" type="button" onClick={() => entrada.current?.click()}>
            <Icono nombre="mas" />
            <span>{fotos.length === 0 ? 'Agregar fotos' : 'Agregar'}</span>
          </button>
        ) : null}
        {Array.from({ length: vacios }, (_, i) => (
          <div key={`v${i}`} className="w5-foto w5-foto--vacia" aria-hidden="true" />
        ))}
      </div>
      <p className="w5-pie w5-gris" role="status" aria-live="polite">
        {subiendo ? (subiendo === 1 ? 'Subiendo… Falta 1 foto.' : `Subiendo… Faltan ${subiendo} fotos.`) : ''}
      </p>
      <ErrorCampo id="r7-error-fotos" texto={error} />
      <p className="w5-pie w5-gris">Arrastra una foto para moverla. La primera es la portada.</p>
      <AvisoSimulado simulado={fotos.some((f) => f.simulado)} />
    </section>
  );
}

export function R7Premio() {
  const a = useAsistente();
  const repo = useRepositorio();
  const router = useRouter();
  const variante = useVariante();
  const categorias = useDatos((r) => r.obtenerCategorias(), []);
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({});
  const [errorArchivo, setErrorArchivo] = useState<string | undefined>();
  const [errorVideo, setErrorVideo] = useState<string | undefined>();
  const [noSePuede, setNoSePuede] = useState(false);
  const [cerradoVariante, setCerradoVariante] = useState(false);
  const videoRef = useRef<HTMLInputElement>(null);
  const { borrador: b, locales: l, reglas } = a;

  const cambiarPremio = (cambios: Partial<BorradorRifa['premio']>) => a.cambiar((x) => ({ ...x, premio: { ...x.premio, ...cambios } }));

  /**
   * Cambia la lista local de fotos y deja el borrador al día: cuenta solo las que ya subieron y guarda
   * sus referencias en orden (la primera es la portada). Devuelve las fotos listas.
   */
  const ponerFotos = (fn: (f: ArchivoLocal[]) => ArchivoLocal[]): ArchivoLocal[] => {
    const fotos = a.cambiarLocales((x) => ({ ...x, fotos: fn(x.fotos) })).fotos;
    const listas = fotos.filter(archivoListo);
    const fotosRef = listas.flatMap((f) => (f.referencia ? [f.referencia] : []));
    a.cambiar((x) => ({ ...x, premio: { ...x.premio, fotos: listas.length, fotosRef } }));
    return listas;
  };

  /** Cada foto se sube al elegirla; si falla, sale de la lista y se muestra el mensaje de la API. */
  const agregarFotos = (lista: FileList) => {
    const nuevas: { archivo: File; local: ArchivoLocal }[] = [];
    const libres = MAX_FOTOS - l.fotos.length;
    let error: string | undefined;
    for (const f of Array.from(lista)) {
      const e = revisarArchivo('foto_premio', f);
      if (e) {
        error = e;
        continue;
      }
      if (nuevas.length >= libres) break;
      nuevas.push({ archivo: f, local: { nombre: f.name, bytes: f.size, url: URL.createObjectURL(f), subiendo: true, clave: nuevaClave() } });
    }
    setErrorArchivo(error);
    if (!nuevas.length) return;
    ponerFotos((fs) => [...fs, ...nuevas.map((n) => n.local)].slice(0, MAX_FOTOS));
    for (const { archivo, local } of nuevas) {
      repo.subirArchivo('foto_premio', archivo, archivo.name).then(
        (s) => {
          const listas = ponerFotos((fs) =>
            fs.map((x) => (x.clave === local.clave ? { ...x, subiendo: false, referencia: s.referencia, ...(s.simulado ? { simulado: true } : {}) } : x)),
          );
          if (listas.length >= MIN_FOTOS) setErrores((e) => ({ ...e, fotos: undefined }));
        },
        (e: unknown) => {
          ponerFotos((fs) => fs.filter((x) => x.clave !== local.clave));
          setErrorArchivo(mensajeSubida(e));
        },
      );
    }
  };
  const quitarFoto = (i: number) => {
    ponerFotos((fs) => fs.filter((_, j) => j !== i));
  };
  const moverFoto = (de: number, aIndice: number) => {
    ponerFotos((fs) => {
      const fotos = [...fs];
      const [f] = fotos.splice(de, 1);
      if (f) fotos.splice(aIndice, 0, f);
      return fotos;
    });
  };

  /** El video se sube al elegirlo; el borrador cambia solo cuando la subida sale bien. */
  const elegirVideo = (f: File) => {
    const e = revisarArchivo('video_premio', f);
    setErrorVideo(e ?? undefined);
    setErrores((x) => ({ ...x, video: undefined }));
    if (e) return;
    const anterior = l.video;
    const clave = nuevaClave();
    a.cambiarLocales((x) => ({ ...x, video: { nombre: f.name, bytes: f.size, url: URL.createObjectURL(f), subiendo: true, clave } }));
    repo.subirArchivo('video_premio', f, f.name).then(
      (s) => {
        const actual = a.cambiarLocales((x) =>
          x.video?.clave === clave ? { ...x, video: { ...x.video, subiendo: false, referencia: s.referencia, ...(s.simulado ? { simulado: true } : {}) } } : x,
        );
        if (actual.video?.clave === clave) cambiarPremio({ tieneVideo: true, videoRef: s.referencia });
      },
      (err: unknown) => {
        a.cambiarLocales((x) => (x.video?.clave === clave ? { ...x, video: anterior } : x));
        setErrorVideo(mensajeSubida(err));
      },
    );
  };

  const validar = (): boolean => {
    const e: Partial<Record<Campo, string>> = {};
    if (!b.premio.nombre?.trim()) e.nombre = 'Escribe el nombre del premio.';
    if (!b.premio.categoria) e.categoria = 'Elige una categoría.';
    if (!b.premio.descripcion?.trim()) e.descripcion = 'Escribe una descripción del premio.';
    if (!b.premio.valor) e.valor = 'Escribe el valor del premio.';
    const n = b.premio.fotos ?? 0;
    if (l.fotos.some((f) => f.subiendo)) e.fotos = 'Espera a que terminen de subir las fotos.';
    else if (n < MIN_FOTOS) e.fotos = `Sube al menos ${MIN_FOTOS} fotos del premio. Llevas ${n}.`;
    if (l.video?.subiendo) e.video = 'Espera a que termine de subir el video.';
    setErrores(e);
    const primero = (['nombre', 'categoria', 'descripcion', 'valor'] as const).find((k) => e[k]);
    if (primero) document.getElementById(`r7-${primero}`)?.focus();
    return Object.keys(e).length === 0;
  };

  // Entrada: diálogo del borrador o aviso de cupo (estado real o variante de revisión).
  const cupo = a.cupo;
  const sinCupoReal = cupo ? cupo.usadas >= cupo.maximo : false;
  const cupoMostrado = cupo ? (variante === 'sin-cupo' && !sinCupoReal ? cupoAgotado(cupo, HOY) : cupo) : null;
  const sinCupo = sinCupoReal || variante === 'sin-cupo';
  const dialogo =
    a.estado !== 'listo' ? null : a.entrada === 'borrador' && a.guardadoAlEntrar ? (
      <DialogoBorrador b={a.guardadoAlEntrar} alSeguir={a.cerrarEntrada} alOtra={a.empezarOtra} />
    ) : variante === 'borrador' && !cerradoVariante ? (
      <DialogoBorrador
        b={b}
        alSeguir={() => setCerradoVariante(true)}
        alOtra={async () => {
          const e = await a.empezarOtra();
          if (!e) setCerradoVariante(true);
          return e;
        }}
      />
    ) : (a.entrada === 'sin-cupo' || (variante === 'sin-cupo' && !cerradoVariante)) && cupoMostrado ? (
      <DialogoSinCupo
        cupo={cupoMostrado}
        alPreparar={() => {
          a.cerrarEntrada();
          setCerradoVariante(true);
        }}
        alCerrar={() => router.push('/inicio')}
      />
    ) : null;

  const valorTexto = b.premio.valor ? agruparMiles(b.premio.valor) : '';
  const categoria = b.premio.categoria ?? '';
  const opciones = categorias.estado === 'listo' ? categorias.datos.filter((c) => c.disponibleParaCrear) : [];
  // Un borrador viejo puede traer una categoría que ya no está en la lista: se muestra igual.
  const fueraDeLista = !!categoria && categorias.estado === 'listo' && !opciones.some((c) => c.nombre === categoria);
  const describeCategoria = [errores.categoria ? 'r7-categoria-error' : '', categorias.estado === 'error' ? 'r7-categoria-carga' : ''].filter(Boolean).join(' ');

  return (
    <AsistentePasos
      paso={1}
      claseForm="w5-form-r7"
      validar={validar}
      simulador={reglas ? <Simulador borrador={b} reglas={reglas} fase="premio" /> : null}
      capas={
        <>
          {dialogo}
          {noSePuede ? (
            <PanelDerecho etiqueta="No se puede rifar" alCerrar={() => setNoSePuede(false)} className="r5-panel">
              <div className="r5-panel__cuerpo">
                <h2 className="w5-h3">No se puede rifar</h2>
                <ul className="r5-lista-no">
                  {NO_SE_PUEDE.map((t) => (
                    <li key={t}>
                      <Icono nombre="bloquear" tamano={20} />
                      {t}
                    </li>
                  ))}
                </ul>
                <p className="w5-pie w5-gris">Si tu premio no encaja en ninguna categoría, escríbenos antes de crear la rifa.</p>
                <p>
                  <Link className="w5-enlace" href="/mensajes">
                    Escribir a soporte
                  </Link>
                </p>
                <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setNoSePuede(false)}>
                  Entendido
                </button>
              </div>
            </PanelDerecho>
          ) : null}
        </>
      }
    >
      <div className="w5-form" style={{ gap: 20 }}>
        <div className="w5-encabezado">
          <h2>¿Qué vas a rifar?</h2>
          <p>Cuéntanos del premio. Así lo verán los compradores.</p>
        </div>
        {sinCupo && cupoMostrado ? (
          <div className="r5-aviso-cupo" role="status" style={{ marginTop: -16 }}>
            <Icono nombre="fecha" tamano={20} />
            <div>
              <p>{textoSinCupo(cupoMostrado)}</p>
              <p className="w5-pie w5-gris">Puedes dejarla lista como borrador y enviarla desde esa fecha.</p>
            </div>
          </div>
        ) : cupo ? (
          <p className="w5-cupo" style={{ marginTop: -16 }}>
            <Icono nombre="fecha" tamano={20} />
            <span>
              Al enviarla a revisión, esta rifa usa <M>1</M> de tus <M>{cupo.maximo}</M> rifas de {cupo.mes}.
            </span>
          </p>
        ) : null}
        <section className="w5-tarjeta w5-tarjeta--gris w5-reglas" aria-label="Reglas del premio">
          <span className="cl-icono-caja" style={{ background: '#fff' }}>
            <Icono nombre="premio" />
          </span>
          <div className="w5-pila-2">
            <div className="w5-fila-sep">
              <h3 className="w5-h4">Reglas del premio</h3>
              <button type="button" className="w5-enlace r5-enlace-boton" onClick={() => setNoSePuede(true)}>
                Qué no se puede rifar
              </button>
            </div>
            <ul className="w5-vinetas">
              <li>Nuevo, sin uso.</li>
              <li>Con factura a nombre de {a.titular.nombre}.</li>
              <li>Nada de dinero, bienes usados, armas, alcohol ni tabaco.</li>
            </ul>
          </div>
        </section>
        <div className="w5-fila-campos w5-fila-campos--416">
          <div className={`cl-campo${errores.nombre ? ' is-error' : ''}`}>
            <span className="w5-campo-cab">
              <label className="cl-campo__etiqueta" htmlFor="r7-nombre">
                Nombre del premio
              </label>
              <span className="w5-contador">
                {(b.premio.nombre ?? '').length}/{MAX_NOMBRE}
              </span>
            </span>
            <span className={`cl-entrada${errores.nombre ? ' w5-entrada-error' : ''}`}>
              <input
                id="r7-nombre"
                value={b.premio.nombre ?? ''}
                maxLength={MAX_NOMBRE}
                aria-invalid={!!errores.nombre}
                aria-describedby={errores.nombre ? 'r7-nombre-error r7-nombre-ayuda' : 'r7-nombre-ayuda'}
                onChange={(e) => cambiarPremio({ nombre: e.target.value })}
              />
            </span>
            <ErrorCampo id="r7-nombre-error" texto={errores.nombre} />
            <span className="cl-campo__ayuda" id="r7-nombre-ayuda">
              Marca, modelo y año. Sin precios ni promesas.
            </span>
          </div>
          <div className={`cl-campo${errores.categoria ? ' is-error' : ''}`}>
            <label className="cl-campo__etiqueta" htmlFor="r7-categoria">
              Categoría
            </label>
            <span className={`cl-entrada${errores.categoria ? ' w5-entrada-error' : ''}`}>
              <select
                id="r7-categoria"
                value={categorias.estado === 'listo' ? categoria : ''}
                disabled={categorias.estado !== 'listo'}
                aria-busy={categorias.estado === 'cargando'}
                aria-invalid={!!errores.categoria}
                {...(describeCategoria ? { 'aria-describedby': describeCategoria } : {})}
                onChange={(e) => {
                  const nombre = e.target.value;
                  a.cambiar((x) => ({ ...x, premio: { ...x.premio, categoria: nombre || undefined } }));
                  if (nombre) setErrores((x) => ({ ...x, categoria: undefined }));
                }}
              >
                <option value="">{categorias.estado === 'cargando' ? 'Cargando categorías…' : 'Elige una categoría'}</option>
                {fueraDeLista ? <option value={categoria}>{categoria}</option> : null}
                {opciones.map((c) => (
                  <option key={c.codigo} value={c.nombre}>
                    {textoCategoria(c)}
                  </option>
                ))}
              </select>
              <Icono nombre="abajo" tamano={20} />
            </span>
            <ErrorCampo id="r7-categoria-error" texto={errores.categoria} />
            {categorias.estado === 'error' ? (
              <span className="cl-campo__ayuda" id="r7-categoria-carga" role="alert">
                No pudimos cargar las categorías.{' '}
                <button type="button" className="w5-enlace r5-enlace-boton" onClick={categorias.recargar}>
                  Reintentar
                </button>
              </span>
            ) : null}
          </div>
        </div>
        <div className={`cl-campo${errores.descripcion ? ' is-error' : ''}`}>
          <span className="w5-campo-cab">
            <label className="cl-campo__etiqueta" htmlFor="r7-descripcion">
              Descripción
            </label>
            <span className="w5-contador">
              {(b.premio.descripcion ?? '').length}/{MAX_DESCRIPCION}
            </span>
          </span>
          <span className={`cl-entrada${errores.descripcion ? ' w5-entrada-error' : ''}`}>
            <textarea
              id="r7-descripcion"
              style={{ minHeight: 96, height: 96 }}
              maxLength={MAX_DESCRIPCION}
              value={b.premio.descripcion ?? ''}
              aria-invalid={!!errores.descripcion}
              aria-describedby={errores.descripcion ? 'r7-descripcion-error r7-descripcion-ayuda' : 'r7-descripcion-ayuda'}
              onChange={(e) => cambiarPremio({ descripcion: e.target.value })}
            />
          </span>
          <ErrorCampo id="r7-descripcion-error" texto={errores.descripcion} />
          <div className="w5-fila-sep" style={{ alignItems: 'flex-start' }}>
            <span className="cl-campo__ayuda" id="r7-descripcion-ayuda">
              Qué incluye, color, garantía y dónde se entrega.
            </span>
            <div className="w5-pila-1" style={{ alignItems: 'flex-end', marginTop: 4 }}>
              <BotonRedactar />
              <span className="w5-pie w5-gris w5-sin">Asistente de Clover · Inteligencia artificial</span>
            </div>
          </div>
        </div>
        <div className="w5-fila-campos w5-fila-campos--308" style={{ alignItems: 'end' }}>
          <div className={`cl-campo${errores.valor ? ' is-error' : ''}`}>
            <label className="cl-campo__etiqueta" htmlFor="r7-valor">
              Valor del premio
            </label>
            <span className={`cl-entrada cl-entrada--mono${errores.valor ? ' w5-entrada-error' : ''}`}>
              <span className="cl-entrada__prefijo">$</span>
              <input
                id="r7-valor"
                inputMode="numeric"
                value={valorTexto}
                aria-invalid={!!errores.valor}
                aria-describedby={errores.valor ? 'r7-valor-error r7-valor-ayuda' : 'r7-valor-ayuda'}
                onChange={(e) => {
                  const v = leerPesos(e.target.value);
                  a.cambiar((x) => ({
                    ...x,
                    premio: { ...x.premio, valor: v },
                    ...(x.poliza && x.poliza.modo === 'aliada' ? { poliza: { ...x.poliza, valorAsegurado: v ?? 0 } } : {}),
                  }));
                }}
              />
            </span>
            <ErrorCampo id="r7-valor-error" texto={errores.valor} />
          </div>
          <p className="cl-campo__ayuda" id="r7-valor-ayuda" style={{ paddingBottom: 6 }}>
            El valor de la factura, con IVA. Con él revisamos la regla del {reglas ? <Pct p={reglas.porcentajes.premioMinimo} /> : null} y calculamos la póliza.
          </p>
        </div>
        <SeccionFotos fotos={l.fotos} error={errores.fotos ?? errorArchivo} alAgregar={agregarFotos} alQuitar={quitarFoto} alMover={moverFoto} />
        <section className="w5-pila-3" aria-label="Video">
          <div className="w5-fila">
            <h3 className="w5-h3">Video</h3>
            <span className="cl-etiqueta cl-etiqueta--neutra">Opcional</span>
          </div>
          <p className="w5-pie w5-gris" style={{ marginTop: -4 }}>
            Uno, vertical, de hasta <M>60</M> segundos. MP4 o MOV.
          </p>
          <input
            ref={videoRef}
            className="cl-oculto"
            type="file"
            accept="video/mp4,video/quicktime"
            aria-label="Elegir el video del premio"
            {...((errorVideo ?? errores.video) ? { 'aria-invalid': true, 'aria-describedby': 'r7-error-video' } : {})}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) elegirVideo(f);
              e.target.value = '';
            }}
          />
          {l.video ? (
            <div className="w5-video">
              <span className="w5-video__mini">
                <Icono nombre="reproducir" tamano={20} />
              </span>
              <div>
                <p className="w5-archivo__nombre">{l.video.nombre}</p>
                <p className="w5-pie w5-gris w5-mono">{[l.video.duracion, l.video.bytes > 0 ? formatearMB(l.video.bytes) : ''].filter(Boolean).join(' · ')}</p>
                <p className="w5-pie w5-gris" role="status" aria-live="polite">
                  {l.video.subiendo ? 'Subiendo…' : ''}
                </p>
              </div>
              <button className="cl-btn cl-btn--texto" type="button" style={{ minHeight: 40 }} onClick={() => videoRef.current?.click()}>
                Cambiar
              </button>
              <button
                className="cl-btn-icono"
                type="button"
                aria-label="Quitar video"
                onClick={() => {
                  a.cambiarLocales((x) => ({ ...x, video: null }));
                  cambiarPremio({ tieneVideo: false, videoRef: undefined });
                }}
              >
                <Icono nombre="eliminar" />
              </button>
            </div>
          ) : (
            <button className="w5-soltar r5-agregar-video" type="button" onClick={() => videoRef.current?.click()}>
              <Icono nombre="mas" />
              <span>Agregar video</span>
            </button>
          )}
          <ErrorCampo id="r7-error-video" texto={errorVideo ?? errores.video} />
          <AvisoSimulado simulado={l.video?.simulado} />
          <p className="w5-pie w5-gris">Este video va en la ficha de la rifa. Los videos para Descubrir se suben aparte, cuando la rifa esté en venta.</p>
        </section>
      </div>
    </AsistentePasos>
  );
}

/** Abre el panel del asistente; va dentro del formulario, donde existe `useAbrirAsistente`. */
function BotonRedactar() {
  const abrir = useAbrirAsistente();
  return (
    <button className="cl-btn cl-btn--secundario" type="button" style={{ minHeight: 40, padding: '0 16px' }} onClick={abrir}>
      <Icono nombre="asistente" tamano={20} />
      Redactar con el asistente
    </button>
  );
}
