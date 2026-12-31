import { useMemo, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Animated, Image, PanResponder, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { Pressable, VistaConEtiqueta } from "../base/nativo";
import { color, espacio } from "@clover/tokens";
import { fotoEnAncho } from "@clover/tokens/fotos";
import { BotonIcono } from "../base/BotonIcono";
import { Texto } from "../base/Texto";
import { ModalCapa } from "../capas/ModalCapa";

const ACERCADO = 2.5;
const MAXIMO = 4;
const DOBLE_TOQUE_MS = 300;

export interface MedioVisor {
  clave: string;
  /** Qué es, para el lector de pantalla y como pie: «Foto 1 de 5 de Moto Yamaha MT-03». */
  etiqueta: string;
  /** Foto real: se ve completa y se puede acercar. */
  imagen?: string;
  /** Lo que no es una foto (un video, el dibujo del premio). Recibe si es la página que se está viendo. */
  nodo?: (visible: boolean) => ReactNode;
}

export interface VisorMediosProps {
  visible: boolean;
  medios: MedioVisor[];
  /** Página con que abre. */
  inicial?: number;
  onCerrar: () => void;
  /** Espacio seguro de arriba y de abajo. */
  margenSuperior?: number;
  margenInferior?: number;
}

/** Fotos y video a pantalla completa: se pasa de uno a otro con el dedo y cada foto se acerca con dos dedos o con doble toque. */
export function VisorMedios({ visible, onCerrar, ...resto }: VisorMediosProps) {
  return (
    <ModalCapa visible={visible} animationType="fade" onRequestClose={onCerrar} statusBarTranslucent>
      {visible ? <Contenido onCerrar={onCerrar} {...resto} /> : null}
    </ModalCapa>
  );
}

function Contenido({ medios, inicial = 0, onCerrar, margenSuperior = 0, margenInferior = 0 }: Omit<VisorMediosProps, "visible">) {
  const { width, height } = useWindowDimensions();
  const [pagina, setPagina] = useState(Math.min(Math.max(0, inicial), Math.max(0, medios.length - 1)));
  const [acercada, setAcercada] = useState(false);
  const [primera] = useState(pagina);
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);
  const actual = medios[pagina];
  return (
    <View style={estilos.fondo} accessibilityViewIsModal>
      <ScrollView
        ref={lista}
        horizontal
        pagingEnabled
        // Con la foto acercada, el dedo mueve la foto y no pasa a la siguiente.
        scrollEnabled={medios.length > 1 && !acercada}
        showsHorizontalScrollIndicator={false}
        contentOffset={{ x: primera * width, y: 0 }}
        // Android y la web no siempre respetan la posición inicial.
        onLayout={() => lista.current?.scrollTo({ x: primera * width, animated: false })}
        scrollEventThrottle={16}
        onScroll={(e) => {
          const p = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width));
          if (p !== pagina && p >= 0 && p < medios.length) setPagina(p);
        }}
        testID="visor-paginas"
      >
        {medios.map((m, i) => (
          <View key={m.clave} style={{ width, height }}>
            {m.imagen ? <FotoAmpliable imagen={m.imagen} etiqueta={m.etiqueta} ancho={width} alto={height} onAcercada={setAcercada} activa={i === pagina} /> : m.nodo?.(i === pagina)}
          </View>
        ))}
      </ScrollView>
      <View style={[estilos.cabeza, { top: margenSuperior + espacio[2] }]} pointerEvents="box-none">
        <BotonIcono variante="sobre-video" icono="cerrar" etiqueta="Cerrar" onPress={onCerrar} />
        {medios.length > 1 ? (
          <Texto nivel="metadato" style={estilos.cuenta} accessibilityLabel={actual?.etiqueta} accessibilityLiveRegion="polite">{`${pagina + 1} / ${medios.length}`}</Texto>
        ) : null}
      </View>
      {actual?.imagen && !acercada ? (
        <View style={[estilos.pie, { bottom: margenInferior + espacio[4] }]} pointerEvents="none">
          <Texto nivel="pie" style={{ color: color.lienzo }}>
            Toca dos veces para acercar
          </Texto>
        </View>
      ) : null}
    </View>
  );
}

interface PropsFoto {
  imagen: string;
  etiqueta: string;
  ancho: number;
  alto: number;
  activa: boolean;
  onAcercada: (si: boolean) => void;
}

/** iOS acerca con su propio desplazamiento; en los demás el gesto se atiende aquí. */
const FotoAmpliable = (p: PropsFoto) => (Platform.OS === "ios" ? <FotoIos {...p} /> : <FotoGestos {...p} />);

