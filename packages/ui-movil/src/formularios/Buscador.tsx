import { useRef, type ComponentRef } from "react";
import { StyleSheet, View, type StyleProp, type TextInput, type ViewStyle } from "react-native";
import { color, espacio, medida } from "@clover/tokens";
import { BotonIcono } from "../base/BotonIcono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { estiloFamilia } from "../base/tipografia";
import { Entrada } from "./Entrada";

export interface BuscadorProps {
  valor: string;
  alCambiar: (valor: string) => void;
  /** Nombre accesible, y texto de ayuda si no hay `ayuda`: «Buscar rifas o rifadores». */
  etiqueta: string;
  /** Texto gris dentro de la caja, más corto que la etiqueta. */
  ayuda?: string;
  /** Al enviar desde el teclado. */
  alBuscar?: (valor: string) => void;
  /** Con esta prop aparece el botón redondo de filtros, al lado. */
  alFiltrar?: () => void;
  /** Filtros puestos: se ven como un número sobre el botón. */
  filtros?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** El único buscador de Clover (equivale a cl-buscador): píldora con lupa y, si hace falta, el botón de filtros aparte. */
export function Buscador({ valor, alCambiar, etiqueta, ayuda = etiqueta, alBuscar, alFiltrar, filtros = 0, style, testID }: BuscadorProps) {
  const tema = useTema();
  const caja = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <View accessibilityRole="search" style={[estilos.fila, style]}>
      <Entrada
        ref={caja}
        testID={testID}
        tipo="buscar"
        etiqueta={etiqueta}
        marcador={ayuda}
        valor={valor}
        alCambiar={alCambiar}
        onSubmitEditing={() => alBuscar?.(valor)}
        style={estilos.caja}
        final={
          valor ? (
            <BotonIcono
              icono="cerrar"
              etiqueta="Borrar la búsqueda"
              tamanoIcono={16}
              onPress={() => {
                alCambiar("");
                caja.current?.focus();
              }}
              style={estilos.borrar}
            />
          ) : undefined
        }
      />
      {alFiltrar ? (
        <View>
          <BotonIcono
            icono="filtro"
            tamanoIcono={20}
            variante="relleno"
            etiqueta={filtros ? `Filtros, ${filtros} ${filtros === 1 ? "puesto" : "puestos"}` : "Filtros"}
            onPress={alFiltrar}
          />
          {filtros > 0 ? (
            <View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[estilos.cuenta, { borderColor: tema.pagina }]}
            >
              <Texto nivel="metadato" maxFontSizeMultiplier={1.2} style={[estiloFamilia(800, "marca"), estilos.cifra]}>
                {String(filtros)}
              </Texto>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: "row", alignItems: "center", gap: espacio[2] },
  caja: { flex: 1, minWidth: 0 },
  borrar: { width: 36, height: medida.areaTactil - 4 },
  cuenta: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderRadius: 10,
    backgroundColor: color.protagonista,
  },
  cifra: { fontSize: 11, lineHeight: 14, letterSpacing: 0, color: color.sobreProtagonista },
});
