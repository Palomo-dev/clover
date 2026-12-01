/**
 * Marco de pantalla: contenedor con zonas seguras, banda de ensayo, cabecera, pie fijo,
 * línea de juego responsable, hoja inferior, diálogo y aviso emergente.
 */
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  BackHandler,
  KeyboardAvoidingView,
  Modal,
  Platform,
  type GestureResponderEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TEXTOS, configuracion } from "../config";
import { claro, color, esquina, espacio, margen, medida, negativo, sombra } from "../tema";
import { Boton, BotonIcono } from "./controles";
import { Logo } from "./Logo";
import { Icono, type NombreIcono } from "./Icono";
import { ProveedorTema, Texto, useTema } from "./Texto";

/* ---------- Banda de ensayo ---------- */

/** Franjas negras y gris 800 con «ENSAYO» en mono. Texto acordado: «Entorno de ensayo · Ninguna compra es real». */
export function BandaEnsayo() {
  if (!configuracion.ensayo) return null;
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={TEXTOS.ensayo}
      style={{ minHeight: 32, paddingVertical: 6, paddingHorizontal: margen, flexDirection: "row", alignItems: "center", gap: espacio[2], backgroundColor: "#000", overflow: "hidden" }}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {Array.from({ length: 40 }, (_, i) => (
          <View
            key={i}
            style={{ position: "absolute", top: -20, left: i * 20 - 40, width: 10, height: 80, backgroundColor: "#1F1F1F", transform: [{ rotate: "45deg" }] }}
          />
        ))}
      </View>
      <View style={{ paddingHorizontal: 6, paddingVertical: 1, backgroundColor: "#fff", borderTopLeftRadius: 4, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 }}>
        <Texto nivel="datoPie" style={{ color: "#000", letterSpacing: 0.72 }}>
          {TEXTOS.ensayoEtiqueta}
        </Texto>
      </View>
      <Texto nivel="pieFuerte" style={{ color: "#fff", flex: 1 }} numberOfLines={1}>
        {TEXTOS.ensayo.replace("Entorno de ensayo · ", "")}
      </Texto>
    </View>
  );
}

/* ---------- Pantalla ---------- */

export interface PropsPantalla {
  children: ReactNode;
  /** Pantallas en negativo (video, cámara, boleto a pantalla completa). */
  negativa?: boolean;
  /** Si la pantalla tiene su propia zona inferior (pie fijo o barra de pestañas), no se reserva la inferior. */
  sinZonaInferior?: boolean;
  /** Oculta la banda de ensayo (p. ej. C17, que la pinta dentro del video). */
  sinBanda?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Contenedor de cada pantalla: barra de estado, zona segura superior y banda de ensayo. */
export function Pantalla({ children, negativa, sinZonaInferior, sinBanda, style, testID }: PropsPantalla) {
  const zonas = useSafeAreaInsets();
  const tema = negativa ? negativo : claro;
  return (
    <ProveedorTema tema={tema}>
      <View testID={testID} style={[{ flex: 1, backgroundColor: tema.fondo, paddingTop: zonas.top, paddingBottom: sinZonaInferior ? 0 : zonas.bottom }, style]}>
        <StatusBar style={negativa ? "light" : "dark"} />
        {sinBanda ? null : <BandaEnsayo />}
        {children}
      </View>
    </ProveedorTema>
  );
}

/** Contenido desplazable con márgenes de 16 y respiración al final. */
export function Desplazable({ children, contentContainerStyle, ...resto }: ScrollViewProps & { children: ReactNode }) {
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[{ paddingHorizontal: margen, paddingBottom: espacio[6], gap: espacio[5] }, contentContainerStyle]}
      {...resto}
    >
      {children}
    </ScrollView>
  );
}

/* ---------- Cabecera ---------- */

export interface PropsCabecera {
  titulo?: string;
  /** Línea pequeña en mono bajo el título. */
  subtitulo?: string;
  /** Acción de volver: ícono «atras» (o «cerrar» en modales). */
  onAtras?: () => void;
  iconoAtras?: "atras" | "cerrar";
  etiquetaAtras?: string;
  /** Logo a la izquierda (cabeceras de pestaña). */
  marca?: boolean;
  acciones?: ReactNode;
  linea?: boolean;
  transparente?: boolean;
}

