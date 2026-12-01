import { View, type StyleProp, type ViewStyle } from "react-native";
import { espacio } from "@clover/tokens";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { estiloNumero, type EstadoNumero } from "./Numero";

export interface LeyendaNumerosProps {
  /** Estados a explicar, en orden. */
  items?: { estado: EstadoNumero; texto: string }[];
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const POR_DEFECTO: { estado: EstadoNumero; texto: string }[] = [
  { estado: "libre", texto: "Disponible" },
  { estado: "reservado", texto: "Reservado" },
  { estado: "vendido", texto: "Vendido" },
  { estado: "seleccionado", texto: "Tu elección" },
];

/** Añadido móvil: leyenda de la cuadrícula (equivale a cl-leyenda). */
export function LeyendaNumeros({ items = POR_DEFECTO, style, testID }: LeyendaNumerosProps) {
  const tema = useTema();
  return (
    <View testID={testID} role="list" style={[{ flexDirection: "row", flexWrap: "wrap", rowGap: espacio[2], columnGap: espacio[4] }, style]}>
      {items.map(({ estado, texto }) => {
        const e = estiloNumero(estado, tema);
        return (
          <View key={estado} role="listitem" style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View
              style={{
                width: 20,
                height: 20,
                borderWidth: 1,
                borderStyle: e.discontinuo ? "dashed" : "solid",
                borderColor: e.borde,
                backgroundColor: e.fondo,
                borderTopLeftRadius: 5,
                borderBottomLeftRadius: 5,
                borderBottomRightRadius: 5,
              }}
            />
            <Texto nivel="pie" tono="secundario">
              {texto}
            </Texto>
          </View>
        );
      })}
    </View>
  );
}
