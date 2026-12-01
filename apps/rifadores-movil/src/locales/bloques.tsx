/**
 * Bloques locales de contenido: tarjeta, filas de lista, etiquetas de estado, avisos,
 * chips de origen (ley / supuesto), progreso, resumen de cifras y avatar.
 */
import { type ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import type { OrigenPorcentaje } from "@clover/datos-rifadores";
import { claro, color, esquina, espacio, medida, radio } from "../tema";
import { Icono, type NombreIcono } from "./Icono";
import { Texto } from "./Texto";

// ---------------------------------------------------------------- Tarjeta y secciones

export interface PropsTarjeta {
  children: ReactNode;
  variante?: "borde" | "gris" | "tinta";
  onPress?: () => void;
  etiqueta?: string;
  style?: StyleProp<ViewStyle>;
}

/** Tarjeta con esquina ganadora (16 px, superior derecha recta). */
export function Tarjeta({ children, variante = "borde", onPress, etiqueta, style }: PropsTarjeta) {
  const fondo = variante === "gris" ? claro.superficie : variante === "tinta" ? color.tinta : color.papel;
  const contenido = (
    <View
      style={[
        estilos.tarjeta,
        { backgroundColor: fondo, borderWidth: variante === "borde" ? 1 : 0 },
        style,
      ]}
    >
      {children}
    </View>
  );
  if (!onPress) return contenido;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={etiqueta} style={({ pressed }) => pressed && { opacity: 0.85 }}>
      {contenido}
    </Pressable>
  );
}

