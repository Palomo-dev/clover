/**
 * Marco de pantalla: zonas seguras, cabecera, contenido desplazable, dock de vidrio, hoja,
 * diálogo y aviso emergente. Lo visible sale de `@clover/ui-movil`.
 */
import {
  Cabecera as CabeceraBase,
  DesplazableTeclado,
  Dialogo as DialogoBase,
  DockAccion,
  HojaInferior,
  LineaResponsable as LineaBase,
  Notificacion,
  ProveedorTema,
  SobreTeclado,
  Vidrio,
  type DockAccionProps,
} from "@clover/ui-movil";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ComponentType, type ReactNode, type Ref } from "react";
import { BackHandler, Platform, View, type ScrollView, type LayoutChangeEvent, type ScrollViewProps, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TEXTOS } from "../config";
import { useSigueEnEspanol } from "../idiomas";
import { useBarraVisible, useMargenInferior } from "../navegacion/visibilidad";
import { claro, espacio, margen, medida, negativo } from "../tema";
import { Boton } from "./controles";
import type { NombreIcono } from "./Icono";
import { Texto } from "./Texto";

/* ---------- Pantalla ---------- */

/** El dock flota sobre el contenido: avisa su alto para que el contenido deje ese hueco al final. */
const ContextoPie = createContext<{ alto: number; medir: (alto: number) => void }>({ alto: 0, medir: () => undefined });

/** Las pantallas que iOS abre como tarjeta ya empiezan debajo de la barra de estado. */
const ContextoTarjeta = createContext(false);

/** Para las rutas con `presentation: "modal"`. Si es la primera pantalla, iOS la muestra entera. */
export function enTarjeta<P extends object>(Contenido: ComponentType<P>) {
  return function EnTarjeta(props: P) {
    const [tarjeta] = useState(() => Platform.OS === "ios" && router.canGoBack());
    return (
      <ContextoTarjeta.Provider value={tarjeta}>
        <Contenido {...props} />
      </ContextoTarjeta.Provider>
    );
  };
}

export interface PropsPantalla {
  children: ReactNode;
  /** Pantallas en negro (video, cámara, QR a pantalla completa). */
  negativa?: boolean;
  /** Si la pantalla tiene su propia zona inferior (dock o barra de pestañas), no se reserva la inferior. */
  sinZonaInferior?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Contenedor de cada pantalla: barra de estado, zona segura de arriba y fondo de página. */
export function Pantalla({ children, negativa, sinZonaInferior, style, testID }: PropsPantalla) {
  const zonas = useSafeAreaInsets();
  const conBarra = useBarraVisible();
  const [alto, medir] = useState(0);
  const pie = useMemo(() => ({ alto, medir }), [alto]);
  const sigue = useSigueEnEspanol();
  const enTarjetaIos = useContext(ContextoTarjeta);
  const abajo = sinZonaInferior || conBarra ? 0 : zonas.bottom;
  return (
    <ProveedorTema nombre={negativa ? "negativo" : "claro"}>
      <ContextoPie.Provider value={pie}>
        <View
          testID={testID}
          style={[
            {
              flex: 1,
              backgroundColor: negativa ? negativo.fondo : claro.pagina,
              paddingTop: enTarjetaIos ? espacio[3] : zonas.top,
              paddingBottom: abajo,
            },
            style,
          ]}
        >
          <StatusBar style={negativa ? "light" : "dark"} />
          {sigue && !negativa ? (
            <Texto nivel="rotulo" tono="2" style={{ paddingHorizontal: margen, paddingVertical: espacio[1] }}>
              {sigue}
            </Texto>
          ) : null}
          <SobreTeclado libreAbajo={abajo}>{children}</SobreTeclado>
        </View>
      </ContextoPie.Provider>
    </ProveedorTema>
  );
}

/** Hueco que el contenido deja al final para lo que flota abajo: el dock o la barra de pestañas. */
export function useHuecoInferior(): number {
  const inferior = useMargenInferior();
  const barra = useBarraVisible();
  const { alto } = useContext(ContextoPie);
  return alto > 0 ? alto : barra ? inferior : 0;
}

/** Contenido desplazable con los márgenes de la pantalla y el hueco de lo que flota abajo. */
export function Desplazable({ children, contentContainerStyle, ...resto }: ScrollViewProps & { children: ReactNode; ref?: Ref<ComponentRef<typeof ScrollView>> }) {
  const hueco = useHuecoInferior();
  return (
    <DesplazableTeclado
      style={{ flex: 1 }}
      tapado={hueco}
      contentContainerStyle={[{ paddingHorizontal: margen, paddingTop: espacio[2], gap: espacio[6] }, contentContainerStyle, { paddingBottom: hueco + espacio[6] }]}
      {...resto}
    >
      {children}
    </DesplazableTeclado>
  );
}

/* ---------- Cabecera ---------- */

export interface PropsCabecera {
  titulo?: string;
  subtitulo?: string;
  onAtras?: () => void;
  /** «cerrar» en las pantallas que se abren encima. */
  iconoAtras?: "atras" | "cerrar";
  etiquetaAtras?: string;
  /** La firma de Clover, en las raíces de pestaña. */
  marca?: boolean;
  /** Entre volver y el título: el avatar del chat. */
  inicio?: ReactNode;
  acciones?: ReactNode;
  /** Sobre foto o video: cada botón lleva su propio vidrio. */
  transparente?: boolean;
}

export function Cabecera({ onAtras, iconoAtras, etiquetaAtras, marca, ...resto }: PropsCabecera) {
  return <CabeceraBase variante={marca ? "logo" : "titulo"} alVolver={onAtras} iconoVolver={iconoAtras} etiquetaVolver={etiquetaAtras} {...resto} />;
}

/** Título grande de una pantalla, con una frase debajo si hace falta. */
export function TituloGrande({ children, detalle, derecha }: { children: string; detalle?: string; derecha?: ReactNode }) {
  return (
    <View style={{ gap: espacio[2] }}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: espacio[3] }}>
        <Texto nivel="h1" style={{ flex: 1 }}>
          {children}
        </Texto>
        {derecha}
      </View>
      {detalle ? <Texto tono="2">{detalle}</Texto> : null}
    </View>
  );
}

