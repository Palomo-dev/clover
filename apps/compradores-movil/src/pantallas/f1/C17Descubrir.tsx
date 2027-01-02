/**
 * C17 · Descubrir. Un video por página, limpio como un reel: abajo solo el rifador, el premio, cuándo se
 * sortea y «Elegir números»; a la derecha seguir, guardar, compartir y preguntar. Pausar, la velocidad y lo
 * demás viven en «Más». Lo visible sale de `@clover/ui-movil` (Video).
 *
 * Reproductor (reglas al final de `comun/piezas.tsx`):
 * - Al terminar un video pasa solo al siguiente (no en pausa, presionado, con una hoja abierta ni en modo
 *   accesible). Los videos llegan por páginas; «Viste todos los videos» solo sale cuando de verdad no quedan más.
 * - La información se oculta a los 4 s y vuelve al pausar o al mover la barra; cualquier interacción reinicia la cuenta.
 *   Nunca se ocultan la franja legal, la barra de avance, «Elegir números» (corto) ni la barra de pestañas; solo
 *   mientras se arrastra la barra se va todo menos la franja legal, para ver bien la imagen.
 * - Un toque en cualquier parte pausa o sigue. Dos toques saltan 5 s: a la izquierda atrás, a la derecha adelante, también
 *   en pausa; cada toque más suma otros 5 (`contadorDeToques`). La velocidad (1,5× y 2×) se escoge en «Más».
 *   Mantener presionado: el centro pausa, la derecha va a 2× y la izquierda a 0,5×, con su pastilla y una vibración leve.
 * - La barra de avance se toca o se arrastra para ir a cualquier parte. La primera vez se explica todo esto.
 * - Con lector de pantalla o «reducir movimiento», la información no se oculta y no hay avance automático.
 * - La franja del borde izquierdo no reacciona, para no pelear con el gesto de volver de iOS.
 */
import {
  contadorDeToques,
  diaMes,
  etiquetaVelocidad,
  miles,
  parteDelPremio,
  premioEnSegundo,
  SEGUNDOS_SALTO,
  SENAL_TOQUE_MS,
  siguienteVelocidad,
  textoVelocidad,
  ventasAbiertas,
  type ElementoDescubrir,
  type PropuestaGusto,
  type RespuestaNoInteresa,
  type RespuestaPropuesta,
  type SaltoVideo,
  type VelocidadVideo,
} from "@clover/datos-compradores";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type ListViewToken,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AccionVideo, Bloque, CajaIcono, CompraVideo, InsigniaVerificado, SeguirVideo, SOMBRA_TEXTO, VeloVideo } from "@clover/ui-movil";
import { VideoRifa } from "@/adaptadores/video";
import { guardarPreferencia, leerPreferencia } from "@/datos/preferencias";
import { useRepositorio } from "@/datos/repositorio";
import { useAlVolver } from "@/pantallas/cuenta/gustos-comun";
import { useAvisoPropio } from "@/pantallas/cuenta/piezas";
import { HojaNoInteresa, HojaPorQue } from "@/pantallas/cuenta/video-gustos";
import { useApp } from "@/estado/app";
import { useLugar } from "@/estado/ciudad";
import { Boton, BotonIcono, Enlace, Fila, Grupo, Hoja, Icono, Pantalla, Texto, useHuecoInferior, type NombreIcono } from "@/locales";
import { color, espacio, margen, radio } from "@/tema";
import { textoNivel } from "../comun/rifa";
import { useSinRifas } from "../control/enCompra";
import { ChipsVideo, compraVideo, FondoVideo } from "../compra2026/descubrir";
import { compra } from "./comun/compra";
import { TarjetaPropuesta, useCarrete, useMirada, type Pestana } from "./comun/descubrir";
import {
  alfa,
  BORDE_VOLVER,
  compartirRifa,
  disponiblesDe,
  duracion,
  MANTENER_MS,
  OCULTAR_INFO_MS,
  puedeAvanzar,
  puedeOcultarInfo,
  reproduce,
  SimboloGirando,
  velocidadDe,
  vibrarLeve,
  zonaDeToque,
  type Zona,
} from "./comun/piezas";
import { AyudaToques, BarraAvance, EnPausa, PastillaVelocidad, SenalToque } from "./comun/toques";

type Pagina = { tipo: "video"; e: ElementoDescubrir } | { /** Lo que va después del último cargado. */ tipo: "cola" };
/** Dónde iba en una pestaña: el video, o el número si ese video ya no está. */
type Lugar = { id: string | null; i: number };

/** Lo que se ve en una pestaña. En «Siguiendo», al dejar de seguir a alguien sus videos se van de inmediato. */
const paginasDe = (items: ElementoDescubrir[], p: Pestana, descartadas: string[]): Pagina[] => [
  ...items.filter((e) => !descartadas.includes(e.video.id) && (p === "para_ti" || e.siguiendo)).map((e): Pagina => ({ tipo: "video", e })),
  { tipo: "cola" },
];

const BLANCO = color.lienzo;
const NEGRO = color.estructura;
const NATIVO = Platform.OS !== "web";

/** Lector de pantalla activo o «reducir movimiento» del sistema. */
function useModoAccesible(): { accesible: boolean; reducido: boolean; lector: boolean } {
  const [lector, setLector] = useState(false);
  const [reducido, setReducido] = useState(false);
  useEffect(() => {
    let vivo = true;
    /* En web, react-native-web responde siempre «sí» (el navegador no puede saberlo): ahí solo cuenta «reducir movimiento». */
    if (Platform.OS !== "web") {
      void AccessibilityInfo.isScreenReaderEnabled()
        .then((v) => vivo && setLector(Boolean(v)))
        .catch(() => undefined);
    }
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => vivo && setReducido(Boolean(v)))
      .catch(() => undefined);
    const a = Platform.OS === "web" ? null : AccessibilityInfo.addEventListener("screenReaderChanged", (v: boolean) => setLector(v));
    const b = AccessibilityInfo.addEventListener("reduceMotionChanged", (v: boolean) => setReducido(v));
    return () => {
      vivo = false;
      a?.remove();
      b?.remove();
    };
  }, []);
  return { accesible: lector || reducido, reducido, lector };
}

export default function C17Descubrir() {
  const sinRifas = useSinRifas();
  const { ciudad, elegida, listo } = useLugar();
  /* La del registro la sabe el servidor. Con otra ciudad son otros videos: se empieza de nuevo. */
  const municipio = elegida?.municipio;
  return sinRifas ?? <Videos key={municipio ?? ""} municipio={municipio} sinCiudad={listo && !ciudad} />;
}

