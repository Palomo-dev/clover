/** Estados de pantalla de `@clover/ui-movil`: cargando, esqueleto, vacío, error y las pantallas de permiso. */
import { CajaIcono, Cargando as CargandoBase, Esqueleto as EsqueletoBase } from "@clover/ui-movil";
import type { ReactNode } from "react";
import { Linking, View, type StyleProp, type ViewStyle } from "react-native";
import { color, espacio, esquina, margen, sombra } from "../tema";
import { Enlace, Tarjeta } from "./bloques";
import { Boton } from "./controles";
import { Icono, type NombreIcono } from "./Icono";
import { Texto, useTema } from "./Texto";

export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  return (
    <View style={{ flexGrow: 1, alignItems: "center", justifyContent: "center", padding: margen }}>
      <CargandoBase texto={texto} />
    </View>
  );
}

/** Marcador de carga: línea hasta 24 de alto; de ahí en adelante, bloque. `tarjeta`: la forma de una rifa. */
export function Esqueleto({ alto = 16, ancho = "100%", tarjeta, style }: { alto?: number; ancho?: number | `${number}%`; tarjeta?: boolean; style?: StyleProp<ViewStyle> }) {
  if (tarjeta) return <EsqueletoBase forma="tarjeta" style={style} />;
  return <EsqueletoBase forma={alto > 24 ? "bloque" : "linea"} alto={alto} ancho={ancho} style={[alto > 120 ? esquina.tarjeta : alto > 24 ? esquina.celda : null, style]} />;
}

/** Estado de pantalla completa: caja Menta (blanca si es un error) con Esquina Ganadora, título grande, una frase y su acción, a la izquierda. */
function EstadoPantalla({ icono, titulo, texto, accion, alerta }: { icono: NombreIcono; titulo: string; texto?: string; accion?: ReactNode; alerta?: boolean }) {
  return (
    <View accessibilityRole={alerta ? "alert" : undefined} accessibilityLiveRegion={alerta ? "assertive" : "none"} style={{ flexGrow: 1, justifyContent: "center", paddingVertical: espacio[8] }}>
      <CajaIcono icono={icono} tamano="l" tamanoIcono={48} style={[{ width: 96, height: 96 }, alerta ? [sombra.tarjeta, { backgroundColor: color.lienzo }] : null]} />
      <Texto nivel="h1" style={{ marginTop: espacio[5] }}>
        {titulo}
      </Texto>
      {texto ? (
        <Texto tono="secundario" style={{ marginTop: 10 }}>
          {texto}
        </Texto>
      ) : null}
      {accion ? <View style={{ marginTop: espacio[6], gap: 10, alignItems: "stretch" }}>{accion}</View> : null}
    </View>
  );
}

export function ErrorCarga({ titulo = "No pudimos cargar esto", mensaje, icono = "sin-red", onReintentar }: { titulo?: string; mensaje?: string; icono?: NombreIcono; onReintentar?: () => void }) {
  return (
    <EstadoPantalla
      alerta
      icono={icono}
      titulo={titulo}
      texto={mensaje ?? "Revisa tu conexión e intenta de nuevo."}
      accion={onReintentar ? <Boton texto="Reintentar" bloque onPress={onReintentar} /> : undefined}
    />
  );
}

/** Pantalla sin nada todavía. En `accion`, el botón que la llena (`bloque`). */
export function Vacio({ icono, titulo, texto, accion }: { icono: NombreIcono; titulo: string; texto?: string; accion?: ReactNode }) {
  return <EstadoPantalla icono={icono} titulo={titulo} texto={texto} accion={accion} />;
}

/** «Sin conexión. Es lo último que cargamos, a las 09:12.» con «Reintentar» a la derecha. */
export function AvisoSinRed({ texto, onReintentar }: { texto: string; onReintentar: () => void }) {
  return (
    <Tarjeta style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], paddingVertical: espacio[3] }}>
      <Icono nombre="sin-red" tamano={20} />
      <Texto nivel="pieFuerte" style={{ flex: 1 }} accessibilityLiveRegion="polite">
        {texto}
      </Texto>
      <Enlace enFila onPress={onReintentar}>Reintentar</Enlace>
    </Tarjeta>
  );
}

/** Contenido de la pantalla previa de permiso: explica para qué antes del diálogo del sistema. */
export function PermisoPrevio({ icono, titulo, texto, puntos }: { icono: NombreIcono; titulo: string; texto: string; puntos?: string[] }) {
  const tema = useTema();
  return (
    <View style={{ gap: espacio[4], paddingTop: espacio[6] }}>
      <CajaIcono icono={icono} tamano="l" tamanoIcono={32} />
      <Texto nivel="h1">{titulo}</Texto>
      <Texto tono="secundario">{texto}</Texto>
      {puntos?.map((p) => (
        <View key={p} style={{ flexDirection: "row", gap: espacio[3] }}>
          <Icono nombre="check" tamano={20} color={tema.textoSecundario} />
          <Texto style={{ flex: 1 }}>{p}</Texto>
        </View>
      ))}
    </View>
  );
}

/** Permiso negado: no se puede volver a pedir desde la app; se manda a Ajustes. */
export function PermisoNegado({ icono, titulo, texto, alternativa }: { icono: NombreIcono; titulo: string; texto: string; alternativa?: ReactNode }) {
  return (
    <View style={{ gap: espacio[4], paddingTop: espacio[6] }}>
      <CajaIcono icono={icono} tamano="l" tamanoIcono={32} tono="gris" />
      <Texto nivel="h1">{titulo}</Texto>
      <Texto tono="secundario">{texto}</Texto>
      <Boton texto="Abrir Ajustes" icono="ajustes" onPress={() => void Linking.openSettings()} bloque />
      {alternativa}
    </View>
  );
}
