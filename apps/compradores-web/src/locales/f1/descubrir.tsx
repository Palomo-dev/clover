'use client';

/**
 * C17 · Descubrir (tableros Descubrir*). Página negra: video vertical al centro, flechas a la izquierda, acciones y
 * tarjeta de compra a la derecha (abajo en tableta y cuando no cabe al lado; sobre el video en celular).
 *
 * Reproducción (decidida por el usuario, igual en escritorio y celular; motor en `./reproduccion`):
 * - Al terminar el video pasa solo al siguiente; tras el último, «Viste todos los videos».
 *   No pasa solo si está en pausa, se mantiene presionado, hay un diálogo o menú abierto, se navega con
 *   teclado, el video casi no está a la vista (celular, leyendo el panel) o el sistema pide reducir movimiento:
 *   en esos casos el video vuelve a empezar.
 * - La información sobre el video (pestañas, mandos y columna de acciones; en celular también rifador y nombre)
 *   se oculta a los 4 s; un toque en el video la muestra y otro la oculta; mover el ratón sobre el video la muestra.
 *   Nunca se ocultan la franja legal (nivel · +18 · Juega con responsabilidad), la barra de avance ni la compra.
 * - Mantener presionado el centro pausa; un costado, 2× (con la pastilla «2×»). Toque corto: información.
 * - Teclado: Espacio pausa, ↑/↓ cambian de video, M silencia; pausar y la velocidad también están en «Más».
 * - Lector de pantalla: no se detecta de forma fiable en la web. Por eso, en cuanto se usa el teclado
 *   (cualquier tecla, incluido Tab) la información queda visible y no hay avance automático, hasta el
 *   siguiente uso del puntero. Lo que cambia se anuncia en una región `aria-live` («Video 2 de 6», «En pausa»…).
 *   Lo oculto lleva `inert`: no se enfoca ni se lee, y vuelve al mostrarse.
 */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { diaMes, fecha, hora, miles, nombreLoteria, pesos, porcentaje } from '@clover/datos-compradores';
import type { ElementoDescubrir, RespuestaNoInteresa } from '@clover/datos-compradores';
import { Avatar, BotonIcono, Icono, InsigniaVerificado } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Marco } from '@/locales';
import { AvisoFlotante, CerrarMenu, FilaMenu, FotoRifa, MenuEmergente } from '@/locales/kit';
import { DialogoNoInteresa, DialogoPorQue } from '@/locales/cuenta2026/video-gustos';
import { ChapaPremios, ChipsVideo, FilaMinimo, LineaRifa, PremiosEnPanel, conExtra } from '@/locales/compra2026/descubrir-extra';
import { esCombo } from '@/locales/compra2026/combo';
import { FotoDePremio } from '@/locales/compra2026/dibujos';
import { minimoDe } from '@/locales/compra2026/minimo';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useParametros } from '@/datos/parametros';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { pausaDeVentas } from '@/locales/ventas-pausa';
import { EtiquetaRifa, SelloYFrase, disponibles, textoSello, useMedia } from './comun';
import { TarjetaCompartir, useCompartir } from './capas';
import { OCULTAR_INFO_MS, hayCapaAbierta, useGestosVideo, useVideoSimulado, videoALaVista, type Zona } from './reproduccion';

type Pestana = 'para-ti' | 'siguiendo';

interface Ajustes {
  quitados: string[];
  siguiendo: Record<string, boolean>;
  guardada: Record<string, boolean>;
}

export function textoCompartirRifa(e: Pick<ElementoDescubrir, 'rifa'>): string {
  const r = e.rifa;
  return `Mira esta rifa en Clover: ${r.nombre}. Boleto: ${pesos(r.precioBoleto, r.moneda)}. Sorteo: ${fecha(r.fechaSorteo)}, ${nombreLoteria(r.loteria)}.`;
}

/** Franja legal que nunca se oculta sobre el video: «Verificada por Clover · +18 · Juega con responsabilidad». */
export function textoFranjaLegal(e: Pick<ElementoDescubrir, 'rifa'>): string {
  return `${textoSello(e.rifa)} · +18 · Juega con responsabilidad`;
}

