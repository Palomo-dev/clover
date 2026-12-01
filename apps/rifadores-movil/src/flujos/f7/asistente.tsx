/**
 * Contenido estructurado de la conversación con el asistente (R27): tarjeta de cálculo, tarjeta
 * de sugerencia, datos detectados, lista de pendientes, bloque de guion, bloque de subtítulos,
 * adjunto en burbuja y «Escribiendo…». Todo guionizado.
 */
import { useEffect, useState } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";
import { Icono, Progreso, Texto } from "@/locales";
import { claro, color, esquina, espacio } from "@/tema";
import { Enlace } from "./comun";
import { FACTURA_LEIDA, GUION_VIDEO, PENDIENTES_RIFA, SUBTITULOS } from "./guion";

export function TarjetaCalculo({ filas, conclusion }: { filas: [string, string][]; conclusion: string }) {
  return (
    <View style={estilos.tarjeta}>
      {filas.map(([e, v]) => (
        <View key={e} style={estilos.fila} accessible accessibilityLabel={`${e}: ${v}`}>
          <Texto style={{ flex: 1 }}>{e}</Texto>
          <Texto mono>{v}</Texto>
        </View>
      ))}
      <View style={[estilos.fila, { borderTopWidth: 1, borderTopColor: claro.linea, paddingTop: espacio[2] }]}>
        <Icono nombre="check" tamano={20} />
        <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
          {conclusion}
        </Texto>
      </View>
    </View>
  );
}

export function TarjetaSugerencia({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <View style={estilos.sugerencia}>
      <Texto nivel="pie" style={{ fontWeight: "600" }}>
        {titulo}
      </Texto>
      <Texto>{texto}</Texto>
    </View>
  );
}

export function DatosDetectados() {
  return (
    <View style={estilos.tarjeta}>
      {FACTURA_LEIDA.map((d, i) => (
        <View key={d.etiqueta} style={[{ gap: 2, paddingVertical: espacio[2] }, i > 0 && { borderTopWidth: 1, borderTopColor: claro.linea }]} accessible accessibilityLabel={`${d.etiqueta}: ${d.valor}. ${d.estado}`}>
          <View style={estilos.fila}>
            <Texto nivel="pie" tono="secundario" style={{ flex: 1 }}>
              {d.etiqueta}
            </Texto>
            <Icono nombre={d.revisar ? "alerta" : "check"} tamano={16} />
            <Texto nivel="pie" style={{ fontWeight: d.revisar ? "600" : "500" }}>
              {d.estado}
            </Texto>
          </View>
          <Texto mono={d.mono}>{d.valor}</Texto>
        </View>
      ))}
    </View>
  );
}

export function ListaPendientes({ onIr }: { onIr: (ruta: string) => void }) {
  const listos = PENDIENTES_RIFA.filter((p) => p.listo).length;
  return (
    <View style={{ gap: espacio[3] }}>
      <Progreso valor={(listos / PENDIENTES_RIFA.length) * 100} />
      <Texto nivel="pie" mono tono="secundario">
        {listos} de {PENDIENTES_RIFA.length} listos
      </Texto>
      {PENDIENTES_RIFA.map((p) => (
        <View key={p.texto} style={[estilos.fila, { alignItems: "flex-start" }]}>
          <View style={{ paddingTop: 2 }}>
            <Icono nombre={p.listo ? "check-circulo" : "circulo"} tamano={20} color={p.listo ? claro.textoVerde : color.tinta} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Texto>{p.texto}</Texto>
            <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "center" }}>
              <Texto nivel="pie" style={{ fontWeight: "600" }}>
                {p.listo ? "Listo" : "Falta"}
              </Texto>
              {p.paso ? <Enlace texto="Ir al paso" onPress={() => onIr(p.paso ?? "")} pequeno /> : null}
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

export function BloqueGuion() {
  return (
    <View style={estilos.tarjeta}>
      {GUION_VIDEO.map((g, i) => (
        <View key={g.tiempo} style={[{ gap: 2, paddingVertical: espacio[2] }, i > 0 && { borderTopWidth: 1, borderTopColor: claro.linea }]}>
          <Texto nivel="pie" mono>
            {g.tiempo}
          </Texto>
          <Texto nivel="pie" tono="secundario">
            Imagen: {g.imagen}
          </Texto>
          <Texto>Dices: «{g.dices}»</Texto>
        </View>
      ))}
    </View>
  );
}

export function BloqueSubtitulos() {
  return (
    <View style={estilos.tarjeta}>
      {SUBTITULOS.map((s) => (
        <View key={s.tiempo} style={[estilos.fila, { alignItems: "flex-start", padding: espacio[1] }, s.alerta && { backgroundColor: claro.superficie }]}>
          <Texto nivel="pie" mono style={{ width: 44 }}>
            {s.tiempo}
          </Texto>
          <Texto style={{ flex: 1 }}>{s.texto}</Texto>
          {s.alerta ? <Icono nombre="alerta" tamano={16} etiqueta="Revisar" /> : null}
        </View>
      ))}
    </View>
  );
}

export function Adjunto({ icono, texto }: { icono: "factura" | "video"; texto: string }) {
  return (
    <View style={estilos.adjunto}>
      {icono === "video" ? (
        <View style={{ width: 48, height: 85, backgroundColor: color.neutro[700], borderRadius: 4, alignItems: "center", justifyContent: "center" }}>
          <Icono nombre="video" tamano={16} color={color.neutro[400]} />
        </View>
      ) : (
        <Icono nombre="factura" tamano={24} color={color.papel} />
      )}
      <Texto nivel="pie" mono tono="sobreTinta2" style={{ flexShrink: 1 }}>
        {texto}
      </Texto>
    </View>
  );
}

/** Tres puntos; estáticos si el sistema pide reducir movimiento. */
export function Escribiendo() {
  const [paso, setPaso] = useState(0);
  const [quieto, setQuieto] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setQuieto).catch(() => undefined);
  }, []);
  useEffect(() => {
    if (quieto) return;
    const t = setInterval(() => setPaso((p) => (p + 1) % 3), 350);
    return () => clearInterval(t);
  }, [quieto]);
  return (
    <View style={{ flexDirection: "row", gap: 6 }} accessibilityLabel="Escribiendo">
      {[0, 1, 2].map((i) => (
        <View key={i} style={[estilos.punto, { opacity: quieto || paso === i ? 1 : 0.35 }]} />
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { ...esquina.s, backgroundColor: color.papel, borderWidth: 1, borderColor: claro.linea, padding: espacio[3], gap: espacio[2] },
  fila: { flexDirection: "row", alignItems: "center", gap: espacio[2] },
  sugerencia: { ...esquina.s, backgroundColor: color.papel, borderWidth: 1, borderStyle: "dashed", borderColor: color.neutro[600], padding: espacio[3], gap: espacio[2] },
  adjunto: { flexDirection: "row", alignItems: "center", gap: espacio[2] },
  punto: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.tinta },
});
