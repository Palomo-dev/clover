/** Elementos de un hilo de chat (C25, C26): días, burbujas, rifas compartidas y avisos de dato oculto. */
import { fecha, hora, type Rifa } from "@clover/datos-compradores";
import { router } from "expo-router";
import { Image, Pressable, View } from "react-native";
import { aDataUrl } from "@/datos/documentos";
import { useCarga } from "@/datos/repositorio";
import { Enlace, Esqueleto, Texto } from "@/locales";
import { esquina, espacio } from "@/tema";
import { AvisoBloqueoChat, Burbuja, MensajeSistema, SeparadorFecha, textoSeparador } from "./chat";
import { iniciales } from "./datos";
import { useDemora, type MensajeLocal } from "./hilo";
import { AvatarF3 } from "./piezas";
import { RifaCompartida } from "./tarjetas";

const FOTO = [{ width: 200, height: 200 }, esquina.chica];

/** Una foto que ya está en el servidor: exige sesión, así que se baja con el repositorio. */
function FotoMensaje({ ruta }: { ruta: string }) {
  const foto = useCarga(async (r) => aDataUrl((await r.descargar(ruta)).contenido), [ruta]);
  if (foto.estado === "error") return <Texto>No pudimos cargar la foto.</Texto>;
  if (foto.estado === "cargando") return <Esqueleto alto={200} ancho={200} />;
  return <Image source={{ uri: foto.datos }} style={FOTO} accessibilityLabel="Foto del mensaje" />;
}

export type FilaHilo = { tipo: "fecha"; clave: string; texto: string } | { tipo: "mensaje"; clave: string; m: MensajeLocal; visto: boolean };