/** Cabecera de 56 px: volver, título (16/600) y acciones de 48. */
export function Cabecera({ titulo, subtitulo, onAtras, iconoAtras = "atras", etiquetaAtras, marca, acciones, linea, transparente }: PropsCabecera) {
  const tema = useTema();
  return (
    <View
      style={{
        minHeight: medida.cabeceraAlto,
        flexDirection: "row",
        alignItems: "center",
        gap: espacio[1],
        paddingHorizontal: espacio[1],
        backgroundColor: transparente ? "transparent" : tema.fondo,
        borderBottomWidth: linea ? 1 : 0,
        borderBottomColor: tema.linea,
      }}
    >
      {onAtras ? (
        <BotonIcono icono={iconoAtras} etiqueta={etiquetaAtras ?? (iconoAtras === "cerrar" ? "Cerrar" : "Volver")} onPress={onAtras} />
      ) : null}
      {marca ? (
        <View style={{ marginLeft: espacio[2] }}>
          <LogoCabecera />
        </View>
      ) : null}
      {titulo ? (
        <View style={{ flex: 1, minWidth: 0, paddingLeft: onAtras ? 0 : espacio[3] }}>
          <Texto nivel="cuerpoFuerte" numberOfLines={1} accessibilityRole="header">
            {titulo}
          </Texto>
          {subtitulo ? (
            <Texto nivel="datoPie" tono="2" numberOfLines={1}>
              {subtitulo}
            </Texto>
          ) : null}
        </View>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      {acciones ? <View style={{ flexDirection: "row", alignItems: "center" }}>{acciones}</View> : null}
    </View>
  );
}

/** Cabecera grande de las raíces de pestaña: rótulo opcional y título h1. */
export function CabeceraGrande({ titulo, rotulo, acciones }: { titulo: string; rotulo?: string; acciones?: ReactNode }) {
  return (
    <View style={{ paddingHorizontal: margen, paddingTop: espacio[2], paddingBottom: espacio[4], flexDirection: "row", alignItems: "flex-end", gap: espacio[2] }}>
      <View style={{ flex: 1 }}>
        {rotulo ? (
          <Texto nivel="rotulo" tono="2" style={{ marginBottom: espacio[1] }}>
            {rotulo}
          </Texto>
        ) : null}
        <Texto nivel="h1">{titulo}</Texto>
      </View>
      {acciones}
    </View>
  );
}

function LogoCabecera() {
  const tema = useTema();
  return <Logo nombre={tema.fondo === claro.fondo ? "horizontal_positivo_sinfondo" : "horizontal_negativo_sinfondo"} ancho={112} />;
}

/* ---------- Pie fijo y línea responsable ---------- */

/** Pie fijo con borde superior; reserva la zona segura inferior. */
/** `enPestanas`: dentro de una pestaña la barra ya cubre la zona segura inferior. */
export function PieFijo({ children, style, enPestanas }: { children: ReactNode; style?: StyleProp<ViewStyle>; enPestanas?: boolean }) {
  const tema = useTema();
  const zonas = useSafeAreaInsets();
  return (
    <View
      style={[
        {
          borderTopWidth: 1,
          borderTopColor: tema.linea,
          backgroundColor: tema.fondo,
          paddingHorizontal: margen,
          paddingTop: espacio[3],
          paddingBottom: enPestanas ? espacio[3] : Math.max(zonas.bottom, espacio[3]),
          gap: espacio[2],
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** «Juega con responsabilidad · +18 · Aplican condiciones» (mono 12, centrada). */
export function LineaResponsable({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <Texto nivel="datoPie" tono="2" alineacion="center" testID="linea-responsable">
        {TEXTOS.responsable}
      </Texto>
    </View>
  );
}

/* ---------- Hoja inferior ---------- */

export interface PropsHoja {
  visible: boolean;
  onCerrar: () => void;
  titulo?: string;
  children: ReactNode;
  /** No se puede cerrar arrastrando ni tocando el velo (p. ej. pago en proceso). */
  bloqueada?: boolean;
  /** Rótulo superior (p. ej. «Pasarela de pagos»). */
  rotulo?: string;
  testID?: string;
}

/** Hoja inferior con velo al 48 %, asa de 40 × 4, esquina ganadora y cierre al arrastrar hacia abajo. */
export function Hoja({ visible, onCerrar, titulo, children, bloqueada, rotulo, testID }: PropsHoja) {
  const zonas = useSafeAreaInsets();
  const [desplazamiento] = useState(() => new Animated.Value(0));
  const inicioY = useRef(0);
  /* Arrastre del asa: responder táctil simple, sin PanResponder. */
  const arrastre = bloqueada
    ? {}
    : {
        onStartShouldSetResponder: () => true,
        onResponderGrant: (e: GestureResponderEvent) => {
          inicioY.current = e.nativeEvent.pageY;
        },
        onResponderMove: (e: GestureResponderEvent) => desplazamiento.setValue(Math.max(0, e.nativeEvent.pageY - inicioY.current)),
        onResponderRelease: (e: GestureResponderEvent) => {
          if (e.nativeEvent.pageY - inicioY.current > 120) onCerrar();
          Animated.spring(desplazamiento, { toValue: 0, useNativeDriver: true }).start();
        },
      };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => (bloqueada ? undefined : onCerrar())} statusBarTranslucent>
      <ProveedorTema tema={claro}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
          <View style={{ flex: 1, justifyContent: "flex-end" }}>
            <Pressable
              style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.48)" }]}
              onPress={bloqueada ? undefined : onCerrar}
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
              importantForAccessibility={bloqueada ? "no" : "yes"}
            />
            <Animated.View
              testID={testID}
              accessibilityViewIsModal
              style={[
                {
                  backgroundColor: color.papel,
                  ...esquina.l,
                  borderBottomLeftRadius: 0,
                  borderBottomRightRadius: 0,
                  paddingHorizontal: margen,
                  paddingTop: espacio[3],
                  paddingBottom: espacio[4] + Math.max(zonas.bottom, 20),
                  gap: espacio[4],
                  maxHeight: "92%",
                  transform: [{ translateY: desplazamiento }],
                },
                sombra[2],
              ]}
            >
              <View {...arrastre} accessibilityLabel={bloqueada ? undefined : "Arrastra hacia abajo para cerrar"} style={{ alignItems: "center", paddingBottom: espacio[1], marginTop: -espacio[3], paddingTop: espacio[3] }}>
                <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: color.neutro[300] }} />
              </View>
              {rotulo ? (
                <Texto nivel="rotulo" tono="2">
                  {rotulo}
                </Texto>
              ) : null}
              {titulo ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
                  <Texto nivel="h3" style={{ flex: 1 }} accessibilityRole="header">
                    {titulo}
                  </Texto>
                  {bloqueada ? null : <BotonIcono icono="cerrar" etiqueta="Cerrar" onPress={onCerrar} style={{ marginRight: -12 }} />}
                </View>
              ) : null}
              <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: espacio[4] }}>
                {children}
              </ScrollView>
            </Animated.View>
          </View>
        </KeyboardAvoidingView>
      </ProveedorTema>
    </Modal>
  );
}

