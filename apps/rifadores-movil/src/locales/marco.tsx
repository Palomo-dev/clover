/**
 * Marco de pantalla nativo: cabecera de 56 px, contenido desplazable con «arrastrar para
 * actualizar», barra de acción fija sobre la zona segura, hoja inferior con asa y banda de ensayo.
 */
import { router } from "expo-router";
import { type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { configuracion } from "../datos/repositorio";
import { claro, color, espacio, margen, medida, sombra } from "../tema";
import { BotonIcono } from "./controles";
import { Texto } from "./Texto";

// ---------------------------------------------------------------- Cabecera

export interface PropsCabecera {
  titulo?: string;
  /** Muestra «atrás» (por defecto, si hay a dónde volver). */
  atras?: boolean | (() => void);
  /** «cerrar» en lugar de «atrás» (pantallas modales y pasos). */
  cerrar?: () => void;
  acciones?: ReactNode;
  sobreTinta?: boolean;
  linea?: boolean;
  /** Texto bajo el título (p. ej. «Paso 2 de 6»). */
  subtitulo?: string;
  /** Subtítulo en Geist Mono (cuentas como «1 de 4»). */
  subtituloMono?: boolean;
  /** Título de pantalla raíz en 28 px (R22 «Mensajes»). */
  grande?: boolean;
}

export function Cabecera({ titulo, atras = true, cerrar, acciones, sobreTinta, linea, subtitulo, subtituloMono, grande }: PropsCabecera) {
  const volver = typeof atras === "function" ? atras : () => (router.canGoBack() ? router.back() : router.replace("/"));
  return (
    <View
      style={[
        estilos.cabecera,
        { backgroundColor: sobreTinta ? color.tinta : color.papel },
        linea && { borderBottomWidth: 1, borderBottomColor: sobreTinta ? color.neutro[800] : claro.linea },
      ]}
    >
      <View style={estilos.cabeceraIzq}>
        {cerrar ? (
          <BotonIcono icono="cerrar" etiqueta="Cerrar" onPress={cerrar} sobreTinta={sobreTinta} />
        ) : atras ? (
          <BotonIcono icono="atras" etiqueta="Volver" onPress={volver} sobreTinta={sobreTinta} />
        ) : null}
      </View>
      <View style={{ flex: 1, minWidth: 0, paddingLeft: cerrar || atras ? 0 : espacio[3] }}>
        {titulo ? (
          <Texto nivel={grande ? "h2" : "cuerpoFuerte"} tono={sobreTinta ? "sobreTinta" : "primario"} numberOfLines={1} accessibilityRole="header">
            {titulo}
          </Texto>
        ) : null}
        {subtitulo ? (
          <Texto nivel="pie" mono={subtituloMono} tono={sobreTinta ? "sobreTinta2" : "secundario"} numberOfLines={1}>
            {subtitulo}
          </Texto>
        ) : null}
      </View>
      <View style={[estilos.cabeceraLado, { justifyContent: "flex-end" }]}>{acciones}</View>
    </View>
  );
}

// ---------------------------------------------------------------- Pantalla

export interface PropsPantalla {
  children: ReactNode;
  cabecera?: PropsCabecera | false;
  /** Barra de acción fija abajo (botones principales). */
  accion?: ReactNode;
  /** Arrastrar para actualizar. */
  onActualizar?: () => void;
  actualizando?: boolean;
  /** Fondo negro (R1 arriba, cámara). */
  sobreTinta?: boolean;
  /** Sin ScrollView (chat, cámara). */
  fija?: boolean;
  /** La pantalla tiene la barra de pestañas debajo: no suma la zona segura inferior. */
  conPestanas?: boolean;
  contenidoStyle?: StyleProp<ViewStyle>;
  scrollProps?: ScrollViewProps;
}

export function Pantalla({
  children,
  cabecera = {},
  accion,
  onActualizar,
  actualizando = false,
  sobreTinta,
  fija,
  conPestanas,
  contenidoStyle,
  scrollProps,
}: PropsPantalla) {
  const zona = useSafeAreaInsets();
  const fondo = sobreTinta ? color.tinta : color.papel;
  const inferior = conPestanas ? 0 : zona.bottom;
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: fondo }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={{ paddingTop: zona.top, backgroundColor: cabecera && cabecera.sobreTinta ? color.tinta : fondo }}>
        {configuracion.ensayo ? <BandaEnsayo /> : null}
        {cabecera ? <Cabecera sobreTinta={sobreTinta} {...cabecera} /> : null}
      </View>
      {fija ? (
        <View style={[{ flex: 1 }, contenidoStyle]}>{children}</View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[estilos.contenido, !accion && { paddingBottom: espacio[6] + inferior }, contenidoStyle]}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onActualizar ? <RefreshControl refreshing={actualizando} onRefresh={onActualizar} tintColor={sobreTinta ? color.papel : color.tinta} /> : undefined
          }
          {...scrollProps}
        >
          {children}
        </ScrollView>
      )}
      {accion ? <BarraAccion inferior={inferior}>{accion}</BarraAccion> : null}
    </KeyboardAvoidingView>
  );
}

