/**
 * C17 · Descubrir. Video vertical a pantalla completa, un video por página (paginado del alto de la
 * pantalla); solo reproduce el visible. Mitad superior libre; abajo, sobre un degradado, rifador, premio,
 * datos clave, % vendido, sello de garantías y «Elegir números». Columna de acciones a la derecha.
 *
 * Reproductor (pedido del usuario, 01/12/2026; reglas al final de `comun/piezas.tsx`):
 * - Al terminar un video pasa solo al siguiente (no en pausa, presionado, con una hoja abierta ni en modo
 *   accesible). Después del último, «Viste todos los videos por ahora».
 * - La información se oculta a los 4 s; un toque la muestra u oculta y cualquier interacción reinicia la cuenta.
 *   Nunca se ocultan la franja legal (autorización · +18 · Juega con responsabilidad), la barra de avance,
 *   «Elegir números» (compacto) ni la barra de pestañas.
 * - Mantener presionado el centro pausa; un costado reproduce a 2× con la pastilla «2×» y una vibración leve.
 * - Con lector de pantalla o «reducir movimiento», la información no se oculta y no hay avance automático;
 *   pausar y la velocidad tienen botones con nombre.
 * - La franja del borde izquierdo no reacciona, para no pelear con el gesto de volver de iOS.
 */
import { fecha, pesos, ventasAbiertas, type ElementoDescubrir } from "@clover/datos-compradores";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type ListViewToken,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { VideoRifa } from "@/adaptadores/video";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { BandaEnsayo, Boton, BotonIcono, Esqueleto, Fila, Hoja, Icono, LineaResponsable, Pantalla, Texto, type NombreIcono } from "@/locales";
import { color, esquina, espacio, margen, medida } from "@/tema";
import { compra } from "./comun/compra";
import {
  alfa,
  BarraVentas,
  BORDE_VOLVER,
  compartirRifa,
  DatosClave,
  duracion,
  MANTENER_MS,
  OCULTAR_INFO_MS,
  puedeAvanzar,
  puedeOcultarInfo,
  reproduce,
  SelloLinea,
  SimboloGirando,
  velocidadDe,
  vibrarLeve,
  zonaDeToque,
  type Zona,
} from "./comun/piezas";
import { InsigniaVerificado } from "@clover/ui-movil";

type Pagina = { tipo: "video"; e: ElementoDescubrir } | { tipo: "fin" };
type Pestana = "para_ti" | "siguiendo";

const BLANCO = color.papel;
const BLANCO_70 = alfa(color.papel, 0.7);
const NEGRO_40 = alfa(color.tinta, 0.4);
const NATIVO = Platform.OS !== "web";

/** Lector de pantalla activo o «reducir movimiento» del sistema. */
function useModoAccesible(): { accesible: boolean; reducido: boolean } {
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
  return { accesible: lector || reducido, reducido };
}

