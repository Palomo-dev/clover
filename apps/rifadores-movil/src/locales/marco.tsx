/**
 * Marco de pantalla: zonas seguras, cabecera, contenido desplazable, dock de vidrio, hoja, diálogo y
 * aviso emergente. Lo visible sale de `@clover/ui-movil`.
 */
import {
  BarraPasos as BarraPasosBase,
  Cabecera as CabeceraBase,
  DesplazableTeclado,
  Dialogo as DialogoBase,
  HojaInferior,
  LineaResponsable,
  Notificacion,
  ProveedorTema,
  SobreTeclado,
  Vidrio,
} from "@clover/ui-movil";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  RefreshControl,
  View,
  type LayoutChangeEvent,
  type ScrollView,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { VistaConEtiqueta } from "@clover/ui-movil";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMargenInferior } from "../navegacion/visibilidad";
import { claro, espacio, margen, negativo } from "../tema";
import { Boton } from "./controles";
import type { NombreIcono } from "./Icono";
import { Texto } from "./Texto";

export { LineaResponsable, Vidrio };

/* ---------- Lo que flota abajo ---------- */

/** El dock flota sobre el contenido: avisa su alto para que el contenido deje ese hueco al final. */
const ContextoDock = createContext<{ alto: number; medir: (alto: number) => void }>({ alto: 0, medir: () => undefined });

/** Pon el contenido y su `BarraAccion` dentro cuando la pantalla no usa `Pantalla` (cámara, video, chat). */
export function ProveedorDock({ children }: { children: ReactNode }) {
  const [alto, medir] = useState(0);
  const valor = useMemo(() => ({ alto, medir }), [alto]);
  return <ContextoDock.Provider value={valor}>{children}</ContextoDock.Provider>;
}

/** Hueco que el contenido deja al final para lo que flota: el dock, la barra de pestañas o la zona segura. */
export function useHuecoInferior(): number {
  const inferior = useMargenInferior();
  const { alto } = useContext(ContextoDock);
  return alto > 0 ? alto : inferior;
}

/** Dock: bandeja de vidrio pegada abajo; el contenido pasa por detrás. Los hijos van en columna. */
export function BarraAccion({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const inferior = useMargenInferior();
  const { medir } = useContext(ContextoDock);
  useEffect(() => () => medir(0), [medir]);
  return (
    <View onLayout={(e: LayoutChangeEvent) => medir(e.nativeEvent.layout.height)} style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
      <Vidrio modo="claro" forma="bandeja" style={[{ paddingTop: 14, paddingHorizontal: margen, paddingBottom: 14 + inferior, gap: espacio[2] }, style]}>
        {children}
      </Vidrio>
    </View>
  );
}

/** Dock con una cifra a la izquierda («$ 6.400.000», «Pagas ahora») y el botón a la derecha. */
export function DockConCifra({ cifra, detalle, children }: { cifra: string; detalle: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
      <VistaConEtiqueta style={{ flex: 1, minWidth: 0 }} accessible accessibilityLabel={`${detalle}: ${cifra}`}>
        <Texto nivel="h3" accessibilityRole="text" numberOfLines={1} adjustsFontSizeToFit>
          {cifra}
        </Texto>
        <Texto nivel="rotulo" tono="verde">
          {detalle}
        </Texto>
      </VistaConEtiqueta>
      {children}
    </View>
  );
}

/* ---------- Cabecera ---------- */

export interface PropsCabecera {
  titulo?: string;
  /** Muestra «atrás» (por defecto, si hay a dónde volver). */
  atras?: boolean | (() => void);
  /** «cerrar» en lugar de «atrás» (pantallas modales y pasos). */
  cerrar?: () => void;
  /** Entre volver y el título: el avatar del chat. */
  inicio?: ReactNode;
  acciones?: ReactNode;
  sobreTinta?: boolean;
  subtitulo?: string;
  verificado?: boolean;
  /** Título de pantalla raíz: 34 en la familia de marca, sin botón de volver. */
  grande?: boolean;
  /** La firma de Clover, en Inicio. */
  marca?: boolean;
}

export function Cabecera({ titulo, atras = true, cerrar, acciones, inicio, sobreTinta, subtitulo, verificado, grande, marca }: PropsCabecera) {
  const volver = typeof atras === "function" ? atras : () => (router.canGoBack() ? router.back() : router.replace("/"));
  if (grande) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 60, paddingHorizontal: margen, paddingTop: espacio[2], paddingBottom: espacio[2] }}>
        <Texto nivel="h1" style={{ flex: 1 }}>
          {titulo}
        </Texto>
        {acciones ? <View style={{ flexDirection: "row", gap: espacio[2] }}>{acciones}</View> : null}
      </View>
    );
  }
  const cabecera = (
    <CabeceraBase
      variante={marca ? "logo" : "titulo"}
      titulo={titulo}
      subtitulo={subtitulo}
      verificado={verificado}
      alVolver={cerrar ?? (atras ? volver : undefined)}
      iconoVolver={cerrar ? "cerrar" : "atras"}
      inicio={inicio}
      acciones={acciones}
    />
  );
  return sobreTinta ? <ProveedorTema nombre="negativo">{cabecera}</ProveedorTema> : cabecera;
}

