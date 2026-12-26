/**
 * Lo que el asistente muestra en su conversación: respuesta firmada sin burbuja, propuesta de texto, tabla de datos,
 * regla del premio mínimo, avance de la rifa, guion, subtítulos, revisión y «Escribiendo…».
 */
import { Burbuja, useReducirMovimiento } from "@clover/ui-movil";
import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { Rifa } from "@clover/datos-rifadores";
import { CajaIcono, dibujoCategoria, Fila, FotoPremio, Grupo, Icono, Lista, Progreso, Tarjeta, Texto, type NombreIcono } from "@/locales";
import { claro, color, espacio, esquina, estiloFamilia } from "@/tema";
import { ErrorEnvio, FirmaAsistente } from "./chat";
import { guionVideo, PENDIENTES_RIFA, SUBTITULOS } from "./guion";

/** Respuesta del asistente: su firma y el contenido sobre la página, sin burbuja. */
export function RespuestaAsistente({ texto, children }: { texto?: string; children?: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <FirmaAsistente />
      {texto ? <Parrafo>{texto}</Parrafo> : null}
      {children}
    </View>
  );
}

export function Parrafo({ children }: { children: string }) {
  return <Texto style={estiloFamilia(500)}>{children}</Texto>;
}

/** Botones compactos debajo de una respuesta. */
export function Botones({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{children}</View>;
}

/** Lo que pregunta el rifador: burbuja Trébol, con el archivo si lo adjuntó. */
export function PreguntaPropia({ texto, hora, adjunto, error, onReintentar }: { texto: string; hora: string; adjunto?: { icono: NombreIcono; texto: string }; error?: boolean; onReintentar?: () => void }) {
  return (
    <View style={{ alignItems: "flex-end", gap: 2 }}>
      <View accessible accessibilityLabel={`Tú, ${hora}: ${[adjunto?.texto, texto].filter(Boolean).join(". ")}`} style={{ maxWidth: 284 }}>
        <Burbuja tipo="propia" hora={hora} style={{ maxWidth: "100%" }}>
          {adjunto ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: -espacio[2] }}>
              <Icono nombre={adjunto.icono} tamano={20} color={color.sobreProtagonista} />
              <Texto style={[estilos.enBurbuja, { flexShrink: 1 }]}>{adjunto.texto}</Texto>
            </View>
          ) : null}
          {texto || null}
        </Burbuja>
      </View>
      {error ? <ErrorEnvio onReintentar={onReintentar} /> : null}
    </View>
  );
}

/** Texto que propone, tal como quedaría. */
export function TarjetaPropuesta({ children }: { children: string }) {
  return (
    <Tarjeta style={{ padding: 18 }}>
      <Parrafo>{children}</Parrafo>
    </Tarjeta>
  );
}

/** «Ahora dice» en gris y «Va a decir» en Menta. */
export function AntesDespues({ antes, despues }: { antes?: string; despues: string }) {
  return (
    <View style={{ gap: 10 }}>
      {antes ? (
        <Tarjeta variante="gris" style={{ gap: 4 }}>
          <Texto nivel="rotulo" tono="verde">
            Ahora dice
          </Texto>
          <Texto style={estilos.cambio}>{antes}</Texto>
        </Tarjeta>
      ) : null}
      <Tarjeta variante="menta" style={{ gap: 4 }}>
        <Texto nivel="rotulo">Va a decir</Texto>
        <Texto style={estilos.cambio}>{despues}</Texto>
      </Tarjeta>
    </View>
  );
}

export interface Dato {
  etiqueta: string;
  valor: string;
  /** Debajo de la etiqueta: «Hoy está vacío», «Revísalo». */
  nota?: string;
  revisar?: boolean;
  hablado?: string;
}

