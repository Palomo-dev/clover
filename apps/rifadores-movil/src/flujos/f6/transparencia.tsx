/**
 * Piezas comunes de la transparencia del sorteo (TR1 a TR3, `diseno/sorteo/`): lista de datos (`c2-datos`),
 * sección con título, botón con un ícono de sorteo, huella o enlace en mono con borde, número grande y lista de
 * pasos con ícono (`cl-pasos` con marca de ícono). Las usan `app/crear-rifa/sorteo.tsx`, `app/rifa/[id]/sorteo.tsx`
 * y `app/rifa/[id]/sello.tsx`.
 */
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Icono, Texto, type NombreIcono } from "@/locales";
import { claro, color, espacio, esquina, medida, radio } from "@/tema";
import { IconoSorteo, type NombreIconoSorteo } from "./iconos-sorteo";

// ---------------------------------------------------------------- Lista de datos

export interface FilaDatos {
  etiqueta: string;
  valor: ReactNode;
  /** Cifra en Geist Mono. */
  mono?: boolean;
  /** Texto para el lector de pantalla cuando `valor` no es texto plano. */
  leer?: string;
}

/** Etiqueta gris a la izquierda y valor a la derecha, con línea entre filas (`c2-datos`). */
export function Datos({ filas }: { filas: FilaDatos[] }) {
  return (
    <View>
      {filas.map((f, i) => (
        <View
          key={f.etiqueta}
          style={[estilos.fila, i < filas.length - 1 && estilos.filaLinea]}
          accessible
          accessibilityLabel={`${f.etiqueta}: ${f.leer ?? (typeof f.valor === "string" ? f.valor : "")}`}
        >
          <Texto tono="secundario" style={{ maxWidth: "50%" }}>
            {f.etiqueta}
          </Texto>
          {typeof f.valor === "string" ? (
            <Texto nivel={f.mono ? "dato" : "cuerpo"} style={{ flexShrink: 1, textAlign: "right" }}>
              {f.valor}
            </Texto>
          ) : (
            <View style={{ flexShrink: 1, alignItems: "flex-end" }}>{f.valor}</View>
          )}
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- Sección

export function SeccionTR({ titulo, children, vivo }: { titulo: string; children: ReactNode; vivo?: boolean }) {
  return (
    <View style={{ gap: espacio[3] }} accessibilityLiveRegion={vivo ? "polite" : undefined}>
      <Texto nivel="h3">{titulo}</Texto>
      {children}
    </View>
  );
}

// ---------------------------------------------------------------- Botón con ícono de sorteo

/** Botón en píldora de 48 px como `Boton`, pero con un ícono nuevo de sorteo (en vivo). */
export function BotonSorteo({
  texto,
  icono,
  onPress,
  variante = "primario",
  bloque,
  etiqueta,
}: {
  texto: string;
  icono: NombreIconoSorteo;
  onPress: () => void;
  variante?: "primario" | "secundario";
  bloque?: boolean;
  etiqueta?: string;
}) {
  const tinta = variante === "primario" ? color.papel : color.tinta;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={etiqueta ?? texto}
      style={({ pressed }) => [
        estilos.boton,
        { backgroundColor: variante === "primario" ? color.tinta : "transparent", borderColor: color.tinta },
        bloque && { alignSelf: "stretch" },
        pressed && { opacity: 0.8 },
      ]}
    >
      <IconoSorteo nombre={icono} tamano={20} color={tinta} />
      <Texto nivel="cuerpoFuerte" style={{ color: tinta }} numberOfLines={1}>
        {texto}
      </Texto>
    </Pressable>
  );
}

// ---------------------------------------------------------------- Huella o enlace

/** Texto en mono con borde (`s-huella--borde`): enlaces y huellas que se pueden leer completos. */
export function Huella({ texto, etiqueta }: { texto: string; etiqueta?: string }) {
  return (
    <View style={estilos.huella} accessible accessibilityLabel={etiqueta ?? texto}>
      <Texto nivel="pie" mono selectable>
        {texto}
      </Texto>
    </View>
  );
}

// ---------------------------------------------------------------- Número grande

/** Bloque gris centrado con rótulo, número de 64 px en mono y una etiqueta (`s-gris` + `s-numero-grande`). */
export function NumeroGrande({ rotulo, numero, etiqueta, leer }: { rotulo: string; numero: string; etiqueta: ReactNode; leer: string }) {
  return (
    <View style={estilos.gris} accessible accessibilityLabel={leer}>
      <Texto nivel="rotulo" mono tono="secundario">
        {rotulo}
      </Texto>
      <Texto mono style={estilos.numeroGrande}>
        {numero}
      </Texto>
      <View style={{ flexDirection: "row", justifyContent: "center", alignSelf: "stretch" }}>{etiqueta}</View>
    </View>
  );
}

/** Etiqueta blanca con borde gris para usar sobre el bloque gris (`cl-etiqueta--neutra` dentro de `s-gris`). */
export function EtiquetaClara({ texto }: { texto: string }) {
  return (
    <View style={estilos.etiquetaClara} accessible accessibilityLabel={`Estado: ${texto}`}>
      <Texto nivel="pie">{texto}</Texto>
    </View>
  );
}

// ---------------------------------------------------------------- Pasos con ícono

export interface PasoIcono {
  titulo: string;
  texto: string;
  icono: NombreIcono | { sorteo: NombreIconoSorteo };
}

/** Lista de pasos pendientes con un ícono en la marca (TR1b «Lo que implica»). */
export function PasosIcono({ pasos }: { pasos: PasoIcono[] }) {
  return (
    <View accessibilityRole="list">
      {pasos.map((p, i) => {
        const ultimo = i === pasos.length - 1;
        return (
          <View key={p.titulo} style={estilos.paso} accessible accessibilityLabel={`${p.titulo}. ${p.texto}`}>
            <View style={estilos.pasoGuia}>
              <View style={estilos.marca}>
                {typeof p.icono === "string" ? (
                  <Icono nombre={p.icono} tamano={16} color={claro.texto2} />
                ) : (
                  <IconoSorteo nombre={p.icono.sorteo} tamano={16} color={claro.texto2} />
                )}
              </View>
              {!ultimo ? <View style={estilos.conector} /> : null}
            </View>
            <View style={{ flex: 1, gap: 2, paddingBottom: ultimo ? 0 : espacio[4] }}>
              <Texto nivel="cuerpoFuerte">{p.titulo}</Texto>
              <Texto nivel="pie" tono="secundario">
                {p.texto}
              </Texto>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: espacio[4], paddingVertical: espacio[3] },
  filaLinea: { borderBottomWidth: 1, borderBottomColor: claro.linea },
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
  huella: { borderWidth: 1, borderColor: claro.linea, borderRadius: radio.s, paddingHorizontal: espacio[3], paddingVertical: espacio[2] },
  gris: { ...esquina.m, backgroundColor: claro.superficie, padding: espacio[4], gap: espacio[1], alignItems: "center" },
  numeroGrande: { fontSize: 64, lineHeight: 64, letterSpacing: -1.28 },
  etiquetaClara: { ...esquina.s, borderWidth: 1, borderColor: claro.lineaControl, backgroundColor: color.papel, paddingHorizontal: espacio[2], paddingVertical: 2 },
  paso: { flexDirection: "row", gap: espacio[3] },
  pasoGuia: { width: 24, alignItems: "center" },
  marca: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: color.neutro[400], backgroundColor: color.papel, alignItems: "center", justifyContent: "center" },
  conector: { width: 2, flex: 1, minHeight: 12, backgroundColor: claro.linea },
});
