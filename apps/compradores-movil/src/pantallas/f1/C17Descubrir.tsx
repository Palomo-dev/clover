/**
 * C17 · Descubrir. Video vertical a pantalla completa, un video por página (paginado del alto de la
 * pantalla); solo reproduce el visible. Mitad superior libre; abajo, sobre un degradado, rifador, premio,
 * datos clave, % vendido, sello de garantías y «Elegir números». Columna de acciones a la derecha.
 */
import { fecha, pesos, ventasAbiertas, type ElementoDescubrir } from "@clover/datos-compradores";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, FlatList, Pressable, RefreshControl, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type ListViewToken } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { VideoRifa } from "@/adaptadores/video";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { BandaEnsayo, Boton, BotonIcono, Esqueleto, Fila, Hoja, Icono, LineaResponsable, Pantalla, Texto, type NombreIcono } from "@/locales";
import { color, esquina, espacio, margen, medida } from "@/tema";
import { compra } from "./comun/compra";
import { alfa, BarraVentas, compartirRifa, DatosClave, duracion, SelloLinea, SimboloGirando, vibrarLeve } from "./comun/piezas";

type Pagina = { tipo: "video"; e: ElementoDescubrir } | { tipo: "fin" };
type Pestana = "para_ti" | "siguiendo";

const BLANCO = color.papel;
const BLANCO_70 = alfa(color.papel, 0.7);
const NEGRO_40 = alfa(color.tinta, 0.4);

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
  const alto = medido || Math.max(0, Math.round(ventana.height - medida.tabbarAlto - zonas.bottom));
  const [pestana, setPestana] = useState<Pestana>("para_ti");
  const [activo, setActivo] = useState(0);
  const [pausado, setPausado] = useState(false);
  const [silenciado, setSilenciado] = useState(compra.silenciado());
  const [mas, setMas] = useState<ElementoDescubrir | null>(null);
  const [descartadas, setDescartadas] = useState<string[]>([]);
  const [pista, setPista] = useState(!compra.pistaVista());
  const lista = useRef<FlatList<Pagina>>(null);

  /* Con «reducir movimiento»: sin reproducción automática (portada con el ícono de reproducir). */
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((r) => {
        if (r) setPausado(true);
      })
      .catch(() => undefined);
  }, []);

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

  const cambiarSonido = () => {
    compra.setSilenciado(!silenciado);
    setSilenciado(!silenciado);
  };

  const cambiarPestana = (p: Pestana) => {
    setPestana(p);
    setActivo(0);
    lista.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const seguir = async (e: ElementoDescubrir) => {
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

  const medir = (ev: LayoutChangeEvent) => setAlto(Math.round(ev.nativeEvent.layout.height));
  const arriba = zonas.top;
  const elementoActivo = paginas[activo];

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
                  activo={index === activo && enFoco}
                  pausado={pausado}
                  silenciado={silenciado}
                  pista={pista && index === activo && index < 2}
                  onAlternar={() => setPausado((p) => !p)}
                  onMas={() => setMas(item.e)}
                  onSeguir={() => void seguir(item.e)}
                  onGuardar={() => void guardar(item.e)}
                  onSiguiente={() => irA(index + 1)}
                  onAnterior={() => irA(index - 1)}
                />
              )
            }
          />
        )}

        {/* Barra de estado, banda de ensayo y pestañas superiores: fijas, no se deslizan con el video. */}
        <View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0 }}>
          <Degradado alto={120 + arriba} arriba />
          <View pointerEvents="box-none" style={{ paddingTop: arriba }}>
            <BandaEnsayo />
            <View pointerEvents="box-none" style={{ height: 44, flexDirection: "row", alignItems: "center", paddingLeft: margen, paddingRight: espacio[1] }}>
              <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: espacio[5], flex: 1 }}>
                <PestanaSuperior texto="Para ti" activa={pestana === "para_ti"} onPress={() => cambiarPestana("para_ti")} />
                <PestanaSuperior texto="Siguiendo" activa={pestana === "siguiendo"} onPress={() => cambiarPestana("siguiendo")} />
              </View>
              <BotonIcono icono={silenciado ? "silencio" : "volumen"} etiqueta={silenciado ? "Activar sonido" : "Silenciar"} color={BLANCO} onPress={cambiarSonido} />
              <BotonIcono
                icono="mas-opciones"
                etiqueta="Más"
                color={BLANCO}
                deshabilitado={elementoActivo?.tipo !== "video"}
                onPress={() => {
                  if (elementoActivo?.tipo === "video") setMas(elementoActivo.e);
                }}
              />
            </View>
          </View>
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
  activo: boolean;
  pausado: boolean;
  silenciado: boolean;
  pista: boolean;
  onAlternar: () => void;
  onMas: () => void;
  onSeguir: () => void;
  onGuardar: () => void;
  onSiguiente: () => void;
  onAnterior: () => void;
}

