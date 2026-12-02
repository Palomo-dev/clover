/**
 * Vista previa de perfil (R19): réplica en vivo de la cabecera de C19 con botones inactivos.
 */
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { formatearCantidad, type Rifador } from "@clover/datos-rifadores";
import { Avatar, Texto } from "@/locales";
import { claro, color, espacio, radio } from "@/tema";
import { InsigniaVerificado } from "@clover/ui-movil";

/** Nombre para el Avatar sin artículos: «Motos del Valle S.A.S.» → «MV». */
export const paraAvatar = (nombre: string) => nombre.replace(/\s(del|de|la|las|los|el|y)\s/gi, " ");

/** `2025-03` → `03/2025`. */
export const mesAnio = (aaaamm: string) => {
  const [a, m] = aaaamm.split("-");
  return `${m}/${a}`;
};

export function VistaPreviaPerfil({
  rifador,
  nombre,
  descripcion,
  ciudad,
  completa,
}: {
  rifador: Rifador;
  nombre: string;
  descripcion: string;
  ciudad: string;
  completa?: boolean;
}) {
  const [verMas, setVerMas] = useState(false);
  // Las cifras que la API aún no trae (null) no se muestran.
  const cifras = (
    [
      [rifador.seguidores, "seguidores"],
      [rifador.rifasRealizadas, "rifas realizadas"],
      [rifador.premiosEntregados, "premios entregados"],
    ] as [number | null, string][]
  ).filter((c): c is [number, string] => c[0] !== null);
  return (
    <View style={{ gap: espacio[3] }} accessibilityLabel="Vista previa del perfil público">
      <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "center" }}>
        <Avatar nombre={paraAvatar(nombre || rifador.nombre)} tamano={64} persona />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: espacio[2] }}>
            <Texto nivel="h3">{nombre || rifador.nombre}</Texto>
            {rifador.verificado ? (
              <View style={{ flexDirection: "row", gap: 4, alignItems: "center" }}>
                <InsigniaVerificado tamano={20} decorativo />
                <Texto nivel="pie">Rifador verificado</Texto>
              </View>
            ) : null}
          </View>
          <Texto nivel="pie" tono="secundario">
            {ciudad} · En Clover desde <Texto nivel="pie" mono tono="secundario">{mesAnio(rifador.enCloverDesde)}</Texto>
          </Texto>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: espacio[2] }}>
        {cifras.map(([n, e]) => (
          <View key={e} style={{ flex: 1 }} accessible accessibilityLabel={`${formatearCantidad(n)} ${e}`}>
            <Texto nivel="cuerpoFuerte" mono>
              {formatearCantidad(n)}
            </Texto>
            <Texto nivel="pie" tono="secundario">
              {e}
            </Texto>
          </View>
        ))}
      </View>
      <View>
        <Texto numberOfLines={verMas || completa ? undefined : 3}>{descripcion}</Texto>
        {!completa ? (
          <Pressable onPress={() => setVerMas((v) => !v)} accessibilityRole="button" hitSlop={8} style={{ alignSelf: "flex-start", minHeight: 32, justifyContent: "center" }}>
            <Texto nivel="pie" style={{ textDecorationLine: "underline", fontWeight: "600" }}>
              {verMas ? "Ver menos" : "Ver más"}
            </Texto>
          </Pressable>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", gap: espacio[2] }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[estilos.boton, { backgroundColor: color.tinta }]}>
          <Texto nivel="cuerpoFuerte" style={{ color: color.papel }}>
            Seguir
          </Texto>
        </View>
        <View style={[estilos.boton, { borderWidth: 1, borderColor: color.tinta }]}>
          <Texto nivel="cuerpoFuerte">Escribirle</Texto>
        </View>
      </View>
      <View style={estilos.pestanas} importantForAccessibility="no-hide-descendants">
        {["Videos", "Rifas activas", "Rifas pasadas", "Premios entregados"].map((p, i) => (
          <Texto key={p} nivel="pie" tono={i === 0 && completa ? "primario" : "secundario"} style={i === 0 && completa ? { fontWeight: "600" } : undefined}>
            {p}
          </Texto>
        ))}
      </View>
      <Texto nivel="pie" tono="secundario">
        Juega con responsabilidad · +18 · Aplican condiciones
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  boton: { flex: 1, minHeight: 48, borderRadius: radio.pildora, alignItems: "center", justifyContent: "center" },
  pestanas: { flexDirection: "row", flexWrap: "wrap", gap: espacio[3], borderBottomWidth: 1, borderBottomColor: claro.linea, paddingBottom: espacio[2] },
});
