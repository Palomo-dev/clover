/**
 * Piezas para compartir de R14: historia (9:16), publicación (4:5), mensaje de texto y código QR. Se arman con los
 * datos de la rifa. El nivel de garantías y la línea de juego responsable son fijos.
 */
import { formatearFecha, formatearPesos } from "@clover/datos-rifadores";
import { InsigniaVerificado, QrMarcador, TEXTO_NIVEL } from "@clover/ui-movil";
import { StyleSheet, View } from "react-native";
import { Bloque, dibujoCategoria, FotoPremio, Tarjeta, Texto } from "@/locales";
import { claro, color, espacio, esquina } from "@/tema";
import { sinCorte } from "./partes";

export type TipoPieza = "historia" | "publicacion" | "mensaje" | "qr";

export interface DatosPieza {
  premio: string;
  categoria: string;
  precio: number;
  fechaSorteo: string;
  horaSorteo: string;
  loteria: string;
  /** «Ganan las últimas tres cifras del premio mayor.» */
  reglaCorta: string;
  autorizacion?: string;
  rifador: string;
  enlace: string;
  mensaje: string;
}

export const PIEZAS: { tipo: TipoPieza; nombre: string; medida?: string; compartir: string }[] = [
  { tipo: "historia", nombre: "Historia", medida: "1080 × 1920", compartir: "Compartir la historia" },
  { tipo: "publicacion", nombre: "Publicación", medida: "1080 × 1350", compartir: "Compartir la publicación" },
  { tipo: "mensaje", nombre: "Mensaje", compartir: "Compartir el mensaje" },
  { tipo: "qr", nombre: "QR", compartir: "Compartir el código" },
];

const RESPONSABLE = "Juega con responsabilidad · +18 · Aplican condiciones";

/** Foto arriba y datos en negro sobre Trébol. Las dos medidas cambian el alto y cuánto cuentan. */
function PiezaVisual({ d, tipo }: { d: DatosPieza; tipo: "historia" | "publicacion" }) {
  const historia = tipo === "historia";
  return (
    <Bloque
      tono="trebol"
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${historia ? "Historia" : "Publicación"} de ${d.premio}: ${formatearPesos(d.precio)} el boleto, sortea el ${formatearFecha(d.fechaSorteo)} con ${d.loteria}. ${RESPONSABLE}`}
      style={[estilos.visual, historia ? { width: 264, height: 469 } : { width: 312, height: 390 }]}
    >
      <FotoPremio categoria={dibujoCategoria(d.categoria)} style={{ height: historia ? 208 : 172, aspectRatio: undefined, borderRadius: 0, borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }} />
      <View style={estilos.datos}>
        <Texto nivel="h2" accessibilityRole="text" numberOfLines={2} style={{ fontSize: 24, lineHeight: 27 }}>
          {d.premio}
        </Texto>
        <Texto nivel="h3" accessibilityRole="text" style={{ marginTop: 6, fontSize: 18 }}>
          {formatearPesos(d.precio)} el boleto
        </Texto>
        <Texto nivel="rotulo" style={estilos.apoyo}>
          Sortea el {formatearFecha(d.fechaSorteo)} · {d.horaSorteo}
        </Texto>
        {historia ? (
          <Texto nivel="rotulo" style={estilos.apoyo}>
            {d.loteria}. {d.reglaCorta}
          </Texto>
        ) : null}
        <View style={{ flex: 1, minHeight: espacio[2] }} />
        <Texto nivel="rotulo" numberOfLines={1} style={estilos.apoyo}>
          Rifa de {d.rifador}
        </Texto>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
          <InsigniaVerificado tamano={16} decorativo tono="pino" />
          <Texto nivel="rotulo" numberOfLines={1} style={[estilos.apoyo, { flex: 1 }]}>
            {d.autorizacion ? `${TEXTO_NIVEL.cinco} · ${d.autorizacion}` : TEXTO_NIVEL.verificada}
          </Texto>
        </View>
        <Texto nivel="rotulo" style={[estilos.apoyo, { fontSize: 11, lineHeight: 14, marginTop: 4 }]}>
          {RESPONSABLE}
        </Texto>
      </View>
    </Bloque>
  );
}

/** La pieza elegida, centrada. */
export function Pieza({ tipo, d }: { tipo: TipoPieza; d: DatosPieza }) {
  if (tipo === "mensaje") {
    return (
      <Tarjeta style={{ padding: 18 }}>
        <Texto selectable>{sinCorte(d.mensaje)}</Texto>
      </Tarjeta>
    );
  }
  if (tipo === "qr") {
    return (
      <Tarjeta style={{ padding: 22, alignItems: "center", alignSelf: "center", gap: espacio[1] }}>
        <View style={estilos.marcoQr}>
          <QrMarcador tamano={190} />
        </View>
        <Texto nivel="h3" accessibilityRole="text" centrado style={{ marginTop: espacio[3] }}>
          {d.premio}
        </Texto>
        <Texto nivel="pie" tono="secundario" centrado>
          {d.enlace}
        </Texto>
        <Texto nivel="datoPie" tono="secundario" centrado style={{ maxWidth: 220 }}>
          {RESPONSABLE}
        </Texto>
      </Tarjeta>
    );
  }
  return (
    <View style={{ alignItems: "center" }}>
      <PiezaVisual d={d} tipo={tipo} />
    </View>
  );
}

const estilos = StyleSheet.create({
  visual: { padding: 0, gap: 0 },
  datos: { flex: 1, paddingHorizontal: espacio[4], paddingTop: 14, paddingBottom: 14 },
  apoyo: { color: color.sobreProtagonista },
  marcoQr: { ...esquina.tarjeta, borderTopRightRadius: 20, padding: espacio[3], borderWidth: 1, borderColor: claro.borde },
});
