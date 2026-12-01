import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { color, espacio, medida, radio, sombra } from "@clover/tokens";
import { BotonIcono } from "../base/BotonIcono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { Velo } from "./Velo";

export interface HojaInferiorProps {
  abierta: boolean;
  alCerrar: () => void;
  titulo: string;
  children?: ReactNode;
  /** Botones al pie (p. ej. Boton compra en bloque). */
  acciones?: ReactNode;
  /** Añadido móvil: algo al lado del título (p. ej. la cuenta regresiva). */
  extra?: ReactNode;
  /** Margen inferior seguro (pásale `useSafeAreaInsets().bottom`). */
  margenInferior?: number;
  /** Tocar el velo cierra (por defecto sí). */
  cerrarConVelo?: boolean;
  testID?: string;
}

/** Hoja que sube desde abajo (equivale a cl-hoja dentro de cl-velo). */
export function HojaInferior({
  abierta,
  alCerrar,
  titulo,
  children,
  acciones,
  extra,
  margenInferior = 0,
  cerrarConVelo = true,
  testID,
}: HojaInferiorProps) {
  const tema = useTema();
  return (
    <Velo abierto={abierta} alCerrar={alCerrar} alineacion="flex-end" cerrarConVelo={cerrarConVelo}>
      <View
        testID={testID}
        role="dialog"
        aria-modal
        accessibilityLabel={titulo}
        accessibilityViewIsModal
        style={[
          estilos.hoja,
          sombra[2],
          { backgroundColor: tema.fondo, paddingBottom: espacio[4] + margenInferior },
        ]}
      >
        <View style={estilos.asa} />
        <View style={estilos.cabeza}>
          <Texto nivel="h3" style={estilos.titulo}>
            {titulo}
          </Texto>
          {extra}
          <BotonIcono icono="cerrar" etiqueta="Cerrar" onPress={alCerrar} style={estilos.cerrar} />
        </View>
        <ScrollView style={estilos.cuerpo} contentContainerStyle={{ gap: espacio[4] }} bounces={false}>
          {children}
        </ScrollView>
        {acciones ? <View style={{ gap: espacio[3] }}>{acciones}</View> : null}
      </View>
    </Velo>
  );
}

const estilos = StyleSheet.create({
  hoja: {
    maxHeight: "88%",
    width: "100%",
    maxWidth: medida.mesaMovil * 1.5,
    alignSelf: "center",
    gap: espacio[4],
    paddingTop: espacio[3],
    paddingHorizontal: medida.margenMovil,
    borderTopLeftRadius: radio.l,
    borderTopRightRadius: 0,
  },
  asa: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: color.neutro[300] },
  cabeza: { flexDirection: "row", alignItems: "center", gap: espacio[3] },
  titulo: { flex: 1 },
  cerrar: { marginRight: -espacio[3] },
  cuerpo: { flexGrow: 0 },
});
