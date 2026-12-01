import { Component, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { espacio, temas } from "@clover/tokens";
import { Negativo, Texto } from "@clover/ui-movil";

/** Datos de ejemplo del encargo. */
export const RIFA = {
  titulo: "Moto Yamaha MT-03 2027",
  premio: "$ 32.000.000",
  precio: "$ 80.000",
  boletos: "1.000 boletos",
  total: 1000,
  vendidos: 640,
  loteria: "Lotería de Medellín",
  sorteo: "15/01/2027 23:00",
  fecha: "15/01/2027",
  resolucion: "Res. 0000 de 2026",
  rifador: "Motos del Valle S.A.S.",
  compradora: "Laura Restrepo",
  usuario: "laura.r",
  numero: "0427",
} as const;

export function Seccion({ titulo, detalle, children }: { titulo: string; detalle?: string; children: ReactNode }) {
  return (
    <View style={{ gap: espacio[5], paddingVertical: espacio[6], borderTopWidth: 1, borderTopColor: temas.claro.linea }}>
      <View style={{ gap: espacio[1] }}>
        <Texto nivel="h2">{titulo}</Texto>
        {detalle ? <Texto tono="secundario">{detalle}</Texto> : null}
      </View>
      {children}
    </View>
  );
}

/** Un estado de un componente, con su nombre en rótulo. */
export function Estado({ nombre, children, style }: { nombre: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: espacio[2] }, style]}>
      <Texto nivel="rotulo">{nombre}</Texto>
      {children}
    </View>
  );
}

/** Escenario en negativo, con margen. */
export function EnNegativo({ children }: { children: ReactNode }) {
  return <Negativo style={{ padding: espacio[4], gap: espacio[3], borderRadius: 16 }}>{children}</Negativo>;
}

/** Si una sección falla (p. ej. un componente a medio hacer), el resto de la galería sigue en pie. */
export class Protegida extends Component<{ nombre: string; children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={{ paddingVertical: espacio[5], gap: espacio[2] }}>
        <Texto nivel="h3">{`${this.props.nombre}: no se pudo mostrar`}</Texto>
        <Texto nivel="pie" mono tono="secundario">
          {this.state.error.message}
        </Texto>
      </View>
    );
  }
}