function Videos({ municipio, sinCiudad }: { municipio?: string; sinCiudad: boolean }) {
  const [pestana, setPestana] = useState<Pestana>("para_ti");
  const { carrete, estado: carga, estados, cambiarEnTodas, renovarSiguiendo } = useCarrete(pestana, municipio);
  const repo = useRepositorio();
  const { avisar, sesion } = useApp();
  const zonas = useSafeAreaInsets();
  /* Solo reproduce el video visible y solo con la pantalla en primer plano. */
  const enFoco = useIsFocused();
  const ventana = useWindowDimensions();
  /* Alto de una página: toda la pantalla; la barra de pestañas flota encima. Se estima y se ajusta al medir. */
  const [medido, setAlto] = useState(0);
  /* Ancho real del feed (para saber en qué tercio se mantuvo presionado). */
  const [anchoMedido, setAncho] = useState(0);
  const alto = medido || Math.max(0, Math.round(ventana.height));
  const [activo, setActivo] = useState(0);
  const [lugares, setLugares] = useState<Partial<Record<Pestana, Lugar>>>({});
  /* En cuál empieza la lista al armarse: el primero, o donde iba en esa pestaña. */
  const [entrada, setEntrada] = useState({ i: 0 });
  const [pausado, setPausado] = useState(false);
  const [silenciado, setSilenciado] = useState(compra.silenciado());
  const [mas, setMas] = useState<ElementoDescubrir | null>(null);
  const [porQue, setPorQue] = useState<ElementoDescubrir | null>(null);
  const [noInteresa, setNoInteresa] = useState<ElementoDescubrir | null>(null);
  const avisoGusto = useAvisoPropio({ arriba: true });
  const [compartiendo, setCompartiendo] = useState(false);
  const [descartadas, setDescartadas] = useState<string[]>([]);
  const [propuesta, setPropuesta] = useState<PropuestaGusto | null>(null);
  const [respondiendo, setRespondiendo] = useState(false);
  /* Cambia al salir de un video sin deslizar (otra pestaña, volver a empezar). */
  const [vuelta, setVuelta] = useState(0);
  const [pista, setPista] = useState(!compra.pistaVista());
  const [progreso, setProgreso] = useState(0);
  /* Mantener presionado: zona (centro = pausa; derecha = 2×; izquierda = 0,5×). Aparte, la velocidad que eligió en «Más». */
  const [presionado, setPresionado] = useState(false);
  const [zona, setZona] = useState<Zona | null>(null);
  const [elegida, setElegida] = useState<VelocidadVideo>(1);
  const [arrastrando, setArrastrando] = useState(false);
  const [ayudaPendiente, setAyudaPendiente] = useState(() => leerPreferencia("toques-video-2") === null);
  /* Información visible; `toques` reinicia la cuenta de 4 s con cada interacción. */
  const [infoVisible, setInfoVisible] = useState(true);
  const [toques, setToques] = useState(0);
  const lista = useRef<FlatList<Pagina>>(null);
  /* Uno solo para todos los videos: si venía saltando y pasa al siguiente, los toques que sobran caen en otra página. */
  const [contador] = useState(() => contadorDeToques());
  const { accesible, reducido, lector } = useModoAccesible();

  /* Con «reducir movimiento»: sin reproducción automática (portada con el ícono de reproducir). */
  const [pausaInicialAplicada, setPausaInicialAplicada] = useState(false);
  if (reducido && !pausaInicialAplicada) {
    setPausaInicialAplicada(true);
    setPausado(true);
  }

  /* Cada video empieza con la información visible y el avance en cero. */
  const cual = `${pestana}:${activo}`;
  const [cualPrevio, setCualPrevio] = useState(cual);
  if (cual !== cualPrevio) {
    setCualPrevio(cual);
    setInfoVisible(true);
    setProgreso(0);
    setArrastrando(false);
    /* La pausa era de ese video, no del que sigue. */
    if (!reducido) setPausado(false);
    setToques((t) => t + 1);
  }


  const paginas = useMemo(() => paginasDe(carga.items, pestana, descartadas), [carga.items, descartadas, pestana]);
  const enPantalla = paginas[activo];

  /* El carrete queda montado: al volver (de comprar, por ejemplo), cuántos quedan de la rifa que se está viendo. */
  useAlVolver(() => {
    if (enPantalla?.tipo !== "video") return;
    void repo.rifa(enPantalla.e.rifa.id).then(
      ({ rifa: { id, estado: deAhora, vendidos, reservados } }) => cambiarEnTodas((d) => d.map((x) => (x.rifa.id === id ? { ...x, rifa: { ...x.rifa, estado: deAhora, vendidos, reservados } } : x))),
      () => undefined,
    );
  });

  /* Con lector de pantalla los toques son otros: no se explican estos. */
  const ayuda = ayudaPendiente && enPantalla?.tipo === "video" && !lector;
  const cerrarAyuda = () => {
    guardarPreferencia("toques-video-2", "1");
    setAyudaPendiente(false);
    interactuar();
  };

  const hojaAbierta = mas !== null || porQue !== null || noInteresa !== null || compartiendo || ayuda || arrastrando;
  const estado = { pausado, presionado, hojaAbierta, accesible };
  const infoMostrada = (infoVisible || accesible) && !ayuda && !arrastrando;
  const velocidad = velocidadDe(presionado, zona, elegida);

  /* A los 4 s de la última interacción se oculta la información. */
  const ocultable = puedeOcultarInfo(estado);
  useEffect(() => {
    if (!infoVisible || !ocultable) return;
    const t = setTimeout(() => setInfoVisible(false), OCULTAR_INFO_MS);
    return () => clearTimeout(t);
  }, [infoVisible, ocultable, toques, activo]);

  const interactuar = useCallback(() => setToques((t) => t + 1), []);

  /* La pista de deslizar se ve 3 s en los dos primeros videos (o hasta el primer deslizamiento) y no vuelve. */
  useEffect(() => {
    if (!pista || ayuda) return;
    const t = setTimeout(() => setPista(false), 3000);
    return () => clearTimeout(t);
  }, [pista, ayuda, activo]);

  /* Lo que falta por ver se cuenta en la lista que se ve: sin los descartados ni los que dejó de seguir son menos. */
  const cargados = carga.items.length;
  const faltan = paginas.length - 2 - activo;
  useLayoutEffect(() => {
    if (cargados > 0) carrete.vaEn(cargados - 1 - faltan);
  }, [carrete, cargados, faltan]);

  /* `?video=<id>` (desde un perfil de rifador o el asistente): abre ese video primero. */
  const { video: videoEnRuta } = useLocalSearchParams<{ video?: string }>();
  /* Se abre en «Para ti»: puede ser de alguien a quien no sigue. */
  const [enRutaPrevio, setEnRutaPrevio] = useState(videoEnRuta);
  if (videoEnRuta !== enRutaPrevio) {
    setEnRutaPrevio(videoEnRuta);
    if (videoEnRuta) setPestana("para_ti");
  }
  const videoPedido = pestana === "para_ti" ? videoEnRuta : undefined;
  const yaSalto = useRef<string | null>(null);
  /* Si no vino en lo cargado, se trae y va de primero; mientras tanto no empieza a sonar otro. */
  const [buscado, setBuscado] = useState<string | null>(null);
  const abierto = cargados > 0 || (!carga.cargando && !carga.error);
  const porBuscar = abierto && videoPedido && videoPedido !== buscado && !carga.items.some((x) => x.video.id === videoPedido) ? videoPedido : null;
  useEffect(() => {
    if (!porBuscar) return;
    let vigente = true;
    void repo
      .videoDescubrir(porBuscar)
      .catch(() => null)
      .then((e) => {
        if (!vigente) return;
        setBuscado(porBuscar);
        setActivo(0);
        setEntrada({ i: 0 });
        if (e) carrete.cambiar((items) => [e, ...items]);
      });
    return () => {
      vigente = false;
    };
  }, [porBuscar, repo, carrete]);
  /* La lista se arma ya en ese video: saltar después, con lo del medio sin pintar, puede dejarla en otro. */
  const inicial = videoPedido && videoPedido !== buscado ? Math.max(0, paginas.findIndex((p) => p.tipo === "video" && p.e.video.id === videoPedido)) : entrada.i;
  useEffect(() => {
    if (!videoPedido || yaSalto.current === videoPedido || alto === 0) return;
    const i = paginas.findIndex((p) => p.tipo === "video" && p.e.video.id === videoPedido);
    if (i < 0) return;
    /* Se anota al saltar, no antes: si la lista cambia en medio, el efecto se repite y el salto no se pierde. */
    const t = setTimeout(() => {
      yaSalto.current = videoPedido;
      lista.current?.scrollToIndex({ index: i, animated: false });
      setActivo(i);
    }, 0);
    return () => clearTimeout(t);
  }, [videoPedido, paginas, alto]);

  /* Al volver a una pestaña, la lista queda donde iba. */
  useEffect(() => {
    if (entrada.i === 0) return;
    const t = setTimeout(() => {
      lista.current?.scrollToIndex({ index: entrada.i, animated: false });
      setActivo(entrada.i);
    }, 0);
    return () => clearTimeout(t);
  }, [entrada]);

  /* Contar lo visto y, si el servidor lo propone, preguntar una sola vez si quiere ver más. */
  const mirando = enFoco && !porBuscar;
  const alProponer = useCallback((p: PropuestaGusto) => {
    if (compra.propuestaVista()) return;
    compra.marcarPropuesta();
    setPropuesta(p);
  }, []);
  const mirada = useMirada({ id: enPantalla?.tipo === "video" ? enPantalla.e.video.id : null, mirando, vuelta, alProponer });
  const pregunta = sesion ? propuesta : null;
  const textoPregunta = pregunta?.texto;
  useEffect(() => {
    if (textoPregunta && mirando) AccessibilityInfo.announceForAccessibility(textoPregunta);
  }, [textoPregunta, mirando]);

  const responder = async (p: PropuestaGusto, r: RespuestaPropuesta) => {
    interactuar();
    if (r === "ignorada") {
      setPropuesta(null);
      await repo.responderPropuesta(p.categoria, r).catch(() => undefined);
      return;
    }
    setRespondiendo(true);
    try {
      const mensaje = await repo.responderPropuesta(p.categoria, r);
      setPropuesta(null);
      avisoGusto.mostrar(mensaje);
    } catch {
      avisoGusto.mostrar("No pudimos guardar tu respuesta. Inténtalo de nuevo.", "falla");
    } finally {
      setRespondiendo(false);
    }
  };

  const alCambiarVisible = useCallback(({ viewableItems }: { viewableItems: ListViewToken[]; changed: ListViewToken[] }) => {
    const i = viewableItems[0]?.index;
    if (i === null || i === undefined) return;
    setActivo((anterior) => {
      if (anterior !== i) {
        vibrarLeve();
        compra.marcarPista();
      }
      return i;
    });
  }, []);

  const irA = useCallback(
    (i: number) => {
      if (i < 0 || i >= paginas.length) return;
      lista.current?.scrollToIndex({ index: i, animated: true });
      setActivo(i);
    },
    [paginas.length],
  );

  /* Fin del video: pasa solo al siguiente (o al estado «sin más videos») si nada lo impide. */
  const estadoRef = useRef(estado);
  useEffect(() => {
    estadoRef.current = estado;
  });
  const alTerminar = useCallback(() => {
    if (puedeAvanzar(estadoRef.current)) irA(activo + 1);
  }, [irA, activo]);

  /* Mantener presionado. */
  const mantener = useCallback((z: Zona) => {
    setZona(z);
    setPresionado(true);
    setToques((t) => t + 1);
    if (z !== "centro") vibrarLeve();
  }, []);
  const soltar = useCallback(() => {
    setPresionado(false);
    setZona(null);
    setToques((t) => t + 1);
  }, []);

  const cambiarSonido = () => {
    interactuar();
    compra.setSilenciado(!silenciado);
    setSilenciado(!silenciado);
  };

  const alternarPausa = () => {
    interactuar();
    setInfoVisible(true);
    setPausado((p) => !p);
  };

  const cambiarVelocidad = () => {
    interactuar();
    setElegida(siguienteVelocidad);
  };

  const arrastrar = (si: boolean) => {
    interactuar();
    setArrastrando(si);
    if (!si) setInfoVisible(true);
  };

  /** Deja de ver este video sin haberlo pasado. */
  const salirDelVideo = () => {
    mirada.salir();
    setVuelta((v) => v + 1);
  };

  /** Desde el primero, con una lista nueva. */
  const volverAEmpezar = () => {
    interactuar();
    salirDelVideo();
    setBuscado(videoPedido ?? null);
    setActivo(0);
    setEntrada({ i: 0 });
    void carrete.abrir();
  };

  const cambiarPestana = (p: Pestana) => {
    interactuar();
    salirDelVideo();
    if (p === pestana) {
      setActivo(0);
      lista.current?.scrollToOffset({ offset: 0, animated: false });
      return;
    }
    setLugares((l) => ({ ...l, [pestana]: { id: enPantalla?.tipo === "video" ? enPantalla.e.video.id : null, i: activo } }));
    const alla = paginasDe(estados[p].items, p, descartadas);
    const iba = lugares[p];
    const esta = iba?.id ? alla.findIndex((x) => x.tipo === "video" && x.e.video.id === iba.id) : -1;
    const i = esta >= 0 ? esta : Math.min(iba?.i ?? 0, alla.length - 1);
    /* El video pedido ya se abrió: al volver manda el lugar donde iba. */
    if (videoPedido) setBuscado(videoPedido);
    setPestana(p);
    setActivo(i);
    setEntrada({ i });
  };

  const compartir = async (e: ElementoDescubrir) => {
    interactuar();
    setCompartiendo(true);
    try {
      if (await compartirRifa(e.rifa)) void repo.registrarCompartido(e.video.id).catch(() => undefined);
    } finally {
      setCompartiendo(false);
    }
  };

  const seguir = async (e: ElementoDescubrir) => {
    interactuar();
    const nuevo = !e.siguiendo;
    const poner = (v: boolean) => cambiarEnTodas((d) => d.map((x) => (x.rifador.id === e.rifador.id ? { ...x, siguiendo: v } : x)));
    poner(nuevo);
    try {
      await repo.seguir(e.rifador.id, nuevo);
      if (nuevo && !estados.siguiendo.items.some((x) => x.rifador.id === e.rifador.id)) {
        renovarSiguiendo();
        setLugares((l) => ({ ...l, siguiendo: undefined }));
      }
    } catch {
      poner(!nuevo);
      avisar("No pudimos guardar el cambio. Inténtalo de nuevo.", "falla");
    }
  };

  const guardar = async (e: ElementoDescubrir) => {
    interactuar();
    const nuevo = !e.guardada;
    const poner = (v: boolean) => cambiarEnTodas((d) => d.map((x) => (x.rifa.id === e.rifa.id ? { ...x, guardada: v } : x)));
    poner(nuevo);
    try {
      await repo.guardarRifa(e.rifa.id, nuevo);
    } catch {
      poner(!nuevo);
      avisar("No pudimos guardar el cambio. Inténtalo de nuevo.", "falla");
    }
  };

  /** Con cuenta se pregunta qué no gustó y se guarda; sin ella solo se quita el video de esta lista. */
  const descartar = (e: ElementoDescubrir) => {
    if (sesion) setNoInteresa(e);
    else quitar(e.video.id);
  };
  const quitar = (id: string) => {
    salirDelVideo();
    setDescartadas((d) => [...d, id]);
  };
  const listoNoInteresa = (id: string, r: RespuestaNoInteresa) => {
    setNoInteresa(null);
    quitar(id);
    const marca = r.deshacer;
    const deshacer = async () => {
      try {
        if (marca) await repo.deshacerNoInteresa(marca);
        setDescartadas((d) => d.filter((x) => x !== id));
      } catch {
        avisoGusto.mostrar("No pudimos deshacerlo. Cámbialo en Lo que te gusta.", "falla");
      }
    };
    avisoGusto.mostrar(r.mensaje, marca ? { texto: "Deshacer", onPress: () => void deshacer() } : undefined);
  };

  /* La información (arriba y abajo) se desvanece; con «reducir movimiento», más rápido. */
  const [opacidad] = useState(() => new Animated.Value(1));
  useEffect(() => {
    Animated.timing(opacidad, { toValue: infoMostrada ? 1 : 0, duration: reducido ? 150 : 250, useNativeDriver: NATIVO }).start();
  }, [infoMostrada, opacidad, reducido]);

  /** Cierra «Más» y hace algo con el video que la abrió. */
  const conMas = (hacer: (e: ElementoDescubrir) => void) => {
    const e = mas;
    setMas(null);
    if (e) hacer(e);
  };

  const medir = (ev: LayoutChangeEvent) => {
    setAlto(Math.round(ev.nativeEvent.layout.height));
    setAncho(Math.round(ev.nativeEvent.layout.width));
  };
  const arriba = zonas.top;
  const hueco = useHuecoInferior();
  const pausaVisible = pausado || (presionado && zona === "centro");

  return (
    <Pantalla negativa sinZonaInferior style={{ paddingTop: 0 }} testID="c17">
      <View style={{ flex: 1 }} onLayout={medir} testID="c17-area">
        {cargados === 0 && carga.error ? (
          <EstadoDescubrir
            icono="alerta"
            titulo="Sin conexión"
            texto="Revisa tu conexión a internet y vuelve a intentarlo."
            principal={{ texto: "Reintentar", onPress: () => void carrete.reintentar() }}
          />
        ) : (cargados === 0 && carga.cargando) || porBuscar || alto === 0 ? (
          <CargandoVideo etiqueta="Cargando videos" />
        ) : (
          <FlatList
            key={pestana}
            ref={lista}
            testID="c17-lista"
            data={paginas}
            keyExtractor={(p) => (p.tipo === "video" ? p.e.video.id : "cola")}
            initialScrollIndex={inicial}
            pagingEnabled
            snapToInterval={alto}
            snapToAlignment="start"
            decelerationRate="fast"
            disableIntervalMomentum
            /* Arrastrando la barra, el dedo puede subir un poco sin pasar de video. */
            scrollEnabled={!arrastrando}
            showsVerticalScrollIndicator={false}
            getItemLayout={(_, i) => ({ length: alto, offset: alto * i, index: i })}
            onViewableItemsChanged={alCambiarVisible}
            viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
            /* Si la persona empieza a deslizar mientras mantiene presionado, se suelta (no pelea con el feed). */
            onScrollBeginDrag={() => {
              contador.cancelar();
              if (presionado) soltar();
            }}
            windowSize={3}
            initialNumToRender={2}
            maxToRenderPerBatch={2}
            refreshControl={<RefreshControl refreshing={false} onRefresh={volverAEmpezar} tintColor={BLANCO} />}
            renderItem={({ item, index }) =>
              item.tipo === "cola" ? (
                <View style={{ height: alto }}>
                  {carga.cargando ? (
                    <CargandoVideo etiqueta="Cargando más videos" />
                  ) : carga.hayMas && !carga.error ? (
                    /* Varias páginas seguidas sin nada para esta pestaña: no falló, pero tampoco se acabó. */
                    <EstadoDescubrir
                      icono="video"
                      titulo="Todavía quedan videos"
                      texto="No encontramos más en esta parte. Podemos seguir buscando."
                      principal={{ texto: "Buscar más", onPress: () => void carrete.reintentar() }}
                    />
                  ) : carga.hayMas ? (
                    <EstadoDescubrir
                      icono="alerta"
                      titulo="No pudimos cargar más videos"
                      texto="Los que ya viste siguen aquí. Revisa tu conexión y vuelve a intentarlo."
                      principal={{ texto: "Reintentar", onPress: () => void carrete.reintentar() }}
                    />
                  ) : paginas.length === 1 && pestana === "siguiendo" ? (
                    <EstadoDescubrir
                      icono="seguir"
                      titulo="Aún no sigues a nadie"
                      texto="Cuando sigas a un rifador, sus videos aparecen aquí."
                      principal={{ texto: "Ver videos para ti", onPress: () => cambiarPestana("para_ti") }}
                    />
                  ) : paginas.length === 1 && sinCiudad ? (
                    <EstadoDescubrir
                      icono="ubicacion"
                      titulo="Solo ves los videos de todo el país"
                      texto="Con tu ciudad te mostramos también los de rifas locales."
                      principal={{ texto: "Elegir mi ciudad", onPress: () => router.push("/ciudad?de=descubrir") }}
                      otras={[{ texto: "Ver rifas", onPress: () => router.navigate("/rifas") }]}
                    />
                  ) : paginas.length === 1 ? (
                    <EstadoDescubrir
                      icono="video"
                      titulo="Todavía no hay videos"
                      texto="Cuando un rifador publique su rifa, el video sale aquí."
                      principal={{ texto: "Ver rifas", onPress: () => router.navigate("/rifas") }}
                      otras={[{ texto: "Editar intereses", onPress: () => router.push("/perfil/intereses") }]}
                    />
                  ) : (
                    <EstadoDescubrir
                      icono="check"
                      titulo="Viste todos los videos"
                      texto="Hay más rifas en el catálogo. También puedes ajustar tus intereses."
                      principal={{ texto: "Volver a empezar", onPress: volverAEmpezar }}
                      otras={[
                        { texto: "Ver rifas", onPress: () => router.navigate("/rifas") },
                        { texto: "Editar intereses", onPress: () => router.push("/perfil/intereses") },
                      ]}
                    />
                  )}
                </View>
              ) : (
                <PaginaVideo
                  e={item.e}
                  alto={alto}
                  ancho={anchoMedido || ventana.width}
                  activo={index === activo && enFoco}
                  reproduciendo={reproduce(index === activo && enFoco, estado, zona) && !ayuda && !arrastrando}
                  pausado={pausado && index === activo}
                  pausaVisible={pausaVisible && !ayuda && !arrastrando && index === activo}
                  velocidad={velocidad}
                  elegida={elegida}
                  arrastrando={arrastrando && index === activo}
                  toques={contador}
                  ayuda={ayuda && index === activo ? <AyudaToques arriba={zonas.top} abajo={hueco + 54} onCerrar={cerrarAyuda} /> : null}
                  conZonas={!lector}
                  silenciado={silenciado}
                  progreso={index === activo ? progreso : 0}
                  infoMostrada={infoMostrada}
                  opacidad={opacidad}
                  pista={pista && !pausado && !ayuda && !arrastrando && index === activo && index < 2}
                  propuesta={
                    pregunta && index === activo ? (
                      <TarjetaPropuesta texto={pregunta.texto} ocupado={respondiendo} reducido={reducido} onResponder={(r) => void responder(pregunta, r)} />
                    ) : null
                  }
                  onProgreso={setProgreso}
                  onSegundo={mirada.avanzo}
                  onSalto={mirada.salto}
                  onTerminar={alTerminar}
                  onLlevado={mirada.mueve}
                  onVelocidad={cambiarVelocidad}
                  onArrastrar={arrastrar}
                  onMantener={mantener}
                  onSoltar={soltar}
                  onAlternarPausa={alternarPausa}
                  onSeguir={() => void seguir(item.e)}
                  onGuardar={() => void guardar(item.e)}
                  onCompartir={() => void compartir(item.e)}
                  onSiguiente={() => irA(index + 1)}
                  onAnterior={() => irA(index - 1)}
                  onInteraccion={interactuar}
                />
              )
            }
          />
        )}

        {/* Arriba: las pestañas y los botones se desvanecen con la información. */}
        <View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0 }}>
          <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: 150, opacity: opacidad }}>
            <VeloVideo de={0.6} a={0} style={{ top: 0, bottom: 0 }} />
          </Animated.View>
          <View pointerEvents="box-none" style={{ paddingTop: arriba }}>
            <Animated.View
              testID="c17-barra-superior"
              pointerEvents={infoMostrada ? "box-none" : "none"}
              importantForAccessibility={infoMostrada ? "auto" : "no-hide-descendants"}
              accessibilityElementsHidden={!infoMostrada}
              style={{ height: 48, flexDirection: "row", alignItems: "center", paddingLeft: margen, paddingRight: espacio[2], opacity: opacidad }}
            >
              <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: espacio[5], flex: 1 }}>
                <PestanaSuperior texto="Para ti" activa={pestana === "para_ti"} onPress={() => cambiarPestana("para_ti")} />
                <PestanaSuperior texto="Siguiendo" activa={pestana === "siguiendo"} onPress={() => cambiarPestana("siguiendo")} />
              </View>
              {/* A quien no puede mantener presionado se le dejan a la vista. */}
              {accesible ? (
                <BotonIcono variante="sobre-video" icono={pausado ? "reproducir" : "pausa"} etiqueta={pausado ? "Reproducir el video" : "Pausar el video"} onPress={alternarPausa} testID="c17-pausa" />
              ) : null}
              <BotonIcono variante="sobre-video" icono={silenciado ? "silencio" : "volumen"} etiqueta={silenciado ? "Activar sonido" : "Silenciar"} onPress={cambiarSonido} />
              <BotonIcono
                variante="sobre-video"
                icono="mas-opciones"
                etiqueta="Más"
                deshabilitado={enPantalla?.tipo !== "video"}
                onPress={() => {
                  interactuar();
                  if (enPantalla?.tipo === "video") setMas(enPantalla.e);
                }}
              />
            </Animated.View>
          </View>
          {velocidad !== 1 && !ayuda && !arrastrando && enPantalla?.tipo === "video" ? <PastillaVelocidad velocidad={velocidad} /> : null}
        </View>
      </View>

      <Hoja visible={mas !== null} onCerrar={() => setMas(null)} titulo="Más">
        <Grupo>
          <Fila icono="rifas" titulo="Ver la rifa" onPress={() => conMas((e) => router.push(`/rifa/${e.rifa.id}`))} />
          <Fila
            icono={pausado ? "reproducir" : "pausa"}
            titulo={pausado ? "Reproducir" : "Pausar"}
            detalle="También con un toque"
            sinFlecha
            onPress={() => conMas(alternarPausa)}
          />
          <Fila
            icono="reloj"
            titulo="Velocidad"
            detalle="Al doble: mantén la derecha"
            etiqueta={etiquetaVelocidad(elegida)}
            derecha={<Texto nivel="dato">{textoVelocidad(elegida)}</Texto>}
            onPress={cambiarVelocidad}
          />
          <Fila icono="info" titulo="Por qué veo esto" onPress={() => conMas(setPorQue)} />
          <Fila
            icono="ojo-tachado"
            titulo="No me interesa"
            detalle={sesion ? undefined : "Quita este video"}
            sinFlecha
            onPress={() => conMas(descartar)}
          />
          <Fila icono="reportar" titulo="Reportar video" linea={false} onPress={() => conMas((e) => router.push(`/reportar?tipo=video&id=${e.video.id}`))} />
        </Grupo>
      </Hoja>

      {porQue ? (
        <HojaPorQue
          elemento={porQue}
          onCerrar={() => setPorQue(null)}
          onVerMenos={() => {
            setPorQue(null);
            setNoInteresa(porQue);
          }}
        />
      ) : null}
      {noInteresa ? <HojaNoInteresa elemento={noInteresa} onCerrar={() => setNoInteresa(null)} onListo={(r) => listoNoInteresa(noInteresa.video.id, r)} /> : null}
      {avisoGusto.nodo}
    </Pantalla>
  );
}

