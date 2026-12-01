/**
 * Estados de pantalla comunes: cargando, error con reintento, vacío y las pantallas de permiso
 * (previa propia y permiso negado con enlace a Ajustes).
 */
import { type ReactNode } from "react";
import { ActivityIndicator, Linking, StyleSheet, View } from "react-native";
import { claro, color, esquina, espacio } from "../tema";
import { Boton } from "./controles";
import { Icono, type NombreIcono } from "./Icono";
import { Texto } from "./Texto";

export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  return (
    <View style={estilos.centro} accessibilityLiveRegion="polite" accessibilityLabel={texto}>
      <ActivityIndicator color={color.tinta} size="large" />
      <Texto tono="secundario">{texto}</Texto>
    </View>
  );
}

export function ErrorCarga({ mensaje, onReintentar }: { mensaje?: string; onReintentar?: () => void }) {
  return (
    <View style={estilos.centro} accessibilityRole="alert">
      <View style={estilos.caja}>
        <Icono nombre="alerta" tamano={32} />
      </View>
      <Texto nivel="h3" centrado>
        No pudimos cargar esto
      </Texto>
      <Texto tono="secundario" centrado>
        {mensaje ?? "Revisa tu conexión e inténtalo de nuevo."}
      </Texto>
      {onReintentar ? <Boton texto="Reintentar" variante="secundario" onPress={onReintentar} /> : null}
    </View>
  );
}

export function Vacio({
  icono,
  titulo,
  texto,
  accion,
}: {
  icono: NombreIcono;
  titulo: string;
  texto?: string;
  accion?: ReactNode;
}) {
  return (
    <View style={[estilos.centro, { paddingVertical: espacio[7] }]}>
      <View style={estilos.caja}>
        <Icono nombre={icono} tamano={32} />
      </View>
      <Texto nivel="h3" centrado>
        {titulo}
      </Texto>
      {texto ? (
        <Texto tono="secundario" centrado>
          {texto}
        </Texto>
      ) : null}
      {accion}
    </View>
  );
}

/** Contenido de la pantalla previa de permiso: explica para qué antes del diálogo del sistema. */
export function PermisoPrevio({
  icono,
  titulo,
  texto,
  puntos,
}: {
  icono: NombreIcono;
  titulo: string;
  texto: string;
  puntos?: string[];
}) {
  return (
    <View style={{ gap: espacio[5], paddingTop: espacio[6] }}>
      <View style={[estilos.caja, { width: 96, height: 96 }]}>
        <Icono nombre={icono} tamano={48} />
      </View>
      <Texto nivel="h2">{titulo}</Texto>
      <Texto>{texto}</Texto>
      {puntos?.map((p) => (
        <View key={p} style={{ flexDirection: "row", gap: espacio[3] }}>
          <Icono nombre="check" tamano={20} color={claro.textoVerde} />
          <Texto style={{ flex: 1 }}>{p}</Texto>
        </View>
      ))}
    </View>
  );
}

/** Permiso negado: no se puede volver a pedir desde la app; se manda a Ajustes. */
export function PermisoNegado({ icono, titulo, texto, alternativa }: { icono: NombreIcono; titulo: string; texto: string; alternativa?: ReactNode }) {
  return (
    <View style={{ gap: espacio[5], paddingTop: espacio[6] }}>
      <View style={[estilos.caja, { width: 96, height: 96 }]}>
        <Icono nombre={icono} tamano={48} />
      </View>
      <Texto nivel="h2">{titulo}</Texto>
      <Texto>{texto}</Texto>
      <Boton texto="Abrir Ajustes" icono="ajustes" onPress={() => void Linking.openSettings()} bloque />
      {alternativa}
    </View>
  );
}

const estilos = StyleSheet.create({
  centro: { alignItems: "center", justifyContent: "center", gap: espacio[3], padding: espacio[5], flexGrow: 1 },
  caja: { ...esquina.m, width: 64, height: 64, backgroundColor: claro.superficie, alignItems: "center", justifyContent: "center" },
});
