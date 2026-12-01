/**
 * Controles locales (botones, campos, casillas, chips). Se reemplazan por `@clover/ui-movil`
 * cuando esté listo; la API sigue las clases de `diseno/clover/clover.css`.
 */
import { forwardRef, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Switch,
  TextInput,
  View,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { claro, color, espacio, estilosTexto, medida, mono, radio } from "../tema";
import { Icono, type NombreIcono } from "./Icono";
import { Texto } from "./Texto";

// ---------------------------------------------------------------- Botón

export type VarianteBoton = "primario" | "compra" | "secundario" | "texto" | "sobreTinta" | "secundarioSobreTinta";

export interface PropsBoton {
  texto: string;
  onPress?: () => void;
  variante?: VarianteBoton;
  icono?: NombreIcono;
  /** Ícono a la derecha (p. ej. «adelante»). */
  iconoFinal?: NombreIcono;
  deshabilitado?: boolean;
  cargando?: boolean;
  bloque?: boolean;
  /** Dato en mono a la derecha del texto (p. ej. el total). */
  dato?: string;
  etiqueta?: string;
  pista?: string;
  style?: StyleProp<ViewStyle>;
}

const fondos: Record<VarianteBoton, string> = {
  primario: color.tinta,
  compra: color.verdeTrebol,
  secundario: "transparent",
  texto: "transparent",
  sobreTinta: color.papel,
  secundarioSobreTinta: "transparent",
};
const textos: Record<VarianteBoton, string> = {
  primario: color.papel,
  compra: color.tinta,
  secundario: color.tinta,
  texto: color.tinta,
  sobreTinta: color.tinta,
  secundarioSobreTinta: color.papel,
};

/** Botón en píldora de 48 px. «compra» es el único verde y va una vez por pantalla. */
export function Boton({
  texto,
  onPress,
  variante = "primario",
  icono,
  iconoFinal,
  deshabilitado,
  cargando,
  bloque,
  dato,
  etiqueta,
  pista,
  style,
}: PropsBoton) {
  const inactivo = deshabilitado || cargando;
  const borde =
    variante === "secundario" ? color.tinta : variante === "secundarioSobreTinta" ? color.papel : "transparent";
  const fondo = inactivo && variante !== "texto" && !variante.startsWith("secundario") ? claro.superficie2 : fondos[variante];
  const tinta = inactivo ? claro.texto3 : textos[variante];
  return (
    <Pressable
      onPress={inactivo ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={etiqueta ?? (dato ? `${texto}, ${dato}` : texto)}
      accessibilityHint={pista}
      accessibilityState={{ disabled: Boolean(inactivo), busy: Boolean(cargando) }}
      style={({ pressed }) => [
        estilos.boton,
        { backgroundColor: fondo, borderColor: inactivo && borde !== "transparent" ? claro.linea : borde },
        variante === "texto" && estilos.botonTexto,
        bloque && estilos.bloque,
        pressed && !inactivo && { opacity: 0.8 },
        style,
      ]}
    >
      {cargando ? <ActivityIndicator color={tinta} /> : icono ? <Icono nombre={icono} tamano={20} color={tinta} /> : null}
      <Texto nivel="cuerpoFuerte" style={{ color: tinta }} numberOfLines={1}>
        {texto}
      </Texto>
      {dato ? (
        <Texto nivel="cuerpoFuerte" mono style={{ color: tinta }}>
          {dato}
        </Texto>
      ) : null}
      {iconoFinal ? <Icono nombre={iconoFinal} tamano={20} color={tinta} /> : null}
    </Pressable>
  );
}

export interface PropsBotonIcono {
  icono: NombreIcono;
  etiqueta: string;
  onPress?: () => void;
  relleno?: boolean;
  sobreTinta?: boolean;
  deshabilitado?: boolean;
}

/** Botón de solo ícono: 48 × 48 de área táctil, con nombre para el lector de pantalla. */
export function BotonIcono({ icono, etiqueta, onPress, relleno, sobreTinta, deshabilitado }: PropsBotonIcono) {
  const tinta = deshabilitado ? claro.texto3 : sobreTinta ? color.papel : color.tinta;
  return (
    <Pressable
      onPress={deshabilitado ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: Boolean(deshabilitado) }}
      hitSlop={4}
      style={({ pressed }) => [
        estilos.botonIcono,
        relleno && { backgroundColor: sobreTinta ? color.neutro[800] : claro.superficie },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Icono nombre={icono} tamano={24} color={tinta} />
    </Pressable>
  );
}

// ---------------------------------------------------------------- Campo

export interface PropsCampo extends Omit<TextInputProps, "style"> {
  etiqueta: string;
  ayuda?: string;
  error?: string | null;
  prefijo?: string;
  sufijo?: string;
  mono?: boolean;
  deshabilitado?: boolean;
  /** Ícono o botón al final del campo. */
  accesorio?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Campo de texto con etiqueta (12/17), ayuda y error en rojo (el rojo solo vive en formularios). */
export const Campo = forwardRef<TextInputInstance, PropsCampo>(function Campo(
  { etiqueta, ayuda, error, prefijo, sufijo, mono: esMono, deshabilitado, accesorio, style, multiline, ...resto },
  ref,
) {
  const conError = Boolean(error);
  return (
    <View style={[{ gap: espacio[2] }, style]}>
      <Texto nivel="pie" tono={deshabilitado ? "deshabilitado" : "primario"}>
        {etiqueta}
      </Texto>
      <View
        style={[
          estilos.entrada,
          multiline && { minHeight: 112, alignItems: "flex-start", paddingVertical: espacio[3] },
          { borderColor: conError ? claro.error : claro.lineaControl, borderWidth: conError ? 2 : 1 },
          deshabilitado && { backgroundColor: claro.superficie, borderColor: claro.linea },
        ]}
      >
        {prefijo ? (
          <Texto tono="secundario" mono={esMono}>
            {prefijo}
          </Texto>
        ) : null}
        <TextInput
          ref={ref}
          editable={!deshabilitado}
          accessibilityLabel={etiqueta}
          accessibilityHint={error ?? ayuda}
          aria-invalid={conError}
          placeholderTextColor={claro.texto2}
          multiline={multiline}
          style={[
            estilosTexto.cuerpo,
            esMono && mono,
            { flex: 1, color: deshabilitado ? claro.texto3 : claro.texto, paddingVertical: 0, minHeight: 24 },
            multiline && { textAlignVertical: "top" },
          ]}
          {...resto}
        />
        {sufijo ? <Texto tono="secundario">{sufijo}</Texto> : null}
        {accesorio}
      </View>
      {conError ? (
        <View style={estilos.filaError} accessibilityLiveRegion="polite">
          <Icono nombre="error-circulo" tamano={16} color={claro.error} />
          <Texto nivel="pie" tono="error" style={{ flex: 1 }}>
            {error}
          </Texto>
        </View>
      ) : ayuda ? (
        <Texto nivel="pie" tono="secundario">
          {ayuda}
        </Texto>
      ) : null}
    </View>
  );
});

// ---------------------------------------------------------------- Casilla e interruptor

export interface PropsCasilla {
  marcada: boolean;
  onCambiar: (v: boolean) => void;
  children: ReactNode;
  error?: string | null;
  etiqueta?: string;
}

export function Casilla({ marcada, onCambiar, children, error, etiqueta }: PropsCasilla) {
  return (
    <View style={{ gap: espacio[2] }}>
      <Pressable
        onPress={() => onCambiar(!marcada)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: marcada }}
        accessibilityLabel={etiqueta}
        style={estilos.casillaFila}
      >
        <View
          style={[
            estilos.casilla,
            { borderColor: error ? claro.error : claro.lineaControl, borderWidth: error ? 2 : 1 },
            marcada && { backgroundColor: color.tinta, borderColor: color.tinta },
          ]}
        >
          {marcada ? <Icono nombre="check" tamano={16} color={color.papel} /> : null}
        </View>
        <View style={{ flex: 1 }}>{typeof children === "string" ? <Texto>{children}</Texto> : children}</View>
      </Pressable>
      {error ? (
        <Texto nivel="pie" tono="error">
          {error}
        </Texto>
      ) : null}
    </View>
  );
}

export interface PropsInterruptor {
  activo: boolean;
  onCambiar: (v: boolean) => void;
  etiqueta: string;
  detalle?: string;
  deshabilitado?: boolean;
}

export function Interruptor({ activo, onCambiar, etiqueta, detalle, deshabilitado }: PropsInterruptor) {
  return (
    <View style={estilos.interruptorFila}>
      <View style={{ flex: 1, gap: 2 }}>
        <Texto>{etiqueta}</Texto>
        {detalle ? (
          <Texto nivel="pie" tono="secundario">
            {detalle}
          </Texto>
        ) : null}
      </View>
      <Switch
        value={activo}
        onValueChange={onCambiar}
        disabled={deshabilitado}
        accessibilityLabel={etiqueta}
        trackColor={{ false: color.neutro[400], true: color.tinta }}
        thumbColor={color.papel}
        ios_backgroundColor={color.neutro[300]}
        {...({ activeThumbColor: color.papel, activeTrackColor: color.tinta } as object)}
      />
    </View>
  );
}

// ---------------------------------------------------------------- Chips y segmentado

export interface PropsChip {
  texto: string;
  activo?: boolean;
  onPress?: () => void;
  cuenta?: number;
  icono?: NombreIcono;
  /** Chip de sugerencia de la IA: borde discontinuo. */
  sugerido?: boolean;
}

/** Chip de 40 px a la vista con 48 de área táctil. */
export function Chip({ texto, activo, onPress, cuenta, icono, sugerido }: PropsChip) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(activo) }}
      accessibilityLabel={cuenta !== undefined ? `${texto}, ${cuenta}` : texto}
      hitSlop={{ top: 4, bottom: 4 }}
      style={[
        estilos.chip,
        activo && { backgroundColor: color.tinta, borderColor: color.tinta },
        sugerido && { borderStyle: "dashed" },
      ]}
    >
      {icono ? <Icono nombre={icono} tamano={16} color={activo ? color.papel : color.tinta} /> : null}
      <Texto nivel="pie" style={{ color: activo ? color.papel : color.tinta }} numberOfLines={1}>
        {texto}
      </Texto>
      {cuenta !== undefined ? (
        <Texto nivel="pie" mono style={{ color: activo ? color.papel : claro.texto2 }}>
          {cuenta}
        </Texto>
      ) : null}
    </Pressable>
  );
}

