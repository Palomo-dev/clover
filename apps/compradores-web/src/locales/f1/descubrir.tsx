'use client';

/**
 * C17 · Descubrir (tableros Descubrir*). Página negra: video vertical al centro, flechas a la izquierda, acciones y
 * tarjeta de compra a la derecha (abajo en tableta y cuando no cabe al lado; sobre el video en celular).
 *
 * Los videos llegan por páginas, en el orden del servidor (`./carrete`): la siguiente se pide cuando faltan cinco y lo
 * cargado no se mueve de lugar. Lo visto se cuenta una vez al salir de cada video, solo con el segundo de un video real.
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
 * - En el celular los toques son los de la app (`./toques-celular`): uno en cualquier parte pausa o sigue; dos saltan 5 s,
 *   a la izquierda atrás y a la derecha adelante, y cada toque más suma otros 5. Mantener la izquierda va a 0,5×.
 *   La velocidad (1,5× y 2×) se escoge en «Más» y la barra de avance se arrastra para ir a cualquier parte.
 * - Teclado: Espacio pausa, ↑/↓ cambian de video, M silencia; pausar y la velocidad también están en «Más».
 * - Lector de pantalla: no se detecta de forma fiable en la web. Por eso, en cuanto se usa el teclado
 *   (cualquier tecla, incluido Tab) la información queda visible y no hay avance automático, hasta el
 *   siguiente uso del puntero. Lo que cambia se anuncia en una región `aria-live` («Video 2», «En pausa»…).
 *   Lo oculto lleva `inert`: no se enfoca ni se lee, y vuelve al mostrarse.
 */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { anchoAvance, contadorDeToques, diaMes, fecha, hora, miles, nombreLoteria, parteDelPremio, pesos, porcentaje, premioEnSegundo, SENAL_TOQUE_MS, siguienteVelocidad, textoPorcentaje, textoVelocidad, VELOCIDAD_LENTA } from '@clover/datos-compradores';
import type { ElementoDescubrir, PremioRifa, PropuestaGusto, RespuestaNoInteresa, RespuestaPropuesta, SaltoVideo, VelocidadVideo } from '@clover/datos-compradores';
import { Avatar, BotonIcono, Icono, InsigniaVerificado } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Marco } from '@/locales';
import { AvisoFlotante, CerrarMenu, FilaMenu, FotoRifa, MenuEmergente } from '@/locales/kit';
import { DialogoNoInteresa, DialogoPorQue } from '@/locales/cuenta2026/video-gustos';
import { ChapaPremios, ChipsVideo, FilaMinimo, LineaRifa, PremiosEnPanel, conExtra } from '@/locales/compra2026/descubrir-extra';
import { esCombo } from '@/locales/compra2026/combo';
import { FotoDePremio } from '@/locales/compra2026/dibujos';
import { useLugar } from '@/locales/compra2026/ciudad';
import { DialogoLugar } from '@/locales/compra2026/lugar';
import { minimoDe } from '@/locales/compra2026/minimo';
import { useDemo } from '@/datos/consulta';
import { useParametros } from '@/datos/parametros';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { pausaDeVentas } from '@/locales/ventas-pausa';
import { EtiquetaRifa, SelloYFrase, disponibles, textoSello, useMedia } from './comun';
import { TarjetaCompartir, useCompartir } from './capas';
import { useCarrete, useMirada, type Pestana } from './carrete';
import { CargandoCelular, EncimaCelular, EstadoCelular, HojaMas, PistaDeslizar, PropuestaCelular } from './descubrir-celular';
import { useDeslizar } from './deslizar';
import { AyudaToques, BarraAvance, PastillaVelocidad, SenalToque, duracion } from './toques-celular';
import { memoria } from './memoria';
import { OCULTAR_INFO_MS, hayCapaAbierta, useGestosVideo, useVideoReal, useVideoSimulado, videoALaVista, type Zona } from './reproduccion';

