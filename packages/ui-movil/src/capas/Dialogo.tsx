import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { esquina, espacio, medida, sombra } from "@clover/tokens";
import { BotonIcono } from "../base/BotonIcono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { Velo } from "./Velo";

export interface DialogoProps {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  descripcion?: string;
  children?: ReactNode;
  /** Botones (apilados, la acción principal primero). */
  acciones?: ReactNode;
  /** Botón de cerrar arriba (por defecto sí). */
  conCerrar?: boolean;
  /** Tocar el velo cierra (por defecto sí). */
  cerrarConVelo?: boolean;
  testID?: string;
}

/**
 * Diálogo centrado (role=dialog, modal). En la web react-native-web atrapa el foco y cierra con Escape;
 * en Android cierra con Atrás. Tarjeta con esquina ganadora grande y sombra 2 (flota).
 */
export function Dialogo({
  abierto,
  alCerrar,
  titulo,
  descripcion,
  children,
  acciones,
  conCerrar = true,
  cerrarConVelo = true,
  testID,
}: DialogoProps) {
  const tema = useTema();
  return (
    <Velo abierto={abierto} alCerrar={alCerrar} alineacion="center" cerrarConVelo={cerrarConVelo}>
      <View
        testID={testID}
        role="dialog"
        aria-modal
        accessibilityLabel={titulo}
        accessibilityViewIsModal
        style={[estilos.caja, esquina.l, sombra[2], { backgroundColor: tema.fondo }]}
      >
        <View style={estilos.cabeza}>
          <Texto nivel="h3" style={estilos.titulo}>
            {titulo}
          </Texto>
          {conCerrar ? <BotonIcono icono="cerrar" etiqueta="Cerrar" onPress={alCerrar} style={estilos.cerrar} /> : null}
        </View>
        {descripcion ? <Texto tono="secundario">{descripcion}</Texto> : null}
        {children}
        {acciones ? <View style={{ gap: espacio[3] }}>{acciones}</View> : null}
      </View>
    </Velo>
  );
}

const estilos = StyleSheet.create({
  caja: {
    alignSelf: "center",
    width: medida.mesaMovil - medida.margenMovil * 2,
    maxWidth: "92%",
    gap: espacio[4],
    padding: espacio[5],
  },
  cabeza: { flexDirection: "row", alignItems: "flex-start", gap: espacio[3] },
  titulo: { flex: 1, paddingTop: espacio[3] },
  cerrar: { marginTop: -espacio[1], marginRight: -espacio[3] },
});
