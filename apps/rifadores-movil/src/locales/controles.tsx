/** Controles de `@clover/ui-movil` con los nombres de propiedades que usan las pantallas de esta app. */
import {
  AreaTexto,
  Boton as BotonBase,
  BotonIcono as BotonIconoBase,
  Buscador,
  Campo as CampoBase,
  Casilla as CasillaBase,
  Chip as ChipBase,
  Entrada,
  Interruptor as InterruptorBase,
  ProveedorTema,
  Segmentado as SegmentadoBase,
  type BotonIconoProps,
  type VarianteBoton as VarianteBase,
} from "@clover/ui-movil";
import { forwardRef, type ComponentRef, type ReactNode } from "react";
import { Platform, ScrollView, View, type StyleProp, type TextInput, type TextInputProps, type ViewStyle } from "react-native";
import { espacio, margen } from "../tema";
import type { NombreIcono } from "./Icono";
import { Texto } from "./Texto";

export { Buscador };

/* ---------- Botones ---------- */

/** `compra` (Verde Trébol) es la acción que avanza y va una sola vez por pantalla. `destructivo` siempre se confirma. */
export type VarianteBoton = "primario" | "compra" | "secundario" | "suave" | "texto" | "destructivo" | "sobreTinta" | "secundarioSobreTinta";

const VARIANTES: Record<VarianteBoton, VarianteBase> = {
  primario: "principal",
  compra: "compra",
  secundario: "secundario",
  suave: "suave",
  texto: "texto",
  destructivo: "destructivo",
  sobreTinta: "principal",
  secundarioSobreTinta: "secundario",
};