export interface PropsSegmentado<T extends string> {
  opciones: readonly { valor: T; texto: string }[];
  valor: T;
  onCambiar: (v: T) => void;
  etiqueta: string;
}

export function Segmentado<T extends string>({ opciones, valor, onCambiar, etiqueta }: PropsSegmentado<T>) {
  return (
    <View style={estilos.segmentado} accessibilityRole="tablist" accessibilityLabel={etiqueta}>
      {opciones.map((o) => {
        const activo = o.valor === valor;
        return (
          <Pressable
            key={o.valor}
            onPress={() => onCambiar(o.valor)}
            accessibilityRole="tab"
            accessibilityState={{ selected: activo }}
            style={[estilos.segmento, activo && { backgroundColor: color.papel, borderColor: color.tinta, borderWidth: 1 }]}
          >
            <Texto nivel="pie" style={{ fontWeight: activo ? "600" : "500" }}>
              {o.texto}
            </Texto>
          </Pressable>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  boton: {
    minHeight: medida.controlAlto,
    borderRadius: radio.pildora,
    paddingHorizontal: espacio[5],
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: espacio[2],
    borderWidth: 1,
  },
  botonTexto: { paddingHorizontal: espacio[2], borderWidth: 0 },
  bloque: { alignSelf: "stretch" },
  botonIcono: {
    width: medida.areaTactil,
    height: medida.areaTactil,
    borderRadius: radio.pildora,
    alignItems: "center",
    justifyContent: "center",
  },
  entrada: {
    minHeight: medida.controlAlto,
    borderRadius: radio.s,
    paddingHorizontal: espacio[4],
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[2],
    backgroundColor: color.papel,
  },
  filaError: { flexDirection: "row", gap: espacio[1], alignItems: "flex-start" },
  casillaFila: { flexDirection: "row", gap: espacio[3], alignItems: "flex-start", minHeight: medida.areaTactil, paddingVertical: espacio[3] },
  casilla: { width: 24, height: 24, borderRadius: 4, alignItems: "center", justifyContent: "center", backgroundColor: color.papel },
  interruptorFila: { flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: medida.areaTactil, paddingVertical: espacio[2] },
  chip: {
    height: medida.chipAlto,
    paddingHorizontal: espacio[4],
    borderRadius: radio.pildora,
    borderWidth: 1,
    borderColor: claro.lineaControl,
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[2],
    marginVertical: 4,
  },
  segmentado: { flexDirection: "row", backgroundColor: claro.superficie, borderRadius: radio.pildora, padding: 4, gap: 4 },
  segmento: { flex: 1, minHeight: 40, borderRadius: radio.pildora, alignItems: "center", justifyContent: "center" },
});
