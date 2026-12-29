import { StyleSheet, View } from "react-native";
import { espacio, sombra } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { CajaIcono, type CajaIconoProps } from "../base/CajaIcono";
import { Icono } from "../base/Icono";
import { PatronGiro } from "../base/PatronGiro";
import { useTema } from "../base/tema";

/** Ícono en caja de 72 sobre un trozo del Patrón Giro: lo comparten EstadoVacio y EstadoError. Decorativo, uso interno. */
export function IlustracionEstado({ icono, tono }: { icono: NombreIcono; tono: CajaIconoProps["tono"] }) {
  const tema = useTema();
  return (
    <View style={estilos.trozo}>
      <PatronGiro paso={40} radioHoja={8} style={StyleSheet.absoluteFill} />
      {/* El aro del color de la página separa la caja del patrón. */}
      <View style={[estilos.aro, { backgroundColor: tema.pagina }]}>
        <CajaIcono
          icono={icono}
          tamano="l"
          tono={tono}
          style={tono === "gris" ? [sombra.tarjeta, { backgroundColor: tema.superficieElevada }] : undefined}
        >
          {tono === "gris" ? <Icono nombre={icono} tamano={32} /> : undefined}
        </CajaIcono>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  trozo: {
    width: 240,
    height: 120,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    marginBottom: espacio[2],
  },
  aro: { padding: 8, borderTopLeftRadius: 32, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
});