export interface PropsBoton {
  texto: string;
  onPress?: () => void;
  variante?: VarianteBoton;
  icono?: NombreIcono;
  iconoFinal?: NombreIcono;
  deshabilitado?: boolean;
  cargando?: boolean;
  bloque?: boolean;
  /** 44 de alto: dentro de una tarjeta o de una fila. */
  compacto?: boolean;
  /** Cifra a la derecha del texto (el total). */
  dato?: string;
  etiqueta?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Boton({ texto, variante = "primario", dato, etiqueta, ...resto }: PropsBoton) {
  const boton = (
    <BotonBase variante={VARIANTES[variante]} dato={dato} etiqueta={etiqueta ?? (dato ? `${texto}, ${dato}` : texto)} {...resto}>
      {texto}
    </BotonBase>
  );
  return variante === "sobreTinta" || variante === "secundarioSobreTinta" ? <ProveedorTema nombre="negativo">{boton}</ProveedorTema> : boton;
}

/** Círculo de 48. `relleno` es el blanco con aro de las cabeceras; `variante` pide otro. Siempre con etiqueta. */
export interface PropsBotonIcono extends BotonIconoProps {
  relleno?: boolean;
  sobreTinta?: boolean;
}
export function BotonIcono({ relleno, sobreTinta, variante, ...resto }: PropsBotonIcono) {
  const boton = <BotonIconoBase variante={variante ?? (relleno ? (sobreTinta ? "sobre-video" : "relleno") : "normal")} {...resto} />;
  return sobreTinta ? <ProveedorTema nombre="negativo">{boton}</ProveedorTema> : boton;
}

/* ---------- Campo ---------- */

export interface PropsCampo extends Omit<TextInputProps, "style" | "value" | "placeholder"> {
  etiqueta: string;
  value?: string;
  placeholder?: string;
  ayuda?: string;
  error?: string | null;
  prefijo?: string;
  sufijo?: string;
  icono?: NombreIcono;
  /** Cifras en la familia de marca. */
  mono?: boolean;
  deshabilitado?: boolean;
  /** Ícono o botón al final del campo. */
  accesorio?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Campo con su etiqueta, ayuda y error, y la entrada adentro. */
export const Campo = forwardRef<ComponentRef<typeof TextInput>, PropsCampo>(function Campo(
  { etiqueta, value = "", placeholder, ayuda, error, prefijo, sufijo, icono, mono, deshabilitado, accesorio, style, multiline, editable = true, ...entrada },
  ref,
) {
  const apagado = deshabilitado || !editable;
  return (
    <CampoBase etiqueta={etiqueta} ayuda={ayuda} error={error ?? undefined} deshabilitado={apagado} style={style}>
      {multiline ? (
        <>
          <AreaTexto valor={value} marcador={placeholder} deshabilitado={apagado} {...entrada} />
          {accesorio}
        </>
      ) : (
        <Entrada ref={ref} valor={value} marcador={placeholder} prefijo={prefijo} sufijo={sufijo} final={accesorio} icono={icono} mono={mono} {...entrada} />
      )}
    </CampoBase>
  );
});

/* ---------- Casilla e interruptor ---------- */

export interface PropsCasilla {
  marcada: boolean;
  onCambiar: (v: boolean) => void;
  children: ReactNode;
  error?: string | null;
  etiqueta?: string;
  testID?: string;
}

export function Casilla({ onCambiar, error, ...resto }: PropsCasilla) {
  return <CasillaBase alCambiar={onCambiar} error={error ?? undefined} {...resto} />;
}

/** El interruptor sin texto, para la derecha de una `Fila` que ya lo dice. */
export function InterruptorSolo({ activo, onCambiar, etiqueta, deshabilitado, testID }: Omit<PropsInterruptor, "detalle">) {
  return <InterruptorBase activo={activo} alCambiar={onCambiar} etiqueta={etiqueta} etiquetaVisible={false} deshabilitado={deshabilitado} testID={testID} />;
}

export interface PropsInterruptor {
  activo: boolean;
  onCambiar: (v: boolean) => void;
  etiqueta: string;
  detalle?: string;
  deshabilitado?: boolean;
  testID?: string;
}

/** Fila con texto, detalle e interruptor. */
export function Interruptor({ activo, onCambiar, etiqueta, detalle, deshabilitado, testID }: PropsInterruptor) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 60, paddingVertical: espacio[2] }}>
      <View style={{ flex: 1 }} accessibilityElementsHidden={Platform.OS === "ios" && !detalle}>
        <Texto nivel="cuerpoFuerte" tono={deshabilitado ? "deshabilitado" : "primario"}>
          {etiqueta}
        </Texto>
        {detalle ? (
          <Texto nivel="pie" tono="secundario">
            {detalle}
          </Texto>
        ) : null}
      </View>
      <InterruptorBase activo={activo} alCambiar={onCambiar} etiqueta={etiqueta} etiquetaVisible={false} deshabilitado={deshabilitado} testID={testID} />
    </View>
  );
}

/* ---------- Chips y segmentado ---------- */

export interface PropsChip {
  texto: string;
  activo?: boolean;
  onPress?: () => void;
  cuenta?: number;
  icono?: NombreIcono;
  iconoFinal?: NombreIcono;
  deshabilitado?: boolean;
  testID?: string;
}

export function Chip({ texto, activo, ...resto }: PropsChip) {
  return (
    <ChipBase seleccionado={activo} {...resto}>
      {texto}
    </ChipBase>
  );
}

/** Chips que se reparten en renglones o, con `corrida`, en una sola línea que se desliza de borde a borde. */
export function FilaChips({ children, style, corrida }: { children: ReactNode; style?: StyleProp<ViewStyle>; corrida?: boolean }) {
  if (corrida) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -margen, flexGrow: 0 }} contentContainerStyle={{ gap: espacio[2], paddingHorizontal: margen, paddingVertical: 1 }}>
        {children}
      </ScrollView>
    );
  }
  return <View style={[{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }, style]}>{children}</View>;
}

export interface PropsSegmentado<T extends string> {
  opciones: readonly { valor: T; texto: string }[];
  valor: T;
  onCambiar: (v: T) => void;
  etiqueta: string;
}

export function Segmentado<T extends string>({ opciones, valor, onCambiar, etiqueta }: PropsSegmentado<T>) {
  return <SegmentadoBase opciones={opciones.map((o) => ({ clave: o.valor, etiqueta: o.texto }))} activa={valor} alCambiar={onCambiar} etiqueta={etiqueta} />;
}
