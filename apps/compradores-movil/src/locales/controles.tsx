/** Controles de `@clover/ui-movil` con los nombres de propiedades que usan las pantallas de esta app. */
import {
  CajaIcono as CajaIconoBase,
  AreaTexto,
  Boton,
  BotonIcono as BotonIconoBase,
  Campo as CampoBase,
  Casilla as CasillaBase,
  Chip as ChipBase,
  Entrada,
  Interruptor as InterruptorBase,
  Segmentado as SegmentadoBase,
  type BotonIconoProps,
  type BotonProps,
  type VarianteBoton,
} from "@clover/ui-movil";
import { Children, forwardRef, useRef, type ComponentRef, type ReactNode } from "react";
import { Platform, ScrollView, View, type StyleProp, type TextInput, type TextInputProps, type ViewStyle } from "react-native";
import { espacio, margen } from "../tema";
import type { NombreIcono } from "./Icono";
import { Texto } from "./Texto";

export type { VarianteBoton };

/** `compra` (Verde Trébol) va una sola vez por pantalla. */
export { Boton };
export type PropsBoton = BotonProps;

/** Círculo de 48. `relleno` es el blanco con aro de las cabeceras; siempre con etiqueta. */
export interface PropsBotonIcono extends Omit<BotonIconoProps, "variante" | "presionado"> {
  variante?: BotonIconoProps["variante"] | "transparente";
  activo?: boolean;
}
export function BotonIcono({ variante = "transparente", activo, ...resto }: PropsBotonIcono) {
  return <BotonIconoBase variante={variante === "transparente" ? "normal" : variante} presionado={activo} {...resto} />;
}

export interface PropsChip {
  children: string;
  activo?: boolean;
  onPress?: () => void;
  icono?: NombreIcono;
  iconoFinal?: NombreIcono;
  cuenta?: number;
  deshabilitado?: boolean;
  testID?: string;
}
export function Chip({ activo, ...resto }: PropsChip) {
  return <ChipBase seleccionado={activo} {...resto} />;
}

export function FilaChips({ children, style, corrida, enfocar }: { children: ReactNode; style?: StyleProp<ViewStyle>; /** En una sola línea que se desliza, de borde a borde. */ corrida?: boolean; /** Con `corrida`: la posición del chip que debe quedar a la vista. */ enfocar?: number }) {
  const fila = useRef<ComponentRef<typeof ScrollView>>(null);
  const mostrar = (x: number) => fila.current?.scrollTo({ x: Math.max(0, x - margen * 2), animated: false });
  if (corrida) {
    return (
      <ScrollView ref={fila} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -margen, flexGrow: 0 }} contentContainerStyle={{ gap: espacio[2], paddingHorizontal: margen }}>
        {enfocar === undefined
          ? children
          : Children.map(children, (h, i) => (
              <View key={i === enfocar ? `${i}-activo` : i} onLayout={i === enfocar ? (e) => mostrar(e.nativeEvent.layout.x) : undefined}>
                {h}
              </View>
            ))}
      </ScrollView>
    );
  }
  return <View style={[{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }, style]}>{children}</View>;
}

export interface PropsCampo extends Omit<TextInputProps, "style" | "value" | "placeholder" | "editable" | "multiline"> {
  etiqueta: string;
  value?: string;
  placeholder?: string;
  ayuda?: string;
  error?: string | null;
  prefijo?: string;
  sufijo?: ReactNode;
  icono?: NombreIcono;
  mono?: boolean;
  multilinea?: boolean;
  deshabilitado?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Campo con su etiqueta, ayuda y error, y la entrada adentro. */
export const Campo = forwardRef<ComponentRef<typeof TextInput>, PropsCampo>(function Campo(
  { etiqueta, value = "", placeholder, ayuda, error, prefijo, sufijo, icono, mono, multilinea, deshabilitado, style, ...entrada },
  ref,
) {
  return (
    <CampoBase etiqueta={etiqueta} ayuda={ayuda} error={error ?? undefined} deshabilitado={deshabilitado} style={style}>
      {multilinea ? (
        <>
          <AreaTexto valor={value} marcador={placeholder} deshabilitado={deshabilitado} {...entrada} />
          {typeof sufijo === "string" ? null : sufijo}
        </>
      ) : (
        <Entrada
          ref={ref}
          valor={value}
          marcador={placeholder}
          prefijo={prefijo}
          sufijo={typeof sufijo === "string" ? sufijo : undefined}
          final={typeof sufijo === "string" ? undefined : sufijo}
          icono={icono}
          mono={mono}
          {...entrada}
        />
      )}
    </CampoBase>
  );
});

export function Casilla({
  onCambio,
  error,
  ...resto
}: {
  marcada: boolean;
  onCambio: (v: boolean) => void;
  children: ReactNode;
  /** El mensaje del error; `true` deja el que ya muestra la pantalla. */
  error?: string;
  testID?: string;
}) {
  return <CasillaBase alCambiar={onCambio} error={error} {...resto} />;
}

/** Fila con texto, detalle e interruptor. */
export function Interruptor({
  activo,
  onCambio,
  etiqueta,
  nivel = "cuerpoFuerte",
  detalle,
  icono,
  deshabilitado,
  testID,
}: {
  activo: boolean;
  onCambio: (v: boolean) => void;
  etiqueta: string;
  /** `h3` cuando va entre grupos con ese título. */
  nivel?: "cuerpoFuerte" | "h3";
  detalle?: string;
  icono?: NombreIcono;
  deshabilitado?: boolean;
  testID?: string;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: icono ? 14 : espacio[3], minHeight: 60, paddingVertical: espacio[2] }}>
      {icono ? <CajaIconoBase icono={icono} tamanoIcono={20} /> : null}
      <View style={{ flex: 1 }} accessibilityElementsHidden={Platform.OS === "ios" && !detalle}>
        <Texto nivel={nivel} tono={deshabilitado ? "3" : "1"}>
          {etiqueta}
        </Texto>
        {detalle ? (
          <Texto nivel="pie" tono="2">
            {detalle}
          </Texto>
        ) : null}
      </View>
      <InterruptorBase activo={activo} alCambiar={onCambio} etiqueta={etiqueta} etiquetaVisible={false} deshabilitado={deshabilitado} testID={testID} />
    </View>
  );
}

export function Segmentado<T extends string>({
  opciones,
  valor,
  onCambio,
  etiqueta,
}: {
  opciones: readonly { valor: T; texto: string }[];
  valor: T;
  onCambio: (v: T) => void;
  etiqueta: string;
}) {
  return (
    <SegmentadoBase
      opciones={opciones.map((o) => ({ clave: o.valor, etiqueta: o.texto }))}
      activa={valor}
      alCambiar={onCambio}
      etiqueta={etiqueta}
    />
  );
}
