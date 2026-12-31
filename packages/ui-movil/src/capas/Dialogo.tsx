import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { espacio, esquina, medida, sombra } from "@clover/tokens";
import { BotonIcono } from "../base/BotonIcono";
import { Texto } from "../base/Texto";
import { estiloFamilia } from "../base/tipografia";
import { useTema } from "../base/tema";
import { useEtiqueta } from "../base/traduccion";
import { Velo } from "./Velo";

export interface DialogoProps {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  descripcion?: string;
  children?: ReactNode;
  /** Botones apilados, la acción principal primero. Pásalos con `bloque`: van a todo el ancho. */
  acciones?: ReactNode;
  /** Botón de cerrar arriba (por defecto sí). */
  conCerrar?: boolean;
  /** Tocar el velo cierra (por defecto sí). */
  cerrarConVelo?: boolean;
  testID?: string;
}

/**
 * Diálogo centrado (role=dialog, modal). En la web react-native-web atrapa el foco y cierra con Escape;
 * en Android cierra con Atrás. Esquina Ganadora de 28 y elevación de capa.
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
  const decir = useEtiqueta();
  return (
    <Velo abierto={abierto} alCerrar={alCerrar} alineacion="center" cerrarConVelo={cerrarConVelo}>
      <View
        testID={testID}
        role="dialog"
        aria-modal
        accessibilityLabel={decir(titulo)}
        accessibilityViewIsModal
        style={[estilos.caja, esquina.bloque, sombra.capa, { backgroundColor: tema.fondo }]}
      >
        <View style={estilos.cabeza}>
          <Texto nivel="h2" style={[estiloFamilia(800, "marca"), estilos.titulo]}>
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
