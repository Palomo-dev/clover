import { useRef, useState, type ComponentRef, type ReactNode, type Ref } from "react";
import { Animated, Keyboard, Platform, StyleSheet, useWindowDimensions, View, type GestureResponderEvent, type ScrollView } from "react-native";
import { espacio, medida, radio, sombra } from "@clover/tokens";
import { BotonIcono } from "../base/BotonIcono";
import { Texto } from "../base/Texto";
import { estiloFamilia } from "../base/tipografia";
import { useTema } from "../base/tema";
import { useEtiqueta } from "../base/traduccion";
import { DesplazableTeclado } from "../teclado/DesplazableTeclado";
import { SobreTeclado, useTecladoAbierto } from "../teclado/SobreTeclado";
import { Velo } from "./Velo";

export interface HojaInferiorProps {
  abierta: boolean;
  alCerrar: () => void;
  titulo: string;
  children?: ReactNode;
  /** Botones al pie. Pásalos con `bloque`: van a todo el ancho. */
  acciones?: ReactNode;
  /** Añadido móvil: algo al lado del título (p. ej. la cuenta regresiva). */
  extra?: ReactNode;
  /** Margen inferior seguro (pásale `useSafeAreaInsets().bottom`). */
  margenInferior?: number;
  /** Tocar el velo cierra (por defecto sí). */
  cerrarConVelo?: boolean;
  /** Añadido móvil: no se puede cerrar mientras algo termina (un pago en proceso). */
  bloqueada?: boolean;
  /** Añadido móvil: va sobre un video que sigue. Ocupa poco más de la mitad y no lo oscurece. */
  sobreVideo?: boolean;
  /** Añadido móvil: la lista del contenido, para llevarla a un punto. */
  lista?: Ref<ComponentRef<typeof ScrollView>>;
  testID?: string;
}

/** Cuánto hay que arrastrar la manija para que la hoja se cierre. */
const ARRASTRE_CIERRA = 120;
/** Lo mínimo para que se vean dos filas de números sobre el pie. */
const ALTO_SOBRE_VIDEO = 480;

/** Hoja que sube desde abajo (equivale a cl-hoja dentro de cl-velo): radio 32 arriba y manija. */
export function HojaInferior({
  abierta,
  alCerrar,
  titulo,
  children,
  acciones,
  extra,
  margenInferior = 0,
  cerrarConVelo = true,
  bloqueada = false,
  sobreVideo = false,
  lista,
  testID,
}: HojaInferiorProps) {
  const tema = useTema();
  const { height } = useWindowDimensions();
  const decir = useEtiqueta();
  const y = useState(() => new Animated.Value(0))[0];
  const inicio = useRef(0);
  const cerrar = () => {
    if (!bloqueada) alCerrar();
  };
  const arrastre = bloqueada
    ? null
    : {
        onStartShouldSetResponder: () => true,
        onResponderGrant: (e: GestureResponderEvent) => {
          inicio.current = e.nativeEvent.pageY;
        },
        onResponderMove: (e: GestureResponderEvent) => y.setValue(Math.max(0, e.nativeEvent.pageY - inicio.current)),
        onResponderRelease: (e: GestureResponderEvent) => {
          if (e.nativeEvent.pageY - inicio.current > ARRASTRE_CIERRA) alCerrar();
          y.setValue(0);
        },
        onResponderTerminate: () => y.setValue(0),
      };
  return (
    <Velo abierto={abierta} alCerrar={cerrar} alineacion="flex-end" cerrarConVelo={cerrarConVelo && !bloqueada} sobreVideo={sobreVideo}>
      <SobreTeclado pointerEvents="box-none" style={estilos.teclado}>
      <Animated.View
        testID={testID}
        role="dialog"
        aria-modal
        accessibilityLabel={decir(titulo)}
        accessibilityViewIsModal
        style={[
          estilos.hoja,
          sombra.capa,
          // En puntos y no en porcentaje: con el teclado abierto la hoja no se encoge a la mitad de lo que queda.
          sobreVideo ? { maxHeight: Math.max(ALTO_SOBRE_VIDEO, Math.round(height * 0.6)), flexShrink: 1 } : null,
          { backgroundColor: tema.fondo, transform: [{ translateY: y }] },
        ]}
      >
        {/* El teclado de iPhone tiene las esquinas redondas y deja ver detrás: la hoja sigue por debajo de él. */}
        {Platform.OS === "ios" ? <View pointerEvents="none" testID="hoja-bajo-teclado" style={[estilos.bajoTeclado, { backgroundColor: tema.fondo }]} /> : null}
        <View {...arrastre} style={estilos.agarre}>
          <View style={[estilos.asa, { backgroundColor: tema.texto }]} />
        </View>
        {/* Los teclados de números no traen cómo cerrarse: se guardan al tocar fuera del campo. */}
        <View style={estilos.cabeza} onStartShouldSetResponder={() => true} onResponderRelease={() => Keyboard.dismiss()}>
          <Texto nivel="h2" style={[estiloFamilia(800, "marca"), estilos.titulo]}>
            {titulo}
          </Texto>
          {extra}
          {bloqueada ? null : <BotonIcono icono="cerrar" etiqueta="Cerrar" onPress={alCerrar} style={estilos.cerrar} />}
        </View>
        <DesplazableTeclado ref={lista} style={estilos.cuerpo} contentContainerStyle={{ gap: espacio[4], paddingBottom: 2 }} bounces={false}>
          {children}
        </DesplazableTeclado>
        {acciones ? <View style={{ gap: espacio[3] }}>{acciones}</View> : null}
        <PieHoja margenInferior={margenInferior} />
      </Animated.View>
      </SobreTeclado>
    </Velo>
  );
}

/** El aire de abajo; con el teclado abierto sobra la zona segura. */
function PieHoja({ margenInferior }: { margenInferior: number }) {
  const conTeclado = useTecladoAbierto();
  return <View style={{ height: conTeclado ? 0 : margenInferior }} />;
}

const estilos = StyleSheet.create({
  hoja: {
    maxHeight: "88%",
    width: "100%",
    maxWidth: medida.mesaMovil * 1.5,
    alignSelf: "center",
    gap: espacio[4],
    paddingHorizontal: medida.margenMovil,
    borderTopLeftRadius: radio.hoja,
    borderTopRightRadius: radio.hoja,
  },
  bajoTeclado: { position: "absolute", top: "100%", left: 0, right: 0, height: 600 },
  teclado: { flex: 1, justifyContent: "flex-end" },
  // La manija se ve pequeña y se agarra en 28 de alto.
  agarre: { height: 28, marginBottom: -espacio[3], alignItems: "center", paddingTop: espacio[2] },
  asa: { width: 40, height: 5, borderRadius: 3, opacity: 0.22 },
  cabeza: { flexDirection: "row", alignItems: "center", gap: espacio[3] },
  titulo: { flex: 1 },
  cerrar: { marginRight: -espacio[3] },
  cuerpo: { flexGrow: 0 },
});