function FotoIos({ imagen, etiqueta, ancho, alto, onAcercada }: PropsFoto) {
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);
  const escala = useRef(1);
  const ultimo = useRef(0);
  const tocar = (x: number, y: number) => {
    const ahora = Date.now();
    const doble = ahora - ultimo.current < DOBLE_TOQUE_MS;
    ultimo.current = doble ? 0 : ahora;
    if (!doble) return;
    const lejos = escala.current > 1.05;
    const w = lejos ? ancho : ancho / ACERCADO;
    const h = lejos ? alto : alto / ACERCADO;
    lista.current?.scrollResponderZoomTo({ x: lejos ? 0 : x - w / 2, y: lejos ? 0 : y - h / 2, width: w, height: h, animated: true });
  };
  return (
    <ScrollView
      ref={lista}
      minimumZoomScale={1}
      maximumZoomScale={MAXIMO}
      bouncesZoom
      centerContent
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      onScroll={(e) => {
        const z = e.nativeEvent.zoomScale ?? 1;
        if (z > 1.05 !== escala.current > 1.05) onAcercada(z > 1.05);
        escala.current = z;
      }}
    >
      <Pressable accessible accessibilityRole="image" accessibilityLabel={etiqueta} onPress={(e) => tocar(e.nativeEvent.locationX, e.nativeEvent.locationY)}>
        <Image source={{ uri: fotoEnAncho(imagen, 1600) }} resizeMode="contain" style={{ width: ancho, height: alto }} />
      </Pressable>
    </ScrollView>
  );
}

const limitar = (n: number, tope: number) => Math.min(tope, Math.max(-tope, n));

function FotoGestos({ imagen, etiqueta, ancho, alto, onAcercada }: PropsFoto) {
  const [escala] = useState(() => new Animated.Value(1));
  const [mover] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  const gesto = useMemo(() => {
    /** Cómo va la foto, cómo estaba al empezar el gesto y el último toque. */
    const va = { z: 1, x: 0, y: 0, inicio: { z: 1, x: 0, y: 0, d: 0 }, ultimo: 0 };
    const poner = (nz: number, nx: number, ny: number) => {
      const antes = va.z > 1.05;
      va.z = Math.min(MAXIMO, Math.max(1, nz));
      va.x = limitar(nx, (ancho * (va.z - 1)) / 2);
      va.y = limitar(ny, (alto * (va.z - 1)) / 2);
      escala.setValue(va.z);
      mover.setValue({ x: va.x, y: va.y });
      if (va.z > 1.05 !== antes) onAcercada(va.z > 1.05);
    };
    const separacion = (t: readonly { pageX: number; pageY: number }[]) => (t[0] && t[1] ? Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY) : 0);
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (e) => va.z > 1.05 || e.nativeEvent.touches.length > 1,
      // Sin acercar, la lista puede quedarse el gesto para pasar de foto.
      onPanResponderTerminationRequest: (e) => va.z <= 1.05 && e.nativeEvent.touches.length < 2,
      onPanResponderGrant: (e) => {
        va.inicio = { z: va.z, x: va.x, y: va.y, d: separacion(e.nativeEvent.touches) };
      },
      onPanResponderMove: (e, g) => {
        const d = separacion(e.nativeEvent.touches);
        if (d > 0) {
          if (va.inicio.d === 0) va.inicio = { z: va.z, x: va.x, y: va.y, d };
          poner(va.inicio.z * (d / va.inicio.d), va.inicio.x, va.inicio.y);
        } else if (va.z > 1.05 && va.inicio.d === 0) poner(va.z, va.inicio.x + g.dx, va.inicio.y + g.dy);
      },
      onPanResponderRelease: (e, g) => {
        if (Math.abs(g.dx) > 8 || Math.abs(g.dy) > 8 || va.inicio.d > 0) return;
        const ahora = e.nativeEvent.timestamp;
        if (ahora - va.ultimo >= DOBLE_TOQUE_MS) {
          va.ultimo = ahora;
          return;
        }
        va.ultimo = 0;
        if (va.z > 1.05) poner(1, 0, 0);
        else poner(ACERCADO, (ancho / 2 - e.nativeEvent.pageX) * (ACERCADO - 1), (alto / 2 - e.nativeEvent.pageY) * (ACERCADO - 1));
      },
    });
  }, [ancho, alto, escala, mover, onAcercada]);
  return (
    <VistaConEtiqueta {...gesto.panHandlers} accessible accessibilityRole="image" accessibilityLabel={etiqueta} style={{ width: ancho, height: alto, overflow: "hidden" }}>
      <Animated.Image source={{ uri: fotoEnAncho(imagen, 1600) }} resizeMode="contain" style={{ width: ancho, height: alto, transform: [...mover.getTranslateTransform(), { scale: escala }] }} />
    </VistaConEtiqueta>
  );
}

const estilos = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: color.estructura },
  cabeza: { position: "absolute", left: espacio[4], right: espacio[4], flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cuenta: { color: color.lienzo },
  pie: { position: "absolute", left: 0, right: 0, alignItems: "center" },
});