/** Ordena, intercala separadores de fecha y marca «Visto» bajo el último mensaje propio visto. */
export function construirFilas(mensajes: MensajeLocal[]): FilaHilo[] {
  // Lo que acaba de salir de este teléfono puede venir también del servidor: se ve una vez, con lo que sabe cada uno.
  // La burbuja se llama igual desde que sale hasta que el servidor la devuelve: si cambiara, se volvería a pintar.
  const nombre = new Map(mensajes.flatMap((m) => (m.idCliente ? [[m.id, m.idCliente] as const] : [])));
  const clave = (m: MensajeLocal) => nombre.get(m.id) ?? m.id;
  const porClave = new Map<string, MensajeLocal>();
  for (const m of mensajes) {
    const antes = porClave.get(clave(m));
    porClave.set(clave(m), antes ? { ...m, ...antes, imagen: m.imagen, avisoPropio: m.avisoPropio ?? antes.avisoPropio, estadoFotos: antes.estadoFotos } : m);
  }
  // Lo que va saliendo queda de último aunque el reloj del teléfono esté atrasado: al confirmarse no cambia de lugar.
  const saliendo = (m: MensajeLocal) => Number(m.estado === "enviando" || m.estado === "error");
  const ordenados = [...porClave.values()].sort((a, b) => saliendo(a) - saliendo(b) || Date.parse(a.fecha) - Date.parse(b.fecha));
  const ultimoPropio = [...ordenados].reverse().find((m) => m.autor === "yo");
  const filas: FilaHilo[] = [];
  let dia = "";
  for (const m of ordenados) {
    const f = fecha(m.fecha);
    if (f !== dia) {
      dia = f;
      filas.push({ tipo: "fecha", clave: `f-${f}`, texto: textoSeparador(m.fecha) });
    }
    filas.push({ tipo: "mensaje", clave: clave(m), m, visto: m === ultimoPropio && m.estado === "visto" });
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

const OCULTO = { telefono: "Ocultamos un dato de contacto.", enlace_pago: "Ocultamos un enlace de pago." } as const;

export function ElementoHilo({ fila, rifas, grupo, rifaConversacion, onLargo, onReintentar, onReportar }: PropsElemento) {
  const demora = useDemora(fila.tipo === "mensaje" && fila.m.estado === "enviando");
  if (fila.tipo === "fecha") return <SeparadorFecha texto={fila.texto} />;
  const { m } = fila;
  if (m.tipo === "sistema" || m.autor === "sistema") return <MensajeSistema texto={m.texto} />;
  const propia = m.autor === "yo";
  const rifa = m.rifaId ? rifas[m.rifaId] : undefined;
  const rifaAviso = rifa ?? rifaConversacion;
  const nombre = m.nombreAutor ?? "";
  const autor = grupo && !propia ? nombre : undefined;
  const error = m.estado === "error";
  const cuando = `${hora(m.fecha)}${demora ? " · Enviando…" : fila.visto ? " · Visto" : ""}`;

  const noEnviado = error ? (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }} accessibilityLiveRegion="polite">
      <Texto nivel="pie" tono="error">
        No se envió ·
      </Texto>
      <Enlace onPress={() => onReintentar(m)}>Reintentar</Enlace>
    </View>
  ) : null;

  let contenido;
  if (m.tipo === "rifa" && rifa) {
    contenido = (
      <View style={{ alignSelf: propia ? "flex-end" : "stretch", width: propia ? "82%" : undefined, gap: 6 }}>
        {autor ? (
          <Texto nivel="pie" tono="2">
            {autor}
          </Texto>
        ) : null}
        <RifaCompartida rifa={rifa} />
      </View>
    );
  } else if (m.imagen || (m.fotos && m.fotos.length > 0)) {
    contenido = (
      <Burbuja propia={propia} hora={error ? undefined : cuando} autor={autor} onLongPress={() => onLargo(m)} etiqueta="Foto" pie={noEnviado}>
        {m.imagen ? (
          <View style={{ gap: 4 }}>
            <Image source={{ uri: m.imagen }} style={FOTO} accessibilityLabel="Foto enviada" />
            {m.estadoFotos ? <Texto nivel="pie">{Object.values(m.estadoFotos)[0] ?? ""}</Texto> : null}
          </View>
        ) : m.fotos?.map((ruta) => (
              <View key={ruta} style={{ gap: 4 }}>
                <FotoMensaje ruta={ruta} />
                {m.estadoFotos?.[ruta] ? <Texto nivel="pie">{m.estadoFotos[ruta]}</Texto> : null}
              </View>
            ))}
        {!m.imagen && m.texto ? <Texto>{m.texto}</Texto> : null}
      </Burbuja>
    );
  } else {
    contenido = (
      <Burbuja
        propia={propia}
        autor={autor}
        hora={error ? undefined : cuando}
        onLongPress={() => onLargo(m)}
        etiqueta={`${propia ? "Tú" : nombre}, ${hora(m.fecha)}: ${m.fotosEnRevision ? "Foto en revisión. " : ""}${m.texto}`}
        pie={noEnviado}
      >
        {m.fotosEnRevision ? [m.texto, m.fotosEnRevision === 1 ? "Foto en revisión" : `${m.fotosEnRevision} fotos en revisión`].filter(Boolean).join("\n") : m.texto}
      </Burbuja>
    );
  }

  return (
    <View style={{ gap: espacio[2] }}>
      {autor !== undefined ? (
        <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "flex-end" }}>
          <Pressable onPress={() => router.push(`/comprador/${encodeURIComponent(nombre)}`)} accessibilityRole="button" accessibilityLabel={`Perfil de ${nombre}`} hitSlop={10}>
            <AvatarF3 iniciales={iniciales(nombre)} foto={m.fotoAutor} tamano={32} />
          </Pressable>
          <View style={{ flex: 1 }}>{contenido}</View>
        </View>
      ) : (
        contenido
      )}
      {!propia && m.ocultos
        ? m.ocultos.map((o) => (
            <View key={o} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10, rowGap: 6 }}>
              <Texto nivel="pie" tono="2">
                {OCULTO[o]}
              </Texto>
              <Enlace onPress={() => onReportar(m)} etiqueta="Reportar este mensaje">
                Reportar
              </Enlace>
              {o === "enlace_pago" && rifaAviso ? <Enlace onPress={() => router.push(`/rifa/${rifaAviso.id}`)}>Ver la rifa</Enlace> : null}
            </View>
          ))
        : null}
      {propia && m.avisoPropio ? <AvisoBloqueoChat texto={m.avisoPropio} /> : null}
    </View>
  );
}