/* ---------- Diálogo ---------- */

export interface PropsDialogo {
  visible: boolean;
  titulo: string;
  texto?: string;
  children?: ReactNode;
  confirmar: { texto: string; onPress: () => void; peligro?: boolean };
  cancelar?: { texto: string; onPress: () => void };
}

/** Diálogo centrado de Clover (igual en iOS y Android; solo los de permisos son del sistema). */
export function Dialogo({ visible, titulo, texto, children, confirmar, cancelar }: PropsDialogo) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={cancelar?.onPress} statusBarTranslucent>
      <ProveedorTema tema={claro}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.48)", justifyContent: "center", padding: margen }}>
          <View accessibilityViewIsModal accessibilityRole="alert" style={[{ backgroundColor: color.papel, ...esquina.l, padding: espacio[5], gap: espacio[4] }, sombra[2]]}>
            <Texto nivel="h3">{titulo}</Texto>
            {texto ? <Texto tono="2">{texto}</Texto> : null}
            {children}
            <View style={{ gap: espacio[2] }}>
              <BotonDialogo {...confirmar} principal />
              {cancelar ? <BotonDialogo {...cancelar} /> : null}
            </View>
          </View>
        </View>
      </ProveedorTema>
    </Modal>
  );
}

function BotonDialogo({ texto, onPress, principal }: { texto: string; onPress: () => void; principal?: boolean; peligro?: boolean }) {
  return (
    <Boton variante={principal ? "principal" : "secundario"} bloque onPress={onPress}>
      {texto}
    </Boton>
  );
}

/* ---------- Aviso emergente ---------- */

/** Aviso emergente negro con ícono verde (cl-toast). Se anuncia al lector de pantalla. */
export function AvisoEmergente({ texto, icono = "check-circulo", visible }: { texto: string; icono?: NombreIcono; visible: boolean }) {
  const zonas = useSafeAreaInsets();
  if (!visible) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[
        {
          position: "absolute",
          left: margen,
          right: margen,
          bottom: zonas.bottom + medida.tabbarAlto + espacio[3],
          flexDirection: "row",
          alignItems: "center",
          gap: espacio[3],
          paddingVertical: espacio[3],
          paddingHorizontal: espacio[4],
          backgroundColor: "#000",
          ...esquina.m,
        },
        sombra[2],
      ]}
    >
      <Icono nombre={icono} tamano={20} color={color.verdeTrebol} />
      <Texto style={{ color: "#fff", flex: 1 }}>{texto}</Texto>
    </View>
  );
}

/* ---------- Atrás de Android ---------- */

/**
 * Intercepta el botón o gesto atrás de Android. Devuelve true para consumirlo.
 * Úsalo en C5 (paso anterior), C6 con pasarela, C13 enviando, C27/C29 con datos y C31 pagando.
 */
export function useAtrasAndroid(manejar: () => boolean, activo = true) {
  const ref = useRef(manejar);
  useEffect(() => {
    ref.current = manejar;
  });
  useEffect(() => {
    if (!activo || Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => ref.current());
    return () => sub.remove();
  }, [activo]);
}
