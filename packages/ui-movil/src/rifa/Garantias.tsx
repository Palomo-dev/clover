import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { esquina, espacio } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { InsigniaVerificado } from "../base/InsigniaVerificado";
import { CajaIcono } from "../base/CajaIcono";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { estiloFoco, type EstadoPulsable } from "../base/interaccion";
import { Etiqueta } from "./Etiqueta";

export type ClaveGarantia = "rifador" | "premio" | "autorizacion" | "poliza" | "derechos";

export interface ItemGarantia {
  clave: ClaveGarantia | (string & {});
  titulo: string;
  /** Datos de la garantía («Res. 0000 de 2026», «$ 32.000.000 · hasta 15/02/2027»). */
  detalle: string;
  /** Texto del comprobante; si hay alVer, se lee como «Ver comprobante». */
  comprobante?: string;
  alVer?: () => void;
  /** Añadido móvil: `pendiente` solo del lado del rifador y del panel. */
  estado?: "lista" | "pendiente";
  /** Añadido móvil: ícono si la clave no es una de las cinco. */
  icono?: NombreIcono;
}

export interface GarantiasProps {
  items: ItemGarantia[];
  /** Añadido móvil: título de la tarjeta. */
  titulo?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const ICONOS: Record<ClaveGarantia, NombreIcono> = {
  rifador: "check-circulo", // la fila del rifador usa siempre InsigniaVerificado
  premio: "premio",
  autorizacion: "autorizacion",
  poliza: "poliza",
  derechos: "derechos-pagados",
};

/** Sello completo de garantías (equivale a cl-garantias): cada una con su comprobante. */
export function Garantias({ items, titulo = "Garantías", style, testID }: GarantiasProps) {
  const tema = useTema();
  const listas = items.filter((i) => i.estado !== "pendiente").length;
  const completas = listas === items.length;
  return (
    <View testID={testID} style={[estilos.caja, esquina.m, { borderColor: tema.linea, backgroundColor: tema.fondo }, style]}>
      <View style={[estilos.cabeza, { borderBottomColor: tema.linea }]}>
        <Texto nivel="h3">{titulo}</Texto>
        <Etiqueta tono={completas ? "exito" : "pendiente"} icono={completas ? "check" : "reloj"}>
          {`${listas} de ${items.length}`}
        </Etiqueta>
      </View>
      {items.map((g, i) => {
        const pendiente = g.estado === "pendiente";
        const contenido = (
          <>
            {g.clave === "rifador" ? (
              <View style={[estilos.cajaInsignia, esquina.s, { backgroundColor: tema.superficie2 }]}>
                <InsigniaVerificado tamano={24} decorativo />
              </View>
            ) : (
              <CajaIcono icono={g.icono ?? ICONOS[g.clave as ClaveGarantia] ?? "check-circulo"} />
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Texto nivel="cuerpo-fuerte">{g.titulo}</Texto>
              <Texto nivel="pie" mono tono="secundario" style={{ flexShrink: 1, marginTop: 2 }}>
                {g.detalle}
              </Texto>
            </View>
            <Icono
              nombre={pendiente ? "reloj" : "check-circulo"}
              tamano={20}
              color={pendiente ? tema.texto2 : tema.textoVerde}
            />
          </>
        );
        const nombre = `${g.titulo}: ${g.detalle}. ${pendiente ? "Pendiente" : "Cumplida"}`;
        const linea = i > 0 ? { borderTopWidth: 1, borderTopColor: tema.linea } : null;
        return g.alVer ? (
          <Pressable
            key={g.clave}
            onPress={g.alVer}
            accessibilityRole="button"
            accessibilityLabel={nombre}
            accessibilityHint={g.comprobante ?? "Ver comprobante"}
            style={(e: EstadoPulsable) => [estilos.item, linea, estiloFoco(e, tema, -2)]}
          >
            {contenido}
          </Pressable>
        ) : (
          <View key={g.clave} accessible accessibilityLabel={nombre} style={[estilos.item, linea]}>
            {contenido}
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  caja: { borderWidth: 1, overflow: "hidden" },
  cajaInsignia: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  cabeza: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: espacio[3],
    padding: espacio[4],
    borderBottomWidth: 1,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[3],
    minHeight: 64,
    paddingVertical: espacio[3],
    paddingHorizontal: espacio[4],
  },
});
