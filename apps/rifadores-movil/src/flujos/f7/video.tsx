/**
 * Piezas de video del Flujo 7: las reglas (listas, fila corta y pantalla completa), el cuadro 9:16 con lo que Clover
 * agrega solo, la etiqueta de estado, las cifras, la tarjeta de «Mis videos» y la revisión del asistente.
 */
import { Bloque, Ilustracion, TEXTO_NIVEL, ModalCapa } from "@clover/ui-movil";
import { useState, type ReactNode } from "react";
import { Image, StyleSheet, View } from "react-native";
import { Pressable, VistaConEtiqueta } from "@clover/ui-movil";
import { formatearCantidad, formatearFecha, type EstadoVideo, type Rifa, type Video } from "@clover/datos-rifadores";
import { SinTraducir } from "@/idiomas";
import {
  Boton,
  dibujoCategoria,
  Enlace,
  Etiqueta,
  Fila,
  Grupo,
  Icono,
  Pantalla,
  Seccion,
  Tarjeta,
  Texto,
  TituloGrande,
  useTema,
  type NombreIcono,
  type PremioConFoto,
} from "@/locales";
import { useFoto, useFotoPremio } from "@/datos/fotos";
import { color, esquina, espacio } from "@/tema";
import { Esqueleto, LogoAsistente } from "./comun";
import type { FilaChequeo, VideoF7 } from "./guion";

// ---------------------------------------------------------------- Reglas

const DEBE_TENER = ["Formato vertical, de 15 a 60 segundos", "Una rifa que esté en venta", "El premio real, el mismo de la rifa", "Solo personas adultas", "La fecha del sorteo y el precio del boleto"];
const NO_PUEDE = [
  "Menores de edad",
  "Dinero en efectivo ni lujo ostentoso",
  "Promesas como «seguro ganas»",
  "Teléfonos, redes, enlaces o datos de pago",
  "Decir que la rifa tiene autorización, si todavía no la tiene",
];

export const REGLAS_COMPACTAS = "Vertical, premio real, adultos, sin contactos";

/** `compacta`: una fila con «Ver» (cuando ya hay video). Completa: las dos listas. */
export function ReglasContenido({ compacta, onVerReglas }: { compacta?: boolean; onVerReglas: () => void }) {
  if (compacta) {
    return (
      <Grupo>
        <Fila
          icono="info"
          titulo="Reglas del video"
          detalle={REGLAS_COMPACTAS}
          derecha={
            <Enlace enFila etiqueta="Ver las reglas del video" onPress={onVerReglas}>
              Ver
            </Enlace>
          }
        />
      </Grupo>
    );
  }
  return (
    <View style={{ gap: 26 }}>
      <ListaReglas titulo="Tu video debe tener" cumple filas={DEBE_TENER} />
      <ListaReglas titulo="No puede tener" filas={NO_PUEDE} />
      <View style={{ gap: espacio[3], marginTop: -espacio[2] }}>
        <Texto nivel="pie" tono="secundario">
          Lo ponemos nosotros: el sello de tu rifa y la línea «+18 · Juega con responsabilidad» salen solos en tu video.
        </Texto>
        <Enlace onPress={onVerReglas}>Ver todas las reglas</Enlace>
      </View>
    </View>
  );
}

function ListaReglas({ titulo, cumple, filas }: { titulo: string; cumple?: boolean; filas: string[] }) {
  const tema = useTema();
  return (
    <Seccion titulo={titulo}>
      <View style={{ gap: 10 }}>
        {filas.map((f) => (
          <LineaMarcada key={f} icono={cumple ? "check" : "cerrar"} tinta={cumple ? tema.textoSecundario : tema.alertaTexto} etiqueta={cumple ? "Debe tener" : "No puede tener"}>
            {f}
          </LineaMarcada>
        ))}
      </View>
    </Seccion>
  );
}

/** Una frase con su chulo o su equis al comienzo. */
export function LineaMarcada({ icono = "check", tinta, etiqueta, children }: { icono?: NombreIcono; tinta?: string; etiqueta?: string; children: string }) {
  const tema = useTema();
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <View style={{ paddingTop: 2 }}>
        <Icono nombre={icono} tamano={20} color={tinta ?? tema.textoSecundario} etiqueta={etiqueta} />
      </View>
      <Texto style={{ flex: 1 }}>{children}</Texto>
    </View>
  );
}