/* ---------- Página de un video ---------- */

interface PropsPagina {
  e: ElementoDescubrir;
  alto: number;
  ancho: number;
  activo: boolean;
  reproduciendo: boolean;
  /** Pausa elegida, no la de mantener el centro. */
  pausado: boolean;
  pausaVisible: boolean;
  velocidad: number;
  /** La que eligió en «Más». */
  elegida: VelocidadVideo;
  arrastrando: boolean;
  /** Distingue uno, dos o más toques; hace lo que diga el video en pantalla. */
  toques: ReturnType<typeof contadorDeToques>;
  /** La explicación de los toques, solo la primera vez. */
  ayuda: ReactNode;
  /** Con lector de pantalla un toque siempre es el centro. */
  conZonas: boolean;
  silenciado: boolean;
  progreso: number;
  infoMostrada: boolean;
  opacidad: Animated.Value;
  pista: boolean;
  /** La pregunta «¿quieres ver más?», solo en el video en pantalla. */
  propuesta: ReactNode;
  onProgreso: (f: number) => void;
  onSegundo: (segundo: number) => void;
  /** En un combo, saltó a donde sale ese premio. */
  onSalto: (premioId: string) => void;
  onTerminar: () => void;
  /** Lo llevó con la barra a este segundo. */
  onLlevado: (segundo: number) => void;
  onVelocidad: () => void;
  onArrastrar: (si: boolean) => void;
  onMantener: (z: Zona) => void;
  onSoltar: () => void;
  onAlternarPausa: () => void;
  onSeguir: () => void;
  onGuardar: () => void;
  onCompartir: () => void;
  onSiguiente: () => void;
  onAnterior: () => void;
  onInteraccion: () => void;
}

