/**
 * Piezas de video del Flujo 7: Tarjeta de reglas de contenido (completa y compacta), hoja
 * «Reglas de contenido», miniatura 9:16, Etiqueta de estado de video (cuatro variantes que se
 * distinguen sin color), Fila de métricas, Tarjeta de video y Lista de chequeo con estado.
 */
import { Pressable, StyleSheet, View } from "react-native";
import { formatearCantidad, type EstadoVideo } from "@clover/datos-rifadores";
import { Boton, Hoja, Icono, Texto, type NombreIcono } from "@/locales";
import { claro, color, esquina, espacio, margen } from "@/tema";
import { Enlace } from "./comun";
import type { FilaChequeo, VideoF7 } from "./guion";

// ---------------------------------------------------------------- Reglas de contenido

const DEBE_TENER = [
  "Formato vertical (9:16)",
  "Ligado a una rifa en venta",
  "El premio real, el mismo de la rifa",
  "Solo personas adultas en cámara",
  "La fecha del sorteo y el precio del boleto, dichos o escritos",
];
const NO_PUEDE = ["Menores de edad", "Dinero en efectivo ni lujo ostentoso", "Promesas como “gana seguro”", "Teléfonos, redes, enlaces o datos de pago"];

export const REGLAS_COMPACTAS = "Reglas: vertical, rifa en venta, premio real, adultos, fecha y precio. Sin menores, efectivo, promesas ni contactos.";

export function ReglasContenido({ compacta, onVerReglas }: { compacta?: boolean; onVerReglas: () => void }) {
  if (compacta) {
    return (
      <View style={estilos.compacta}>
        <Icono nombre="info" tamano={20} />
        <View style={{ flex: 1, gap: 2 }}>
          <Texto nivel="pie">{REGLAS_COMPACTAS}</Texto>
          <Enlace texto="Ver reglas" onPress={onVerReglas} verde pequeno />
        </View>
      </View>
    );
  }
  return (
    <View style={estilos.reglas}>
      <Texto nivel="h3">Reglas para que publiquemos tu video</Texto>
      <Texto nivel="pie" tono="secundario">
        Lo revisa una persona del equipo de Clover. Si no cumple, lo rechazamos y te decimos por qué.
      </Texto>
      <ListaReglas titulo="Debe tener" icono="check" filas={DEBE_TENER} />
      <ListaReglas titulo="No puede tener" icono="cerrar" filas={NO_PUEDE} />
      <View style={estilos.franja}>
        <Icono nombre="candado" tamano={20} />
        <Texto nivel="pie" style={{ flex: 1 }}>
          Lo ponemos nosotros: el número de autorización (Res. <Texto nivel="pie" mono>0000</Texto> de <Texto nivel="pie" mono>2026</Texto>) y la línea “Juega con responsabilidad · +18 · Aplican condiciones” se sobreimprimen solos en tu video.
        </Texto>
      </View>
      <Enlace texto="Ver todas las reglas" onPress={onVerReglas} verde />
    </View>
  );
}

function ListaReglas({ titulo, icono, filas }: { titulo: string; icono: NombreIcono; filas: string[] }) {
  return (
    <View style={{ gap: espacio[1] }}>
      <Texto nivel="rotulo" tono="secundario">
        {titulo}
      </Texto>
      {filas.map((f) => (
        <View key={f} style={{ flexDirection: "row", gap: espacio[2], alignItems: "flex-start" }}>
          <View style={{ paddingTop: 4 }}>
            <Icono nombre={icono} tamano={16} etiqueta={icono === "check" ? "Debe tener" : "No puede tener"} />
          </View>
          <Texto style={{ flex: 1 }}>{f}</Texto>
        </View>
      ))}
    </View>
  );
}