export default function C17Descubrir() {
  const carga = useCarga((repo) => repo.descubrir());
  const repo = useRepositorio();
  const { avisar } = useApp();
  const zonas = useSafeAreaInsets();
  /* Solo reproduce el video visible y solo con la pantalla en primer plano. */
  const enFoco = useIsFocused();
  const ventana = useWindowDimensions();
  /* Alto de una página: el área sobre la barra de pestañas. Se estima con la ventana y se ajusta al medir. */
  const [medido, setAlto] = useState(0);
  /* Ancho real del feed (para saber en qué tercio se mantuvo presionado). */
  const [anchoMedido, setAncho] = useState(0);
  const alto = medido || Math.max(0, Math.round(ventana.height - medida.tabbarAlto - zonas.bottom));
  const [pestana, setPestana] = useState<Pestana>("para_ti");
  const [activo, setActivo] = useState(0);
  const [pausado, setPausado] = useState(false);
  const [silenciado, setSilenciado] = useState(compra.silenciado());
  const [mas, setMas] = useState<ElementoDescubrir | null>(null);
  const [compartiendo, setCompartiendo] = useState(false);
  const [descartadas, setDescartadas] = useState<string[]>([]);
  const [pista, setPista] = useState(!compra.pistaVista());
  const [progreso, setProgreso] = useState(0);
  /* Mantener presionado: zona (centro = pausa; costado = 2×). Botón de velocidad para quien no puede mantener. */
  const [presionado, setPresionado] = useState(false);
  const [zona, setZona] = useState<Zona | null>(null);
  const [rapidoFijo, setRapidoFijo] = useState(false);
  /* Información visible; `toques` reinicia la cuenta de 4 s con cada interacción. */
  const [infoVisible, setInfoVisible] = useState(true);
  const [toques, setToques] = useState(0);
  const lista = useRef<FlatList<Pagina>>(null);
  const { accesible, reducido } = useModoAccesible();

  /* Con «reducir movimiento»: sin reproducción automática (portada con el ícono de reproducir). */
  const [pausaInicialAplicada, setPausaInicialAplicada] = useState(false);
  if (reducido && !pausaInicialAplicada) {
    setPausaInicialAplicada(true);
    setPausado(true);
  }

  /* Cada video empieza con la información visible y el avance en cero. */
  const [activoPrevio, setActivoPrevio] = useState(activo);
  if (activo !== activoPrevio) {
    setActivoPrevio(activo);
    setInfoVisible(true);
    setProgreso(0);
    setToques((t) => t + 1);
  }

  const hojaAbierta = mas !== null || compartiendo;
  const estado = { pausado, presionado, hojaAbierta, accesible };
  const infoMostrada = infoVisible || accesible;
  const velocidad = rapidoFijo ? 2 : velocidadDe(presionado, zona);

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
    if (!pista) return;
    const t = setTimeout(() => setPista(false), 3000);
    return () => clearTimeout(t);
  }, [pista, activo]);

  const paginas = useMemo<Pagina[]>(() => {
    if (carga.estado !== "listo") return [];
    const elegidos = carga.datos.filter((e) => !descartadas.includes(e.video.id) && (pestana === "para_ti" || e.siguiendo));
    return [...elegidos.map((e): Pagina => ({ tipo: "video", e })), { tipo: "fin" }];
  }, [carga.estado, carga.datos, descartadas, pestana]);

  /* `?video=<id>` (desde un perfil de rifador o el asistente): abre ese video primero. */
  const { video: videoPedido } = useLocalSearchParams<{ video?: string }>();
  const yaSalto = useRef<string | null>(null);
  useEffect(() => {
    if (!videoPedido || yaSalto.current === videoPedido || alto === 0) return;
    const i = paginas.findIndex((p) => p.tipo === "video" && p.e.video.id === videoPedido);
    if (i < 0) return;
    yaSalto.current = videoPedido;
    const t = setTimeout(() => {
      lista.current?.scrollToIndex({ index: i, animated: false });
      setActivo(i);
    }, 0);
    return () => clearTimeout(t);
  }, [videoPedido, paginas, alto]);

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
    setPausado((p) => !p);
  };

  const alternarVelocidad = () => {
    interactuar();
    setRapidoFijo((r) => !r);
  };

  const cambiarPestana = (p: Pestana) => {
    interactuar();
    setPestana(p);
    setActivo(0);
    lista.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const compartir = async (e: ElementoDescubrir) => {
    interactuar();
    setCompartiendo(true);
    try {
      await compartirRifa(e.rifa);
    } finally {
      setCompartiendo(false);
    }
  };

  const seguir = async (e: ElementoDescubrir) => {
    interactuar();
    const nuevo = !e.siguiendo;
    const poner = (v: boolean) => carga.actualizar((d) => d.map((x) => (x.rifador.id === e.rifador.id ? { ...x, siguiendo: v } : x)));
    poner(nuevo);
    try {
      await repo.seguir(e.rifador.id, nuevo);
    } catch {
      poner(!nuevo);
      avisar("No pudimos guardar el cambio. Inténtalo de nuevo.");
    }
  };

  const guardar = async (e: ElementoDescubrir) => {
    interactuar();
    const nuevo = !e.guardada;
    const poner = (v: boolean) => carga.actualizar((d) => d.map((x) => (x.rifa.id === e.rifa.id ? { ...x, guardada: v } : x)));
    poner(nuevo);
    try {
      await repo.guardarRifa(e.rifa.id, nuevo);
    } catch {
      poner(!nuevo);
      avisar("No pudimos guardar el cambio. Inténtalo de nuevo.");
    }
  };

  /* La información (arriba y abajo) se desvanece; con «reducir movimiento», más rápido. */
  const [opacidad] = useState(() => new Animated.Value(1));
  useEffect(() => {
    Animated.timing(opacidad, { toValue: infoMostrada ? 1 : 0, duration: reducido ? 150 : 250, useNativeDriver: NATIVO }).start();
  }, [infoMostrada, opacidad, reducido]);

  const medir = (ev: LayoutChangeEvent) => {
    setAlto(Math.round(ev.nativeEvent.layout.height));
    setAncho(Math.round(ev.nativeEvent.layout.width));
  };
  const arriba = zonas.top;
  const elementoActivo = paginas[activo];
  const pausaVisible = pausado || (presionado && zona === "centro");

  return (
    <Pantalla negativa sinZonaInferior sinBanda style={{ paddingTop: 0 }} testID="c17">
      <View style={{ flex: 1 }} onLayout={medir} testID="c17-area">
        {carga.estado === "error" ? (
          <SinConexion arriba={arriba} onReintentar={carga.reintentar} />
        ) : carga.estado === "cargando" || alto === 0 ? (
          <CargandoVideo alto={alto} />
        ) : (
          <FlatList
            ref={lista}
            data={paginas}
            keyExtractor={(p) => (p.tipo === "video" ? p.e.video.id : "fin")}
            pagingEnabled
            snapToInterval={alto}
            snapToAlignment="start"
            decelerationRate="fast"
            disableIntervalMomentum
            showsVerticalScrollIndicator={false}
            getItemLayout={(_, i) => ({ length: alto, offset: alto * i, index: i })}
            onViewableItemsChanged={alCambiarVisible}
            viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
            /* Si la persona empieza a deslizar mientras mantiene presionado, se suelta (no pelea con el feed). */
            onScrollBeginDrag={() => {
              if (presionado) soltar();
            }}
            windowSize={3}
            initialNumToRender={2}
            maxToRenderPerBatch={2}
            refreshControl={<RefreshControl refreshing={carga.actualizando} onRefresh={() => void carga.recargar()} tintColor={BLANCO} />}
            renderItem={({ item, index }) =>
              item.tipo === "fin" ? (
                <View style={{ height: alto }}>
                  {paginas.length === 1 && pestana === "siguiendo" ? (
                    <EstadoNegativo
                      icono="seguir"
                      titulo="Aún no sigues a ningún rifador"
                      texto="Cuando sigas a uno, sus videos aparecen aquí."
                      principal={{ texto: "Ver videos para ti", onPress: () => cambiarPestana("para_ti") }}
                      arriba={arriba}
                    />
                  ) : (
                    <EstadoNegativo
                      icono="balota"
                      titulo="Viste todos los videos por ahora"
                      texto="Hay más rifas en el catálogo. También puedes ajustar tus intereses."
                      principal={{ texto: "Ver rifas", onPress: () => router.navigate("/rifas") }}
                      secundaria={{ texto: "Editar intereses", onPress: () => router.push("/perfil/intereses") }}
                      arriba={arriba}
                    />
                  )}
                </View>
              ) : (
                <PaginaVideo
                  e={item.e}
                  alto={alto}
                  ancho={anchoMedido || ventana.width}
                  activo={index === activo && enFoco}
                  reproduciendo={reproduce(index === activo && enFoco, estado, zona)}
                  pausaVisible={pausaVisible && index === activo}
                  velocidad={velocidad}
                  silenciado={silenciado}
                  progreso={index === activo ? progreso : 0}
                  infoMostrada={infoMostrada}
                  opacidad={opacidad}
                  pista={pista && index === activo && index < 2}
                  onProgreso={setProgreso}
                  onTerminar={alTerminar}
                  onToque={() => {
                    setInfoVisible((v) => !v);
                    interactuar();
                  }}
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

        {/* Arriba: la banda de ensayo nunca se oculta; las pestañas y los botones se desvanecen con la información. */}
        <View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0 }}>
          <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, opacity: opacidad }}>
            <Degradado alto={120 + arriba} arriba />
          </Animated.View>
          <View pointerEvents="box-none" style={{ paddingTop: arriba }}>
            <BandaEnsayo />
            <Animated.View
              testID="c17-barra-superior"
              pointerEvents={infoMostrada ? "box-none" : "none"}
              importantForAccessibility={infoMostrada ? "auto" : "no-hide-descendants"}
              accessibilityElementsHidden={!infoMostrada}
              style={{ height: 44, flexDirection: "row", alignItems: "center", paddingLeft: margen, paddingRight: espacio[1], opacity: opacidad }}
            >
              <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: espacio[5], flex: 1 }}>
                <PestanaSuperior texto="Para ti" activa={pestana === "para_ti"} onPress={() => cambiarPestana("para_ti")} />
                <PestanaSuperior texto="Siguiendo" activa={pestana === "siguiendo"} onPress={() => cambiarPestana("siguiendo")} />
              </View>
              <BotonIcono icono={pausado ? "reproducir" : "pausa"} etiqueta={pausado ? "Reproducir el video" : "Pausar el video"} color={BLANCO} onPress={alternarPausa} testID="c17-pausa" />
              <Pressable
                onPress={alternarVelocidad}
                accessibilityRole="button"
                accessibilityLabel={rapidoFijo ? "Velocidad 2×. Volver a velocidad normal" : "Velocidad normal. Reproducir a 2×"}
                accessibilityState={{ selected: rapidoFijo }}
                testID="c17-velocidad"
                style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}
              >
                <Texto nivel="dato" style={{ color: BLANCO }}>{rapidoFijo ? "2×" : "1×"}</Texto>
              </Pressable>
              <BotonIcono icono={silenciado ? "silencio" : "volumen"} etiqueta={silenciado ? "Activar sonido" : "Silenciar"} color={BLANCO} onPress={cambiarSonido} />
              <BotonIcono
                icono="mas-opciones"
                etiqueta="Más"
                color={BLANCO}
                deshabilitado={elementoActivo?.tipo !== "video"}
                onPress={() => {
                  interactuar();
                  if (elementoActivo?.tipo === "video") setMas(elementoActivo.e);
                }}
              />
            </Animated.View>
          </View>
          {velocidad === 2 ? (
            <View pointerEvents="none" style={{ alignItems: "center", marginTop: espacio[3] }} accessibilityLiveRegion="polite">
              <View testID="c17-pastilla-2x" style={{ paddingHorizontal: espacio[4], paddingVertical: espacio[1], borderRadius: 999, backgroundColor: alfa(color.tinta, 0.6) }}>
                <Texto nivel="dato" style={{ color: BLANCO }} accessibilityLabel="Reproduciendo a 2×">
                  2×
                </Texto>
              </View>
            </View>
          ) : null}
        </View>
      </View>

      <Hoja visible={mas !== null} onCerrar={() => setMas(null)} titulo="Más">
        <View>
          <Fila
            icono="rifas"
            titulo="Ver la rifa"
            onPress={() => {
              const e = mas;
              setMas(null);
              if (e) router.push(`/rifa/${e.rifa.id}`);
            }}
          />
          <Fila
            icono="ojo-tachado"
            titulo="No me interesa"
            onPress={() => {
              const e = mas;
              setMas(null);
              if (e) setDescartadas((d) => [...d, e.video.id]);
            }}
          />
          <Fila
            icono="reportar"
            titulo="Reportar video"
            linea={false}
            onPress={() => {
              const e = mas;
              setMas(null);
              if (e) router.push(`/reportar?tipo=video&id=${e.video.id}`);
            }}
          />
        </View>
      </Hoja>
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
  pausaVisible: boolean;
  velocidad: number;
  silenciado: boolean;
  progreso: number;
  infoMostrada: boolean;
  opacidad: Animated.Value;
  pista: boolean;
  onProgreso: (f: number) => void;
  onTerminar: () => void;
  onToque: () => void;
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
  pausaVisible,
  velocidad,
  silenciado,
  progreso,
  infoMostrada,
  opacidad,
  pista,
  onProgreso,
  onTerminar,
  onToque,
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
  const etiqueta = `Video de la rifa ${rifa.nombre}, de ${rifador.nombre}`;
  /* Dónde empezó a presionar (para saber el tercio) y si ya cuenta como «mantener». */
  const inicioX = useRef(0);
  const manteniendo = useRef(false);

  return (
    <View style={{ height: alto, backgroundColor: color.tinta, overflow: "hidden" }} testID={`video-${video.id}`}>
      <VideoRifa
        fuente={video.fuente}
        activo={activo}
        pausado={!reproduciendo}
        silenciado={silenciado}
        velocidad={velocidad}
        duracion={video.duracion}
        onProgreso={activo ? onProgreso : undefined}
        onTerminar={activo ? onTerminar : undefined}
        etiqueta={etiqueta}
        nota={`VIDEO DEL PREMIO · ${duracion(video.duracion)}`}
      />
      {/* Superficie de gestos: deja libre el borde izquierdo (gesto de volver de iOS). */}
      <Pressable
        testID={`superficie-${video.id}`}
        style={{ position: "absolute", top: 0, bottom: 0, right: 0, left: BORDE_VOLVER }}
        delayLongPress={MANTENER_MS}
        onPressIn={(ev: GestureResponderEvent) => {
          inicioX.current = ev.nativeEvent.locationX + BORDE_VOLVER;
        }}
        onLongPress={() => {
          manteniendo.current = true;
          onMantener(zonaDeToque(inicioX.current, ancho));
        }}
        onPressOut={() => {
          if (!manteniendo.current) return;
          manteniendo.current = false;
          onSoltar();
        }}
        onPress={onToque}
        accessibilityRole="button"
        accessibilityLabel={etiqueta}
        accessibilityHint={infoMostrada ? "Toca para ocultar la información" : "Toca para ver la información"}
        accessibilityActions={[
          { name: "pausa", label: reproduciendo ? "Pausar" : "Reproducir" },
          { name: "siguiente", label: "Siguiente rifa" },
          { name: "anterior", label: "Rifa anterior" },
        ]}
        onAccessibilityAction={(ev) => {
          const a = ev.nativeEvent.actionName;
          if (a === "pausa") onAlternarPausa();
          else if (a === "siguiente") onSiguiente();
          else onAnterior();
        }}
      />
      {pausaVisible ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
          <View testID="c17-indicador-pausa" style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: NEGRO_40, alignItems: "center", justifyContent: "center" }}>
            <Icono nombre="reproducir" tamano={32} color={BLANCO} />
          </View>
        </View>
      ) : null}

      {/* Degradado inferior: el grande se desvanece con la información; queda uno bajo para la franja legal. */}
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: Math.min(416, alto), opacity: opacidad }}>
        <Degradado alto={Math.min(416, alto)} />
      </Animated.View>
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 140 }}>
        <Degradado alto={140} />
      </View>

      {pista ? (
        <View pointerEvents="none" style={{ position: "absolute", top: Math.round(alto * 0.53), left: 0, right: 0, alignItems: "center" }} accessibilityLiveRegion="polite">
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2], paddingVertical: espacio[2], paddingHorizontal: espacio[4], borderRadius: 999, backgroundColor: alfa(color.tinta, 0.6) }}>
            <Icono nombre="arriba" tamano={16} color={BLANCO} />
            <Texto nivel="pie" style={{ color: BLANCO }}>
              Desliza hacia arriba para ver la siguiente rifa
            </Texto>
          </View>
        </View>
      ) : null}

      <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: margen, gap: 12 }}>
        {/* Información que se oculta: rifador, premio, datos, ventas, sello y botones laterales. */}
        <Animated.View
          testID="c17-info"
          pointerEvents={infoMostrada ? "box-none" : "none"}
          importantForAccessibility={infoMostrada ? "auto" : "no-hide-descendants"}
          accessibilityElementsHidden={!infoMostrada}
          style={{ flexDirection: "row", alignItems: "flex-end", gap: espacio[4], opacity: opacidad }}
        >
          {/* Bloque de información */}
          <View pointerEvents="box-none" style={{ flex: 1, gap: 12 }}>
            <Pressable
              onPress={() => router.push(`/rifador/${rifador.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`${rifador.nombre}${rifador.verificado ? ", verificado" : ""}. Ver perfil`}
              hitSlop={12}
              style={{ flexDirection: "row", alignItems: "center", gap: espacio[2], alignSelf: "flex-start" }}
            >
              <View style={{ width: 24, height: 24, backgroundColor: color.neutro[200], alignItems: "center", justifyContent: "center", ...esquina.s, borderTopLeftRadius: 6, borderBottomLeftRadius: 6, borderBottomRightRadius: 6 }}>
                <Texto nivel="datoPie" style={{ color: color.tinta, fontSize: 10, lineHeight: 12 }}>
                  {rifador.iniciales}
                </Texto>
              </View>
              <Texto nivel="cuerpoFuerte" style={{ color: BLANCO }} numberOfLines={1}>
                {rifador.nombre}
              </Texto>
              {rifador.verificado ? <InsigniaVerificado tamano={16} decorativo /> : null}
            </Pressable>
            <Pressable onPress={() => router.push(`/rifa/${rifa.id}`)} accessibilityRole="button" accessibilityLabel={`${rifa.nombre}. Premio de ${pesos(rifa.valorPremio)}. Ver la ficha de la rifa`} style={{ gap: 12 }}>
              <View style={{ gap: 4 }}>
                <Texto nivel="h3" style={{ color: BLANCO }} numberOfLines={2}>
                  {rifa.nombre}
                </Texto>
                <Texto nivel="dato" style={{ color: BLANCO }}>{`Premio de ${pesos(rifa.valorPremio)}`}</Texto>
              </View>
              <DatosClave rifa={rifa} sobreVideo />
            </Pressable>
            <BarraVentas rifa={abiertas ? rifa : { ...rifa, vendidos: rifa.cantidadBoletos }} sobreVideo texto={abiertas ? undefined : `Ventas cerradas · Sorteo ${fecha(rifa.fechaSorteo)}`} />
            <SelloLinea rifa={rifa} sobreVideo onPress={() => router.push(`/rifa/${rifa.id}/garantias`)} />
          </View>

          {/* Columna de acciones */}
          <View pointerEvents="box-none" style={{ width: 64, alignItems: "center", gap: 12, marginRight: -8 }}>
            <AccionVideo
              etiqueta={e.siguiendo ? `Siguiendo a ${rifador.nombre}. Dejar de seguir` : `Seguir a ${rifador.nombre}`}
              rotulo={e.siguiendo ? "Siguiendo" : "Seguir"}
              activo={e.siguiendo}
              onPress={onSeguir}
            >
              <View style={{ width: 48, height: 48, backgroundColor: color.neutro[200], alignItems: "center", justifyContent: "center", ...esquina.m }}>
                <Texto nivel="cuerpoFuerte" style={{ color: color.tinta }}>
                  {rifador.iniciales}
                </Texto>
              </View>
              <View style={{ position: "absolute", top: 34, alignSelf: "center", width: 20, height: 20, borderRadius: 10, backgroundColor: e.siguiendo ? BLANCO : color.tinta, borderWidth: 1, borderColor: BLANCO, alignItems: "center", justifyContent: "center" }}>
                <Icono nombre={e.siguiendo ? "check" : "mas"} tamano={16} color={e.siguiendo ? color.tinta : BLANCO} />
              </View>
            </AccionVideo>
            <AccionVideo
              etiqueta={e.guardada ? "Guardada. Quitar de guardadas" : "Guardar"}
              rotulo={e.guardada ? "Guardada" : "Guardar"}
              activo={e.guardada}
              onPress={onGuardar}
              icono="guardar"
              colorIcono={e.guardada ? color.verdeTrebol : BLANCO}
            />
            <AccionVideo etiqueta="Compartir" rotulo="Compartir" onPress={onCompartir} icono="compartir" />
            <AccionVideo
              etiqueta="Preguntar"
              rotulo="Preguntar"
              onPress={() => {
                onInteraccion();
                router.push(`/rifa/${rifa.id}/preguntas`);
              }}
              icono="preguntar"
            />
          </View>
        </Animated.View>

        {/* Lo que nunca se oculta: «Elegir números» (compacto sin información), la franja legal y el avance. */}
        {abiertas ? (
          <Boton
            variante="compra"
            bloque={infoMostrada}
            style={infoMostrada ? undefined : { alignSelf: "flex-end" }}
            onPress={() => router.push(`/numeros/${rifa.id}`)}
            testID="c17-elegir"
          >
            Elegir números
          </Boton>
        ) : infoMostrada ? (
          <Boton variante="secundario" bloque deshabilitado>
            Ventas cerradas
          </Boton>
        ) : null}
        {infoMostrada ? (
          <LineaResponsable />
        ) : (
          <View testID="c17-franja-legal">
            {/* Obligatoria completa: nunca se corta (si no cabe, va en dos líneas). */}
            <Texto nivel="datoPie" alineacion="center" style={{ color: BLANCO_70 }}>
              {`${rifa.garantias.autorizacion} · +18 · Juega con responsabilidad`}
            </Texto>
          </View>
        )}
        {/* Indicador de avance del video: blanco, no verde, pegado al borde inferior del video. */}
        <View testID="c17-avance" style={{ height: 2, marginHorizontal: -margen, backgroundColor: alfa(color.papel, 0.2) }} importantForAccessibility="no-hide-descendants">
          <View style={{ height: 2, width: `${Math.round(progreso * 1000) / 10}%`, backgroundColor: alfa(color.papel, 0.6) }} />
        </View>
      </View>
    </View>
  );
}

function AccionVideo({
  etiqueta,
  rotulo,
  onPress,
  icono,
  colorIcono = BLANCO,
  activo,
  children,
}: {
  etiqueta: string;
  rotulo: string;
  onPress: () => void;
  icono?: NombreIcono;
  colorIcono?: string;
  activo?: boolean;
  children?: ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={activo === undefined ? undefined : { selected: activo }}
      style={{ alignItems: "center", gap: 6 }}
    >
      {children ? (
        <View style={{ width: 48, height: 56, alignItems: "center" }}>{children}</View>
      ) : (
        <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: NEGRO_40, alignItems: "center", justifyContent: "center" }}>
          {icono ? <Icono nombre={icono} tamano={24} color={colorIcono} /> : null}
        </View>
      )}
      <Texto nivel="pieFuerte" style={{ color: BLANCO }} numberOfLines={1}>
        {rotulo}
      </Texto>
    </Pressable>
  );
}

function PestanaSuperior({ texto, activa, onPress }: { texto: string; activa: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: activa }} accessibilityLabel={texto} hitSlop={{ top: 4, bottom: 4 }} style={{ height: 44, justifyContent: "center" }}>
      <Texto nivel={activa ? "cuerpoFuerte" : "cuerpo"} style={{ color: activa ? BLANCO : BLANCO_70 }}>
        {texto}
      </Texto>
      {activa ? <View style={{ position: "absolute", bottom: 6, left: 0, right: 0, height: 2, backgroundColor: BLANCO }} /> : null}
    </Pressable>
  );
}

const PARADAS_ARRIBA: [string, number][] = [
  ["0", 0.45],
  ["1", 0],
];
const PARADAS_ABAJO: [string, number][] = [
  ["0", 0],
  ["0.27", 0.6],
  ["0.65", 0.75],
  ["1", 0.8],
];

/** Degradado negro con `react-native-svg`. Arriba: 45 % a 0 %. Abajo: 0 % → 60 % → 75 % → 80 %. */
function Degradado({ alto, arriba }: { alto: number; arriba?: boolean }) {
  const id = arriba ? "degradado-arriba" : "degradado-abajo";
  return (
    <Svg width="100%" height={alto} style={arriba ? { position: "absolute", top: 0, left: 0 } : undefined} pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          {(arriba ? PARADAS_ARRIBA : PARADAS_ABAJO).map(([offset, opacidad]) => (
            <Stop key={offset} offset={offset} stopColor={color.tinta} stopOpacity={opacidad} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height={alto} fill={`url(#${id})`} />
    </Svg>
  );
}

/* ---------- Estados ---------- */

/** Cargando: fondo negro y el símbolo girando; sin datos, el bloque va en esqueleto gris 800 y el botón deshabilitado. */
function CargandoVideo({ alto }: { alto: number }) {
  return (
    <View style={{ flex: 1, backgroundColor: color.tinta }} accessible accessibilityRole="progressbar" accessibilityLabel="Cargando videos">
      <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
        <SimboloGirando blanco />
      </View>
      {alto > 0 ? (
        <View style={{ position: "absolute", left: margen, right: margen, bottom: 0, gap: 12 }}>
          <View style={{ gap: espacio[3], marginRight: 80 }}>
            <Esqueleto alto={16} ancho={294} style={{ backgroundColor: color.neutro[800], maxWidth: "100%" }} />
            <Esqueleto alto={16} ancho={200} style={{ backgroundColor: color.neutro[800] }} />
            <Esqueleto alto={16} ancho={160} style={{ backgroundColor: color.neutro[800] }} />
          </View>
          <Boton variante="compra" bloque deshabilitado>
            Elegir números
          </Boton>
          <LineaResponsable />
          <View style={{ height: 2 }} />
        </View>
      ) : null}
    </View>
  );
}

function SinConexion({ arriba, onReintentar }: { arriba: number; onReintentar: () => void }) {
  return (
    <View style={{ flex: 1, backgroundColor: color.tinta, paddingTop: arriba + 44 + espacio[8], paddingHorizontal: margen + espacio[2], gap: espacio[3] }} accessibilityLiveRegion="polite">
      <Icono nombre="alerta" tamano={32} color={BLANCO} />
      <Texto nivel="h3" style={{ color: BLANCO }} accessibilityRole="header">
        Sin conexión
      </Texto>
      <Texto tono="2">Revisa tu conexión a internet y vuelve a intentarlo.</Texto>
      <View style={{ flexDirection: "row", marginTop: espacio[3] }}>
        <Boton variante="secundario" onPress={onReintentar}>
          Reintentar
        </Boton>
      </View>
    </View>
  );
}

function EstadoNegativo({
  icono,
  titulo,
  texto,
  principal,
  secundaria,
  arriba,
}: {
  icono: NombreIcono;
  titulo: string;
  texto: string;
  principal: { texto: string; onPress: () => void };
  secundaria?: { texto: string; onPress: () => void };
  arriba: number;
}) {
  return (
    <View style={{ flex: 1, backgroundColor: color.tinta, justifyContent: "center", paddingHorizontal: margen + espacio[2], paddingTop: arriba, gap: espacio[3] }}>
      <Icono nombre={icono} tamano={32} color={BLANCO} />
      <Texto nivel="h3" style={{ color: BLANCO }} accessibilityRole="header">
        {titulo}
      </Texto>
      <Texto tono="2">{texto}</Texto>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[4], marginTop: espacio[3] }}>
        <Boton variante="secundario" onPress={principal.onPress}>
          {principal.texto}
        </Boton>
        {secundaria ? (
          <Boton variante="texto" onPress={secundaria.onPress}>
            {secundaria.texto}
          </Boton>
        ) : null}
      </View>
    </View>
  );
}
