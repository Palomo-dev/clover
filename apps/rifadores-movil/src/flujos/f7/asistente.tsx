/**
 * Lo que el asistente muestra en su conversación: respuesta firmada sin burbuja, propuesta de texto, tabla de datos,
 * regla del premio mínimo, avance de la rifa, guion, subtítulos, revisión y «Escribiendo…».
 */
import { Burbuja, useReducirMovimiento } from "@clover/ui-movil";
import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { VistaConEtiqueta } from "@clover/ui-movil";
import { Boton, CajaIcono, Fila, Grupo, Hoja, Icono, Lista, PortadaPremio, type PremioConFoto, Progreso, Tarjeta, Texto, type NombreIcono } from "@/locales";
import { claro, color, espacio, esquina, estiloFamilia } from "@/tema";
import { ErrorEnvio, FirmaAsistente } from "./chat";

/** Respuesta del asistente: su firma y el contenido sobre la página, sin burbuja. */
export function RespuestaAsistente({ texto, equipo, children }: { texto?: string; /** La escribió una persona de Clover. */ equipo?: boolean; children?: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <FirmaAsistente {...(equipo ? { texto: "Equipo de Clover" } : {})} />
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

/**
 * Lo que pregunta el rifador: burbuja Trébol, con el archivo si lo adjuntó. `error`: no salió; con un texto, es lo que
 * dijo el servidor y repetirlo igual no sirve.
 */
export function PreguntaPropia({ texto, hora, adjunto, error, onReintentar }: { texto: string; hora: string; adjunto?: { icono: NombreIcono; texto: string }; error?: boolean | string; onReintentar?: () => void }) {
  return (
    <View style={{ alignItems: "flex-end", gap: 2 }}>
      <VistaConEtiqueta accessible accessibilityLabel={`Tú, ${hora}: ${[adjunto?.texto, texto].filter(Boolean).join(". ")}`} style={{ maxWidth: 284 }}>
        <Burbuja tipo="propia" hora={hora} style={{ maxWidth: "100%" }}>
          {adjunto ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: -espacio[2] }}>
              <Icono nombre={adjunto.icono} tamano={20} color={color.sobreProtagonista} />
              <Texto style={[estilos.enBurbuja, { flexShrink: 1 }]}>{adjunto.texto}</Texto>
            </View>
          ) : null}
          {texto || null}
        </Burbuja>
      </VistaConEtiqueta>
      {typeof error === "string" ? (
        <View accessibilityRole="alert" style={{ flexDirection: "row", gap: 6, maxWidth: 284, paddingTop: 6 }}>
          <View style={{ flexShrink: 0, paddingTop: 2 }}>
            <Icono nombre="alerta" tamano={16} color={claro.alertaTexto} />
          </View>
          <Texto nivel="pieFuerte" tono="error" style={{ flexShrink: 1 }}>
            {error}
          </Texto>
        </View>
      ) : error ? (
        <ErrorEnvio onReintentar={onReintentar} />
      ) : null}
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
        <VistaConEtiqueta key={d.etiqueta} accessible accessibilityLabel={d.hablado ?? [d.etiqueta, d.valor, d.nota].filter(Boolean).join(", ")} style={estilos.dato}>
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
        </VistaConEtiqueta>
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

export interface FilaAvance {
  texto: string;
  listo: boolean;
  /** Dónde se completa. */
  detalle?: string;
  onPress?: () => void;
}

/** «Llevas 4 de 6» y la lista: lo hecho con su chulo; lo que falta abre su paso. */
export function AvanceRifa({ filas }: { filas: readonly FilaAvance[] }) {
  const listos = filas.filter((p) => p.listo).length;
  const total = filas.length;
  return (
    <View style={{ gap: 10 }}>
      <Tarjeta variante="menta">
        <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
          <Texto nivel="h3" style={{ fontSize: 18 }}>
            Llevas {listos} de {total}
          </Texto>
          {listos < total ? <Texto nivel="pieFuerte">{total - listos === 1 ? "Falta 1" : `Faltan ${total - listos}`}</Texto> : null}
        </View>
        <VistaConEtiqueta accessibilityRole="progressbar" accessibilityLabel={`Llevas ${listos} de ${total}`} accessibilityValue={{ min: 0, max: total, now: listos }} style={estilos.riel}>
          <View style={{ width: `${(listos / total) * 100}%`, height: "100%", borderRadius: 3, backgroundColor: color.sobreEnergia }} />
        </VistaConEtiqueta>
      </Tarjeta>
      <Grupo>
        {filas.map((p) =>
          p.listo ? (
            <Fila key={p.texto} titulo={p.texto} derecha={<Icono nombre="check" tamano={20} color={claro.textoVerde} etiqueta="Listo" />} />
          ) : (
            <Fila key={p.texto} titulo={p.texto} detalle={p.detalle} etiqueta={`${p.texto}, falta. ${p.detalle ?? ""}`} onPress={p.onPress} />
          ),
        )}
      </Grupo>
    </View>
  );
}

/** Guion por tramos: el tiempo a la izquierda; qué decir y qué mostrar a la derecha. */
export function BloqueGuion({ tramos }: { tramos: readonly { tiempo: string; imagen: string; dices: string }[] }) {
  return (
    <Lista>
      {tramos.map((g) => (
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
export function BloqueSubtitulos({ lineas, premio, duracion }: { lineas: readonly { tiempo: string; texto: string; alerta?: boolean }[]; premio: PremioConFoto; duracion?: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 14 }}>
      <VistaConEtiqueta style={[esquina.celda, { width: 110, height: 170, overflow: "hidden" }]} accessible accessibilityLabel={duracion ? `Video de ${duracion}` : "Tu video"}>
        <PortadaPremio premio={premio} lado={170} style={{ width: 110, height: 170, aspectRatio: undefined }} />
        {duracion ? (
          <View style={estilos.duracion}>
            <Texto nivel="rotulo" style={{ color: color.lienzo }}>
              {duracion}
            </Texto>
          </View>
        ) : null}
      </VistaConEtiqueta>
      <View style={{ flex: 1 }}>
        <Lista suelta>
          {lineas.map((s) => (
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
export function Leyendo({ etiqueta = "Leyendo tu factura", texto = "Suele tardar menos de 20 segundos." }: { etiqueta?: string; texto?: string }) {
  const quieto = useReducirMovimiento();
  const [valor, setValor] = useState(quieto ? 60 : 20);
  useEffect(() => {
    if (quieto) return;
    const t = setInterval(() => setValor((v) => Math.min(90, v + 10)), 250);
    return () => clearInterval(t);
  }, [quieto]);
  return (
    <Tarjeta style={{ paddingTop: 20 }}>
      <Progreso fina valor={valor} etiqueta={etiqueta} texto={texto} />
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

const COMO_FUNCIONA: { icono: NombreIcono; titulo: string; texto: string }[] = [
  { icono: "mensajes", titulo: "Es una inteligencia artificial", texto: "No es una persona y puede equivocarse. Revisa lo que te propone." },
  { icono: "check", titulo: "Tú confirmas cada cambio", texto: "Te muestra el antes y el después, y lo puedes deshacer." },
  { icono: "ojo-tachado", titulo: "No ve todo", texto: "No ve tus datos bancarios, tu cédula ni tus mensajes privados." },
  { icono: "perfil", titulo: "Siempre hay una persona", texto: "Si no sabe algo, te pasa con el equipo de Clover, que puede revisar lo que hablas aquí para mejorarlo." },
];

export function HojaComoFunciona({ visible, onCerrar }: { visible: boolean; onCerrar: () => void }) {
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo="Cómo funciona" accion={<Boton bloque texto="Entendido" onPress={onCerrar} />}>
      <View style={{ gap: 18 }}>
        {COMO_FUNCIONA.map((f) => (
          <View key={f.titulo} style={{ flexDirection: "row", gap: 14 }}>
            <CajaIcono icono={f.icono} tamanoIcono={20} />
            <View style={{ flex: 1 }}>
              <Texto nivel="h3">{f.titulo}</Texto>
              <Texto nivel="pie" tono="secundario">
                {f.texto}
              </Texto>
            </View>
          </View>
        ))}
      </View>
    </Hoja>
  );
}

/** «¿Qué quieres que lea?»: la factura, por foto o por archivo. */
export function HojaLeer({ visible, onCerrar, onElegir }: { visible: boolean; onCerrar: () => void; onElegir: (de: "camara" | "galeria" | "archivo") => void }) {
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo="¿Qué quieres que lea?">
      <Lista suelta>
        <Fila icono="camara" titulo="Tomar una foto" onPress={() => onElegir("camara")} />
        <Fila icono="imagen" titulo="Elegir de la galería" onPress={() => onElegir("galeria")} />
        <Fila icono="documento" titulo="Elegir un archivo" detalle="PDF, JPG o PNG hasta 10 MB" onPress={() => onElegir("archivo")} />
      </Lista>
    </Hoja>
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