/** Tabla de dos columnas: el dato a la izquierda y su valor en la familia de marca a la derecha. */
export function TablaDatos({ datos, suelta }: { datos: readonly Dato[]; suelta?: boolean }) {
  return (
    <Lista suelta={suelta}>
      {datos.map((d) => (
        <View key={d.etiqueta} accessible accessibilityLabel={d.hablado ?? [d.etiqueta, d.valor, d.nota].filter(Boolean).join(", ")} style={estilos.dato}>
          <View style={{ flexShrink: 0, maxWidth: "50%" }}>
            <Texto style={estilos.etiqueta}>{d.etiqueta}</Texto>
            {d.nota ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                {d.revisar ? <Icono nombre="alerta" tamano={16} color={claro.textoSecundario} /> : null}
                <Texto nivel="datoPie" tono={d.revisar ? "verde" : "secundario"}>
                  {d.nota}
                </Texto>
              </View>
            ) : null}
          </View>
          <Texto nivel="h3" accessibilityRole="text" style={estilos.valor}>
            {d.valor}
          </Texto>
        </View>
      ))}
    </Lista>
  );
}

/** «Tu premio debe valer al menos $ 24.000.000», con la cuenta debajo. */
export function BloqueRegla({ minimo, cuenta }: { minimo: string; cuenta: string }) {
  return (
    <Tarjeta variante="menta" style={{ padding: 18, gap: 4 }}>
      <Texto nivel="pieFuerte">Tu premio debe valer al menos</Texto>
      <Texto nivel="display" accessibilityRole="text" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 40, lineHeight: 46 }}>
        {minimo}
      </Texto>
      <Texto nivel="pieFuerte">{cuenta}</Texto>
    </Tarjeta>
  );
}

/** «Llevas 4 de 6» y la lista: lo hecho con su chulo; lo que falta abre su paso. */
export function AvanceRifa({ onIr }: { onIr: (ruta: "/crear-rifa/evidencias") => void }) {
  const listos = PENDIENTES_RIFA.filter((p) => p.listo).length;
  const total = PENDIENTES_RIFA.length;
  return (
    <View style={{ gap: 10 }}>
      <Tarjeta variante="menta">
        <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
          <Texto nivel="h3" style={{ fontSize: 18 }}>
            Llevas {listos} de {total}
          </Texto>
          <Texto nivel="pieFuerte">Faltan {total - listos}</Texto>
        </View>
        <View accessibilityRole="progressbar" accessibilityLabel={`Llevas ${listos} de ${total}`} accessibilityValue={{ min: 0, max: total, now: listos }} style={estilos.riel}>
          <View style={{ width: `${(listos / total) * 100}%`, height: "100%", borderRadius: 3, backgroundColor: color.sobreEnergia }} />
        </View>
      </Tarjeta>
      <Grupo>
        {PENDIENTES_RIFA.map((p) =>
          p.listo ? (
            <Fila key={p.texto} titulo={p.texto} derecha={<Icono nombre="check" tamano={20} color={claro.textoVerde} etiqueta="Listo" />} />
          ) : (
            <Fila key={p.texto} titulo={p.texto} detalle={p.detalle} etiqueta={`${p.texto}, falta. ${p.detalle ?? ""}`} onPress={() => p.paso && onIr(p.paso)} />
          ),
        )}
      </Grupo>
    </View>
  );
}

/** Guion por tramos: el tiempo a la izquierda; qué decir y qué mostrar a la derecha. */
export function BloqueGuion({ rifa }: { rifa: Rifa }) {
  return (
    <Lista>
      {guionVideo(rifa).map((g) => (
        <View key={g.tiempo} style={{ flexDirection: "row", gap: 14, paddingVertical: 13 }}>
          <Texto nivel="h3" tono="verde" accessibilityRole="text" style={{ width: 70, fontSize: 14, lineHeight: 22 }}>
            {g.tiempo}
          </Texto>
          <View style={{ flex: 1, gap: 2 }}>
            <Texto style={estilos.cambio}>{g.dices}</Texto>
            <Texto nivel="datoPie" tono="secundario">
              Se ve: {g.imagen.charAt(0).toLowerCase() + g.imagen.slice(1)}
            </Texto>
          </View>
        </View>
      ))}
    </Lista>
  );
}