const REGLAS_COMPLETAS: [string, string][] = [
  ["El video", "Vertical, de 15 a 60 segundos, con el premio real sobre un fondo limpio."],
  ["Las personas", "Solo adultos. Nunca menores de edad, ni de fondo."],
  ["Lo que dices", "Di o escribe la fecha del sorteo y el precio. Nada de «seguro ganas», ni de «últimos boletos» si no es verdad. Nada que invite a endeudarse."],
  ["Lo que no se muestra", "Dinero en efectivo, lujo ostentoso, casinos o apuestas."],
  ["Contacto y pagos", "Sin teléfonos, redes, correos, enlaces ni cuentas. Los boletos se pagan solo en Clover."],
  ["Lo que agrega Clover", "El sello de tu rifa y la línea de juego responsable salen solos en el video."],
];

/** Las reglas completas, a pantalla entera. */
export function HojaReglas({ visible, onCerrar }: { visible: boolean; onCerrar: () => void }) {
  return (
    <ModalCapa visible={visible} animationType="slide" onRequestClose={onCerrar}>
      {visible ? (
        <Pantalla cabecera={{ cerrar: onCerrar }} accion={<Boton texto="Entendido" onPress={onCerrar} bloque />}>
          <TituloGrande>Reglas de los videos</TituloGrande>
          <View style={{ gap: espacio[4] }}>
            {REGLAS_COMPLETAS.map(([t, x]) => (
              <View key={t} style={{ gap: 2 }}>
                <Texto nivel="h3">{t}</Texto>
                <Texto nivel="pie" tono="secundario">
                  {x}
                </Texto>
              </View>
            ))}
          </View>
        </Pantalla>
      ) : null}
    </ModalCapa>
  );
}

// ---------------------------------------------------------------- Cuadro del video

/** Lo que se sabe del premio para pintar el cuadro mientras no hay imagen del video. */
export interface CuadroVideo {
  imagen?: string;
  categoria?: string;
  /** La imagen viene en camino: todavía no va el dibujo. */
  cargando?: boolean;
}

/**
 * Cuadro 9:16. Sin imagen propia muestra el dibujo del premio sobre negro: nunca una foto que no sea del premio real.
 */
export function Miniatura({
  ancho,
  alto,
  duracion,
  apagada,
  sobreimpresion,
  sello,
  imagen,
  categoria,
  cargando,
  children,
}: {
  ancho: number;
  alto: number;
  duracion?: string;
  apagada?: boolean;
  sobreimpresion?: boolean;
  sello?: string;
  children?: ReactNode;
} & CuadroVideo) {
  const dibujo = dibujoCategoria(categoria);
  const grande = ancho > 160;
  return (
    <View style={[grande ? esquina.bloque : esquina.chica, estilos.miniatura, { width: ancho, height: alto }]} importantForAccessibility={children ? "auto" : "no-hide-descendants"}>
      <View style={[StyleSheet.absoluteFill, estilos.centrado, apagada ? { opacity: 0.35 } : null]}>
        {imagen ? (
          <Image source={{ uri: imagen }} resizeMode="cover" style={{ width: ancho, height: alto }} />
        ) : cargando ? null : dibujo ? (
          <Ilustracion categoria={dibujo} tamano={Math.round(Math.min(ancho * 0.72, 200))} sobreOscuro />
        ) : (
          <Icono nombre="video" tamano={grande ? 48 : 24} color={color.energia} />
        )}
      </View>
      {duracion ? <Duracion valor={duracion} grande={grande} /> : null}
      {sobreimpresion ? <Sobreimpresion sello={sello} /> : null}
      {children}
    </View>
  );
}

/** Un video del servidor: su portada; mientras el servidor la saca, la foto del premio; sin ninguna, el dibujo. */
export function MiniaturaVideo({ video, premio, ...resto }: { video: { id: string; conPortada?: boolean }; premio?: PremioConFoto } & Omit<Parameters<typeof Miniatura>[0], "imagen" | "cargando" | "categoria">) {
  const { uri, fallo } = useFoto(video.conPortada ? `portada:${video.id}` : null, (r) => r.leerPortadaVideo(video.id));
  const espera = Boolean(video.conPortada) && !uri && !fallo;
  const foto = useFotoPremio(espera || uri ? null : premio, resto.ancho);
  return <Miniatura {...resto} categoria={premio?.categoria} imagen={uri ?? foto.uri} cargando={espera || foto.cargando} />;
}

