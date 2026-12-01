/**
 * Controles: botón, botón de ícono, chip, campo, casilla, interruptor y segmentado.
 * Medidas de `diseno/clover/clover.css` (cl-btn, cl-btn-icono, cl-chip, cl-campo, cl-entrada, cl-casilla, cl-interruptor).
 */
import { forwardRef, type ComponentRef, type ReactNode } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { color, espacio, estilosTexto, fuente, medida, radio } from "../tema";
import { Icono, type NombreIcono } from "./Icono";
import { Texto, useTema } from "./Texto";

/* ---------- Botón ---------- */

export type VarianteBoton = "principal" | "compra" | "secundario" | "texto";

export interface PropsBoton {
  children: string;
  onPress?: () => void;
  variante?: VarianteBoton;
  icono?: NombreIcono;
  /** Ícono después del texto (p. ej. «adelante»). */
  iconoFinal?: NombreIcono;
  /** Parte del texto en Geist Mono (p. ej. «$ 80.000»). Se agrega después de `children`. */
  dato?: string;
  bloque?: boolean;
  deshabilitado?: boolean;
  cargando?: boolean;
  etiqueta?: string;
  pista?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Botón píldora de 48 px. «compra» es el único verde (Verde Trébol con texto negro). */
export function Boton({
  children,
  onPress,
  variante = "principal",
  icono,
  iconoFinal,
  dato,
  bloque,
  deshabilitado,
  cargando,
  etiqueta,
  pista,
  style,
  testID,
}: PropsBoton) {
  const tema = useTema();
  const inactivo = deshabilitado || cargando;
  const fondo = inactivo
    ? variante === "texto"
      ? "transparent"
      : tema.superficie2
    : variante === "compra"
      ? color.verdeTrebol
      : variante === "principal"
        ? tema.accion
        : "transparent";
  const colorTexto = inactivo ? tema.texto3 : variante === "compra" ? color.sobreVerde : variante === "principal" ? tema.sobreAccion : tema.texto;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={inactivo}
      accessibilityRole="button"
      accessibilityLabel={etiqueta ?? (dato ? `${children} ${dato}` : children)}
      accessibilityHint={pista}
      accessibilityState={{ disabled: Boolean(inactivo), busy: Boolean(cargando) }}
      style={({ pressed }) => [
        estilos.boton,
        { backgroundColor: fondo },
        variante === "secundario" && !inactivo ? { borderColor: tema.texto } : null,
        variante === "texto" ? { paddingHorizontal: espacio[3] } : null,
        bloque ? estilos.bloque : null,
        pressed && !inactivo ? { opacity: 0.85 } : null,
        style,
      ]}
    >
      {cargando ? <ActivityIndicator color={colorTexto} /> : icono ? <Icono nombre={icono} tamano={20} color={colorTexto} /> : null}
      <Texto
        nivel="cuerpoFuerte"
        numberOfLines={1}
        style={[{ color: colorTexto }, variante === "texto" && !inactivo ? estilos.subrayado : null]}
      >
        {children}
        {dato ? <Texto nivel="cuerpoFuerte" style={{ color: colorTexto, fontFamily: fuente.mono, fontWeight: "500" }}>{` ${dato}`}</Texto> : null}
      </Texto>
      {iconoFinal ? <Icono nombre={iconoFinal} tamano={20} color={colorTexto} /> : null}
    </Pressable>
  );
}

/* ---------- Botón de ícono ---------- */

export interface PropsBotonIcono {
  icono: NombreIcono;
  etiqueta: string;
  onPress?: () => void;
  variante?: "transparente" | "relleno" | "tinta";
  color?: string;
  activo?: boolean;
  deshabilitado?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Círculo de 48 px con ícono de 24. Siempre con etiqueta para el lector de pantalla. */
export function BotonIcono({ icono, etiqueta, onPress, variante = "transparente", color: c, activo, deshabilitado, style, testID }: PropsBotonIcono) {
  const tema = useTema();
  const fondo = variante === "relleno" ? tema.superficie2 : variante === "tinta" ? tema.accion : "transparent";
  const colorIcono = c ?? (variante === "tinta" ? tema.sobreAccion : deshabilitado ? tema.texto3 : tema.texto);
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={deshabilitado}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: Boolean(deshabilitado), selected: activo }}
      style={({ pressed }) => [estilos.botonIcono, { backgroundColor: pressed ? tema.superficie : fondo }, style]}
    >
      <Icono nombre={icono} tamano={24} color={colorIcono} />
    </Pressable>
  );
}