function PaginaVideo({ e, alto, activo, pausado, silenciado, pista, onAlternar, onMas, onSeguir, onGuardar, onSiguiente, onAnterior }: PropsPagina) {
  const { rifa, rifador, video } = e;
  const abiertas = rifa.estado === "en_venta" && ventasAbiertas(rifa.cierreVentas, new Date());
  const avance = useAvance(activo && !pausado, video.duracion);
  const etiqueta = `Video de la rifa ${rifa.nombre}, de ${rifador.nombre}`;

  return (
    <View style={{ height: alto, backgroundColor: color.tinta, overflow: "hidden" }} testID={`video-${video.id}`}>
      <VideoRifa fuente={video.fuente} activo={activo} pausado={pausado} silenciado={silenciado} etiqueta={etiqueta} nota={`VIDEO DEL PREMIO · ${duracion(video.duracion)}`} />
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onAlternar}
        onLongPress={onMas}
        accessibilityRole="button"
        accessibilityLabel={etiqueta}
        accessibilityHint={pausado ? "Toca para reproducir" : "Toca para pausar"}
        accessibilityActions={[
          { name: "siguiente", label: "Siguiente rifa" },
          { name: "anterior", label: "Rifa anterior" },
        ]}
        onAccessibilityAction={(ev) => (ev.nativeEvent.actionName === "siguiente" ? onSiguiente() : onAnterior())}
      />
      {pausado && activo ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: NEGRO_40, alignItems: "center", justifyContent: "center" }}>
            <Icono nombre="reproducir" tamano={32} color={BLANCO} />
          </View>
        </View>
      ) : null}

      {/* Degradado inferior: 0 % en 345, 60 % en 457, 75 % en 615, 80 % al borde del video. */}
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: Math.min(416, alto) }}>
        <Degradado alto={Math.min(416, alto)} />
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
        <View pointerEvents="box-none" style={{ flexDirection: "row", alignItems: "flex-end", gap: espacio[4] }}>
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
              {rifador.verificado ? <Icono nombre="verificado" tamano={16} color={BLANCO} /> : null}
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
            <AccionVideo etiqueta="Compartir" rotulo="Compartir" onPress={() => void compartirRifa(rifa)} icono="compartir" />
            <AccionVideo etiqueta="Preguntar" rotulo="Preguntar" onPress={() => router.push(`/rifa/${rifa.id}/preguntas`)} icono="preguntar" />
          </View>
        </View>

        {abiertas ? (
          <Boton variante="compra" bloque onPress={() => router.push(`/numeros/${rifa.id}`)}>
            Elegir números
          </Boton>
        ) : (
          <Boton variante="secundario" bloque deshabilitado>
            Ventas cerradas
          </Boton>
        )}
        <LineaResponsable />
        {/* Indicador de avance del video: blanco, no verde, pegado al borde inferior del video. */}
        <View style={{ height: 2, marginHorizontal: -margen, backgroundColor: alfa(color.papel, 0.2) }} importantForAccessibility="no-hide-descendants">
          <View style={{ height: 2, width: `${avance * 100}%`, backgroundColor: alfa(color.papel, 0.6) }} />
        </View>
      </View>
    </View>
  );
}

/** Avance del video (0 a 1) mientras se reproduce. Sin servicio real, se estima con la duración. */
function useAvance(corriendo: boolean, segundos: number): number {
  const [avance, setAvance] = useState(0);
  useEffect(() => {
    if (!corriendo) return;
    const paso = 250 / (Math.max(1, segundos) * 1000);
    const t = setInterval(() => setAvance((a) => (a + paso >= 1 ? 0 : a + paso)), 250);
    return () => clearInterval(t);
  }, [corriendo, segundos]);
  return avance;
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