export function BarraAccion({ children, inferior = 0 }: { children: ReactNode; inferior?: number }) {
  return <View style={[estilos.barraAccion, { paddingBottom: espacio[3] + inferior }]}>{children}</View>;
}

// ---------------------------------------------------------------- Hoja inferior

export interface PropsHoja {
  visible: boolean;
  onCerrar: () => void;
  titulo?: string;
  children: ReactNode;
  /** Botones fijos al pie de la hoja. */
  accion?: ReactNode;
  alta?: boolean;
  /** Sin la X de cerrar (se cierra con el velo, el asa o un botón propio). */
  sinCerrar?: boolean;
}

/** Hoja inferior con asa, velo y cierre por toque fuera o botón atrás de Android. */
export function Hoja({ visible, onCerrar, titulo, children, accion, alta, sinCerrar }: PropsHoja) {
  const zona = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCerrar} statusBarTranslucent>
      <KeyboardAvoidingView style={estilos.hojaRaiz} behavior={Platform.OS === "ios" ? "padding" : undefined} enabled={Platform.OS === "ios"}>
        <Pressable style={estilos.velo} onPress={onCerrar} accessibilityRole="button" accessibilityLabel="Cerrar la hoja" />
        <View
          style={[estilos.hoja, alta && { minHeight: "85%" }, { paddingBottom: espacio[4] + zona.bottom }]}
          accessibilityViewIsModal
        >
          <View style={estilos.asa} importantForAccessibility="no" />
          {titulo ? (
            <View style={estilos.hojaCabeza}>
              <Texto nivel="h3" style={{ flex: 1 }}>
                {titulo}
              </Texto>
              {sinCerrar ? null : <BotonIcono icono="cerrar" etiqueta="Cerrar" onPress={onCerrar} />}
            </View>
          ) : null}
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: espacio[4], paddingBottom: espacio[2] }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {accion ? <View style={{ gap: espacio[2], paddingTop: espacio[3] }}>{accion}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------------------------------------------------------------- Banda de ensayo

export function BandaEnsayo() {
  return (
    <View style={estilos.banda} accessibilityRole="text" accessibilityLabel="Entorno de ensayo. Ninguna compra es real.">
      <View style={estilos.bandaRotulo}>
        <Texto nivel="pie" mono style={{ color: color.tinta }}>
          ENSAYO
        </Texto>
      </View>
      <Texto nivel="pie" tono="sobreTinta" numberOfLines={1}>
        Entorno de ensayo · Ninguna compra es real
      </Texto>
    </View>
  );
}

// ---------------------------------------------------------------- Barra de pasos

/** Barra segmentada de pasos (asistente de crear rifa): «Paso 2 de 6 · Números y precio». */
export function BarraPasos({ actual, total, nombre }: { actual: number; total: number; nombre: string }) {
  return (
    <View style={{ gap: espacio[2] }} accessible accessibilityLabel={`Paso ${actual} de ${total}: ${nombre}`}>
      <View style={{ flexDirection: "row", gap: 4 }}>
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 2,
              backgroundColor: i < actual - 1 ? color.verdeTrebol : i === actual - 1 ? color.tinta : claro.superficie2,
            }}
          />
        ))}
      </View>
      <Texto nivel="pie" tono="secundario">
        Paso <Texto nivel="pie" mono tono="secundario">{actual}</Texto> de <Texto nivel="pie" mono tono="secundario">{total}</Texto> · {nombre}
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  cabecera: { height: medida.cabeceraAlto, flexDirection: "row", alignItems: "center", paddingHorizontal: 4 },
  cabeceraIzq: { flexDirection: "row", alignItems: "center" },
  cabeceraLado: { flexDirection: "row", alignItems: "center" },
  contenido: { paddingHorizontal: margen, paddingTop: espacio[2], gap: espacio[5] },
  barraAccion: {
    paddingHorizontal: margen,
    paddingTop: espacio[3],
    gap: espacio[2],
    backgroundColor: color.papel,
    borderTopWidth: 1,
    borderTopColor: claro.linea,
  },
  hojaRaiz: { flex: 1, justifyContent: "flex-end" },
  velo: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.48)" },
  hoja: {
    backgroundColor: color.papel,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 0,
    paddingHorizontal: margen,
    paddingTop: espacio[2],
    maxHeight: "92%",
    ...sombra[2],
  },
  asa: { alignSelf: "center", width: 36, height: 5, borderRadius: 3, backgroundColor: color.neutro[300], marginBottom: espacio[2] },
  hojaCabeza: { flexDirection: "row", alignItems: "center", marginBottom: espacio[2] },
  banda: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[2],
    backgroundColor: color.neutro[800],
    paddingHorizontal: margen,
    paddingVertical: 6,
  },
  bandaRotulo: { backgroundColor: color.papel, paddingHorizontal: 6, borderRadius: 2 },
});