/* ---------- Chip ---------- */

export interface PropsChip {
  children: string;
  activo?: boolean;
  onPress?: () => void;
  icono?: NombreIcono;
  cuenta?: number;
  deshabilitado?: boolean;
  testID?: string;
}

/** Chip de 40 px a la vista y 48 de área táctil. Activo: negro con texto blanco (nunca verde). */
export function Chip({ children, activo, onPress, icono, cuenta, deshabilitado, testID }: PropsChip) {
  const tema = useTema();
  const c = deshabilitado ? tema.texto3 : activo ? tema.sobreAccion : tema.texto;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={deshabilitado}
      hitSlop={{ top: 4, bottom: 4 }}
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(activo), disabled: Boolean(deshabilitado) }}
      accessibilityLabel={cuenta !== undefined ? `${children}, ${cuenta}` : children}
      style={[
        estilos.chip,
        { borderColor: activo ? tema.accion : tema.linea, backgroundColor: activo ? tema.accion : tema.fondo },
      ]}
    >
      {icono ? <Icono nombre={icono} tamano={16} color={c} /> : null}
      <Texto nivel="cuerpo" style={{ color: c }} numberOfLines={1}>
        {children}
      </Texto>
      {cuenta !== undefined ? <Texto nivel="datoPie" style={{ color: c }}>{String(cuenta)}</Texto> : null}
    </Pressable>
  );
}

export function FilaChips({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }, style]}>{children}</View>;
}

/* ---------- Campo ---------- */

export interface PropsCampo extends Omit<TextInputProps, "style"> {
  etiqueta: string;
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

/** Campo con etiqueta arriba, ayuda y error debajo. Entrada de 48 px y esquinas de 8. */
export const Campo = forwardRef<ComponentRef<typeof TextInput>, PropsCampo>(function Campo(
  { etiqueta, ayuda, error, prefijo, sufijo, icono, mono, multilinea, deshabilitado, style, ...entrada },
  ref,
) {
  const tema = useTema();
  return (
    <View style={[{ gap: 6 }, style]}>
      <Texto nivel="pieFuerte">{etiqueta}</Texto>
      <View
        style={[
          estilos.entrada,
          { borderColor: error ? tema.error : tema.lineaControl, backgroundColor: deshabilitado ? tema.superficie : tema.fondo },
          multilinea ? { alignItems: "flex-start" } : null,
        ]}
      >
        {icono ? <Icono nombre={icono} tamano={20} color={tema.texto2} /> : null}
        {prefijo ? <Texto nivel="dato" tono="2">{prefijo}</Texto> : null}
        <TextInput
          ref={ref}
          editable={!deshabilitado}
          accessibilityLabel={etiqueta}
          accessibilityHint={error ?? ayuda}
          placeholderTextColor={tema.texto2}
          multiline={multilinea}
          style={[
            estilosTexto.cuerpo,
            { flex: 1, minWidth: 0, color: tema.texto, paddingVertical: 0 },
            multilinea ? { minHeight: 96, paddingTop: 12, paddingBottom: 12, textAlignVertical: "top" } : { height: 46 },
            mono ? { fontFamily: fuente.mono, fontWeight: "500" } : null,
          ]}
          {...entrada}
        />
        {sufijo}
      </View>
      {error ? (
        <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }} accessibilityLiveRegion="polite">
          <Icono nombre="error-circulo" tamano={16} color={tema.error} />
          <Texto nivel="pieFuerte" tono="error" style={{ flex: 1 }}>
            {error}
          </Texto>
        </View>
      ) : ayuda ? (
        <Texto nivel="pie" tono="2">
          {ayuda}
        </Texto>
      ) : null}
    </View>
  );
});