/** Duración sobre el video: arriba a la derecha en grande, abajo a la izquierda en miniatura. */
export function Duracion({ valor, grande }: { valor: string; grande?: boolean }) {
  return (
    <View style={[estilos.duracion, grande ? { top: 12, right: 12, borderRadius: 8 } : { left: 8, bottom: 8, borderRadius: 6, paddingHorizontal: 6 }]}>
      <SinTraducir>
        <Texto nivel="datoPie" tono="sobreTinta">
          {valor}
        </Texto>
      </SinTraducir>
    </View>
  );
}

/** Lo que Clover agrega solo al video: el sello de la rifa y la línea de juego responsable. */
export function Sobreimpresion({ sello = TEXTO_NIVEL.verificada }: { sello?: string }) {
  return (
    <View style={estilos.sobreimpresion}>
      <Texto nivel="rotulo" tono="sobreTinta" centrado>
        {sello}
      </Texto>
      <Texto nivel="rotulo" tono="sobreTinta" centrado>
        +18 · Juega con responsabilidad
      </Texto>
    </View>
  );
}

/** «Verificada por Clover» o «5 garantías · Res. 1234 de 2026», para la franja del video. */
export const selloDe = (rifa?: { autorizacion?: string }): string => (rifa?.autorizacion ? `${TEXTO_NIVEL.cinco} · ${rifa.autorizacion}` : TEXTO_NIVEL.verificada);

// ---------------------------------------------------------------- Etiqueta de estado de video

const ESTADOS: Record<EstadoVideo, { icono: NombreIcono; tipo: "exito" | "ganador" | "alerta" | "pendiente" }> = {
  "En revisión": { icono: "reloj", tipo: "exito" },
  Publicado: { icono: "check", tipo: "ganador" },
  Rechazado: { icono: "alerta", tipo: "alerta" },
  Retirado: { icono: "pausa", tipo: "pendiente" },
};

export function EtiquetaVideo({ estado, persona }: { estado: EstadoVideo; persona?: boolean }) {
  return <Etiqueta texto={estado} tipo={ESTADOS[estado].tipo} icono={persona ? "perfil" : ESTADOS[estado].icono} />;
}

// ---------------------------------------------------------------- Cifras

export interface Metrica {
  etiqueta: string;
  /** Número, o el texto ya armado («7 días»). */
  valor: number | string;
}

const cifra = (v: number | string) => (typeof v === "number" ? formatearCantidad(v) : v);

/** Tres cifras en fila. `arriba`: rótulo encima (tarjetas); si no, debajo. */
export function FilaMetricas({ metricas, arriba, grande }: { metricas: Metrica[]; arriba?: boolean; grande?: boolean }) {
  return (
    <View style={{ flexDirection: "row", gap: grande ? 32 : 24 }}>
      {metricas.map((m) => {
        const rotulo = (
          <Texto nivel="rotulo" tono="secundario">
            {m.etiqueta}
          </Texto>
        );
        return (
          <VistaConEtiqueta key={m.etiqueta} accessible accessibilityLabel={`${m.etiqueta}: ${cifra(m.valor)}`}>
            {arriba ? rotulo : null}
            <Texto nivel="h3" accessibilityRole="text">
              {cifra(m.valor)}
            </Texto>
            {arriba ? null : rotulo}
          </VistaConEtiqueta>
        );
      })}
    </View>
  );
}

export const metricasDe = (v: VideoF7): Metrica[] | null =>
  v.vistas === undefined
    ? null
    : [
        { etiqueta: "Vistas", valor: v.vistas },
        { etiqueta: "Guardados", valor: v.guardados ?? 0 },
        { etiqueta: "Boletos", valor: v.boletos ?? 0 },
      ];