/** Dónde va: en ese video, o (`fin`) justo después de él, haya llegado o no el siguiente. */
interface Posicion {
  id: string | null;
  fin: boolean;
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

const NO_GUARDO = 'No pudimos guardar el cambio. Inténtalo de nuevo.';

export function Descubrir() {
  const { ciudad, paraBuscar, listo } = useLugar();
  // La del registro la sabe el servidor. Con otra ciudad son otros videos: se empieza de nuevo.
  const municipio = paraBuscar?.municipio;
  return <Videos key={municipio ?? ''} municipio={municipio} sinCiudad={listo && !ciudad} />;
}

function Videos({ municipio, sinCiudad }: { municipio?: string; sinCiudad: boolean }) {
  /** Menos de 768: se pinta como la app, con las piezas de `./descubrir-celular`. */
  const celular = useMedia('(max-width: 767px)');
  const [masAbierto, setMasAbierto] = useState(false);
  const [eligiendo, setEligiendo] = useState(false);
  const [premioVisto, setPremioVisto] = useState<{ video: string; i: number } | null>(null);
  const repo = useRepositorio();
  const router = useRouter();
  const params = useSearchParams();
  const demo = useDemo();
  const { comprador, cargando: cargandoSesion } = useSesion();
  const parametros = useParametros();
  const [pestana, setPestana] = useState<Pestana>('para-ti');
  // Video actual por id (no por índice): sale de ?v= al llegar y lo cambian las flechas.
  const pedido = params.get('v');
  // Un carrete y un lugar por pestaña. «Siguiendo» se pide la primera vez que se abre.
  const [siguiendoAbierta, setSiguiendoAbierta] = useState(false);
  const pedir = demo !== 'cargando' && demo !== 'error';
  const paraTi = useCarrete(repo, 'para-ti', pedido, pedir, municipio);
  const deQuienesSigue = useCarrete(repo, 'siguiendo', null, pedir && siguiendoAbierta, municipio);
  const { items, cargando: pidiendo, error, hayMas, vaEn, reintentar, volverAEmpezar } = pestana === 'siguiendo' ? deQuienesSigue : paraTi;
  const [posiciones, setPosiciones] = useState<Record<Pestana, Posicion>>(() => ({ 'para-ti': { id: pedido, fin: false }, siguiendo: { id: null, fin: false } }));
  const posicion = posiciones[pestana];
  const ponerPosicion = useCallback((p: Pestana, nueva: Posicion) => setPosiciones((ps) => ({ ...ps, [p]: nueva })), []);
  const [pedidoVisto, setPedidoVisto] = useState(pedido);
  if (pedido !== pedidoVisto) {
    setPedidoVisto(pedido);
    // La dirección pudo cambiar por la otra pestaña: solo mueve la que tiene ese video.
    if (pedido && items.some((e) => e.video.id === pedido)) ponerPosicion(pestana, { id: pedido, fin: false });
  }
  const reducirMovimiento = useMedia('(prefers-reduced-motion: reduce)');
  const [pausadoUsuario, setPausadoUsuario] = useState<boolean | null>(null);
  /** Pausa elegida (botón o Espacio). Con «reducir movimiento» cada video empieza en pausa. */
  const pausaElegida = pausadoUsuario ?? reducirMovimiento;
  /** Mantener presionado: el centro pausa y los costados van a 2× mientras dure. */
  const [sostenido, setSostenido] = useState<'pausa' | 'rapido' | 'lento' | null>(null);
  const [velocidadElegida, setVelocidadElegida] = useState<VelocidadVideo>(1);
  /** En el celular: está moviendo la barra, o leyendo cómo se maneja el video la primera vez. */
  const [arrastrando, setArrastrando] = useState(false);
  const [ayudaPendiente, setAyudaPendiente] = useState(() => !memoria.toquesVistos());
  /** «5 s atrás» o «10 s adelante», un momento después de saltar. */
  const [senal, setSenal] = useState<{ lado: 'atras' | 'adelante'; segundos: number } | null>(null);
  const pausado = pausaElegida || sostenido === 'pausa';
  const velocidad = sostenido === 'rapido' ? 2 : sostenido === 'lento' ? VELOCIDAD_LENTA : velocidadElegida;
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
  const refMedio = useRef<HTMLVideoElement>(null);
  /** Primer punto del ratón tras ocultar: moverlo más de 8 px desde ahí vuelve a mostrar. */
  const anclaRaton = useRef<{ x: number; y: number } | null>(null);
  /** El ratón está sobre un control o el panel: no se oculta mientras tanto. */
  const sobreControl = useRef(false);
  const automatico = !reducirMovimiento && !teclado;
  const refPagina = useRef<HTMLDivElement>(null);
  /** «Desliza hacia arriba…»: 3 s en los dos primeros videos, hasta que pasa el primero. */
  const [pista, setPista] = useState(() => !memoria.pistaVista());

  const anunciar = (texto: string) => setAnuncio((a) => ({ texto, n: a.n + 1 }));
  const contarInteraccion = useCallback((espaciar = false) => {
    const ahora = Date.now();
    if (espaciar && ahora - ultimaCuenta.current < 500) return;
    ultimaCuenta.current = ahora;
    setInteraccion((n) => n + 1);
  }, []);

  // El servidor ya trae «Siguiendo» aparte; el filtro es para que quien dejó de seguir se vaya de inmediato.
  const listas = useMemo<Record<Pestana, ElementoDescubrir[]>>(
    () => (demo === 'vacio' ? { 'para-ti': [], siguiendo: [] } : { 'para-ti': paraTi.items, siguiendo: deQuienesSigue.items.filter((e) => e.siguiendo) }),
    [paraTi.items, deQuienesSigue.items, demo],
  );
  const visibles = listas[pestana];

  const lugar = visibles.findIndex((e) => e.video.id === posicion.id);
  const indice = !posicion.fin ? Math.max(0, lugar) : posicion.id === null ? 0 : lugar < 0 ? visibles.length : lugar + 1;
  const actual = visibles[indice];
  const fallo = demo === 'error' || (error !== null && !pidiendo);
  const cargando = !actual && !fallo && (pidiendo || demo === 'cargando');
  const ayuda = celular && ayudaPendiente && Boolean(actual);
  /** Se va todo menos la franja legal y la barra, y el video espera. */
  const limpio = ayuda || arrastrando;
  /** El servidor tiene más. Solo sin más se dice «Viste todos los videos». */
  const quedanMas = hayMas && demo !== 'vacio';

  // Cuántos faltan por ver de lo cargado: con pocos, se pide la otra página de esta pestaña.
  const faltan = visibles.length - 1 - indice;
  const cargados = items.length;
  useLayoutEffect(() => {
    vaEn(cargados - 1 - faltan);
  }, [vaEn, faltan, cargados]);

  // Al empezar cada video se ve todo, sin pausa ni gesto pendiente, y se anuncia («Video 2»).
  const idActual = actual ? actual.video.id : cargados === 0 && (cargando || fallo) ? null : cargando ? 'espera' : fallo || quedanMas ? 'falla' : 'fin';
  const [videoVisto, setVideoVisto] = useState(idActual);
  if (idActual !== videoVisto) {
    setVideoVisto(idActual);
    setInfoVisible(true);
    setInteraccion((n) => n + 1);
    setSostenido(null);
    setArrastrando(false);
    setSenal(null);
    setPausadoUsuario(null);
    if (videoVisto !== null && idActual !== null) {
      const texto = actual ? `Video ${indice + 1}` : idActual === 'espera' ? 'Cargando más videos' : idActual === 'fin' && visibles.length > 0 ? 'Viste todos los videos' : '';
      if (texto) setAnuncio((a) => ({ texto, n: a.n + 1 }));
    }
  }

  const ir = useCallback(
    (paso: 1 | -1) => {
      const n = Math.max(0, Math.min(visibles.length, indice + paso));
      if (n === indice) return;
      const siguiente = visibles[n];
      ponerPosicion(pestana, siguiente ? { id: siguiente.video.id, fin: false } : { id: visibles.at(-1)?.video.id ?? null, fin: true });
      router.replace(siguiente ? `/descubrir?v=${siguiente.video.id}` : '/descubrir', { scroll: false });
    },
    [visibles, indice, router, pestana, ponerPosicion],
  );

  useEffect(() => {
    if (!celular || !pista || !actual || ayuda) return;
    if (indice > 0) memoria.marcarPista();
    const t = window.setTimeout(() => setPista(false), 3000);
    return () => window.clearTimeout(t);
  }, [celular, pista, actual, ayuda, indice]);

  useEffect(() => {
    if (!senal) return;
    const t = window.setTimeout(() => setSenal(null), SENAL_TOQUE_MS);
    return () => window.clearTimeout(t);
  }, [senal]);

  /** Al terminar, pasa solo al siguiente únicamente si nada lo impide. */
  const puedeAvanzarSolo = () => automatico && sostenido === null && !hayCapaAbierta() && videoALaVista(refVideo.current);

  const [propuesta, setPropuesta] = useState<PropuestaGusto | null>(null);
  const mirada = useMirada(repo, actual?.video.id ?? null, (p) => {
    if (memoria.propuestaMostrada() || propuesta) return;
    memoria.marcarPropuesta();
    setPropuesta(p);
  });

  const clave = actual?.video.id ?? null;
  const reproduciendo = Boolean(actual) && !pausado && !limpio;
  const real = useVideoReal({
    ref: refMedio,
    clave,
    fuente: actual?.video.fuente,
    reproduciendo,
    velocidad,
    alAvanzar: mirada.avanzo,
    alTerminar: () => (puedeAvanzarSolo() ? ir(1) : real.reiniciar()),
    alBloquear: () => setPausadoUsuario(true),
  });
  const simulado = useVideoSimulado({
    clave,
    duracion: actual?.video.duracion ?? 1,
    reproduciendo: reproduciendo && !real.fuente,
    velocidad,
    alTerminar: () => (puedeAvanzarSolo() ? ir(1) : simulado.reiniciar()),
  });
  const avance = real.fuente ? real.avance : simulado.avance;
  /** Lo lleva a otra parte. Con la barra, lo que se saltó no cuenta como visto. */
  const mover = (salto: SaltoVideo) => {
    if (!real.fuente) return simulado.mover(salto);
    const segundo = real.mover(salto);
    if (segundo !== null && 'fraccion' in salto) mirada.mueve(segundo);
  };

  // Cuenta de 4 s para ocultar la información. Si al cumplirse hay una capa abierta, el ratón está sobre
  // un control o el video no está a la vista, vuelve a contar en vez de ocultar.
  const puedeOcultar = automatico && infoVisible && Boolean(actual) && !pausaElegida && sostenido === null && !limpio;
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

  // Dos toques en zonas distintas pueden alternarla dos veces antes de volver a pintar.
  const vaEnPausa = useRef(pausaElegida);
  useLayoutEffect(() => {
    vaEnPausa.current = pausaElegida;
  });
  const alternarPausa = useCallback(() => {
    const nuevo = !vaEnPausa.current;
    vaEnPausa.current = nuevo;
    setPausadoUsuario(nuevo);
    if (celular) setInfoVisible(true);
    setAnuncio((a) => ({ texto: nuevo ? 'En pausa' : 'Reproduciendo', n: a.n + 1 }));
  }, [celular]);

  const alternarVelocidad = () => {
    const nueva = celular ? siguienteVelocidad(velocidadElegida) : velocidadElegida === 1 ? 2 : 1;
    setVelocidadElegida(nueva);
    anunciar(`Velocidad ${textoVelocidad(nueva)}`);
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

  /** Dos o más toques en un costado, solo en el celular. */
  const saltar = (suma: number, total: number) => {
    const lado = suma < 0 ? 'atras' : 'adelante';
    mover({ suma });
    setSenal({ lado, segundos: total });
    anunciar(`${total} segundos ${lado === 'atras' ? 'atrás' : 'adelante'}`);
  };
  const [toques] = useState(() => contadorDeToques());
  useEffect(() => toques.usar({ pausar: alternarPausa, saltar }));
  // Al pasar a otro video, o al irse la pantalla.
  useEffect(() => toques.cambiarVideo, [toques, idActual, celular]);

  const gestos = useGestosVideo({
    alBajar: toques.bajar,
    alTocar: (zona: Zona) => {
      if (celular) {
        contarInteraccion();
        toques.tocar(zona);
        return;
      }
      anclaRaton.current = null;
      setInfoVisible((v) => !v);
      contarInteraccion();
    },
    alMantener: (zona: Zona) => {
      toques.cancelar();
      // En pausa no hay qué acelerar ni qué detener.
      if (celular && pausaElegida) return;
      if (celular && zona === 'izquierda') {
        setSostenido('lento');
        anunciar(`Velocidad ${textoVelocidad(VELOCIDAD_LENTA)}`);
      } else if (zona === 'centro') {
        setSostenido('pausa');
        if (!pausaElegida) anunciar('En pausa');
      } else {
        setSostenido('rapido');
        if (velocidadElegida !== 2) anunciar('Velocidad 2×');
      }
    },
    alSoltar: () => {
      if (sostenido === 'pausa' && !pausaElegida) anunciar('Reproduciendo');
      if (sostenido === 'lento' || (sostenido === 'rapido' && velocidadElegida !== 2)) anunciar(`Velocidad ${textoVelocidad(velocidadElegida)}`);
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

  /** Lo que cambia en una pestaña se ve en la otra. */
  const cambiar = (f: (xs: ElementoDescubrir[], p: Pestana) => ElementoDescubrir[]) => {
    paraTi.cambiar((xs) => f(xs, 'para-ti'));
    deQuienesSigue.cambiar((xs) => f(xs, 'siguiendo'));
  };
  /** Los que `sale` elige se van de esa pestaña: si iba en uno, queda en el que seguía. */
  const pasarDe = (p: Pestana, sale: (e: ElementoDescubrir) => boolean) => {
    const lista = listas[p];
    const { id, fin } = posiciones[p];
    const i = Math.max(0, lista.findIndex((e) => e.video.id === id));
    const va = lista[i];
    if (!va || !sale(va)) return;
    const siguiente = fin ? undefined : lista.slice(i + 1).find((e) => !sale(e));
    const anterior = lista.slice(0, i).findLast((e) => !sale(e));
    ponerPosicion(p, siguiente ? { id: siguiente.video.id, fin: false } : { id: anterior?.video.id ?? null, fin: anterior !== undefined });
    if (p === pestana) router.replace(siguiente ? `/descubrir?v=${siguiente.video.id}` : '/descubrir', { scroll: false });
  };

  const ponerSiguiendo = (rifadorId: string, siguiendo: boolean) => {
    // A quien acaba de seguir: sus videos ya cargados quedan después de los que había.
    const suyos = siguiendo ? paraTi.items.filter((x) => x.rifador.id === rifadorId) : [];
    cambiar((xs, p) => {
      const nuevos = p === 'siguiendo' ? suyos.filter((x) => !xs.some((y) => y.video.id === x.video.id)) : [];
      return [...xs, ...nuevos].map((x) => (x.rifador.id === rifadorId ? { ...x, siguiendo } : x));
    });
  };
  const ponerGuardada = (rifaId: string, guardada: boolean) => cambiar((xs) => xs.map((x) => (x.rifa.id === rifaId ? { ...x, guardada } : x)));

  const seguir = async () => {
    if (!actual) return;
    const nuevo = !actual.siguiendo;
    const estabaVacia = siguiendoAbierta && listas.siguiendo.length === 0;
    if (!nuevo) pasarDe('siguiendo', (e) => e.rifador.id === actual.rifador.id);
    ponerSiguiendo(actual.rifador.id, nuevo);
    try {
      await repo.seguir(actual.rifador.id, nuevo);
      // No había nada que conservar: se pide otra vez, ya con todos los suyos.
      if (nuevo && estabaVacia) deQuienesSigue.volverAEmpezar();
    } catch {
      ponerSiguiendo(actual.rifador.id, !nuevo);
      if (celular) setAvisoGusto({ texto: NO_GUARDO, falla: true });
    }
  };

  const guardar = async () => {
    if (!actual) return;
    const nuevo = !actual.guardada;
    const rifaId = actual.rifa.id;
    ponerGuardada(rifaId, nuevo);
    try {
      await repo.guardarRifa(rifaId, nuevo);
    } catch {
      ponerGuardada(rifaId, !nuevo);
      if (celular) setAvisoGusto({ texto: NO_GUARDO, falla: true });
    }
  };

  const { compartir, dialogo: dialogoCompartir } = useCompartir({
    titulo: 'Compartir este video',
    texto: actual ? textoCompartirRifa(actual) : '',
    ruta: actual ? `/descubrir?v=${actual.video.id}` : '/descubrir',
    ...(actual ? { tarjeta: <TarjetaCompartir rifa={actual.rifa} />, alCompartir: () => void repo.registrarCompartido(actual.video.id).catch(() => undefined) } : {}),
  });

  const desde = actual ? encodeURIComponent(`/descubrir?v=${actual.video.id}`) : '';
  const cerradas = actual ? actual.rifa.estado !== 'en_venta' : false;
  // Combos y compra mínima: qué premio se ve en el video, desde cuántos se compra y cuánto suma.
  const extra = actual ? conExtra(actual.rifa) : false;
  const cual = actual && premioVisto?.video === actual.video.id ? premioVisto.i : 0;
  const premioDelVideo = actual && esCombo(actual.rifa) ? actual.rifa.premios?.[cual] : undefined;
  const verPremio = (i: number) => actual && setPremioVisto({ video: actual.video.id, i });
  const parte = (p: PremioRifa) => (actual ? parteDelPremio(actual.video, p.id) : undefined);
  // Con video real, tocar un premio lleva a donde sale. Si no se sabe cuándo sale, su nombre se lee pero no se pulsa.
  const saltarA = (i: number) => {
    const p = actual?.rifa.premios?.[i];
    const sale = p && parte(p);
    if (!sale) return;
    mirada.salto(p.id);
    real.irA(sale.desde);
  };
  const premiosDelVideo = real.fuente
    ? { cual: actual ? premioEnSegundo(actual.video, actual.rifa.premios ?? [], real.segundo) : -1, alCambiar: saltarA, sePulsa: (p: PremioRifa) => Boolean(parte(p)) }
    : { cual, alCambiar: verPremio };
  const minimo = actual ? minimoDe(actual.rifa, disponibles(actual.rifa)) : 1;
  const montoCompra = (actual?.rifa.precioBoleto ?? 0) * minimo;
  const pausa = actual && !cerradas ? pausaDeVentas(actual.rifa, null, parametros) : null;
  const oculta = (!infoVisible || limpio) && Boolean(actual);

  const verPestana = (p: Pestana) => {
    setPestana(p);
    if (p === 'siguiendo') setSiguiendoAbierta(true);
  };
  const verParaTi = (
    <button type="button" className="cl-btn cl-btn--compra" onClick={() => verPestana('para-ti')}>
      Ver videos para ti
    </button>
  );

  const desdeElPrimero = () => {
    ponerPosicion(pestana, { id: null, fin: false });
    router.replace('/descubrir', { scroll: false });
    anunciar('Cargando los videos');
    volverAEmpezar();
  };

  /** Lo quita de lo cargado en las dos pestañas y queda en el que seguía. */
  const quitarVideo = (vid: string) => {
    pasarDe('para-ti', (e) => e.video.id === vid);
    pasarDe('siguiendo', (e) => e.video.id === vid);
    cambiar((xs) => xs.filter((x) => x.video.id !== vid));
  };

  /** «Por qué veo esto» y «¿Qué no te gustó?» del video que está en pantalla cuando se abren. */
  const [gustos, setGustos] = useState<{ capa: 'por-que' | 'no-interesa'; elemento: ElementoDescubrir } | null>(null);
  const [avisoGusto, setAvisoGusto] = useState<{ texto: string; falla?: boolean; quitado?: { elemento: ElementoDescubrir; lugares: Record<Pestana, number>; marca: string } } | null>(null);
  const pedirNoInteresa = (elemento: ElementoDescubrir) => {
    // Sin cuenta, la app solo quita el video de esta lista.
    if (!comprador) return celular ? quitarVideo(elemento.video.id) : pedirIngreso();
    setGustos({ capa: 'no-interesa', elemento });
  };
  const listoNoInteresa = (elemento: ElementoDescubrir, r: RespuestaNoInteresa) => {
    const lugarEn = (xs: ElementoDescubrir[]) => xs.findIndex((x) => x.video.id === elemento.video.id);
    const lugares = { 'para-ti': lugarEn(paraTi.items), siguiendo: lugarEn(deQuienesSigue.items) };
    setGustos(null);
    quitarVideo(elemento.video.id);
    setAvisoGusto({ texto: r.mensaje, ...(r.deshacer ? { quitado: { elemento, lugares, marca: r.deshacer } } : {}) });
  };
  const deshacerNoInteresa = async () => {
    if (!avisoGusto?.quitado) return;
    const { elemento, lugares, marca } = avisoGusto.quitado;
    const vid = elemento.video.id;
    try {
      await repo.deshacerNoInteresa(marca);
      cambiar((xs, p) => (lugares[p] < 0 || xs.some((x) => x.video.id === vid) ? xs : [...xs.slice(0, lugares[p]), elemento, ...xs.slice(lugares[p])]));
      if (lugares[pestana] >= 0) {
        ponerPosicion(pestana, { id: vid, fin: false });
        router.replace(`/descubrir?v=${vid}`, { scroll: false });
      }
      setAvisoGusto(null);
    } catch {
      setAvisoGusto({ texto: 'No pudimos deshacerlo. Cámbialo en Lo que te gusta.' });
    }
  };

  /** Contesta «¿quieres ver más?». La X la cierra sin decir nada. */
  const [contestando, setContestando] = useState(false);
  const contestar = async (respuesta: RespuestaPropuesta) => {
    if (!propuesta || contestando) return;
    if (respuesta === 'ignorada') {
      setPropuesta(null);
      repo.responderPropuesta(propuesta.categoria, respuesta).catch(() => undefined);
      return;
    }
    setContestando(true);
    try {
      const texto = await repo.responderPropuesta(propuesta.categoria, respuesta);
      setPropuesta(null);
      setAvisoGusto({ texto });
    } catch {
      setAvisoGusto({ texto: 'No pudimos guardar tu respuesta. Intenta otra vez.' });
    } finally {
      setContestando(false);
    }
  };

  const volverAlUltimo = (
    <button type="button" className="cl-btn cw-des__volver" onClick={() => ir(-1)}>
      Volver al último video
    </button>
  );

  const deslizar = useDeslizar({
    activo: celular,
    pagina: refPagina,
    clave: `${pestana}:${idActual ?? ''}`,
    hayAnterior: indice > 0,
    haySiguiente: Boolean(actual),
    sinMovimiento: reducirMovimiento,
    alEmpezar: () => {
      toques.cancelar();
      setSostenido(null);
    },
    alPasar: ir,
    alJalar: desdeElPrimero,
  });
  const hrefPreguntar = actual && (comprador || cargandoSesion ? `/rifas/${actual.rifa.id}/preguntas` : `/ingresar?volver=${encodeURIComponent(`/rifas/${actual.rifa.id}/preguntas`)}`);

  /** El video de al lado, quieto: se alcanza a ver mientras se desliza. */
  const vecina = (paso: 1 | -1) => {
    const e = visibles[indice + paso];
    if (!e) return paso === 1 && actual && !quedanMas ? <div className="cw-des__vecina cw-des__vecina--siguiente is-fin" aria-hidden="true" /> : null;
    const primero = esCombo(e.rifa) ? e.rifa.premios?.[0] : undefined;
    return (
      <div key={e.video.id} className={`cw-des__vecina cw-des__vecina--${paso === 1 ? 'siguiente' : 'anterior'}`} aria-hidden="true" inert>
        <div className="cw-des__medio">{primero ? <FotoDePremio premio={primero} /> : <FotoRifa rifa={e.rifa} />}</div>
        <EncimaCelular vecina elemento={e} pausa={pausaDeVentas(e.rifa, null, parametros)} premios={{ cual: 0, alCambiar: () => undefined }} />
      </div>
    );
  };

  /** Por qué no hay video en pantalla, con las palabras de la app. */
  const vacioCelular = () => {
    const verRifas = { texto: 'Ver rifas', href: '/rifas' };
    const intereses = { texto: 'Editar intereses', href: '/perfil/intereses' };
    if (fallo && cargados === 0)
      return <EstadoCelular icono="alerta" titulo="Sin conexión" texto="Revisa tu conexión a internet y vuelve a intentarlo." alerta principal={{ texto: 'Reintentar', alPresionar: reintentar }} />;
    if (quedanMas && !fallo)
      return <EstadoCelular icono="video" titulo="Todavía quedan videos" texto="No encontramos más en esta parte. Podemos seguir buscando." principal={{ texto: 'Buscar más', alPresionar: reintentar }} />;
    if (quedanMas)
      return <EstadoCelular icono="alerta" titulo="No pudimos cargar más videos" texto="Los que ya viste siguen aquí. Revisa tu conexión y vuelve a intentarlo." alerta principal={{ texto: 'Reintentar', alPresionar: reintentar }} />;
    if (pestana === 'siguiendo' && visibles.length === 0)
      return <EstadoCelular icono="seguir" titulo="Aún no sigues a nadie" texto="Cuando sigas a un rifador, sus videos aparecen aquí." principal={{ texto: 'Ver videos para ti', alPresionar: () => verPestana('para-ti') }} />;
    if (visibles.length === 0 && sinCiudad)
      return <EstadoCelular icono="ubicacion" titulo="Solo ves los videos de todo el país" texto="Con tu ciudad te mostramos también los de rifas locales." principal={{ texto: 'Elegir mi ciudad', alPresionar: () => router.push('/rifas?ciudad=elegir&de=descubrir') }} otras={[verRifas]} />;
    if (visibles.length === 0)
      return <EstadoCelular icono="video" titulo="Todavía no hay videos" texto="Cuando un rifador publique su rifa, el video sale aquí." principal={verRifas} otras={[intereses]} />;
    return (
      <EstadoCelular
        icono="check"
        titulo="Viste todos los videos"
        texto="Hay más rifas en el catálogo. También puedes ajustar tus intereses."
        principal={{ texto: 'Volver a empezar', alPresionar: desdeElPrimero }}
        otras={[verRifas, intereses]}
      />
    );
  };

  const pintarCelular = () => (
    <div className="cw-des__pantalla">
      <div ref={refPagina} className="cw-des__pagina">
        {vecina(-1)}
        {actual ? (
          <div
            ref={refVideo}
            className="cw-des__video"
            role="region"
            aria-label={`Video de la rifa ${actual.rifa.nombre}, de ${actual.rifador.nombre}`}
            onPointerDown={gestos.onPointerDown}
            onPointerMove={moverSobreVideo}
            onPointerUp={gestos.onPointerUp}
            onPointerCancel={gestos.onPointerCancel}
            onContextMenu={gestos.onContextMenu}
            // El clic que el navegador inventa después del toque caería en lo que el toque acaba de mostrar (la rifa, el rifador).
            onTouchEnd={(e) => {
              if (e.cancelable) e.preventDefault();
            }}
          >
            <div className="cw-des__medio" aria-hidden="true">
              {premioDelVideo ? <FotoDePremio premio={premioDelVideo} /> : <FotoRifa rifa={actual.rifa} />}
              {real.fuente && <video ref={refMedio} className="cw-des__fuente" src={real.fuente} muted={silencio} playsInline preload="auto" tabIndex={-1} {...real.eventos} />}
            </div>
            {pausado && !limpio && (
              <div className="cw-des__pausa">
                <button type="button" className="cw-des__play" aria-label="Reproducir" onClick={alternarPausa}>
                  <Icono nombre="reproducir" tamano={32} />
                </button>
                <span>{`${duracion(avance * actual.video.duracion)} / ${duracion(actual.video.duracion)}`}</span>
              </div>
            )}
            {senal && !limpio && <SenalToque {...senal} />}
            {pista && !pausado && !limpio && indice < 2 && <PistaDeslizar />}
          </div>
        ) : cargando ? (
          <CargandoCelular etiqueta={cargados > 0 ? 'Cargando más videos' : 'Cargando videos'} />
        ) : (
          vacioCelular()
        )}
        {ayuda && (
          <AyudaToques
            alCerrar={() => {
              memoria.marcarToques();
              setAyudaPendiente(false);
              contarInteraccion();
            }}
          />
        )}
        {actual && (
          <EncimaCelular
            elemento={actual}
            barra={
              <BarraAvance
                key={actual.video.id}
                avance={avance}
                dura={actual.video.duracion}
                gruesa={pausado || ayuda}
                alArrastrar={(si) => {
                  toques.cancelar();
                  setArrastrando(si);
                  if (!si) setInfoVisible(true);
                  contarInteraccion();
                }}
                alLlevar={(fraccion) => mover({ fraccion })}
                alSumar={(suma) => mover({ suma })}
              />
            }
            oculta={oculta}
            premios={premiosDelVideo}
            pausa={pausa}
            propuesta={propuesta && <PropuestaCelular propuesta={propuesta} ocupado={contestando} alContestar={(r) => void contestar(r)} />}
            {...(hrefPreguntar ? { hrefPreguntar } : {})}
            alSeguir={() => void seguir()}
            alGuardar={() => void guardar()}
            alCompartir={compartir}
          />
        )}
        {vecina(1)}
      </div>

      <div className="cw-des__arriba" inert={oculta}>
        <nav aria-label="Videos">
          {(['para-ti', 'siguiendo'] as const).map((p) => (
            <button key={p} type="button" aria-current={pestana === p ? 'page' : undefined} onClick={() => verPestana(p)}>
              {p === 'para-ti' ? 'Para ti' : 'Siguiendo'}
            </button>
          ))}
        </nav>
        {/* A quien usa teclado o pidió menos movimiento se le deja a la vista: no puede mantener presionado. */}
        {!automatico && actual && <BotonIcono variante="sobre-video" icono={pausaElegida ? 'reproducir' : 'pausa'} etiqueta={pausaElegida ? 'Reproducir el video' : 'Pausar el video'} onClick={alternarPausa} />}
        <BotonIcono variante="sobre-video" icono={silencio ? 'silencio' : 'volumen'} etiqueta={silencio ? 'Activar sonido' : 'Silenciar'} onClick={() => setSilencio((s) => !s)} />
        <BotonIcono variante="sobre-video" icono="mas-opciones" etiqueta="Más" aria-haspopup="dialog" deshabilitado={!actual} onClick={() => setMasAbierto(true)} />
      </div>
      {velocidad !== 1 && !limpio && actual && <PastillaVelocidad velocidad={velocidad} />}
      {/* Quien no puede deslizar pasa con estos: se ven al llegar con el teclado. */}
      <div className="cw-des__flechas">
        <button className="cl-btn-icono cw-des__circulo" type="button" aria-label="Video anterior" disabled={indice === 0} onClick={() => ir(-1)}>
          <Icono nombre="arriba" />
        </button>
        <button className="cl-btn-icono cw-des__circulo" type="button" aria-label="Video siguiente" disabled={!actual} onClick={() => ir(1)}>
          <Icono nombre="abajo" />
        </button>
      </div>
    </div>
  );

  return (
    <Marco activa="descubrir" oscuro>
      <section
        className={`cw-des${celular ? ' cw-des--celular' : ''}${oculta ? ' is-info-oculta' : ''}${celular && limpio ? ' is-limpio' : ''}`}
        aria-label="Videos de rifas"
        onWheel={rueda}
        {...(celular ? deslizar : {})}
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

        {celular ? (
          pintarCelular()
        ) : fallo && cargados === 0 ? (
          <EstadoVideos icono="sin-red" titulo="No cargaron los videos" texto="Revisa tu conexión. Tus boletos están a salvo." alerta>
            <button type="button" className="cl-btn cl-btn--compra" onClick={reintentar}>
              Reintentar
            </button>
            <Link className="cl-btn cl-btn--secundario" href="/rifas">
              Ver rifas
            </Link>
          </EstadoVideos>
        ) : !cargando && !actual && quedanMas && !fallo ? (
          <EstadoVideos icono="buscar" titulo="Todavía no encontramos más" texto="Hay más videos por revisar. Sigue buscando cuando quieras.">
            <button type="button" className="cl-btn cl-btn--compra" onClick={reintentar}>
              Buscar más
            </button>
            {visibles.length > 0 && volverAlUltimo}
          </EstadoVideos>
        ) : !cargando && !actual && quedanMas ? (
          <EstadoVideos icono="sin-red" titulo="No cargaron más videos" texto="Revisa tu conexión. Los que ya viste siguen aquí." alerta>
            <button type="button" className="cl-btn cl-btn--compra" onClick={reintentar}>
              Reintentar
            </button>
            {visibles.length > 0 && volverAlUltimo}
          </EstadoVideos>
        ) : !cargando && !actual && pestana === 'siguiendo' && visibles.length === 0 ? (
          <EstadoVideos icono="seguir" titulo="Aún no sigues a nadie" texto="Cuando sigas a un rifador, sus videos aparecen aquí.">
            {verParaTi}
            <Link className="cl-btn cl-btn--secundario" href="/rifas">
              Buscar rifadores
            </Link>
          </EstadoVideos>
        ) : !cargando && !actual && visibles.length === 0 && sinCiudad ? (
          <EstadoVideos icono="ubicacion" titulo="Solo ves los videos de todo el país" texto="Con tu ciudad te mostramos también los de rifas locales.">
            <button type="button" className="cl-btn cl-btn--compra" aria-haspopup="dialog" onClick={() => setEligiendo(true)}>
              Elegir mi ciudad
            </button>
            <Link className="cl-btn cl-btn--secundario" href="/rifas">
              Ver rifas
            </Link>
          </EstadoVideos>
        ) : !cargando && !actual && visibles.length === 0 ? (
          <EstadoVideos icono="video" titulo="Todavía no hay videos" texto="Cuando un rifador publique su rifa, el video sale aquí.">
            <Link className="cl-btn cl-btn--compra" href="/rifas">
              Ver rifas
            </Link>
            <Link className="cl-btn cl-btn--secundario" href="/perfil/intereses">
              Mis gustos
            </Link>
          </EstadoVideos>
        ) : !cargando && !actual ? (
          <EstadoVideos icono="check" titulo="Viste todos los videos" texto="Puedes verlos otra vez, mirar más rifas o ajustar lo que te gusta.">
            <button type="button" className="cl-btn cl-btn--compra" onClick={desdeElPrimero}>
              Volver a empezar
            </button>
            <Link className="cl-btn cl-btn--secundario" href="/rifas">
              Ver rifas
            </Link>
            <Link className="cl-btn cl-btn--secundario" href="/perfil/intereses">
              Mis gustos
            </Link>
            {visibles.length > 0 && volverAlUltimo}
          </EstadoVideos>
        ) : (
          <div className="cw-des__escena">
            <div className="cw-des__flechas">
              <button className="cl-btn-icono cw-des__circulo" type="button" aria-label="Video anterior" aria-keyshortcuts="ArrowUp" title="Video anterior (↑)" disabled={indice === 0} onClick={() => ir(-1)}>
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
                {real.fuente && <video ref={refMedio} className="cw-des__fuente" src={real.fuente} muted={silencio} playsInline preload="auto" tabIndex={-1} {...real.eventos} />}
              </div>
              {cargando && cargados > 0 && (
                <span className="cw-des__espera cl-vidrio cl-vidrio--oscuro" aria-hidden="true">
                  Cargando más videos
                </span>
              )}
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
                          verPestana(p);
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
              {propuesta && actual && (
                <div className="cw-des__propuesta" role="group" aria-label="Propuesta">
                  <p role="status">{propuesta.texto}</p>
                  <BotonIcono icono="cerrar" etiqueta="Cerrar la propuesta" onClick={() => void contestar('ignorada')} />
                  <div>
                    <button type="button" className="cl-btn cl-btn--compacto" aria-disabled={contestando} onClick={() => void contestar('si')}>
                      Sí, más
                    </button>
                    <button type="button" className="cl-btn cl-btn--compacto cl-btn--secundario" aria-disabled={contestando} onClick={() => void contestar('no')}>
                      No, gracias
                    </button>
                  </div>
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
                  {extra && <ChipsVideo rifa={actual.rifa} {...premiosDelVideo} className="cw-solo-escritorio" />}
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
                    <span style={{ width: `${Math.round(avance * 100)}%` }} />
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
                      <Avatar nombre={actual.rifador.nombre} iniciales={actual.rifador.iniciales} {...(actual.rifador.foto ? { imagen: actual.rifador.foto } : {})} rifador tamano={40} decorativo />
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
                        <Avatar nombre={actual.rifador.nombre} iniciales={actual.rifador.iniciales} {...(actual.rifador.foto ? { imagen: actual.rifador.foto } : {})} rifador tamano={40} decorativo />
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
                      <span style={{ ['--valor' as string]: `${anchoAvance(actual.rifa.vendidos, actual.rifa.cantidadBoletos)}%` }} />
                    </div>
                    <p>
                      <span>{textoPorcentaje(actual.rifa.vendidos, actual.rifa.cantidadBoletos)} vendido</span>
                      <span>{cerradas ? 'Ventas cerradas' : esCombo(actual.rifa) ? `Sortea el ${diaMes(actual.rifa.fechaSorteo)}` : `${miles(disponibles(actual.rifa))} disponibles`}</span>
                    </p>
                  </div>
                  {extra && <ChipsVideo rifa={actual.rifa} {...premiosDelVideo} className="cw-solo-celular" />}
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
      {celular && masAbierto && actual && (
        <HojaMas
          elemento={actual}
          pausado={pausaElegida}
          velocidad={velocidadElegida}
          conCuenta={Boolean(comprador)}
          alCerrar={() => setMasAbierto(false)}
          alPausar={alternarPausa}
          alCambiarVelocidad={alternarVelocidad}
          alPorQue={() => setGustos({ capa: 'por-que', elemento: actual })}
          alNoInteresa={() => pedirNoInteresa(actual)}
        />
      )}
      {gustos?.capa === 'por-que' && <DialogoPorQue elemento={gustos.elemento} alCerrar={() => setGustos(null)} alVerMenos={() => pedirNoInteresa(gustos.elemento)} />}
      <DialogoLugar abierto={eligiendo} alCerrar={() => setEligiendo(false)} />
      {gustos?.capa === 'no-interesa' && <DialogoNoInteresa elemento={gustos.elemento} alCerrar={() => setGustos(null)} alListo={(r) => listoNoInteresa(gustos.elemento, r)} />}
      {avisoGusto && (
        <AvisoFlotante
          texto={avisoGusto.texto}
          {...(avisoGusto.falla ? { icono: 'alerta' as const } : {})}
          alCerrar={() => setAvisoGusto(null)}
          duracion={8000}
          {...(avisoGusto.quitado ? { accion: { etiqueta: 'Deshacer', alPresionar: () => void deshacerNoInteresa() } } : {})}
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