/* ---------- Casilla ---------- */

export function Casilla({
  marcada,
  onCambio,
  children,
  error,
  testID,
}: {
  marcada: boolean;
  onCambio: (v: boolean) => void;
  children: ReactNode;
  error?: boolean;
  testID?: string;
}) {
  const tema = useTema();
  return (
    <Pressable
      testID={testID}
      onPress={() => onCambio(!marcada)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: marcada }}
      style={{ flexDirection: "row", gap: espacio[3], alignItems: "flex-start", minHeight: medida.areaTactil, paddingVertical: espacio[3] }}
    >
      <View
        style={[
          estilos.casilla,
          { borderColor: error ? tema.error : marcada ? tema.accion : color.neutro[500], backgroundColor: marcada ? tema.accion : tema.fondo },
        ]}
      >
        {marcada ? <Icono nombre="check" tamano={16} color={tema.sobreAccion} /> : null}
      </View>
      <View style={{ flex: 1 }}>{typeof children === "string" ? <Texto>{children}</Texto> : children}</View>
    </Pressable>
  );
}

/* ---------- Interruptor ---------- */

/** En web, react-native-web pinta el pulgar activo verde azulado por defecto: se fija en papel. */
const PULGAR_WEB = (Platform.OS === "web" ? { activeThumbColor: color.papel } : {}) as Record<string, string>;

export function Interruptor({
  activo,
  onCambio,
  etiqueta,
  detalle,
  deshabilitado,
  testID,
}: {
  activo: boolean;
  onCambio: (v: boolean) => void;
  etiqueta: string;
  detalle?: string;
  deshabilitado?: boolean;
  testID?: string;
}) {
  const tema = useTema();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 56, paddingVertical: espacio[2] }}>
      <View style={{ flex: 1 }}>
        <Texto tono={deshabilitado ? "3" : "1"}>{etiqueta}</Texto>
        {detalle ? (
          <Texto nivel="pie" tono="2">
            {detalle}
          </Texto>
        ) : null}
      </View>
      <Switch
        testID={testID}
        value={activo}
        onValueChange={onCambio}
        disabled={deshabilitado}
        accessibilityLabel={etiqueta}
        trackColor={{ false: color.neutro[300], true: tema.accion }}
        thumbColor={color.papel}
        ios_backgroundColor={color.neutro[300]}
        {...PULGAR_WEB}
      />
    </View>
  );
}

/* ---------- Segmentado ---------- */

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
  const tema = useTema();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={etiqueta} style={[estilos.segmentado, { backgroundColor: tema.superficie }]}>
      {opciones.map((o) => {
        const activo = o.valor === valor;
        return (
          <Pressable
            key={o.valor}
            onPress={() => onCambio(o.valor)}
            accessibilityRole="tab"
            accessibilityState={{ selected: activo }}
            style={[estilos.segmento, activo ? { backgroundColor: tema.fondo, borderColor: tema.texto } : null]}
          >
            <Texto nivel={activo ? "cuerpoFuerte" : "cuerpo"} numberOfLines={1}>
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
    paddingHorizontal: espacio[5],
    borderRadius: radio.pildora,
    borderWidth: 1,
    borderColor: "transparent",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: espacio[2],
  },
  bloque: { alignSelf: "stretch" },
  subrayado: { textDecorationLine: "underline" },
  botonIcono: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  chip: {
    height: medida.chipAlto,
    paddingHorizontal: espacio[4],
    borderRadius: radio.pildora,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  entrada: {
    minHeight: medida.controlAlto,
    paddingHorizontal: espacio[4],
    borderWidth: 1,
    borderRadius: radio.s,
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[2],
  },
  casilla: { width: 24, height: 24, borderWidth: 2, borderRadius: 4, alignItems: "center", justifyContent: "center" },
  segmentado: { flexDirection: "row", borderRadius: radio.pildora, padding: 4, gap: 4 },
  segmento: {
    flex: 1,
    minHeight: 40,
    borderRadius: radio.pildora,
    borderWidth: 1,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: espacio[3],
  },
});