function PaginaVideo({
  e,
  alto,
  ancho,
  activo,
  reproduciendo,
  pausado,
  pausaVisible,
  velocidad,
  elegida,
  arrastrando,
  toques,
  ayuda,
  conZonas,
  silenciado,
  progreso,
  infoMostrada,
  opacidad,
  pista,
  propuesta,
  onProgreso,
  onSegundo,
  onSalto,
  onTerminar,
  onLlevado,
  onVelocidad,
  onArrastrar,
  onMantener,
  onSoltar,
  onAlternarPausa,
  onSeguir,
  onGuardar,
  onCompartir,
  onSiguiente,
  onAnterior,
  onInteraccion,
}: PropsPagina) {
  const { rifa, rifador, video } = e;
  const abiertas = rifa.estado === "en_venta" && ventasAbiertas(rifa.cierreVentas, new Date());
  const cuando = abiertas
    ? `Sortea el ${diaMes(rifa.fechaSorteo)} · ${miles(disponiblesDe(rifa))} disponibles`
    : `Ventas cerradas · Sortea el ${diaMes(rifa.fechaSorteo)}`;
  const etiqueta = `Video de la rifa ${rifa.nombre}, de ${rifador.nombre}`;
  /* Dónde empezó a presionar (para saber el tercio) y si ya cuenta como «mantener». */
  const inicioX = useRef<number | null>(null);
  const manteniendo = useRef(false);
  /* Lo que ocupa la barra de pestañas, que flota sobre el video. */
  const hueco = useHuecoInferior();
  /* En un combo, qué premio se ve: sin video, el que eligió; con video, el que sale en ese segundo. */
  const [elegido, setElegido] = useState(0);
  const [salto, setSalto] = useState<SaltoVideo | null>(null);
  /* «5 s atrás» o «10 s adelante», un momento después de saltar. */
  const [senal, setSenal] = useState<{ lado: "atras" | "adelante"; segundos: number } | null>(null);
  useEffect(() => {
    if (!senal) return;
    const t = setTimeout(() => setSenal(null), SENAL_TOQUE_MS);
    return () => clearTimeout(t);
  }, [senal]);
  const saltar = (suma: number, total: number) => {
    onInteraccion();
    setSalto({ suma });
    setSenal({ lado: suma < 0 ? "atras" : "adelante", segundos: total });
  };
  useEffect(() => {
    if (activo) toques.usar({ pausar: onAlternarPausa, saltar });
  });
  /* Al pasar a otro video, o al irse la pantalla. */
  useEffect(() => (activo ? toques.cambiarVideo : undefined), [activo, toques]);
  const tocar = () => {
    /* Sin saber dónde tocó (un lector de pantalla), es el centro. */
    const z = conZonas && inicioX.current !== null ? zonaDeToque(inicioX.current, ancho) : "centro";
    inicioX.current = null;
    toques.tocar(z);
  };
  const cual = video.fuente ? premioEnSegundo(video, rifa.premios ?? [], progreso * video.duracion) : elegido;
  const verPremio = (i: number) => {
    onInteraccion();
    if (!video.fuente) return setElegido(i);
    const p = rifa.premios?.[i];
    const sale = p && parteDelPremio(video, p.id);
    if (!sale) return;
    onSalto(p.id);
    setSalto({ segundo: sale.desde });
  };
  const laCompra = compraVideo(rifa);
  /* Arrastrando la barra o con la explicación abierta se va todo menos la franja legal. */
  const limpio = arrastrando || Boolean(ayuda);
  const seVa = {
    pointerEvents: limpio ? ("none" as const) : ("box-none" as const),
    importantForAccessibility: limpio ? ("no-hide-descendants" as const) : ("auto" as const),
    accessibilityElementsHidden: limpio,
    style: { opacity: limpio ? 0 : 1 },
  };
  const seOculta = {
    pointerEvents: infoMostrada ? ("box-none" as const) : ("none" as const),
    importantForAccessibility: infoMostrada ? ("auto" as const) : ("no-hide-descendants" as const),
    accessibilityElementsHidden: !infoMostrada,
    style: { opacity: opacidad },
  };

  return (
    <View style={{ height: alto, backgroundColor: NEGRO, overflow: "hidden" }} testID={`video-${video.id}`}>
      <VideoRifa
        fuente={video.fuente}
        activo={activo}
        pausado={!reproduciendo}
        silenciado={silenciado}
        velocidad={velocidad}
        duracion={video.duracion}
        onProgreso={activo ? onProgreso : undefined}
        onTerminar={activo ? onTerminar : undefined}
        onSegundo={activo ? onSegundo : undefined}
        salto={salto}
        arrastrando={arrastrando}
        onLlevado={activo ? onLlevado : undefined}
        etiqueta={etiqueta}
        nota={`Video del premio · ${duracion(video.duracion)}`}
      />
      {video.fuente ? null : <FondoVideo rifa={rifa} cual={cual} />}
      {/* Superficie de gestos: deja libre el borde izquierdo (gesto de volver de iOS). */}
      <Pressable
        testID={`superficie-${video.id}`}
        style={{ position: "absolute", top: 0, bottom: 0, right: 0, left: BORDE_VOLVER }}
        delayLongPress={MANTENER_MS}
        onPressIn={(ev: GestureResponderEvent) => {
          inicioX.current = ev.nativeEvent.locationX + BORDE_VOLVER;
          toques.bajar();
        }}
        onLongPress={() => {
          toques.cancelar();
          /* En pausa no hay qué acelerar ni qué detener. */
          if (pausado) return;
          manteniendo.current = true;
          onMantener(zonaDeToque(inicioX.current ?? ancho / 2, ancho));
        }}
        onPressOut={() => {
          if (!manteniendo.current) return;
          manteniendo.current = false;
          onSoltar();
        }}
        onPress={tocar}
        accessibilityRole="button"
        accessibilityLabel={etiqueta}
        accessibilityHint={pausado ? "Toca para reproducir" : "Toca para pausar"}
        accessibilityActions={[
          { name: "pausa", label: reproduciendo ? "Pausar" : "Reproducir" },
          { name: "atras", label: `${SEGUNDOS_SALTO} segundos atrás` },
          { name: "adelante", label: `${SEGUNDOS_SALTO} segundos adelante` },
          { name: "velocidad", label: etiquetaVelocidad(elegida) },
          { name: "siguiente", label: "Siguiente rifa" },
          { name: "anterior", label: "Rifa anterior" },
        ]}
        onAccessibilityAction={(ev) => {
          const a = ev.nativeEvent.actionName;
          if (a === "pausa") onAlternarPausa();
          else if (a === "atras") saltar(-SEGUNDOS_SALTO, SEGUNDOS_SALTO);
          else if (a === "adelante") saltar(SEGUNDOS_SALTO, SEGUNDOS_SALTO);
          else if (a === "velocidad") onVelocidad();
          else if (a === "siguiente") onSiguiente();
          else onAnterior();
        }}
      />
      {pausaVisible ? <EnPausa alto={alto} va={progreso * video.duracion} dura={video.duracion} /> : null}
      {senal && !arrastrando ? <SenalToque {...senal} alto={alto} /> : null}

      {/* El velo grande se va con la información; queda uno bajo para la franja legal. */}
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: Math.min(440, alto), opacity: opacidad }}>
        <VeloVideo de={0} a={0.88} style={{ top: 0, bottom: 0 }} />
      </Animated.View>
      <VeloVideo de={0} a={0.8} style={{ bottom: 0, height: 220 }} />

      {pista ? (
        <View pointerEvents="none" style={{ position: "absolute", top: Math.round(alto * 0.4), left: 0, right: 0, alignItems: "center" }} accessibilityLiveRegion="polite">
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2], paddingVertical: espacio[2], paddingHorizontal: espacio[4], borderRadius: radio.pildora, backgroundColor: alfa(NEGRO, 0.6) }}>
            <Icono nombre="arriba" tamano={16} color={BLANCO} />
            <Texto nivel="pie" style={{ color: BLANCO }}>
              Desliza hacia arriba para ver la siguiente rifa
            </Texto>
          </View>
        </View>
      ) : null}

      {ayuda}

      <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: hueco + 12, paddingHorizontal: margen, gap: 14 }}>
        <View {...seVa} style={[seVa.style, { gap: 14 }]}>
        {/* La pregunta va en la columna de la izquierda, encima del rifador: así no tapa los botones, la compra ni la franja legal. */}
        <View pointerEvents="box-none" style={{ flexDirection: "row", alignItems: "flex-end", gap: espacio[2] }}>
          <View pointerEvents="box-none" style={{ flex: 1, gap: espacio[4] }}>
            {propuesta}
            <Animated.View testID="c17-info" {...seOculta}>
              <Pressable
                onPress={() => router.push(`/rifador/${rifador.id}`)}
                accessibilityRole="button"
                accessibilityLabel={`${rifador.nombre}${rifador.verificado ? ", verificado" : ""}. Ver perfil`}
                hitSlop={12}
                style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}
              >
                <Texto nivel="cuerpoFuerte" style={[SOMBRA_TEXTO, { color: BLANCO, flexShrink: 1, fontSize: 15, lineHeight: 20 }]} numberOfLines={1}>
                  {rifador.nombre}
                </Texto>
                {rifador.verificado ? <InsigniaVerificado tamano={16} decorativo /> : null}
              </Pressable>
              <Pressable
                onPress={() => router.push(`/rifa/${rifa.id}`)}
                accessibilityRole="button"
                accessibilityLabel={`${rifa.nombre}. ${cuando}. Ver la ficha de la rifa`}
                style={{ marginTop: espacio[1], gap: espacio[1] }}
              >
                <Texto nivel="h2" style={[SOMBRA_TEXTO, { color: BLANCO }]} numberOfLines={2}>
                  {rifa.nombre}
                </Texto>
                <Texto nivel="pie" style={[SOMBRA_TEXTO, { color: BLANCO }]}>
                  {cuando}
                </Texto>
              </Pressable>
              {abiertas ? (
                /* Si no se sabe cuándo sale un premio, su nombre se lee pero no se pulsa. */
                <ChipsVideo rifa={rifa} cual={cual} onCambiar={verPremio} sePulsa={(p) => !video.fuente || Boolean(parteDelPremio(video, p.id))} />
              ) : null}
            </Animated.View>
          </View>

          <Animated.View {...seOculta} style={[seOculta.style, { alignItems: "center", gap: 18, marginRight: -12 }]}>
            <SeguirVideo rifador={rifador.nombre} foto={rifador.foto} seguido={e.siguiendo} onPress={onSeguir} />
            <AccionVideo
              icono="guardar"
              texto={e.guardada ? "Guardada" : "Guardar"}
              etiqueta={e.guardada ? "Guardada. Quitar de guardadas" : "Guardar"}
              activo={e.guardada}
              onPress={onGuardar}
            />
            <AccionVideo icono="compartir" texto="Compartir" onPress={onCompartir} />
            <AccionVideo
              icono="preguntar"
              texto="Preguntar"
              onPress={() => {
                onInteraccion();
                router.push(`/rifa/${rifa.id}/preguntas`);
              }}
            />
          </Animated.View>
        </View>

        {/* Lo que nunca se oculta: «Elegir números» (corto sin información), la franja legal y el avance. */}
        {abiertas ? (
          <CompraVideo texto={laCompra.texto} precio={infoMostrada ? laCompra.precio : undefined} etiqueta={infoMostrada ? laCompra.etiqueta : undefined} onPress={() => router.push(`/numeros/${rifa.id}`)} testID="c17-elegir" />
        ) : null}
        </View>
        <View style={{ gap: espacio[2] }}>
          <View testID="c17-franja-legal">
            {/* Siempre completa: si no cabe, va en dos líneas. */}
            <Texto nivel="datoPie" style={[SOMBRA_TEXTO, { color: BLANCO }]}>
              {`${textoNivel(rifa)} · +18 · Juega con responsabilidad`}
            </Texto>
          </View>
          {/* El lugar de la barra de avance, que va aparte para poder tocarla en todo el ancho. */}
          <View style={{ height: 3 }} />
        </View>
      </View>
      <BarraAvance
        progreso={progreso}
        dura={video.duracion}
        ancho={ancho}
        abajo={hueco + 13.5}
        gruesa={pausado || Boolean(ayuda)}
        quieta={Boolean(ayuda)}
        onArrastrar={(si) => {
          toques.cancelar();
          onArrastrar(si);
        }}
        onLlevar={(fraccion) => {
          if (!arrastrando) onInteraccion();
          setSalto({ fraccion });
        }}
        onSumar={(suma) => setSalto({ suma })}
      />
    </View>
  );
}