/* ---------- Pantalla ---------- */

export interface PropsPantalla {
  children: ReactNode;
  cabecera?: PropsCabecera | false;
  /** Lo que va en el dock (los botones principales). */
  accion?: ReactNode;
  /** Arrastrar para actualizar. */
  onActualizar?: () => void;
  actualizando?: boolean;
  /** En negro: cámara y video. */
  sobreTinta?: boolean;
  /** Sin desplazamiento (chat, cámara): el contenido deja su hueco con `useHuecoInferior()`. */
  fija?: boolean;
  /** Fijo entre la cabecera y el contenido: la barra de pasos, los chips. */
  bajoCabecera?: ReactNode;
  /** Flota sobre el contenido, encima del dock (un `AvisoEmergente`). */
  encima?: ReactNode;
  contenidoStyle?: StyleProp<ViewStyle>;
  scrollProps?: ScrollViewProps & { ref?: React.Ref<React.ComponentRef<typeof ScrollView>> };
  testID?: string;
}

export function Pantalla(props: PropsPantalla) {
  return (
    <ProveedorTema nombre={props.sobreTinta ? "negativo" : "claro"}>
      <ProveedorDock>
        <Marco {...props} />
      </ProveedorDock>
    </ProveedorTema>
  );
}

function Marco(props: PropsPantalla) {
  const zona = useSafeAreaInsets();
  return (
    <View testID={props.testID} style={{ flex: 1, backgroundColor: props.sobreTinta ? negativo.fondo : claro.pagina, paddingTop: zona.top }}>
      <StatusBar style={props.sobreTinta ? "light" : "dark"} />
      <SobreTeclado>
        <Cuerpo {...props} />
      </SobreTeclado>
    </View>
  );
}

function Cuerpo({ children, cabecera = {}, accion, onActualizar, actualizando = false, sobreTinta, fija, bajoCabecera, encima, contenidoStyle, scrollProps }: PropsPantalla) {
  const hueco = useHuecoInferior();
  return (
    <>
      {cabecera ? <Cabecera {...cabecera} /> : null}
      {bajoCabecera ? <View style={{ paddingHorizontal: margen, paddingTop: espacio[1], paddingBottom: espacio[2] }}>{bajoCabecera}</View> : null}
      {fija ? (
        <View style={[{ flex: 1 }, contenidoStyle]}>{children}</View>
      ) : (
        <DesplazableTeclado
          style={{ flex: 1 }}
          tapado={hueco}
          refreshControl={onActualizar ? <RefreshControl refreshing={actualizando} onRefresh={onActualizar} tintColor={sobreTinta ? negativo.texto : claro.texto} /> : undefined}
          {...scrollProps}
          contentContainerStyle={[{ flexGrow: 1, paddingHorizontal: margen, paddingTop: espacio[2], gap: espacio[5] }, contenidoStyle, { paddingBottom: hueco + espacio[6] }]}
        >
          {children}
        </DesplazableTeclado>
      )}
      {encima}
      {accion ? <BarraAccion>{accion}</BarraAccion> : null}
    </>
  );
}