export function Seccion({
  titulo,
  accion,
  children,
  style,
}: {
  titulo?: string;
  accion?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ gap: espacio[3] }, style]}>
      {titulo ? (
        <View style={estilos.seccionCabeza}>
          <Texto nivel="h3" style={{ flex: 1 }}>
            {titulo}
          </Texto>
          {accion}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Separador({ sobreTinta }: { sobreTinta?: boolean }) {
  return <View style={{ height: 1, backgroundColor: sobreTinta ? color.neutro[800] : claro.linea }} />;
}

// ---------------------------------------------------------------- Filas de lista

export interface PropsFila {
  titulo: string;
  detalle?: string;
  icono?: NombreIcono;
  /** Contenido a la derecha (cifra, etiqueta). */
  derecha?: ReactNode;
  onPress?: () => void;
  /** Muestra el chevrón «adelante» si es tocable. */
  chevron?: boolean;
  sobreTinta?: boolean;
  etiqueta?: string;
  insignia?: number;
}

export function Fila({ titulo, detalle, icono, derecha, onPress, chevron = Boolean(onPress), sobreTinta, etiqueta, insignia }: PropsFila) {
  const tinta = sobreTinta ? color.papel : color.tinta;
  const cuerpo = (
    <View style={estilos.fila}>
      {icono ? <Icono nombre={icono} tamano={24} color={tinta} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Texto tono={sobreTinta ? "sobreTinta" : "primario"}>{titulo}</Texto>
        {detalle ? (
          <Texto nivel="pie" tono={sobreTinta ? "sobreTinta2" : "secundario"}>
            {detalle}
          </Texto>
        ) : null}
      </View>
      {insignia ? <Insignia valor={insignia} /> : null}
      {derecha}
      {chevron ? <Icono nombre="adelante" tamano={20} color={sobreTinta ? color.neutro[400] : claro.texto2} /> : null}
    </View>
  );
  if (!onPress) return cuerpo;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={etiqueta ?? [titulo, detalle, insignia ? `${insignia} sin leer` : undefined].filter(Boolean).join(", ")}
      style={({ pressed }) => pressed && { backgroundColor: sobreTinta ? color.neutro[900] : claro.superficie }}
    >
      {cuerpo}
    </Pressable>
  );
}

export function Lista({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const hijos = Array.isArray(children) ? children.filter(Boolean) : [children];
  return (
    <View style={style}>
      {hijos.map((h, i) => (
        <View key={i}>
          {i > 0 ? <Separador /> : null}
          {h}
        </View>
      ))}
    </View>
  );
}

/** Cuenta de no leídos: círculo negro con cifra blanca. */
export function Insignia({ valor }: { valor: number }) {
  return (
    <View style={estilos.insignia} accessibilityLabel={`${valor} sin leer`}>
      <Texto nivel="pie" mono style={{ color: color.papel }}>
        {valor}
      </Texto>
    </View>
  );
}

// ---------------------------------------------------------------- Etiquetas de estado

export type TipoEtiqueta = "activa" | "exito" | "pendiente" | "neutra" | "alerta" | "ganador" | "dato";

/**
 * Etiqueta de estado con esquina ganadora. Nunca depende solo del color: lleva palabra e ícono.
 * «exito» = Verde Texto sin fondo (Autorizada, Pagado, Verificado). «ganador» es la única con fondo verde.
 */
export function Etiqueta({ texto, tipo = "neutra", icono }: { texto: string; tipo?: TipoEtiqueta; icono?: NombreIcono }) {
  const config: Record<TipoEtiqueta, { fondo: string; borde: string; tinta: string; icono?: NombreIcono }> = {
    activa: { fondo: color.tinta, borde: color.tinta, tinta: color.papel },
    exito: { fondo: "transparent", borde: claro.textoVerde, tinta: claro.textoVerde, icono: "check-circulo" },
    pendiente: { fondo: "transparent", borde: claro.lineaControl, tinta: color.tinta, icono: "reloj" },
    neutra: { fondo: claro.superficie, borde: claro.superficie, tinta: color.tinta },
    alerta: { fondo: "transparent", borde: color.tinta, tinta: color.tinta, icono: "alerta" },
    ganador: { fondo: color.verdeTrebol, borde: color.verdeTrebol, tinta: color.tinta, icono: "ganador" },
    dato: { fondo: claro.superficie, borde: claro.superficie, tinta: color.tinta },
  };
  const c = config[tipo];
  const ic = icono ?? c.icono;
  return (
    <View style={[estilos.etiqueta, { backgroundColor: c.fondo, borderColor: c.borde }]}>
      {ic ? <Icono nombre={ic} tamano={16} color={c.tinta} /> : null}
      <Texto nivel="pie" mono={tipo === "dato"} style={{ color: c.tinta }}>
        {texto}
      </Texto>
    </View>
  );
}

/**
 * Chip que dice de dónde sale un porcentaje (rx-chip-ley / rx-chip-supuesto del diseño):
 * «Regla legal» con borde y sin relleno; «Supuesto» relleno gris 800 con texto blanco.
 */
export function ChipOrigen({ origen, sobreTinta }: { origen: OrigenPorcentaje; sobreTinta?: boolean }) {
  const ley = origen === "ley";
  const tinta = ley ? (sobreTinta ? color.papel : color.tinta) : color.papel;
  return (
    <View
      style={[estilos.chipOrigen, ley ? { borderWidth: 1, borderColor: tinta } : { backgroundColor: color.neutro[800] }]}
      accessible
      accessibilityLabel={ley ? "Regla legal" : "Supuesto"}
    >
      <Texto nivel="pie" style={{ color: tinta }}>
        {ley ? "Regla legal" : "Supuesto"}
      </Texto>
    </View>
  );
}

// ---------------------------------------------------------------- Avisos

export type TipoAviso = "info" | "exito" | "alerta" | "tinta" | "error";

export function Aviso({
  titulo,
  texto,
  tipo = "info",
  icono,
  accion,
  children,
}: {
  titulo?: string;
  texto?: string;
  tipo?: TipoAviso;
  icono?: NombreIcono;
  accion?: ReactNode;
  children?: ReactNode;
}) {
  const tinta = tipo === "tinta";
  const fondo = tinta ? color.tinta : tipo === "info" ? claro.superficie : color.papel;
  const borde = tipo === "alerta" ? color.tinta : tipo === "error" ? claro.error : tipo === "exito" ? claro.textoVerde : fondo;
  const ic: NombreIcono =
    icono ?? (tipo === "alerta" ? "alerta" : tipo === "error" ? "error-circulo" : tipo === "exito" ? "check-circulo" : "info");
  const colorIcono = tipo === "exito" ? claro.textoVerde : tipo === "error" ? claro.error : tinta ? color.papel : color.tinta;
  return (
    <View
      style={[estilos.aviso, { backgroundColor: fondo, borderColor: borde, borderWidth: tipo === "alerta" || tipo === "error" ? 2 : 1 }]}
      accessibilityRole={tipo === "alerta" || tipo === "error" ? "alert" : undefined}
    >
      <Icono nombre={ic} tamano={20} color={colorIcono} />
      <View style={{ flex: 1, gap: espacio[1] }}>
        {titulo ? (
          <Texto nivel="cuerpoFuerte" tono={tinta ? "sobreTinta" : "primario"}>
            {titulo}
          </Texto>
        ) : null}
        {texto ? (
          <Texto nivel={titulo ? "pie" : "cuerpo"} tono={tinta ? "sobreTinta2" : titulo ? "secundario" : "primario"}>
            {texto}
          </Texto>
        ) : null}
        {children}
        {accion}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- Progreso

export function Progreso({ valor, texto, fina, sobreTinta }: { valor: number; texto?: string; fina?: boolean; sobreTinta?: boolean }) {
  const v = Math.max(0, Math.min(100, valor));
  return (
    <View style={{ gap: espacio[2] }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(v) }}>
      <View style={[estilos.progreso, fina && { height: 4 }, { backgroundColor: sobreTinta ? color.neutro[800] : claro.superficie2 }]}>
        <View style={{ width: `${v}%`, height: "100%", backgroundColor: color.verdeTrebol, borderRadius: radio.pildora }} />
      </View>
      {texto ? (
        <Texto nivel="pie" tono={sobreTinta ? "sobreTinta2" : "secundario"}>
          {texto}
        </Texto>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- Resumen de cifras

export interface FilaResumen {
  concepto: string;
  valor: string;
  detalle?: string;
  origen?: OrigenPorcentaje;
  fuerte?: boolean;
}

/** Desglose de cifras: concepto a la izquierda, cifra en mono a la derecha. */
export function Resumen({ filas, total, sobreTinta }: { filas: FilaResumen[]; total?: FilaResumen; sobreTinta?: boolean }) {
  const tono = sobreTinta ? "sobreTinta" : "primario";
  return (
    <View style={{ gap: espacio[3] }}>
      {filas.map((f) => (
        <View key={f.concepto} style={{ gap: espacio[1] }} accessible accessibilityLabel={`${f.concepto}: ${f.valor}`}>
          <View style={estilos.resumenFila}>
            <Texto nivel={f.fuerte ? "cuerpoFuerte" : "cuerpo"} tono={tono} style={{ flex: 1 }}>
              {f.concepto}
            </Texto>
            <Texto nivel={f.fuerte ? "cuerpoFuerte" : "cuerpo"} tono={tono} mono>
              {f.valor}
            </Texto>
          </View>
          {f.detalle || f.origen ? (
            <View style={[estilos.resumenFila, { justifyContent: "flex-start", gap: espacio[2], flexWrap: "wrap" }]}>
              {f.origen ? <ChipOrigen origen={f.origen} /> : null}
              {f.detalle ? (
                <Texto nivel="pie" tono={sobreTinta ? "sobreTinta2" : "secundario"} style={{ flexShrink: 1 }}>
                  {f.detalle}
                </Texto>
              ) : null}
            </View>
          ) : null}
        </View>
      ))}
      {total ? (
        <>
          <Separador sobreTinta={sobreTinta} />
          <View style={estilos.resumenFila} accessible accessibilityLabel={`${total.concepto}: ${total.valor}`}>
            <Texto nivel="cuerpoFuerte" tono={tono} style={{ flex: 1 }}>
              {total.concepto}
            </Texto>
            <Texto nivel="h3" tono={tono} mono>
              {total.valor}
            </Texto>
          </View>
          {total.detalle ? (
            <Texto nivel="pie" tono={sobreTinta ? "sobreTinta2" : "secundario"}>
              {total.detalle}
            </Texto>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- Avatar

/** Avatar de rifador o empresa: iniciales con esquina ganadora. */
export function Avatar({ nombre, tamano = 48, persona }: { nombre: string; tamano?: 32 | 48 | 64 | 96; persona?: boolean }) {
  const iniciales = nombre
    .replace(/S\.A\.S\.|S\.A\./g, "")
    .split(/\s+/)
    .filter((p) => p && !["de", "del", "la", "las", "los", "y"].includes(p.toLowerCase()))
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  const r = tamano / 3;
  return (
    <View
      style={[
        { width: tamano, height: tamano, backgroundColor: color.tinta, alignItems: "center", justifyContent: "center" },
        persona ? { borderRadius: tamano / 2 } : { borderTopLeftRadius: r, borderBottomLeftRadius: r, borderBottomRightRadius: r },
      ]}
      importantForAccessibility="no-hide-descendants"
    >
      <Texto nivel={tamano >= 64 ? "h2" : "cuerpoFuerte"} style={{ color: color.papel }}>
        {iniciales}
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { ...esquina.m, borderColor: claro.linea, padding: espacio[4], gap: espacio[3] },
  seccionCabeza: { flexDirection: "row", alignItems: "center", gap: espacio[2] },
  fila: { flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: medida.areaTactil + 8, paddingVertical: espacio[3] },
  insignia: { minWidth: 24, height: 24, paddingHorizontal: 6, borderRadius: 12, backgroundColor: color.tinta, alignItems: "center", justifyContent: "center" },
  etiqueta: { ...esquina.s, borderWidth: 1, flexDirection: "row", alignItems: "center", gap: espacio[1], paddingHorizontal: espacio[2], paddingVertical: 4, alignSelf: "flex-start" },
  chipOrigen: { ...esquina.s, flexDirection: "row", alignItems: "center", height: 22, paddingHorizontal: espacio[2], alignSelf: "flex-start" },
  aviso: { ...esquina.m, flexDirection: "row", gap: espacio[3], padding: espacio[4] },
  progreso: { height: 8, borderRadius: radio.pildora, overflow: "hidden" },
  resumenFila: { flexDirection: "row", alignItems: "baseline", gap: espacio[3] },
});