function PestanaSuperior({ texto, activa, onPress }: { texto: string; activa: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: activa }} accessibilityLabel={texto} style={{ height: 48, justifyContent: "center" }}>
      <Texto nivel="h3" style={[SOMBRA_TEXTO, { color: BLANCO, fontSize: 17, lineHeight: 22 }, activa ? null : { fontWeight: "600" }]}>
        {texto}
      </Texto>
      {activa ? <View style={{ position: "absolute", bottom: 6, left: 0, right: 0, height: 3, borderRadius: 2, backgroundColor: color.protagonista }} /> : null}
    </Pressable>
  );
}

/* ---------- Estados ---------- */

function CargandoVideo({ etiqueta }: { etiqueta: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: NEGRO, alignItems: "center", justifyContent: "center" }} accessible accessibilityRole="progressbar" accessibilityLabel={etiqueta}>
      <SimboloGirando blanco />
    </View>
  );
}

/** Sin videos que mostrar: Pino a sangre, un título grande y qué hacer. */
function EstadoDescubrir({
  icono,
  titulo,
  texto,
  principal,
  otras = [],
}: {
  icono: NombreIcono;
  titulo: string;
  texto: string;
  principal: { texto: string; onPress: () => void };
  otras?: { texto: string; onPress: () => void }[];
}) {
  const hueco = useHuecoInferior();
  return (
    <Bloque tono="pino" aSangre style={{ flex: 1, justifyContent: "center", paddingHorizontal: margen, paddingBottom: hueco }}>
      <View style={{ gap: espacio[5] }} accessibilityLiveRegion="polite">
        <CajaIcono icono={icono} tamano="l" tono="verde" />
        <View style={{ gap: espacio[2] }}>
          <Texto nivel="h1" accessibilityRole="header">
            {titulo}
          </Texto>
          <Texto tono="2">{texto}</Texto>
        </View>
        <View style={{ gap: espacio[2] }}>
          <Boton bloque onPress={principal.onPress}>
            {principal.texto}
          </Boton>
          {otras.map((o) => (
            <Enlace key={o.texto} centrado onPress={o.onPress}>
              {o.texto}
            </Enlace>
          ))}
        </View>
      </View>
    </Bloque>
  );
}