/* ---------- Dock y línea responsable ---------- */

/** Bandeja de vidrio pegada abajo; el contenido pasa por detrás. Los hijos van en columna. */
export function PieFijo({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const inferior = useMargenInferior();
  const { medir } = useContext(ContextoPie);
  useEffect(() => () => medir(0), [medir]);
  return (
    <View onLayout={(e: LayoutChangeEvent) => medir(e.nativeEvent.layout.height)} style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
      <Vidrio modo="claro" forma="bandeja" style={[{ paddingTop: 14, paddingHorizontal: margen, paddingBottom: 14 + inferior, gap: espacio[2] }, style]}>
        {children}
      </Vidrio>
    </View>
  );
}

/** El dock de compra compartido: total, fichas elegidas y uno o dos botones en fila. */
export function Dock(props: Omit<DockAccionProps, "fijo" | "margenInferior">) {
  const inferior = useMargenInferior();
  const { medir } = useContext(ContextoPie);
  useEffect(() => () => medir(0), [medir]);
  return (
    <View
      pointerEvents="box-none"
      onLayout={(e: LayoutChangeEvent) => medir(e.nativeEvent.layout.height)}
      style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}
    >
      <DockAccion {...props} fijo margenInferior={inferior} style={[{ position: "relative" }, props.style]} />
    </View>
  );
}

/** «Juega con responsabilidad · +18 · Aplican condiciones». */
export function LineaResponsable({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <LineaBase testID="linea-responsable">{TEXTOS.responsable}</LineaBase>
    </View>
  );
}

/* ---------- Hoja ---------- */

export interface PropsHoja {
  visible: boolean;
  onCerrar: () => void;
  titulo: string;
  children: ReactNode;
  /** Botones al pie, siempre a la vista. */
  acciones?: ReactNode;
  /** No se puede cerrar (un pago en proceso). */
  bloqueada?: boolean;
  /** Sobre un video que sigue: ocupa poco más de la mitad y no lo oscurece. */
  sobreVideo?: boolean;
  /** La lista del contenido, para llevarla a un punto. */
  lista?: Ref<ComponentRef<typeof ScrollView>>;
  testID?: string;
}

export function Hoja({ visible, onCerrar, ...resto }: PropsHoja) {
  const { bottom } = useSafeAreaInsets();
  return (
    <ProveedorTema nombre="claro">
      <HojaInferior abierta={visible} alCerrar={onCerrar} margenInferior={bottom} {...resto} />
    </ProveedorTema>
  );
}

/* ---------- Diálogo ---------- */

export interface PropsDialogo {
  visible: boolean;
  titulo: string;
  texto?: string;
  children?: ReactNode;
  confirmar: { texto: string; onPress: () => void; peligro?: boolean; /** En Trébol: es la acción de compra de la pantalla. */ compra?: boolean };
  cancelar?: { texto: string; onPress: () => void };
  /** Al tocar fuera o volver atrás. Sin esto vale lo mismo que `cancelar`. */
  onCerrar?: () => void;
}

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
            <Boton bloque variante={confirmar.peligro ? "destructivo" : confirmar.compra ? "compra" : "principal"} onPress={confirmar.onPress}>
              {confirmar.texto}
            </Boton>
            {cancelar ? (
              <Boton bloque variante="secundario" onPress={cancelar.onPress}>
                {cancelar.texto}
              </Boton>
            ) : null}
          </>
        }
      >
        {children}
      </DialogoBase>
    </ProveedorTema>
  );
}

/* ---------- Aviso emergente ---------- */

/** Aviso negro que flota encima del dock o de la barra. Se anuncia al lector de pantalla. */
export function AvisoEmergente({ texto, icono, falla, visible, accion, arriba }: { texto: string; icono?: NombreIcono; /** Algo no salió: sin el visto bueno. */ falla?: boolean; visible: boolean; /** «Deshacer». */ accion?: { texto: string; onPress: () => void }; /** Bajo la cabecera: en el video, abajo taparía la compra y la franja legal. */ arriba?: boolean }) {
  const hueco = useHuecoInferior();
  const { bottom, top } = useSafeAreaInsets();
  if (!visible) return null;
  return (
    <View pointerEvents={accion ? "box-none" : "none"} style={{ position: "absolute", left: margen, right: margen, ...(arriba ? { top: top + medida.areaTactil + espacio[4] } : { bottom: Math.max(hueco, bottom) + espacio[3] }) }}>
      <Notificacion
        icono={falla ? "alerta" : icono}
        /* Sobre un video oscuro, el borde la separa del fondo. */
        style={arriba ? { borderWidth: 1, borderColor: negativo.borde } : undefined}
        accion={
          accion ? (
            <Boton variante="texto" compacto onPress={accion.onPress}>
              {accion.texto}
            </Boton>
          ) : undefined
        }
      >
        {texto}
      </Notificacion>
    </View>
  );
}

/* ---------- Atrás de Android ---------- */

/** Intercepta el botón o gesto atrás de Android. Devuelve true para consumirlo. */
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