const REGLAS_COMPLETAS: [string, string][] = [
  ["El video", "Vertical (9:16), de 15 a 60 segundos. Ligado a una de tus rifas en venta. Muestra el premio real, el mismo de la rifa, nuevo y sobre un fondo limpio."],
  ["Las personas", "Solo adultos. Nunca menores de edad, ni de fondo."],
  [
    "Lo que dices",
    "Di o escribe la fecha del sorteo y el precio del boleto. Explica que el ganador sale de la lotería. Nada de “gana seguro”, “últimos boletos” si no es verdad ni “tu suerte va a cambiar”. Nada que invite a endeudarse.",
  ],
  ["Lo que no se muestra", "Dinero en efectivo, fajos de billetes, lujo ostentoso, casinos o apuestas."],
  ["Contacto y pagos", "Sin teléfonos, redes, correos, enlaces ni cuentas para pagar. Los boletos solo se pagan dentro de Clover."],
  ["Lo que agrega Clover", "El número de autorización y la línea “Juega con responsabilidad · +18 · Aplican condiciones” se sobreimprimen solos."],
];

export function HojaReglas({ visible, onCerrar }: { visible: boolean; onCerrar: () => void }) {
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo="Reglas de contenido" alta accion={<Boton texto="Entendido" onPress={onCerrar} bloque />}>
      {REGLAS_COMPLETAS.map(([t, x]) => (
        <View key={t} style={{ gap: espacio[1] }}>
          <Texto nivel="cuerpoFuerte">{t}</Texto>
          <Texto tono="secundario">{x}</Texto>
        </View>
      ))}
    </Hoja>
  );
}

// ---------------------------------------------------------------- Miniatura y sobreimpresión