/** El video a la izquierda y lo que se oye, por tiempos, a la derecha. */
export function BloqueSubtitulos({ rifa, duracion }: { rifa: Rifa; duracion: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 14 }}>
      <View style={[esquina.celda, { width: 110, height: 170, overflow: "hidden" }]} accessible accessibilityLabel={`Video de ${duracion}`}>
        <FotoPremio categoria={dibujoCategoria(rifa.premio.categoria)} style={{ width: 110, height: 170, aspectRatio: undefined }} />
        <View style={estilos.duracion}>
          <Texto nivel="rotulo" style={{ color: color.lienzo }}>
            {duracion}
          </Texto>
        </View>
      </View>
      <View style={{ flex: 1 }}>
        <Lista suelta>
          {SUBTITULOS.map((s) => (
            <View key={s.tiempo} style={{ paddingVertical: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Texto nivel="datoPie" tono="secundario">
                  {s.tiempo}
                </Texto>
                {s.alerta ? <Icono nombre="alerta" tamano={16} color={claro.textoSecundario} etiqueta="Revisar" /> : null}
              </View>
              <Texto style={estilos.linea}>{s.texto}</Texto>
            </View>
          ))}
        </Lista>
      </View>
    </View>
  );
}

/** Filas de una revisión: lo que hay que corregir abre algo; lo demás va con chulo. */
export function ListaRevision({ filas }: { filas: readonly { id: string; texto: string; cumple: boolean; observacion?: string; onPress?: () => void }[] }) {
  return (
    <Grupo>
      {filas.map((f) => (
        <Fila key={f.id} izquierda={<CajaIcono icono={f.cumple ? "check" : "alerta"} tamanoIcono={20} />} titulo={f.texto} detalle={f.observacion} onPress={f.onPress} />
      ))}
    </Grupo>
  );
}

/** «Leyendo tu factura…» con su avance. */
export function Leyendo() {
  const quieto = useReducirMovimiento();
  const [valor, setValor] = useState(quieto ? 60 : 20);
  useEffect(() => {
    if (quieto) return;
    const t = setInterval(() => setValor((v) => Math.min(90, v + 10)), 250);
    return () => clearInterval(t);
  }, [quieto]);
  return (
    <Tarjeta style={{ paddingTop: 20 }}>
      <Progreso fina valor={valor} etiqueta="Leyendo tu factura" texto="Suele tardar menos de 20 segundos." />
    </Tarjeta>
  );
}

/** Tres puntos; quietos si el sistema pide reducir movimiento. */
export function Puntos() {
  const quieto = useReducirMovimiento();
  const [paso, setPaso] = useState(0);
  useEffect(() => {
    if (quieto) return;
    const t = setInterval(() => setPaso((p) => (p + 1) % 3), 350);
    return () => clearInterval(t);
  }, [quieto]);
  return (
    <View style={{ flexDirection: "row", gap: 6 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[0, 1, 2].map((i) => (
        <View key={i} style={[estilos.punto, { opacity: [1, 0.55, 0.3][(i - paso + 3) % 3] }]} />
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  enBurbuja: { ...estiloFamilia(500), fontSize: 15, lineHeight: 21, color: color.sobreProtagonista },
  cambio: { ...estiloFamilia(500), fontSize: 15, lineHeight: 22 },
  linea: { ...estiloFamilia(500), fontSize: 14, lineHeight: 20 },
  dato: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[4], minHeight: 50, paddingVertical: 10 },
  etiqueta: { ...estiloFamilia(500), fontSize: 15, lineHeight: 20 },
  valor: { flex: 1, textAlign: "right", fontSize: 16, lineHeight: 20 },
  riel: { height: 6, borderRadius: 3, overflow: "hidden", backgroundColor: color.energiaHundida },
  duracion: { position: "absolute", left: 6, bottom: 6, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: color.estructura },
  punto: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.sobreEnergia },
});
