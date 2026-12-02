/**
 * Piezas para compartir de R14 (historia 1080 × 1920, publicación 1080 × 1350 y mensaje de
 * texto). Se componen a 320 px de ancho y se reducen a miniaturas de 140 px con su proporción
 * real. La línea de juego responsable es fija.
 */
import { formatearCantidad, formatearFecha, formatearPesos } from "@clover/datos-rifadores";
import { Pressable, StyleSheet, View } from "react-native";
import { Icono, Logo, Texto } from "@/locales";
import { claro, color, esquina, espacio } from "@/tema";
import { InsigniaVerificado } from "@clover/ui-movil";

export type TipoPieza = "historia" | "publicacion" | "mensaje";

export interface DatosPieza {
  premio: string;
  valorPremio: number;
  precio: number;
  boletos: number;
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

export const PIEZAS: { tipo: TipoPieza; nombre: string; medida?: string }[] = [
  { tipo: "historia", nombre: "Historia", medida: "1080 × 1920" },
  { tipo: "publicacion", nombre: "Publicación", medida: "1080 × 1350" },
  { tipo: "mensaje", nombre: "Mensaje de texto" },
];

const RESPONSABLE = "Juega con responsabilidad · +18 · Aplican condiciones";

function Datos({ d }: { d: DatosPieza }) {
  const items = [
    ["BOLETO", formatearPesos(d.precio)],
    ["BOLETOS", formatearCantidad(d.boletos)],
    ["SORTEO", `${formatearFecha(d.fechaSorteo)} · ${d.horaSorteo}`],
  ];
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      {items.map(([r, v]) => (
        <View key={r}>
          <Texto nivel="pie" mono style={{ color: color.neutro[600], letterSpacing: 0.7 }}>
            {r}
          </Texto>
          <Texto nivel="dato">{v}</Texto>
        </View>
      ))}
    </View>
  );
}

function Sello({ d }: { d: DatosPieza }) {
  return (
    <View style={estilos.sello}>
      <InsigniaVerificado tamano={16} decorativo />
      <Texto nivel="pie" style={{ flexShrink: 1 }}>
        Rifador verificado{d.autorizacion ? ` · Autorización ${d.autorizacion}` : ""}
      </Texto>
    </View>
  );
}

function Compra({ d }: { d: DatosPieza }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <View style={{ gap: 4, flex: 1 }}>
        <View style={estilos.chipCompra}>
          <Texto nivel="pie" style={{ fontWeight: "600", color: color.tinta }}>
            Compra tu boleto en Clover
          </Texto>
        </View>
        <Texto nivel="pie" mono>
          {d.enlace}
        </Texto>
      </View>
      <View style={estilos.qr}>
        <Icono nombre="qr" tamano={24} />
      </View>
    </View>
  );
}

const Linea = ({ d }: { d: DatosPieza }) => (
  <Texto nivel="pie">
    {d.loteria} · {d.reglaCorta}
  </Texto>
);

/** Pieza vertical a tamaño de composición (320 × 569). */
export function PiezaHistoria({ d }: { d: DatosPieza }) {
  return (
    <View style={[estilos.pieza, { width: 320, height: 569 }]}>
      <View style={estilos.banda}>
        <Logo negativo ancho={112} />
      </View>
      <View style={estilos.cuerpo}>
        <View style={[estilos.foto, { height: 112 }]}>
          <Icono nombre="premio" tamano={32} color={claro.texto2} />
        </View>
        <Texto nivel="h2">{d.premio}</Texto>
        <Texto nivel="dato">Premio avaluado en {formatearPesos(d.valorPremio)}</Texto>
        <Datos d={d} />
        <Linea d={d} />
        <Sello d={d} />
        <Texto nivel="pie">Rifa de {d.rifador}</Texto>
        <Compra d={d} />
        <View style={{ flex: 1 }} />
        <Texto nivel="pie" tono="secundario">
          {RESPONSABLE}
        </Texto>
      </View>
    </View>
  );
}