/** Título grande de una pantalla, con una frase debajo si hace falta. */
export function TituloGrande({ children, detalle, derecha }: { children: string; detalle?: string; derecha?: ReactNode }) {
  return (
    <View style={{ gap: espacio[1] }}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: espacio[3] }}>
        <Texto nivel="h1" style={{ flex: 1 }}>
          {children}
        </Texto>
        {derecha}
      </View>
      {detalle ? <Texto tono="secundario">{detalle}</Texto> : null}
    </View>
  );
}

/* ---------- Hoja y diálogo ---------- */

export interface PropsHoja {
  visible: boolean;
  onCerrar: () => void;
  titulo?: string;
  children?: ReactNode;
  /** Botones al pie, siempre a la vista. */
  accion?: ReactNode;
  /** No se puede cerrar mientras algo termina (un pago, la sesión reemplazada). */
  bloqueada?: boolean;
  testID?: string;
}

export function Hoja({ visible, onCerrar, titulo = "", accion, ...resto }: PropsHoja) {
  const { bottom } = useSafeAreaInsets();
  return (
    <ProveedorTema nombre="claro">
      <HojaInferior abierta={visible} alCerrar={onCerrar} titulo={titulo} acciones={accion} margenInferior={bottom} {...resto} />
    </ProveedorTema>
  );
}

export interface PropsDialogo {
  visible: boolean;
  titulo: string;
  texto?: string;
  children?: ReactNode;
  confirmar: { texto: string; onPress: () => void; peligro?: boolean };
  cancelar?: { texto: string; onPress: () => void };
  /** Al tocar fuera o volver atrás. Sin esto vale lo mismo que `cancelar`. */
  onCerrar?: () => void;
}

/** Para confirmar algo destructivo, un pago o una publicación. */
export function Dialogo({ visible, titulo, texto, children, confirmar, cancelar, onCerrar }: PropsDialogo) {
  return (
    <ProveedorTema nombre="claro">
      <DialogoBase
        abierto={visible}
        alCerrar={onCerrar ?? cancelar?.onPress ?? confirmar.onPress}
        titulo={titulo}
        descripcion={texto}
        conCerrar={false}
        cerrarConVelo={Boolean(cancelar)}
        acciones={
          <>
            <Boton bloque variante={confirmar.peligro ? "destructivo" : "primario"} texto={confirmar.texto} onPress={confirmar.onPress} />
            {cancelar ? <Boton bloque variante="secundario" texto={cancelar.texto} onPress={cancelar.onPress} /> : null}
          </>
        }
      >
        {children}
      </DialogoBase>
    </ProveedorTema>
  );
}

/** Aviso negro que flota encima del dock o de la barra. Va en `encima` de `Pantalla`. */
export function AvisoEmergente({ texto, icono, visible, accion, alCerrar }: { texto: string; icono?: NombreIcono; visible: boolean; accion?: ReactNode; alCerrar?: () => void }) {
  const hueco = useHuecoInferior();
  if (!visible) return null;
  return (
    <View pointerEvents={accion || alCerrar ? "box-none" : "none"} style={{ position: "absolute", left: margen, right: margen, bottom: hueco + espacio[3] }}>
      <Notificacion icono={icono} accion={accion} alCerrar={alCerrar}>
        {texto}
      </Notificacion>
    </View>
  );
}

/* ---------- Pasos ---------- */

/** «Paso 2 de 6 · Números y precio», con lo que va a la derecha («Guardado 09:41»). */
export function BarraPasos({ actual, total, nombre, derecha = "" }: { actual: number; total: number; nombre: string; derecha?: string }) {
  return <BarraPasosBase actual={actual} total={total} titulo={nombre} nota={derecha} />;
}
