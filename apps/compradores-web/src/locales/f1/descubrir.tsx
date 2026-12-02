'use client';

/**
 * C17 · Descubrir (diseno/cweb/f1/C17-1440.html). Escenario negro con el video vertical,
 * columna de acciones y Panel de rifa del video. Con `primerIngreso`, encima va el diálogo de C18 (ruta /intereses).
 *
 * Reproducción (decidida por el usuario, igual en escritorio y celular; motor en `./reproduccion`):
 * - Al terminar el video pasa solo al siguiente; tras el último, «Viste todos los videos por ahora».
 *   No pasa solo si está en pausa, se mantiene presionado, hay un diálogo o menú abierto, se navega con
 *   teclado, el video casi no está a la vista (celular, leyendo el panel) o el sistema pide reducir movimiento:
 *   en esos casos el video vuelve a empezar.
 * - La información (rifador, nombre, sello, mandos, columna de acciones y el detalle del panel) se oculta
 *   a los 4 s; un toque en el video la muestra y otro la oculta; mover el ratón sobre el video la muestra.
 *   Nunca se ocultan la franja legal (autorización · +18 · Juega con responsabilidad), la barra de avance
 *   ni «Elegir números» (el panel se contrae a precio + botón + línea de juego responsable).
 * - Mantener presionado el centro pausa; un costado, 2× (con la pastilla «2×»). Toque corto: información.
 * - Teclado: Espacio pausa, ↑/↓ cambian de video, M silencia, «2×» (Velocidad 2×) es un botón de alternancia.
 * - Lector de pantalla: no se detecta de forma fiable en la web. Por eso, en cuanto se usa el teclado
 *   (cualquier tecla, incluido Tab) la información queda visible y no hay avance automático, hasta el
 *   siguiente uso del puntero. Lo que cambia se anuncia en una región `aria-live` («Video 2 de 6», «En pausa»…).
 *   Lo oculto lleva `inert`: no se enfoca ni se lee, y vuelve al mostrarse.
 */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { fecha, nombreLoteria, pesos, type Categoria } from '@clover/datos-compradores';
import type { ElementoDescubrir } from '@clover/datos-compradores';
import { InsigniaVerificado } from '@clover/ui-web';
import { Icono, Marco, Responsable } from '@/locales';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { AvisoFlotante, DatosClave, useMedia, EtiquetaRifa, NombreVerificado, ProgresoFino, SelloCompacto, SimboloGirando, selloHablado, textoSello } from './comun';
import { MenuContextual, useCompartir } from './capas';
import { AVISO_OMITIR, DialogoIntereses } from './intereses';
import { memoria } from './memoria';
import { OCULTAR_INFO_MS, hayCapaAbierta, useGestosVideo, useVideoSimulado, videoALaVista, type Zona } from './reproduccion';

type Pestana = 'para-ti' | 'siguiendo';

interface Ajustes {
  quitados: string[];
  siguiendo: Record<string, boolean>;
  guardada: Record<string, boolean>;
  primero: Categoria[] | null;
}

export function textoCompartirRifa(e: Pick<ElementoDescubrir, 'rifa'>): string {
  const r = e.rifa;
  return `Mira esta rifa en Clover: ${r.nombre}. Boleto: ${pesos(r.precioBoleto)}. Sorteo: ${fecha(r.fechaSorteo)}, ${nombreLoteria(r.loteria)}.`;
}

/** Franja legal que nunca se oculta sobre el video: «Res. 0000 de 2026 · +18 · Juega con responsabilidad». */
export function textoFranjaLegal(e: Pick<ElementoDescubrir, 'rifa'>): string {
  return `${e.rifa.garantias.autorizacion || 'Res. 0000 de 2026'} · +18 · Juega con responsabilidad`;
}

/** Teclas que no cuentan como «navegar con teclado» por sí solas. */
const MODIFICADORAS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph']);
/** Controles donde Espacio tiene su propio efecto (activar, escribir). */
const CON_ESPACIO = 'button,input,textarea,select,summary,[role="button"],[role="checkbox"],[role="switch"],[role="radio"],[role="tab"],[contenteditable="true"]';

