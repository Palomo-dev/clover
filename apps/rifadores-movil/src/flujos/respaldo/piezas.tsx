/** Piezas del respaldo de entrega: el certificado, de dónde sale la plata y cuándo se usa. */
import { formatearPesos, type CertificadoRespaldo } from "@clover/datos-rifadores";
import { InsigniaVerificado } from "@clover/ui-movil";
import { View } from "react-native";
import { Bloque, Etiqueta, Fila, Grupo, Seccion, Tarjeta, Texto } from "@/locales";
import { color, espacio, esquina } from "@/tema";
import { sinCorte } from "../f6/partes";

export type EstadoCertificado = CertificadoRespaldo["estado"] | "al-publicar" | "no-aplica";

const ESTADO: Record<EstadoCertificado, { texto: string; tipo: "exito" | "neutra" | "activa" | "alerta" }> = {
  activo: { texto: "Activo", tipo: "exito" },
  en_uso: { texto: "En uso", tipo: "exito" },
  cerrado: { texto: "Cerrado", tipo: "activa" },
  anulado: { texto: "Anulado", tipo: "alerta" },
  "al-publicar": { texto: "Al publicar", tipo: "neutra" },
  "no-aplica": { texto: "No aplica todavía", tipo: "neutra" },
};

/** El certificado, en Pino; en uso, en negro; cerrado, en Menta. */
export function TarjetaRespaldo({ codigo, premio, cubreHasta, estado }: { codigo: string; premio: string; cubreHasta: number; estado: EstadoCertificado }) {
  const e = ESTADO[estado];
  const dentro = (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <InsigniaVerificado tamano={40} decorativo />
        <Etiqueta texto={e.texto} tipo={e.tipo} style={{ alignSelf: "center" }} />
      </View>
      <View style={{ marginTop: espacio[2] }}>
        <Texto nivel="pieFuerte" tono={estado === "cerrado" ? "primario" : "verde"}>
          Respaldo de entrega Clover
        </Texto>
        <Texto nivel="display" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 46, lineHeight: 52 }}>
          {codigo}
        </Texto>
      </View>
      <View style={{ flexDirection: "row", gap: espacio[4] }}>
        {[
          ["Premio", premio],
          ["Cubre hasta", formatearPesos(cubreHasta)],
        ].map(([rotulo, valor]) => (
          <View key={rotulo} style={{ flex: 1 }} accessible accessibilityLabel={`${rotulo}: ${valor}`}>
            <Texto nivel="rotulo" tono={estado === "cerrado" ? "primario" : "verde"}>
              {rotulo}
            </Texto>
            <Texto nivel="h3" accessibilityRole="text">
              {sinCorte(valor ?? "")}
            </Texto>
          </View>
        ))}
      </View>
    </>
  );
  if (estado === "en_uso" || estado === "anulado") {
    return (
      <Tarjeta variante="tinta" style={[esquina.bloque, { padding: espacio[5], backgroundColor: color.estructura }]}>
        {dentro}
      </Tarjeta>
    );
  }
  return <Bloque tono={estado === "cerrado" ? "menta" : "pino"}>{dentro}</Bloque>;
}

/** «De dónde sale la plata» y «Cuándo se usa». */
export function ComoResponde({ guardado, firmado, dias, onCompromiso }: { guardado?: number; firmado: boolean; dias: number; onCompromiso?: () => void }) {
  return (
    <>
      <Seccion titulo="De dónde sale la plata">
        <Grupo>
          <Fila icono="candado" titulo="Primero, de tus ventas" detalle={guardado ? sinCorte(`${formatearPesos(guardado)} guardados hoy`) : "Clover la guarda desde la primera venta"} />
          <Fila icono="banco" titulo="Si no alcanza, del fondo de Clover" detalle="La diferencia la pone Clover" />
          <Fila icono="documento" titulo={firmado ? "Tu compromiso firmado" : "Tu compromiso"} detalle="Le respondes a Clover por lo que pague" {...(onCompromiso ? { onPress: onCompromiso } : {})} />
        </Grupo>
      </Seccion>
      <Seccion titulo="Cuándo se usa">
        <Grupo>
          <Fila icono="reloj" titulo={`Si pasan ${dias} días sin entrega`} detalle="Contados desde que Clover verifica a quien ganó" />
          <Fila icono="regalo" titulo="Quien ganó recibe el mismo premio" detalle="O uno equivalente, de igual valor" />
        </Grupo>
      </Seccion>
    </>
  );
}
