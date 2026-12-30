/** El sorteo pasó a otro día: el aviso verde del boleto y de la página de la rifa. */
import { View } from "react-native";
import { avisoCambioFecha, type Rifa } from "@clover/datos-compradores";
import { Bloque } from "@clover/ui-movil";
import { color } from "@clover/tokens";
import { Icono, Texto } from "@/locales";
import { espacio } from "@/tema";

export function CambioDeFecha({ rifa, conBoleto = false }: { rifa: Pick<Rifa, "fechaSorteo" | "cambioFecha">; conBoleto?: boolean }) {
  const aviso = avisoCambioFecha(rifa, conBoleto);
  if (!aviso) return null;
  return (
    <Bloque tono="menta" testID="cambio-fecha" accessibilityRole="summary" style={{ flexDirection: "row", gap: espacio[4], padding: espacio[4] }}>
      <Icono nombre="fecha" tamano={24} color={color.sobreEnergia} />
      <View style={{ flex: 1, gap: 4 }}>
        <Texto nivel="h3">{aviso.titulo}</Texto>
        <Texto nivel="pie">{aviso.texto}</Texto>
      </View>
    </Bloque>
  );
}
