/** Elementos de un hilo de chat (C25, C26): separadores de fecha, burbujas, tarjetas de rifa y avisos de bloqueo. */
import { avisoBloqueo, fecha, hora, type Rifa } from "@clover/datos-compradores";
import { router } from "expo-router";
import { Image, Pressable, View } from "react-native";
import { Boton, Icono, Texto } from "@/locales";
import { color, espacio } from "@/tema";
import { AvisoBloqueoChat, Burbuja, MensajeSistema, SeparadorFecha, textoSeparador } from "./chat";
import { iniciales, idDeAlias } from "./datos";
import { type MensajeLocal } from "./hilo";
import { AvatarF3 } from "./piezas";
import { TarjetaRifaChat } from "./tarjetas";

export type FilaHilo = { tipo: "fecha"; clave: string; texto: string } | { tipo: "mensaje"; clave: string; m: MensajeLocal; visto: boolean };

/** Ordena, intercala separadores de fecha y marca «Visto» bajo el último mensaje propio visto. */
export function construirFilas(mensajes: MensajeLocal[]): FilaHilo[] {
  const ordenados = [...mensajes].sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha));
  const ultimoPropio = [...ordenados].reverse().find((m) => m.autor === "yo");
  const filas: FilaHilo[] = [];
  let dia = "";
  for (const m of ordenados) {
    const f = fecha(m.fecha);
    if (f !== dia) {
      dia = f;
      filas.push({ tipo: "fecha", clave: `f-${f}`, texto: textoSeparador(m.fecha) });
    }
    filas.push({ tipo: "mensaje", clave: m.id, m, visto: m === ultimoPropio && m.estado === "visto" });
  }
  return filas;
}

export interface PropsElemento {
  fila: FilaHilo;
  rifas: Record<string, Rifa>;
  /** Grupo: avatar 24 y alias encima de las burbujas de otros. */
  grupo?: boolean;
  /** Rifa de la conversación, para «Ver la rifa» bajo el aviso de enlace de pago. */
  rifaConversacion?: Rifa;
  onLargo: (m: MensajeLocal) => void;
  onReintentar: (m: MensajeLocal) => void;
  onReportar: (m: MensajeLocal) => void;
}

export function ElementoHilo({ fila, rifas, grupo, rifaConversacion, onLargo, onReintentar, onReportar }: PropsElemento) {
  if (fila.tipo === "fecha") return <SeparadorFecha texto={fila.texto} />;
  const { m } = fila;
  if (m.tipo === "sistema" || m.autor === "sistema") return <MensajeSistema texto={m.texto} />;
  const propia = m.autor === "yo";
  const rifa = m.rifaId ? rifas[m.rifaId] : undefined;
  const rifaAviso = rifa ?? rifaConversacion;
  const nombre = m.nombreAutor ?? "";
  const etiqueta = `${propia ? "Tú" : nombre}, ${hora(m.fecha)}: ${m.texto}`;

  let contenido;
  if (m.tipo === "rifa" && rifa) {
    contenido = (
      <View style={{ alignItems: propia ? "flex-end" : "flex-start" }}>
        <View style={{ width: "88%" }}>
          <TarjetaRifaChat
            rifa={rifa}
            porcentajeVisible
            hora={hora(m.fecha)}
            pie={
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Texto nivel="datoPie" tono="2">
                  {rifa.garantias.autorizacion}
                </Texto>
                <Boton variante="texto" onPress={() => router.push(`/rifa/${rifa.id}`)} style={{ marginRight: -espacio[3] }}>
                  Ver la rifa
                </Boton>
              </View>
            }
          />
        </View>
      </View>
    );
  } else if (m.imagen) {
    contenido = (
      <Burbuja propia={propia} hora={hora(m.fecha)} onLongPress={() => onLargo(m)} etiqueta="Foto">
        <Image source={{ uri: m.imagen }} style={{ width: 200, height: 200, borderRadius: 8 }} accessibilityLabel="Foto enviada" />
      </Burbuja>
    );
  } else {
    const enviando = m.estado === "enviando";
    const error = m.estado === "error";
    contenido = (
      <Burbuja
        propia={propia && !error}
        conBorde={error}
        hora={enviando ? undefined : hora(m.fecha)}
        onLongPress={() => onLargo(m)}
        etiqueta={etiqueta}
        pie={
          enviando ? (
            <View style={{ flexDirection: "row", gap: 4, alignItems: "center" }} accessibilityLiveRegion="polite">
              <Icono nombre="reloj" tamano={16} color={color.neutro[600]} />
              <Texto nivel="pie" tono="2">
                Enviando…
              </Texto>
            </View>
          ) : error ? (
            <Pressable onPress={() => onReintentar(m)} accessibilityRole="button" hitSlop={12}>
              <Texto nivel="pie" tono="2">
                No se envió. Toca para reintentar.
              </Texto>
            </Pressable>
          ) : fila.visto ? (
            <Texto nivel="pie" tono="2">
              Visto
            </Texto>
          ) : null
        }
      >
        {m.texto}
      </Burbuja>
    );
  }

  return (
    <View style={{ gap: espacio[2] }}>
      {grupo && !propia ? (
        <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "flex-start" }}>
          <Pressable onPress={() => router.push(`/comprador/${idDeAlias(nombre)}`)} accessibilityRole="button" accessibilityLabel={`Perfil de ${nombre}`} hitSlop={12}>
            <AvatarF3 iniciales={iniciales(nombre)} tamano={24} />
          </Pressable>
          <View style={{ flex: 1, gap: 4 }}>
            {m.tipo !== "rifa" ? (
              <Pressable onPress={() => router.push(`/comprador/${idDeAlias(nombre)}`)} accessibilityRole="link" hitSlop={8} style={{ alignSelf: "flex-start" }}>
                <Texto nivel="pieFuerte" tono="2">
                  {nombre}
                </Texto>
              </Pressable>
            ) : null}
            {contenido}
          </View>
        </View>
      ) : (
        contenido
      )}
      {!propia && m.ocultos
        ? m.ocultos.map((o) => (
            <AvisoBloqueoChat
              key={o}
              texto={avisoBloqueo(o)}
              acciones={
                o === "enlace_pago" ? (
                  <>
                    {rifaAviso ? (
                      <Boton variante="texto" onPress={() => router.push(`/rifa/${rifaAviso.id}`)}>
                        Ver la rifa
                      </Boton>
                    ) : null}
                    <Boton variante="texto" icono="reportar" onPress={() => onReportar(m)}>
                      Reportar
                    </Boton>
                  </>
                ) : undefined
              }
            />
          ))
        : null}
      {propia && m.avisoPropio ? <AvisoBloqueoChat texto={m.avisoPropio} /> : null}
    </View>
  );
}