/** Un video de la API con la forma de las tarjetas y del detalle. */
export const aVideoF7 = (v: Video, rifas: readonly Pick<Rifa, "id" | "titulo">[]): VideoF7 => ({
  id: v.id,
  titulo: v.titulo,
  rifa: rifas.find((r) => r.id === v.rifaId)?.titulo ?? "",
  estado: v.estado,
  rifaId: v.rifaId,
  linea: `Enviado el ${formatearFecha(v.enviado)} · ${v.duracion}`,
  ...(v.estado === "Publicado" || v.estado === "Retirado" ? { vistas: v.vistas, guardados: v.guardados, boletos: v.ventas } : {}),
  ...(v.motivo ? { motivo: v.motivo } : {}),
  duracion: v.duracion,
  texto: v.texto ?? "",
  ...(v.conPortada ? { conPortada: true } : {}),
});

// ---------------------------------------------------------------- Tarjeta de video

export function TarjetaVideo({
  video,
  premio,
  onPress,
  onCorregir,
}: {
  video: VideoF7;
  premio?: PremioConFoto;
  onPress: () => void;
  onCorregir: () => void;
}) {
  const metricas = metricasDe(video);
  return (
    <Tarjeta style={{ padding: 14 }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${video.titulo}, ${video.estado}. Ver el video`} style={({ pressed }) => [{ flexDirection: "row", gap: 14 }, pressed ? { opacity: 0.7 } : null]}>
        <MiniaturaVideo video={video} ancho={84} alto={126} duracion={video.duracion} apagada={video.estado === "Retirado"} premio={premio ?? { categoria: "motos" }} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <EtiquetaVideo estado={video.estado} />
          <Texto nivel="h3" style={{ marginTop: espacio[2] }} accessibilityRole="text">
            {video.titulo}
          </Texto>
          <Texto nivel="pie" tono="secundario">
            {video.rifa}
          </Texto>
          <Texto nivel="pie" tono="secundario">
            {video.linea.split(" · ")[0]}
          </Texto>
        </View>
      </Pressable>
      {video.estado === "Rechazado" ? (
        <>
          {video.motivo ? <Texto nivel="pie">{video.motivo}</Texto> : null}
          <Boton texto="Subir versión corregida" variante="secundario" compacto onPress={onCorregir} />
        </>
      ) : null}
      {metricas ? <FilaMetricas metricas={metricas} arriba /> : null}
    </Tarjeta>
  );
}

export function TarjetaVideoEsqueleto() {
  return (
    <Tarjeta style={{ padding: 14, flexDirection: "row", gap: 14 }}>
      <Esqueleto ancho={84} alto={126} />
      <VistaConEtiqueta style={{ flex: 1, gap: 10 }} accessibilityLabel="Cargando" accessibilityRole="progressbar">
        <Esqueleto ancho="45%" alto={24} />
        <Esqueleto ancho="90%" alto={16} />
        <Esqueleto ancho="70%" alto={12} />
      </VistaConEtiqueta>
    </Tarjeta>
  );
}

// ---------------------------------------------------------------- Lista de chequeo

/** Títulos cortos de cada punto, cuando cumple y cuando no. */
const PUNTOS: Record<string, { cumple: string; falla: string; nota: string }> = {
  vertical: { cumple: "Está en vertical", falla: "No está en vertical", nota: "Grábalo con el celular parado." },
  rifa: { cumple: "Va con una rifa en venta", falla: "Falta la rifa", nota: "Elige una rifa en venta." },
  premio: { cumple: "Se ve el premio", falla: "No se ve el premio", nota: "Muestra el premio real de la rifa." },
  adultos: { cumple: "Solo hay adultos", falla: "Aparece un menor de edad", nota: "Graba solo con personas adultas." },
  fecha: { cumple: "Dice la fecha y el precio", falla: "Falta la fecha y el precio", nota: "No se oyen ni se leen en el video. Puedes ponerlos en el texto." },
  promesas: { cumple: "Sin promesas de ganar", falla: "Suena a promesa", nota: "En el segundo 21 dices «seguro te la llevas». Repite esa parte o córtala." },
  efectivo: { cumple: "Sin dinero en efectivo ni lujo", falla: "Se ve dinero en efectivo", nota: "Corta esa parte o grábala de nuevo." },
  menores: { cumple: "Sin menores de edad", falla: "Aparece un menor de edad", nota: "Graba solo con personas adultas." },
  contacto: { cumple: "Sin teléfonos ni enlaces", falla: "Hay un teléfono o un enlace", nota: "Quítalo: los boletos se pagan solo en Clover." },
};
const punto = (f: FilaChequeo) => PUNTOS[f.id] ?? { cumple: f.texto, falla: f.texto, nota: f.observacion ?? "" };

/** Lo que hay que revisar, cada cosa en su tarjeta con su salida; lo que cumple va plegado al final. */
export function ListaChequeo({ filas, onAccion, abierta = false }: { filas: readonly FilaChequeo[]; onAccion?: (accion: NonNullable<FilaChequeo["accion"]>) => void; abierta?: boolean }) {
  const tema = useTema();
  const [ver, setVer] = useState(abierta);
  const cumplen = filas.filter((f) => f.cumple);
  const n = cumplen.length;
  return (
    <View style={{ gap: espacio[3] }}>
      {filas
        .filter((f) => !f.cumple)
        .map((f) => (
          <Tarjeta key={f.id} style={{ padding: 18, flexDirection: "row", gap: 10 }}>
            <Icono nombre="alerta" tamano={24} color={tema.alertaTexto} etiqueta="Por revisar" />
            <View style={{ flex: 1, gap: 2 }}>
              <Texto nivel="h3" accessibilityRole="text">
                {punto(f).falla}
              </Texto>
              <Texto nivel="pie" tono="secundario">
                {f.observacion ?? punto(f).nota}
              </Texto>
              {f.accion && onAccion ? (
                <Boton
                  texto={f.accion === "agregar-texto" ? "Agregar al texto" : "Ver el segundo 21"}
                  variante="secundario"
                  compacto
                  onPress={() => f.accion && onAccion(f.accion)}
                  style={{ marginTop: 10 }}
                />
              ) : null}
            </View>
          </Tarjeta>
        ))}
      {n > 0 ? (
        <Grupo>
          <Pressable onPress={() => setVer((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: ver }} accessibilityLabel={`${n} ${n === 1 ? "cosa cumple" : "cosas cumplen"}`}>
            <Fila titulo={`${n} ${n === 1 ? "cosa cumple" : "cosas cumplen"}`} derecha={<Icono nombre={ver ? "arriba" : "abajo"} tamano={20} color={tema.textoTerciario} />} />
          </Pressable>
          {ver ? cumplen.map((f) => <Fila key={f.id} titulo={punto(f).cumple} izquierda={<Icono nombre="check" tamano={20} color={tema.textoSecundario} />} />) : null}
        </Grupo>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- Revisión del asistente

/** Bloque Menta del asistente: qué está haciendo o qué encontró. */
export function BloqueRevision({ titulo, detalle, avance }: { titulo: string; detalle: string; avance?: number }) {
  return (
    <Bloque tono="menta" style={{ gap: 0 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 }}>
        <LogoAsistente tamano={32} />
        <Texto nivel="pieFuerte" tono="verde">
          Asistente · Inteligencia artificial
        </Texto>
      </View>
      <Texto nivel="h1" tono="verde" style={{ fontSize: 28, lineHeight: 33 }} accessibilityLiveRegion="polite">
        {titulo}
      </Texto>
      <Texto nivel="pieFuerte" tono="verde">
        {detalle}
      </Texto>
      {avance !== undefined ? (
        <VistaConEtiqueta style={estilos.riel} accessible accessibilityRole="progressbar" accessibilityLabel={titulo} accessibilityValue={{ min: 0, max: 100, now: avance }}>
          <View style={{ width: `${avance}%`, height: 8, borderRadius: 4, backgroundColor: color.estructura }} />
        </VistaConEtiqueta>
      ) : null}
    </Bloque>
  );
}

const estilos = StyleSheet.create({
  miniatura: { overflow: "hidden", backgroundColor: color.estructura },
  riel: { marginTop: 14, height: 8, borderRadius: 4, backgroundColor: color.energiaHundida },
  centrado: { alignItems: "center", justifyContent: "center" },
  duracion: { position: "absolute", backgroundColor: color.estructura, paddingHorizontal: 8, paddingVertical: 2 },
  sobreimpresion: { position: "absolute", left: 0, right: 0, bottom: 0, paddingVertical: 9, paddingHorizontal: 12, backgroundColor: color.estructura },
});