/** Teclas que no cuentan como «navegar con teclado» por sí solas. */
const MODIFICADORAS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph']);
/** Controles donde Espacio tiene su propio efecto (activar, escribir). */
const CON_ESPACIO = 'button,input,textarea,select,summary,[role="button"],[role="checkbox"],[role="switch"],[role="radio"],[role="tab"],[contenteditable="true"]';

export function Descubrir() {
  const [premioVisto, setPremioVisto] = useState<{ video: string; i: number } | null>(null);
  const repo = useRepositorio();
  const router = useRouter();
  const params = useSearchParams();
  const demo = useDemo();
  const { comprador, cargando: cargandoSesion } = useSesion();
  const parametros = useParametros();
  const consulta = useConsulta((r) => r.descubrir(), []);
  const [ajustes, setAjustes] = useState<Ajustes>({ quitados: [], siguiendo: {}, guardada: {} });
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

  /** Sin sesión no se sigue a nadie. */
  const sinCuenta = !cargandoSesion && !comprador;
  const lista = useMemo(() => {
    if (consulta.estado !== 'listo') return null;
    return consulta.datos
      .filter((e) => !ajustes.quitados.includes(e.video.id))
      .map((e) => ({
        ...e,
        siguiendo: sinCuenta ? false : (ajustes.siguiendo[e.rifador.id] ?? e.siguiendo),
        guardada: ajustes.guardada[e.rifa.id] ?? e.guardada,
      }));
  }, [consulta.estado, consulta.datos, ajustes, sinCuenta]);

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
      const texto = actual ? `Video ${indice + 1} de ${visibles.length}` : visibles.length > 0 ? 'Viste todos los videos' : '';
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
  const puedeAvanzarSolo = () => automatico && sostenido === null && !hayCapaAbierta() && videoALaVista(refVideo.current);

  const video = useVideoSimulado({
    clave: actual?.video.id ?? null,
    duracion: actual?.video.duracion ?? 1,
    reproduciendo: Boolean(actual) && !cargando && !pausado,
    velocidad,
    alTerminar: () => (puedeAvanzarSolo() ? ir(1) : video.reiniciar()),
  });

  // Cuenta de 4 s para ocultar la información. Si al cumplirse hay una capa abierta, el ratón está sobre
  // un control o el video no está a la vista, vuelve a contar en vez de ocultar.
  const puedeOcultar = automatico && infoVisible && Boolean(actual) && !pausaElegida && sostenido === null;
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
      if (e.ctrlKey || e.metaKey || e.altKey || el?.closest('input,textarea,select,[role="menu"],[role="dialog"]')) return;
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
  }, [ir, alternarPausa]);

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
    titulo: 'Compartir este video',
    texto: actual ? textoCompartirRifa(actual) : '',
    ruta: actual ? `/descubrir?v=${actual.video.id}` : '/descubrir',
    ...(actual ? { tarjeta: <TarjetaCompartir rifa={actual.rifa} /> } : {}),
  });

  const desde = actual ? encodeURIComponent(`/descubrir?v=${actual.video.id}`) : '';
  const cerradas = actual ? actual.rifa.estado !== 'en_venta' : false;
  // Combos y compra mínima: qué premio se ve en el video, desde cuántos se compra y cuánto suma.
  const extra = actual ? conExtra(actual.rifa) : false;
  const cual = actual && premioVisto?.video === actual.video.id ? premioVisto.i : 0;
  const premioDelVideo = actual && esCombo(actual.rifa) ? actual.rifa.premios?.[cual] : undefined;
  const verPremio = (i: number) => actual && setPremioVisto({ video: actual.video.id, i });
  const minimo = actual ? minimoDe(actual.rifa, disponibles(actual.rifa)) : 1;
  const montoCompra = (actual?.rifa.precioBoleto ?? 0) * minimo;
  const pausa = actual && !cerradas ? pausaDeVentas(actual.rifa, null, parametros) : null;
  const oculta = !infoVisible && Boolean(actual);

  const verParaTi = () => {
    setPestana('para-ti');
    setPosicion({ id: null, fin: false });
  };

  const noMeInteresa = (vid: string) => {
    const siguiente = visibles[indice + 1];
    setPosicion(siguiente ? { id: siguiente.video.id, fin: false } : { id: null, fin: true });
    setAjustes((a) => ({ ...a, quitados: [...a.quitados, vid] }));
  };

  /** «Por qué veo esto» y «¿Qué no te gustó?» del video que está en pantalla cuando se abren. */
  const [gustos, setGustos] = useState<{ capa: 'por-que' | 'no-interesa'; elemento: ElementoDescubrir } | null>(null);
  const [avisoGusto, setAvisoGusto] = useState<{ texto: string; video: string; marca?: string } | null>(null);
  const pedirNoInteresa = (elemento: ElementoDescubrir) => {
    if (!comprador) return pedirIngreso();
    setGustos({ capa: 'no-interesa', elemento });
  };
  const listoNoInteresa = (vid: string, r: RespuestaNoInteresa) => {
    setGustos(null);
    noMeInteresa(vid);
    setAvisoGusto({ texto: r.mensaje, video: vid, ...(r.deshacer ? { marca: r.deshacer } : {}) });
  };
  const deshacerNoInteresa = async () => {
    const { marca, video: vid } = avisoGusto ?? {};
    if (!marca || !vid) return;
    try {
      await repo.deshacerNoInteresa(marca);
      setAjustes((a) => ({ ...a, quitados: a.quitados.filter((x) => x !== vid) }));
      setPosicion({ id: vid, fin: false });
      setAvisoGusto(null);
    } catch {
      setAvisoGusto({ texto: 'No pudimos deshacerlo. Cámbialo en Lo que te gusta.', video: vid });
    }
  };

  return (
    <Marco activa="descubrir" oscuro>
      <section
        className={`cw-des${oculta ? ' is-info-oculta' : ''}`}
        aria-label="Videos de rifas"
        onWheel={rueda}
        onPointerDownCapture={() => contarInteraccion()}
        onPointerOver={(e) => {
          if (e.pointerType === 'mouse') sobreControl.current = Boolean((e.target as Element).closest('a,button,.cw-pop,.cw-des__panel'));
        }}
        onPointerLeave={() => {
          sobreControl.current = false;
        }}
      >
        <p className="cl-oculto cw-des__anuncio" role="status" aria-live="polite" aria-atomic="true">
          {anuncio.texto}
          {anuncio.n % 2 ? '\u00a0' : ''}
        </p>

        {consulta.estado === 'error' ? (
          <EstadoVideos icono="sin-red" titulo="No cargaron los videos" texto="Revisa tu conexión. Tus boletos están a salvo." alerta>
            <button type="button" className="cl-btn cl-btn--compra" onClick={consulta.recargar}>
              Reintentar
            </button>
            <Link className="cl-btn cl-btn--secundario" href="/rifas">
              Ver rifas
            </Link>
          </EstadoVideos>
        ) : !cargando && !actual && pestana === 'siguiendo' && visibles.length === 0 ? (
          <EstadoVideos icono="seguir" titulo="Aún no sigues a nadie" texto="Cuando sigas a un rifador, sus videos aparecen aquí.">
            <button type="button" className="cl-btn cl-btn--compra" onClick={verParaTi}>
              Ver videos para ti
            </button>
            <Link className="cl-btn cl-btn--secundario" href="/rifas">
              Buscar rifadores
            </Link>
          </EstadoVideos>
        ) : !cargando && !actual ? (
          <EstadoVideos icono="check" titulo="Viste todos los videos" texto="Hay más rifas en el catálogo. También puedes ajustar lo que te gusta.">
            <Link className="cl-btn cl-btn--compra" href="/rifas">
              Ver rifas
            </Link>
            <Link className="cl-btn cl-btn--secundario" href="/perfil/intereses">
              Mis gustos
            </Link>
            {visibles.length > 0 && (
              <button type="button" className="cl-btn cw-des__volver" onClick={() => ir(-1)}>
                Volver al último video
              </button>
            )}
          </EstadoVideos>
        ) : (
          <div className="cw-des__escena">
            <div className="cw-des__flechas">
              <button className="cl-btn-icono cw-des__circulo" type="button" aria-label="Video anterior" aria-keyshortcuts="ArrowUp" title="Video anterior (↑)" disabled={indice === 0 || cargando} onClick={() => ir(-1)}>
                <Icono nombre="arriba" />
              </button>
              <button className="cl-btn-icono cw-des__circulo" type="button" aria-label="Video siguiente" aria-keyshortcuts="ArrowDown" title="Video siguiente (↓)" disabled={cargando} onClick={() => ir(1)}>
                <Icono nombre="abajo" />
              </button>
            </div>

            <div
              ref={refVideo}
              className="cw-des__video"
              role="region"
              aria-label={actual ? `Video de la rifa ${actual.rifa.nombre}, de ${actual.rifador.nombre}` : 'Cargando el video'}
              aria-busy={cargando}
              onPointerDown={gestos.onPointerDown}
              onPointerMove={moverSobreVideo}
              onPointerUp={gestos.onPointerUp}
              onPointerCancel={gestos.onPointerCancel}
              onContextMenu={gestos.onContextMenu}
            >
              <div className="cw-des__medio" aria-hidden="true">
                {actual && (premioDelVideo ? <FotoDePremio premio={premioDelVideo} /> : <FotoRifa rifa={actual.rifa} />)}
              </div>
              {actual && (
                <div className="cw-des__arriba" inert={oculta}>
                  <nav aria-label="Videos">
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
                  <BotonIcono icono={silencio ? 'silencio' : 'volumen'} etiqueta={silencio ? 'Activar sonido' : 'Silenciar'} onClick={() => setSilencio((s) => !s)} />
                  <MenuEmergente
                    etiqueta="Opciones del video"
                    ancho={336}
                    boton={(p) => (
                      <button type="button" className="cl-btn-icono" aria-label="Más" {...p}>
                        <Icono nombre="mas-opciones" />
                      </button>
                    )}
                  >
                    <div className="cw-des__mas cw-solo-celular">
                      <h2>Más</h2>
                      <CerrarMenu />
                    </div>
                    <FilaMenu icono="rifas" href={`/rifas/${actual.rifa.id}`}>
                      Ver la rifa
                    </FilaMenu>
                    <FilaMenu icono={pausaElegida ? 'reproducir' : 'pausa'} apoyo="También manteniendo el centro" alElegir={alternarPausa}>
                      {pausaElegida ? 'Reproducir' : 'Pausar'}
                    </FilaMenu>
                    <FilaMenu icono="reloj" apoyo="También manteniendo un costado" derecha={`${velocidadElegida}×`} alElegir={alternarVelocidad}>
                      Velocidad
                    </FilaMenu>
                    <FilaMenu icono="info" alElegir={() => setGustos({ capa: 'por-que', elemento: actual })}>
                      Por qué veo esto
                    </FilaMenu>
                    <FilaMenu icono="ojo-tachado" apoyo="Dinos qué no te gustó" alElegir={() => pedirNoInteresa(actual)}>
                      No me interesa
                    </FilaMenu>
                    <FilaMenu icono="reportar" href={`/descubrir?v=${actual.video.id}&reportar=video:${actual.video.id}`}>
                      Reportar video
                    </FilaMenu>
                  </MenuEmergente>
                </div>
              )}
              {velocidad === 2 && actual && (
                <span className="cw-des__rapido cl-vidrio cl-vidrio--oscuro" aria-hidden="true">
                  2×
                </span>
              )}
              {pausaElegida && actual && (
                <button type="button" className="cw-des__play cl-vidrio cl-vidrio--oscuro" aria-label="Reproducir" onClick={alternarPausa}>
                  <Icono nombre="reproducir" tamano={32} />
                </button>
              )}
              {actual && (
                <div className="cw-des__pie">
                  {extra && <ChipsVideo rifa={actual.rifa} cual={cual} alCambiar={verPremio} className="cw-solo-escritorio" />}
                  <p className="cw-des__legal">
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
                  <div className="cw-des__avance" aria-hidden="true">
                    <span style={{ width: `${Math.round(video.avance * 100)}%` }} />
                  </div>
                </div>
              )}
            </div>

            <div className="cw-des__acciones" inert={oculta || !actual}>
              {actual ? (
                <>
                  <button
                    className="cw-des__accion cw-solo-celular"
                    type="button"
                    aria-label={actual.siguiendo ? `Dejar de seguir a ${actual.rifador.nombre}` : `Seguir a ${actual.rifador.nombre}`}
                    onClick={seguir}
                  >
                    <span className="cw-des__seguir">
                      <Avatar nombre={actual.rifador.nombre} iniciales={actual.rifador.iniciales} rifador tamano={40} decorativo />
                      <i>
                        <Icono nombre={actual.siguiendo ? 'check' : 'mas'} tamano={16} />
                      </i>
                    </span>
                    {actual.siguiendo ? 'Siguiendo' : 'Seguir'}
                  </button>
                  <button className="cw-des__accion" type="button" aria-pressed={actual.guardada} onClick={guardar}>
                    <span className="cw-des__circulo">
                      <Icono nombre="guardar" />
                    </span>
                    {actual.guardada ? 'Guardada' : 'Guardar'}
                  </button>
                  <button className="cw-des__accion" type="button" onClick={compartir}>
                    <span className="cw-des__circulo">
                      <Icono nombre="compartir" />
                    </span>
                    Compartir
                  </button>
                  <Link
                    className="cw-des__accion"
                    href={comprador || cargandoSesion ? `/rifas/${actual.rifa.id}/preguntas` : `/ingresar?volver=${encodeURIComponent(`/rifas/${actual.rifa.id}/preguntas`)}`}
                  >
                    <span className="cw-des__circulo">
                      <Icono nombre="preguntar" />
                    </span>
                    Preguntar
                  </Link>
                </>
              ) : (
                [0, 1, 2].map((n) => <span key={n} className="cw-des__circulo" />)
              )}
            </div>

            <aside className="cw-des__panel" aria-label="Rifa del video" key={actual?.video.id ?? 'cargando'}>
              {actual ? (
                <>
                  <div className="cw-des__quien">
                    <Link href={`/rifadores/${actual.rifador.id}?desde=descubrir`}>
                      <span className="cw-rifador__avatar">
                        <Avatar nombre={actual.rifador.nombre} iniciales={actual.rifador.iniciales} rifador tamano={40} decorativo />
                        {actual.rifador.verificado && <InsigniaVerificado tamano={20} decorativo />}
                      </span>
                      <span>
                        <b>{actual.rifador.nombre}</b>
                        <small>{actual.rifador.verificado ? 'Rifador verificado' : actual.rifador.ciudad}</small>
                      </span>
                    </Link>
                    <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" aria-pressed={actual.siguiendo} onClick={seguir}>
                      {actual.siguiendo ? 'Siguiendo' : 'Seguir'}
                    </button>
                  </div>
                  <div className="cw-des__etiqueta">
                    {pausa ? <span className="cl-etiqueta cl-etiqueta--pendiente">Ventas en pausa</span> : <EtiquetaRifa rifa={actual.rifa} />}
                    <ChapaPremios rifa={actual.rifa} />
                  </div>
                  <h1>
                    <Link href={`/rifas/${actual.rifa.id}`}>{actual.rifa.nombre}</Link>
                  </h1>
                  {extra && <LineaRifa rifa={actual.rifa} />}
                  {esCombo(actual.rifa) && <PremiosEnPanel rifa={actual.rifa} />}
                  <p className="cw-des__precio">
                    <b className={minimo > 1 ? 'cw-des__ancho' : undefined}>{pesos(actual.rifa.precioBoleto, actual.rifa.moneda)}</b>
                    {minimo > 1 && <b className="cw-des__tableta">{pesos(montoCompra, actual?.rifa.moneda)}</b>} {minimo > 1 ? <span className="cw-des__ancho">por boleto</span> : 'por boleto'}
                  </p>
                  {minimo > 1 && <FilaMinimo rifa={actual.rifa} />}
                  {!extra && (
                    <dl className="cw-des__datos">
                      <div>
                        <dt>Valor del premio</dt>
                        <dd>{pesos(actual.rifa.valorPremio, actual.rifa.moneda)}</dd>
                      </div>
                      <div>
                        <dt>Sortea el</dt>
                        <dd>
                          {diaMes(actual.rifa.fechaSorteo)} · {hora(actual.rifa.fechaSorteo)}
                        </dd>
                      </div>
                    </dl>
                  )}
                  <div className="cw-des__progreso cl-progreso">
                    <div
                      className="cl-progreso__barra"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={porcentaje(actual.rifa.vendidos, actual.rifa.cantidadBoletos)}
                      aria-label={`${miles(actual.rifa.vendidos)} de ${miles(actual.rifa.cantidadBoletos)} boletos vendidos`}
                    >
                      <span style={{ ['--valor' as string]: `${porcentaje(actual.rifa.vendidos, actual.rifa.cantidadBoletos)}%` }} />
                    </div>
                    <p>
                      <span>{porcentaje(actual.rifa.vendidos, actual.rifa.cantidadBoletos)} % vendido</span>
                      <span>{cerradas ? 'Ventas cerradas' : esCombo(actual.rifa) ? `Sortea el ${diaMes(actual.rifa.fechaSorteo)}` : `${miles(disponibles(actual.rifa))} disponibles`}</span>
                    </p>
                  </div>
                  {extra && <ChipsVideo rifa={actual.rifa} cual={cual} alCambiar={verPremio} className="cw-solo-celular" />}
                  <div className="cw-des__compra">
                    {cerradas || pausa ? (
                      <button className="cl-btn cl-btn--grande cl-btn--bloque" type="button" disabled aria-describedby={pausa ? 'c17-pausa' : undefined}>
                        {pausa ? 'Ventas en pausa' : 'Ventas cerradas'}
                      </button>
                    ) : (
                      <Link className="cl-btn cl-btn--compra cl-btn--grande cl-btn--bloque" href={`/rifas/${actual.rifa.id}/numeros?desde=${desde}`}>
                        {minimo > 1 ? (
                          <>
                            <span className="cw-des__ancho">
                              Elegir {minimo} · {pesos(montoCompra, actual?.rifa.moneda)}
                            </span>
                            <span className="cw-des__angosto">Elegir {minimo} números</span>
                          </>
                        ) : esCombo(actual.rifa) ? (
                          'Elegir número'
                        ) : (
                          'Elegir números'
                        )}
                        <Icono nombre="adelante" tamano={20} className="cw-solo-escritorio" />
                        <span className="cw-des__monto" aria-hidden="true">
                          {pesos(montoCompra, actual?.rifa.moneda)}
                        </span>
                      </Link>
                    )}
                    {pausa && (
                      <p id="c17-pausa" className="cw-des__motivo">
                        {pausa.motivo ?? 'Por ahora no se puede reservar ni pagar.'}
                      </p>
                    )}
                    <Link className="cl-btn cl-btn--secundario cl-btn--bloque cw-des__ver" href={`/rifas/${actual.rifa.id}`}>
                      Ver la rifa
                    </Link>
                  </div>
                  <SelloYFrase rifa={actual.rifa} className="cw-des__nivel" />
                </>
              ) : (
                <div className="cw-des__esq" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
              )}
            </aside>
          </div>
        )}
      </section>

      {dialogoCompartir}
      {gustos?.capa === 'por-que' && <DialogoPorQue elemento={gustos.elemento} alCerrar={() => setGustos(null)} alVerMenos={() => pedirNoInteresa(gustos.elemento)} />}
      {gustos?.capa === 'no-interesa' && <DialogoNoInteresa elemento={gustos.elemento} alCerrar={() => setGustos(null)} alListo={(r) => listoNoInteresa(gustos.elemento.video.id, r)} />}
      {avisoGusto && (
        <AvisoFlotante
          texto={avisoGusto.texto}
          alCerrar={() => setAvisoGusto(null)}
          duracion={8000}
          {...(avisoGusto.marca ? { accion: { etiqueta: 'Deshacer', alPresionar: () => void deshacerNoInteresa() } } : {})}
        />
      )}
    </Marco>
  );
}

/** Sin video que mostrar: ícono en Trébol, título grande y qué hacer, sobre el negro. */
function EstadoVideos({ icono, titulo, texto, alerta, children }: { icono: NombreIcono; titulo: string; texto: string; alerta?: boolean; children: ReactNode }) {
  return (
    <div className="cw-des__estado" role={alerta ? 'alert' : undefined}>
      <span className="cw-des__caja">
        <Icono nombre={icono} tamano={48} />
      </span>
      <h1>{titulo}</h1>
      <p>{texto}</p>
      <div>{children}</div>
    </div>
  );
}