export function Miniatura({ ancho, alto, duracion, apagada, sobreimpresion }: { ancho: number; alto: number; duracion?: string; apagada?: boolean; sobreimpresion?: boolean }) {
  return (
    <View style={[estilos.miniatura, { width: ancho, height: alto, backgroundColor: apagada ? claro.superficie : color.neutro[700] }]} importantForAccessibility="no-hide-descendants">
      <Icono nombre="video" tamano={ancho > 100 ? 48 : 24} color={apagada ? claro.texto3 : color.neutro[400]} />
      {apagada ? <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(255,255,255,0.5)" }]} /> : null}
      {duracion ? (
        <View style={estilos.duracion}>
          <Texto nivel="pie" mono style={{ color: color.papel }}>
            {duracion}
          </Texto>
        </View>
      ) : null}
      {sobreimpresion ? <Sobreimpresion /> : null}
    </View>
  );
}

/** Lo que Clover agrega solo al video: autorización y juego responsable. */
export function Sobreimpresion() {
  return (
    <View style={estilos.sobreimpresion}>
      <Texto nivel="pie" mono style={{ color: color.papel }}>
        Autorizada · Res. 0000 de 2026
      </Texto>
      <Texto nivel="pie" style={{ color: color.papel }}>
        Juega con responsabilidad · +18 · Aplican condiciones
      </Texto>
    </View>
  );
}

// ---------------------------------------------------------------- Etiqueta de estado de video

const ESTADOS: Record<EstadoVideo, { icono: NombreIcono; fondo: string; borde: string; tinta: string; discontinuo?: boolean }> = {
  "En revisión": { icono: "reloj", fondo: claro.superficie2, borde: claro.superficie2, tinta: color.tinta },
  Publicado: { icono: "check", fondo: color.verdeTrebol, borde: color.verdeTrebol, tinta: color.tinta },
  Rechazado: { icono: "error-circulo", fondo: color.papel, borde: color.tinta, tinta: color.tinta },
  Retirado: { icono: "ojo-tachado", fondo: claro.superficie, borde: color.neutro[400], tinta: color.neutro[600], discontinuo: true },
};

export function EtiquetaVideo({ estado }: { estado: EstadoVideo }) {
  const c = ESTADOS[estado];
  return (
    <View style={[estilos.etiqueta, { backgroundColor: c.fondo, borderColor: c.borde, borderStyle: c.discontinuo ? "dashed" : "solid" }]}>
      <Icono nombre={c.icono} tamano={16} color={c.tinta} />
      <Texto nivel="pie" style={{ color: c.tinta }}>
        {estado}
      </Texto>
    </View>
  );
}

// ---------------------------------------------------------------- Métricas

export interface Metrica {
  etiqueta: string;
  valor: number;
}

/** Tres cifras en mono. `arriba`: etiqueta encima (tarjetas); si no, debajo (resumen). */
export function FilaMetricas({ metricas, arriba, grande }: { metricas: Metrica[]; arriba?: boolean; grande?: boolean }) {
  return (
    <View style={estilos.metricas}>
      {metricas.map((m) => (
        <View key={m.etiqueta} style={{ flex: 1, gap: 2 }} accessible accessibilityLabel={`${m.etiqueta}: ${formatearCantidad(m.valor)}`}>
          {arriba ? (
            <Texto nivel="pie" tono="secundario">
              {m.etiqueta}
            </Texto>
          ) : null}
          <Texto nivel={grande ? "h3" : "cuerpoFuerte"} mono>
            {formatearCantidad(m.valor)}
          </Texto>
          {!arriba ? (
            <Texto nivel="pie" tono="secundario">
              {m.etiqueta}
            </Texto>
          ) : null}
        </View>
      ))}
    </View>
  );
}

export const metricasDe = (v: VideoF7): Metrica[] | null =>
  v.vistas === undefined
    ? null
    : [
        { etiqueta: "Vistas", valor: v.vistas },
        { etiqueta: "Guardados", valor: v.guardados ?? 0 },
        { etiqueta: "Boletos vendidos", valor: v.boletos ?? 0 },
      ];

// ---------------------------------------------------------------- Tarjeta de video

export function TarjetaVideo({ video, onPress, onCorregir, onEscribir }: { video: VideoF7; onPress: () => void; onCorregir: () => void; onEscribir: () => void }) {
  const metricas = metricasDe(video);
  return (
    <View style={estilos.tarjeta}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${video.titulo}, ${video.estado}. Ver detalle`} style={{ flexDirection: "row", gap: espacio[3] }}>
        <Miniatura ancho={72} alto={128} duracion={video.duracion} apagada={video.estado === "Retirado"} />
        <View style={{ flex: 1, gap: espacio[1] }}>
          <EtiquetaVideo estado={video.estado} />
          <Texto nivel="cuerpoFuerte">{video.titulo}</Texto>
          <Texto nivel="pie" tono="secundario">
            {video.rifa}
          </Texto>
          <Texto nivel="pie" mono tono="secundario">
            {video.linea}
          </Texto>
          {video.estado === "En revisión" ? (
            <Texto nivel="pie" tono="secundario">
              Lo revisa una persona del equipo de Clover. Las cifras aparecen cuando se publique.
            </Texto>
          ) : null}
          {video.estado === "Retirado" && video.motivo ? (
            <Texto nivel="pie" tono="secundario">
              {video.motivo}
            </Texto>
          ) : null}
        </View>
      </Pressable>
      {video.estado === "Rechazado" && video.motivo ? (
        <>
          <View style={estilos.motivo}>
            <Texto nivel="pie" style={{ fontWeight: "600" }}>
              Motivo
            </Texto>
            <Texto nivel="pie">{video.motivo}</Texto>
          </View>
          <Boton texto="Subir versión corregida" variante="secundario" onPress={onCorregir} bloque />
          <Pressable onPress={onEscribir} accessibilityRole="button" style={{ minHeight: 40, justifyContent: "center" }}>
            <Texto nivel="pie" tono="secundario">
              ¿Crees que es un error? <Texto nivel="pie" style={{ textDecorationLine: "underline", fontWeight: "600", color: color.tinta }}>Escríbenos</Texto>
            </Texto>
          </Pressable>
        </>
      ) : null}
      {metricas ? <FilaMetricas metricas={metricas} arriba /> : null}
    </View>
  );
}

export function TarjetaVideoEsqueleto() {
  return (
    <View style={[estilos.tarjeta, { flexDirection: "row" }]} accessibilityLabel="Cargando" accessibilityRole="progressbar">
      <View style={[estilos.miniatura, { width: 72, height: 128, backgroundColor: claro.superficie2 }]} />
      <View style={{ flex: 1, gap: espacio[2] }}>
        <View style={{ height: 16, width: "40%", backgroundColor: claro.superficie2, borderRadius: 4 }} />
        <View style={{ height: 16, width: "90%", backgroundColor: claro.superficie2, borderRadius: 4 }} />
        <View style={{ height: 12, width: "70%", backgroundColor: claro.superficie2, borderRadius: 4 }} />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- Lista de chequeo

export function ListaChequeo({
  filas,
  onAccion,
}: {
  filas: readonly FilaChequeo[];
  onAccion?: (accion: NonNullable<FilaChequeo["accion"]>) => void;
}) {
  return (
    <View>
      {filas.map((f, i) => (
        <View key={f.id} style={[estilos.chequeo, i > 0 && { borderTopWidth: 1, borderTopColor: claro.linea }]}>
          <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "flex-start" }}>
            <View style={{ paddingTop: 2 }}>
              <Icono nombre={f.cumple ? "check" : "alerta"} tamano={20} />
            </View>
            <Texto nivel={f.cumple ? "cuerpo" : "cuerpoFuerte"} style={{ flex: 1 }}>
              {f.texto}
            </Texto>
            <View style={[estilos.estadoChequeo, !f.cumple && { borderWidth: 1, borderColor: color.tinta }]}>
              <Texto nivel="pie" style={{ fontWeight: "600" }}>
                {f.cumple ? "Cumple" : "Revisar"}
              </Texto>
            </View>
          </View>
          {!f.cumple && f.observacion ? (
            <View style={{ paddingLeft: 28, gap: espacio[2] }}>
              <Texto nivel="pie">{f.observacion}</Texto>
              {f.accion === "agregar-texto" && onAccion ? (
                <Boton texto="Agregar al texto" variante="secundario" onPress={() => onAccion("agregar-texto")} style={{ alignSelf: "flex-start" }} />
              ) : null}
              {f.accion === "ver-segundo" && onAccion ? <Enlace texto="Ver el segundo 00:21" onPress={() => onAccion("ver-segundo")} pequeno /> : null}
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  reglas: { ...esquina.m, backgroundColor: claro.superficie, padding: espacio[4], gap: espacio[3] },
  compacta: {
    flexDirection: "row",
    gap: espacio[2],
    backgroundColor: claro.superficie,
    paddingHorizontal: margen,
    paddingVertical: espacio[2],
    borderBottomWidth: 1,
    borderBottomColor: claro.linea,
  },
  franja: { flexDirection: "row", gap: espacio[2], borderTopWidth: 1, borderTopColor: claro.linea, paddingTop: espacio[3] },
  miniatura: { ...esquina.s, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  duracion: { position: "absolute", left: 4, bottom: 4, backgroundColor: "rgba(0,0,0,0.6)", borderRadius: 4, paddingHorizontal: 4 },
  sobreimpresion: { position: "absolute", left: 0, right: 0, bottom: 0, padding: espacio[2], backgroundColor: "rgba(0,0,0,0.6)", gap: 2 },
  etiqueta: { ...esquina.s, borderWidth: 1, flexDirection: "row", alignItems: "center", gap: espacio[1], paddingHorizontal: espacio[2], paddingVertical: 2, alignSelf: "flex-start" },
  metricas: { flexDirection: "row", gap: espacio[3] },
  tarjeta: { ...esquina.m, borderWidth: 1, borderColor: claro.linea, padding: espacio[3], gap: espacio[3] },
  motivo: { ...esquina.s, backgroundColor: claro.superficie, padding: espacio[3], gap: espacio[1] },
  chequeo: { paddingVertical: espacio[3], gap: espacio[2] },
  estadoChequeo: { ...esquina.s, paddingHorizontal: espacio[2], paddingVertical: 2 },
});