export function Descubrir({ primerIngreso }: { primerIngreso?: boolean }) {
  const repo = useRepositorio();
  const router = useRouter();
  const params = useSearchParams();
  const demo = useDemo();
  const { comprador, cargando: cargandoSesion } = useSesion();
  const consulta = useConsulta((r) => r.descubrir(), []);
  const [ajustes, setAjustes] = useState<Ajustes>({ quitados: [], siguiendo: {}, guardada: {}, primero: null });
  const [pestana, setPestana] = useState<Pestana>('para-ti');
  // Video actual por id (no por índice): sale de ?v= al llegar y lo cambian las flechas.
  const pedido = params.get('v');
  const [posicion, setPosicion] = useState<{ id: string | null; fin: boolean }>(() => ({ id: pedido, fin: false }));
  const [pedidoVisto, setPedidoVisto] = useState(pedido);
  if (pedido !== pedidoVisto) {
    setPedidoVisto(pedido);
    if (pedido) setPosicion({ id: pedido, fin: false });
  }
  const reducirMovimiento = useMedia('(prefers-reduced-motion: reduce)');
  const [pausadoUsuario, setPausadoUsuario] = useState<boolean | null>(null);
  /** Pausa elegida (botón o Espacio). Con «reducir movimiento» cada video empieza en pausa. */
  const pausaElegida = pausadoUsuario ?? reducirMovimiento;
  /** Mantener presionado: el centro pausa y los costados van a 2× mientras dure. */
  const [sostenido, setSostenido] = useState<'pausa' | 'rapido' | null>(null);
  const [velocidadElegida, setVelocidadElegida] = useState<1 | 2>(1);
  const pausado = pausaElegida || sostenido === 'pausa';
  const velocidad = sostenido === 'rapido' ? 2 : velocidadElegida;
  const [silencio, setSilencio] = useState(true);
  const [aviso, setAviso] = useState<string | null>(null);
  const [dialogo, setDialogo] = useState(Boolean(primerIngreso));
  /** Información sobre el video y detalle del panel. */
  const [infoVisible, setInfoVisible] = useState(true);
  /** Cada interacción suma 1 y reinicia la cuenta de 4 s. */
  const [interaccion, setInteraccion] = useState(0);
  /** Se está usando el teclado (o un lector de pantalla): ni se oculta ni avanza solo. */
  const [teclado, setTeclado] = useState(false);
  const [anuncio, setAnuncio] = useState({ texto: '', n: 0 });
  const ultimaRueda = useRef(0);
  const ultimaCuenta = useRef(0);
  const refVideo = useRef<HTMLDivElement>(null);
  /** Primer punto del ratón tras ocultar: moverlo más de 8 px desde ahí vuelve a mostrar. */
  const anclaRaton = useRef<{ x: number; y: number } | null>(null);
  /** El ratón está sobre un control o el panel: no se oculta mientras tanto. */
  const sobreControl = useRef(false);
  const automatico = !reducirMovimiento && !teclado;

  const anunciar = (texto: string) => setAnuncio((a) => ({ texto, n: a.n + 1 }));
  const contarInteraccion = useCallback((espaciar = false) => {
    const ahora = Date.now();
    if (espaciar && ahora - ultimaCuenta.current < 500) return;
    ultimaCuenta.current = ahora;
    setInteraccion((n) => n + 1);
  }, []);

  const lista = useMemo(() => {
    if (consulta.estado !== 'listo') return null;
    const l = consulta.datos
      .filter((e) => !ajustes.quitados.includes(e.video.id))
      .map((e) => ({
        ...e,
        siguiendo: ajustes.siguiendo[e.rifador.id] ?? e.siguiendo,
        guardada: ajustes.guardada[e.rifa.id] ?? e.guardada,
      }));
    const primero = ajustes.primero;
    return primero ? [...l].sort((a, b) => Number(primero.includes(b.rifa.categoria)) - Number(primero.includes(a.rifa.categoria))) : l;
  }, [consulta.estado, consulta.datos, ajustes]);

  const visibles = useMemo(() => {
    const base = lista ?? [];
    if (demo === 'vacio') return [];
    return pestana === 'siguiendo' ? base.filter((e) => e.siguiendo) : base;
  }, [lista, pestana, demo]);

  const indice = posicion.fin ? visibles.length : Math.max(0, visibles.findIndex((e) => e.video.id === posicion.id));
  const actual = visibles[indice];
  const sinMas = lista !== null && indice >= visibles.length;
  const cargando = consulta.estado === 'cargando' || (lista === null && consulta.estado !== 'error');

  // Al empezar cada video se ve todo, sin pausa ni gesto pendiente, y se anuncia («Video 2 de 6»).
  const idActual = actual ? actual.video.id : sinMas ? 'fin' : null;
  const [videoVisto, setVideoVisto] = useState(idActual);
  if (idActual !== videoVisto) {
    setVideoVisto(idActual);
    setInfoVisible(true);
    setInteraccion((n) => n + 1);
    setSostenido(null);
    setPausadoUsuario(null);
    if (videoVisto !== null && idActual !== null) {
      const texto = actual ? `Video ${indice + 1} de ${visibles.length}` : visibles.length > 0 ? 'Viste todos los videos por ahora' : '';
      if (texto) setAnuncio((a) => ({ texto, n: a.n + 1 }));
    }
  }

  const ir = useCallback(
    (paso: 1 | -1) => {
      const n = Math.max(0, Math.min(visibles.length, indice + paso));
      if (n === indice) return;
      const siguiente = visibles[n];
      setPosicion(siguiente ? { id: siguiente.video.id, fin: false } : { id: posicion.id, fin: true });
      router.replace(siguiente ? `/descubrir?v=${siguiente.video.id}` : '/descubrir', { scroll: false });
    },
    [visibles, indice, posicion.id, router],
  );

  /** Al terminar, pasa solo al siguiente únicamente si nada lo impide. */
  const puedeAvanzarSolo = () => automatico && sostenido === null && !dialogo && !hayCapaAbierta() && videoALaVista(refVideo.current);

  const video = useVideoSimulado({
    clave: actual?.video.id ?? null,
    duracion: actual?.video.duracion ?? 1,
    reproduciendo: Boolean(actual) && !cargando && !pausado,
    velocidad,
    alTerminar: () => (puedeAvanzarSolo() ? ir(1) : video.reiniciar()),
  });

  // Cuenta de 4 s para ocultar la información. Si al cumplirse hay una capa abierta, el ratón está sobre
  // un control o el video no está a la vista, vuelve a contar en vez de ocultar.
  const puedeOcultar = automatico && infoVisible && Boolean(actual) && !pausaElegida && sostenido === null && !dialogo;
  useEffect(() => {
    if (!puedeOcultar) return;
    const t = window.setTimeout(() => {
      if (hayCapaAbierta() || sobreControl.current || !videoALaVista(refVideo.current)) {
        setInteraccion((n) => n + 1);
        return;
      }
      anclaRaton.current = null;
      setInfoVisible(false);
    }, OCULTAR_INFO_MS);
    return () => window.clearTimeout(t);
  }, [puedeOcultar, interaccion]);

  const alternarPausa = useCallback(() => {
    const nuevo = !pausaElegida;
    setPausadoUsuario(nuevo);
    setAnuncio((a) => ({ texto: nuevo ? 'En pausa' : 'Reproduciendo', n: a.n + 1 }));
  }, [pausaElegida]);

  const alternarVelocidad = () => {
    const nueva = velocidadElegida === 2 ? 1 : 2;
    setVelocidadElegida(nueva);
    anunciar(`Velocidad ${nueva}×`);
    contarInteraccion();
  };

  // Modalidad: cualquier tecla pasa a «teclado» (y muestra la información antes de que Tab mueva el foco,
  // para que no salte lo que estaba inerte); el puntero la devuelve a «puntero».
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (MODIFICADORAS.has(e.key)) return;
      flushSync(() => {
        setTeclado(true);
        setInfoVisible(true);
      });
    };
    const puntero = () => setTeclado(false);
    document.addEventListener('keydown', tecla, true);
    document.addEventListener('pointerdown', puntero, true);
    return () => {
      document.removeEventListener('keydown', tecla, true);
      document.removeEventListener('pointerdown', puntero, true);
    };
  }, []);

  // Desplazar la página (celular) también cuenta como interacción.
  useEffect(() => {
    const desplazar = () => contarInteraccion(true);
    window.addEventListener('scroll', desplazar, { passive: true });
    return () => window.removeEventListener('scroll', desplazar);
  }, [contarInteraccion]);

  // Teclado del escenario (base §7): ↑/↓ cambian de video, Espacio pausa (sin desplazar la página), M silencia.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (dialogo || e.ctrlKey || e.metaKey || e.altKey || el?.closest('input,textarea,select,[role="menu"],[role="dialog"]')) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        ir(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        ir(-1);
      } else if (e.key === ' ' && !el?.closest(CON_ESPACIO)) {
        e.preventDefault();
        if (!e.repeat) alternarPausa();
      } else if (e.key === 'm' || e.key === 'M') {
        setSilencio((s) => !s);
      }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [ir, dialogo, alternarPausa]);

  const gestos = useGestosVideo({
    alTocar: () => {
      anclaRaton.current = null;
      setInfoVisible((v) => !v);
      contarInteraccion();
    },
    alMantener: (zona: Zona) => {
      if (zona === 'centro') {
        setSostenido('pausa');
        if (!pausaElegida) anunciar('En pausa');
      } else {
        setSostenido('rapido');
        if (velocidadElegida === 1) anunciar('Velocidad 2×');
      }
    },
    alSoltar: () => {
      if (sostenido === 'pausa' && !pausaElegida) anunciar('Reproduciendo');
      if (sostenido === 'rapido' && velocidadElegida === 1) anunciar('Velocidad 1×');
      setSostenido(null);
      contarInteraccion();
    },
  });

  const moverSobreVideo = (e: React.PointerEvent<HTMLDivElement>) => {
    gestos.onPointerMove(e);
    if (e.pointerType !== 'mouse') return;
    if (infoVisible) return contarInteraccion(true);
    const a = anclaRaton.current;
    if (!a) anclaRaton.current = { x: e.clientX, y: e.clientY };
    else if (Math.hypot(e.clientX - a.x, e.clientY - a.y) > 8) {
      setInfoVisible(true);
      contarInteraccion();
    }
  };

  const rueda = (e: React.WheelEvent) => {
    contarInteraccion(true);
    const ahora = Date.now();
    if (Math.abs(e.deltaY) < 20 || ahora - ultimaRueda.current < 700) return;
    ultimaRueda.current = ahora;
    ir(e.deltaY > 0 ? 1 : -1);
  };

  const pedirIngreso = () => {
    const volver = actual ? `/descubrir?v=${actual.video.id}` : '/descubrir';
    router.push(`/ingresar?volver=${encodeURIComponent(volver)}`);
  };

  const ponerSiguiendo = (rifadorId: string, valor: boolean) =>
    setAjustes((a) => ({ ...a, siguiendo: { ...a.siguiendo, [rifadorId]: valor } }));
  const ponerGuardada = (rifaId: string, valor: boolean) => setAjustes((a) => ({ ...a, guardada: { ...a.guardada, [rifaId]: valor } }));

  const seguir = async () => {
    if (!actual) return;
    if (!comprador) return pedirIngreso();
    const nuevo = !actual.siguiendo;
    ponerSiguiendo(actual.rifador.id, nuevo);
    try {
      await repo.seguir(actual.rifador.id, nuevo);
    } catch {
      ponerSiguiendo(actual.rifador.id, !nuevo);
    }
  };

  const guardar = async () => {
    if (!actual) return;
    if (!comprador) return pedirIngreso();
    const nuevo = !actual.guardada;
    const rifaId = actual.rifa.id;
    ponerGuardada(rifaId, nuevo);
    try {
      await repo.guardarRifa(rifaId, nuevo);
    } catch {
      ponerGuardada(rifaId, !nuevo);
    }
  };

  const { compartir, dialogo: dialogoCompartir } = useCompartir({
    titulo: 'Compartir esta rifa',
    texto: actual ? textoCompartirRifa(actual) : '',
    ruta: actual ? `/rifas/${actual.rifa.id}` : '/rifas',
  });

  const desde = actual ? encodeURIComponent(`/descubrir?v=${actual.video.id}`) : '';
  const cerradas = actual ? actual.rifa.estado !== 'en_venta' : false;
  const oculta = !infoVisible && Boolean(actual);

  const cerrarIntereses = (texto: string | null) => {
    memoria.marcarInteresesVistos();
    setDialogo(false);
    setAviso(texto);
    const volver = params.get('volver');
    router.replace(volver && volver.startsWith('/') ? volver : '/descubrir', { scroll: false });
  };

  const guardadosIntereses = (cats: Categoria[]) => {
    // C17 reordena sus videos sin recargar: primero las rifas de las categorías elegidas.
    setAjustes((a) => ({ ...a, primero: cats }));
    setPosicion({ id: null, fin: false });
    cerrarIntereses(null);
  };

  return (
    <Marco activa="descubrir">
      <section
        className="cw-f1-escenario"
        aria-label="Videos de rifas"
        onWheel={rueda}
        onPointerDownCapture={() => contarInteraccion()}
        onPointerOver={(e) => {
          if (e.pointerType === 'mouse') sobreControl.current = Boolean((e.target as Element).closest('a,button,[role="menu"],.cw-f1-panel'));
        }}
        onPointerLeave={() => {
          sobreControl.current = false;
        }}
      >
        <p className="cl-oculto cw-f1-anuncio" role="status" aria-live="polite" aria-atomic="true">
          {anuncio.texto}
          {anuncio.n % 2 ? '\u00a0' : ''}
        </p>
        <div className="cw-f1-flechas">
          <button className="cl-btn-icono" type="button" aria-label="Rifa anterior" disabled={indice === 0 || cargando} onClick={() => ir(-1)}>
            <Icono nombre="arriba" />
          </button>
          <button className="cl-btn-icono" type="button" aria-label="Siguiente rifa" disabled={sinMas || cargando} onClick={() => ir(1)}>
            <Icono nombre="abajo" />
          </button>
          <p className="cw-f1-pista">Usa ↑ y ↓ para cambiar de video</p>
        </div>

        {consulta.estado === 'error' ? (
          <div className="cw-f1-estado-video" role="alert">
            <Icono nombre="alerta" tam={32} />
            <h2 className="cl-h3">Sin conexión</h2>
            <p className="cl-cuerpo cw-f1-sobre-tinta-2">Revisa tu conexión a internet y vuelve a intentarlo.</p>
            <button type="button" className="cl-btn cl-btn--secundario cw-f1-btn-negativo" onClick={consulta.recargar}>
              Reintentar
            </button>
          </div>
        ) : sinMas || (!cargando && !actual) ? (
          <div className="cw-f1-estado-video">
            {pestana === 'siguiendo' && visibles.length === 0 ? (
              <>
                <h2 className="cl-h3">Aún no sigues a ningún rifador</h2>
                <p className="cl-cuerpo cw-f1-sobre-tinta-2">Cuando sigas a uno, sus videos aparecen aquí.</p>
                <button
                  type="button"
                  className="cl-btn cl-btn--secundario cw-f1-btn-negativo"
                  onClick={() => {
                    setPestana('para-ti');
                    setPosicion({ id: null, fin: false });
                  }}
                >
                  Ver videos para ti
                </button>
              </>
            ) : (
              <>
                <Icono nombre="balota" tam={32} />
                <h2 className="cl-h3">Viste todos los videos por ahora</h2>
                <p className="cl-cuerpo cw-f1-sobre-tinta-2">Hay más rifas en el catálogo. También puedes ajustar tus intereses.</p>
                <div className="cw-f1-fila" style={{ gap: 12 }}>
                  <Link className="cl-btn cl-btn--secundario cw-f1-btn-negativo" href="/rifas">
                    Ver rifas
                  </Link>
                  <Link className="cl-btn cl-btn--texto cw-f1-btn-texto-negativo" href="/perfil/intereses">
                    Editar intereses
                  </Link>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className={`cw-f1-video-zona${oculta ? ' is-info-oculta' : ''}`}>
            <div
              ref={refVideo}
              className="cw-f1-video"
              role="region"
              aria-label={actual ? `Video de la rifa ${actual.rifa.nombre}, de ${actual.rifador.nombre}` : 'Cargando el video'}
              aria-busy={cargando}
              onPointerDown={gestos.onPointerDown}
              onPointerMove={moverSobreVideo}
              onPointerUp={gestos.onPointerUp}
              onPointerCancel={gestos.onPointerCancel}
              onContextMenu={gestos.onContextMenu}
            >
              <div className="cw-f1-video__medio" aria-hidden="true">
                {cargando ? <SimboloGirando negativo /> : <Icono nombre="premio" tam={48} />}
                {pausaElegida && !cargando && (
                  <span className="cw-f1-reproducir">
                    <Icono nombre="reproducir" tam={32} />
                  </span>
                )}
              </div>
              <div className="cw-f1-video__velo-arriba" />
              <div className="cw-f1-video__velo-abajo cw-f1-ocultable" />
              <nav className="cw-f1-video__pestanas" aria-label="Videos">
                {(['para-ti', 'siguiendo'] as const).map((p) => (
                  <a
                    key={p}
                    href={p === 'para-ti' ? '#para-ti' : '#siguiendo'}
                    aria-current={pestana === p ? 'page' : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      setPestana(p);
                      setPosicion({ id: null, fin: false });
                    }}
                  >
                    {p === 'para-ti' ? 'Para ti' : 'Siguiendo'}
                  </a>
                ))}
              </nav>
              <div className="cw-f1-video__controles">
                <button className="cl-btn-icono" type="button" aria-label={silencio ? 'Activar sonido' : 'Silenciar'} onClick={() => setSilencio((s) => !s)}>
                  <Icono nombre={silencio ? 'silencio' : 'volumen'} />
                </button>
                {actual && (
                  <MenuContextual
                    etiqueta="Más"
                    claseBoton="cl-btn-icono"
                    boton={
                      <>
                        <Icono nombre="mas-opciones" />
                        <span className="cl-oculto">Más</span>
                      </>
                    }
                    derecha
                    opciones={[
                      { id: 'ver', texto: 'Ver la rifa' },
                      { id: 'no', texto: 'No me interesa' },
                      { id: 'reportar', texto: 'Reportar video' },
                    ]}
                    alElegir={(id) => {
                      if (id === 'ver') router.push(`/rifas/${actual.rifa.id}`);
                      if (id === 'no') {
                        const vid = actual.video.id;
                        const siguiente = visibles[indice + 1];
                        setPosicion(siguiente ? { id: siguiente.video.id, fin: false } : { id: null, fin: true });
                        setAjustes((a) => ({ ...a, quitados: [...a.quitados, vid] }));
                      }
                      if (id === 'reportar') router.push(`/descubrir?v=${actual.video.id}&reportar=video:${actual.video.id}`);
                    }}
                  />
                )}
              </div>
              {velocidad === 2 && actual && (
                <span className="cw-f1-pastilla-velocidad" aria-hidden="true">
                  2×
                </span>
              )}
              <div className="cw-f1-video__pie">
                {actual && (
                  <div className="cw-f1-video__info cw-f1-ocultable" inert={oculta}>
                    <div className="cw-f1-video__mandos">
                      <button className="cw-f1-mando" type="button" aria-label={pausaElegida ? 'Reproducir' : 'Pausar'} onClick={alternarPausa}>
                        <Icono nombre={pausaElegida ? 'reproducir' : 'pausa'} />
                      </button>
                      <button className="cw-f1-mando cw-f1-mando--velocidad" type="button" aria-label="Velocidad 2×" aria-pressed={velocidadElegida === 2} onClick={alternarVelocidad}>
                        2×
                      </button>
                    </div>
                    <Link className="cw-f1-video__rifador" href={`/rifadores/${actual.rifador.id}?desde=descubrir`}>
                      <span className="cl-avatar" aria-hidden="true">
                        {actual.rifador.iniciales}
                      </span>
                      {actual.rifador.nombre}
                      {actual.rifador.verificado && <InsigniaVerificado tamano={16} />}
                    </Link>
                    <p className="cl-h3 cw-f1-m8">{actual.rifa.nombre}</p>
                    <Link className="cw-f1-sello-video cw-f1-m12" href={`/rifas/${actual.rifa.id}/garantias`} aria-label={selloHablado(actual.rifa)}>
                      <Icono nombre="verificado" />
                      {textoSello(actual.rifa)}
                      <Icono nombre="adelante" />
                    </Link>
                  </div>
                )}
                {actual && (
                  <p className="cw-f1-video__legal">
                    {/* Si no cabe en una línea, se parte solo después de un «·», nunca dentro de una parte. */}
                    {textoFranjaLegal(actual)
                      .split(' · ')
                      .map((parte, i) => (
                        <Fragment key={parte}>
                          {i > 0 && '\u00a0· '}
                          <span>{parte}</span>
                        </Fragment>
                      ))}
                  </p>
                )}
                <div className="cw-f1-video__avance" aria-hidden="true">
                  <span style={{ width: `${Math.round(video.avance * 100)}%` }} />
                </div>
              </div>
            </div>

            {actual && (
              <div className="cw-f1-acciones cw-f1-ocultable" inert={oculta}>
                <button
                  className="cw-f1-accion cw-f1-accion--avatar"
                  type="button"
                  aria-pressed={actual.siguiendo}
                  aria-label={actual.siguiendo ? `Siguiendo a ${actual.rifador.nombre}` : `Seguir a ${actual.rifador.nombre}`}
                  onClick={seguir}
                >
                  <span className="cw-f1-accion__circulo">
                    <span className="cl-avatar cw-f1-avatar-mv">{actual.rifador.iniciales}</span>
                    <b>
                      <Icono nombre={actual.siguiendo ? 'check' : 'mas'} />
                    </b>
                  </span>
                  {actual.siguiendo ? 'Siguiendo' : 'Seguir'}
                </button>
                <button className={`cw-f1-accion${actual.guardada ? ' is-guardada' : ''}`} type="button" aria-pressed={actual.guardada} onClick={guardar}>
                  <span className="cw-f1-accion__circulo">
                    <Icono nombre="guardar" />
                  </span>
                  {actual.guardada ? 'Guardada' : 'Guardar'}
                </button>
                <button className="cw-f1-accion" type="button" onClick={compartir}>
                  <span className="cw-f1-accion__circulo">
                    <Icono nombre="compartir" />
                  </span>
                  Compartir
                </button>
                <Link
                  className="cw-f1-accion"
                  href={comprador || cargandoSesion ? `/rifas/${actual.rifa.id}/preguntas` : `/ingresar?volver=${encodeURIComponent(`/rifas/${actual.rifa.id}/preguntas`)}`}
                >
                  <span className="cw-f1-accion__circulo">
                    <Icono nombre="preguntar" />
                  </span>
                  Preguntar
                </Link>
              </div>
            )}
          </div>
        )}

        {consulta.estado !== 'error' && !sinMas && (actual || cargando) && (
          <aside className={`cw-f1-panel${oculta ? ' is-compacto' : ''}`} aria-label="Rifa del video" key={actual?.video.id ?? 'cargando'}>
            {actual ? (
              <>
                <div className="cw-f1-plegable" inert={oculta}>
                  <div className="cw-f1-plegable__dentro">
                    <Link className="cw-f1-rifador-fila" href={`/rifadores/${actual.rifador.id}?desde=descubrir`}>
                      <span className="cl-avatar cl-avatar--rifador" aria-hidden="true">
                        {actual.rifador.iniciales}
                      </span>
                      <span className="cw-f1-col">
                        <NombreVerificado rifador={actual.rifador} />
                        <span className="cl-pie cl-texto-2">
                          {actual.rifador.ciudad} · En Clover desde {actual.rifador.enCloverDesde}
                        </span>
                      </span>
                    </Link>
                    <hr className="cw-f1-divisor" style={{ margin: '16px 0' }} />
                    <EtiquetaRifa rifa={actual.rifa} />
                    <h2 className="cl-h2 cw-f1-m8">
                      <Link href={`/rifas/${actual.rifa.id}`} className="cw-f1-enlace-plano">
                        {actual.rifa.nombre}
                      </Link>
                    </h2>
                    <p className="cl-dato cw-f1-m4">Premio de {pesos(actual.rifa.valorPremio)}</p>
                    <DatosClave rifa={actual.rifa} className="cw-f1-m16" />
                    <div className="cw-f1-m16">
                      <ProgresoFino rifa={actual.rifa} />
                    </div>
                    <div className="cw-f1-m16">
                      <SelloCompacto rifa={actual.rifa} href={`/rifas/${actual.rifa.id}/garantias`} />
                    </div>
                  </div>
                </div>
                <div className="cw-f1-panel__compra">
                  <p className="cw-f1-panel__precio">
                    <span className="cl-dato">{pesos(actual.rifa.precioBoleto)}</span>
                    <span className="cl-pie cl-texto-2">por boleto</span>
                  </p>
                  {cerradas ? (
                    <button className="cl-btn cl-btn--secundario cl-btn--bloque" type="button" disabled>
                      Ventas cerradas
                    </button>
                  ) : (
                    <Link className="cl-btn cl-btn--compra cl-btn--bloque" href={`/rifas/${actual.rifa.id}/numeros?desde=${desde}`}>
                      Elegir números
                    </Link>
                  )}
                </div>
                <div className="cw-f1-m12">
                  <Responsable />
                </div>
                <div className="cw-f1-plegable" inert={oculta}>
                  <div className="cw-f1-plegable__dentro cw-f1-plegable__dentro--centro">
                    <Link className="cl-btn cl-btn--texto cw-f1-m12 cw-f1-btn-corto" href={`/rifas/${actual.rifa.id}`}>
                      Ver la rifa
                    </Link>
                  </div>
                </div>
              </>
            ) : (
              <div className="cw-f1-col" aria-hidden="true" style={{ gap: 16 }}>
                <span className="cl-esqueleto" style={{ width: 336, height: 20 }} />
                <span className="cl-esqueleto" style={{ width: 240, height: 20 }} />
                <span className="cl-esqueleto" style={{ width: 160, height: 20 }} />
                <button className="cl-btn cl-btn--bloque cw-f1-m24" type="button" disabled>
                  Elegir números
                </button>
              </div>
            )}
          </aside>
        )}
      </section>

      {dialogoCompartir}
      <AvisoFlotante texto={aviso} alCerrar={() => setAviso(null)} />
      {primerIngreso && !cargandoSesion && (
        <DialogoIntereses
          key={comprador?.id ?? 'visitante'}
          abierto={dialogo}
          inicial={comprador?.intereses ?? []}
          alOmitir={() => cerrarIntereses(AVISO_OMITIR)}
          alGuardar={guardadosIntereses}
        />
      )}
    </Marco>
  );
}