/** Pieza de publicación a tamaño de composición (360 × 450): imagen a la izquierda, datos a la derecha. */
export function PiezaPublicacion({ d }: { d: DatosPieza }) {
  return (
    <View style={[estilos.pieza, { width: 360, height: 450 }]}>
      <View style={estilos.banda}>
        <Logo negativo ancho={112} />
      </View>
      <View style={[estilos.cuerpo, { gap: 10 }]}>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <View style={[estilos.foto, { width: 112, height: 124 }]}>
            <Icono nombre="premio" tamano={32} color={claro.texto2} />
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <Texto nivel="h3">{d.premio}</Texto>
            <Texto nivel="pie" mono>
              Premio avaluado en {formatearPesos(d.valorPremio)}
            </Texto>
            <Texto nivel="pie">Rifa de {d.rifador}</Texto>
          </View>
        </View>
        <Datos d={d} />
        <Linea d={d} />
        <Sello d={d} />
        <Compra d={d} />
        <View style={{ flex: 1 }} />
        <Texto nivel="pie" tono="secundario">
          {RESPONSABLE}
        </Texto>
      </View>
    </View>
  );
}

export function PiezaMensaje({ d }: { d: DatosPieza }) {
  return (
    <View style={{ width: 320, height: 569, padding: 16, backgroundColor: color.neutro[50] }}>
      <View style={estilos.burbuja}>
        <Texto>{d.mensaje}</Texto>
      </View>
    </View>
  );
}

/** Miniatura de 140 px de ancho con la pieza reducida. */
export function Miniatura({ tipo, d, elegida, onPress, nombre, medida }: { tipo: TipoPieza; d: DatosPieza; elegida: boolean; onPress: () => void; nombre: string; medida?: string }) {
  const ancho = tipo === "publicacion" ? 360 : 320;
  const alto = tipo === "publicacion" ? 450 : 569;
  const escala = 140 / ancho;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: elegida }}
      accessibilityLabel={`${nombre}${medida ? `, ${medida}` : ""}${elegida ? ", elegida para compartir" : ""}`}
      style={{ width: 140, gap: 6 }}
    >
      <View style={[estilos.marco, { height: Math.round(alto * escala) }, elegida && estilos.elegida]} importantForAccessibility="no-hide-descendants">
        <View style={{ width: ancho, height: alto, transform: [{ scale: escala }], transformOrigin: "top left" }}>
          {tipo === "historia" ? <PiezaHistoria d={d} /> : tipo === "publicacion" ? <PiezaPublicacion d={d} /> : <PiezaMensaje d={d} />}
        </View>
      </View>
      <Texto nivel="pie" tono="secundario">
        {nombre}
        {medida ? (
          <Texto nivel="pie" mono tono="primario">
            {" "}· {medida}
          </Texto>
        ) : null}
      </Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  pieza: { backgroundColor: color.papel },
  banda: { height: 44, backgroundColor: color.tinta, justifyContent: "center", paddingHorizontal: 8 },
  cuerpo: { flex: 1, gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10 },
  foto: { ...esquina.m, backgroundColor: color.neutro[100], alignItems: "center", justifyContent: "center" },
  sello: { ...esquina.s, flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderColor: claro.linea, paddingHorizontal: 8, paddingVertical: 4, alignSelf: "flex-start" },
  chipCompra: { alignSelf: "flex-start", height: 28, paddingHorizontal: 10, borderRadius: 999, backgroundColor: color.verdeTrebol, justifyContent: "center" },
  qr: { ...esquina.s, width: 40, height: 40, borderWidth: 1, borderColor: color.neutro[200], alignItems: "center", justifyContent: "center" },
  burbuja: { padding: espacio[3], borderTopRightRadius: 16, borderBottomRightRadius: 16, borderBottomLeftRadius: 16, backgroundColor: color.papel, borderWidth: 1, borderColor: color.neutro[200] },
  marco: { ...esquina.s, width: 140, overflow: "hidden", borderWidth: 1, borderColor: claro.linea, backgroundColor: color.papel },
  elegida: { borderWidth: 2, borderColor: color.tinta },
});
