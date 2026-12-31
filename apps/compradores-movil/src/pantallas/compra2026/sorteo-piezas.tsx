/** Piezas del sorteo con número al azar: la caja de la transmisión y el bloque del número (tableros SorteoVivo, SorteoCaida y SorteoResultado). */
import { cantidad, horaConSegundos, miles, numeroAleatorioCorto, type NumeroAleatorio, type SorteoRifa } from "@clover/datos-compradores";
import { Bloque, CifraMonumental } from "@clover/ui-movil";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import { VideoEnVivo } from "@/adaptadores/video";
import { Boton, BotonIcono, Etiqueta, ProveedorTema, Texto } from "@/locales";
import { color, espacio, esquina, margen } from "@/tema";

const ALTO_CAJA = 220;
const abrible = (enlace: string | undefined): enlace is string => Boolean(enlace && /^https:\/\//.test(enlace));

/** Qué dice la caja según cómo va la transmisión. `null`: manda el momento del sorteo. */
export function letreroTransmision(s: SorteoRifa): { titulo: string; texto: string } | null {
  const t = s.transmision;
  // Mientras haya señal, manda la señal: arranca unos segundos antes de la hora y sigue un rato después del número.
  if (!t || s.tipo !== "numero_aleatorio") return null;
  if (t.estado === "reconectando") return { titulo: "La señal se cortó un momento", texto: t.senal === "alterna" ? "El sorteo sigue. Pasamos a la señal alterna." : "El sorteo sigue" };
  if (t.estado !== "en_vivo") return null;
  return { titulo: s.numeroAleatorio ? "Llegó el número" : s.momento === "antes" ? "Ya casi empieza" : "Esperando el número", texto: t.conectados ? cantidad(t.conectados, "persona conectada", "personas conectadas") : "" };
}

/** La caja negra de la transmisión: en qué va, la grabación si existe y la franja legal, que no se oculta nunca. */
export function CajaTransmision({ sorteo, titulo, texto, franja, onGrabacion }: { sorteo: SorteoRifa; titulo: string; texto: string; franja: string; onGrabacion: (enlace: string) => void }) {
  const t = sorteo.transmision;
  const video = t?.video;
  const [silenciado, setSilenciado] = useState(false);
  const [seVe, setSeVe] = useState(false);
  const enVivo = t?.estado === "en_vivo";
  const reconectando = t?.estado === "reconectando";
  const grabacion = !enVivo && !reconectando && sorteo.momento !== "antes" && abrible(t?.grabacion?.enlace) ? t?.grabacion : undefined;
  const minutos = grabacion ? Math.round(grabacion.duracionSegundos / 60) : 0;
  return (
    <ProveedorTema nombre="negativo">
      <View style={{ height: ALTO_CAJA, backgroundColor: color.estructura }}>
        {video ? <VideoEnVivo rifaId={sorteo.rifa.id} fuente={video} silenciado={silenciado} onSeVe={setSeVe} /> : null}
        {video ? (
          <View style={{ position: "absolute", right: margen, top: espacio[2], zIndex: 1 }}>
            <BotonIcono variante="relleno" icono={silenciado ? "silencio" : "volumen"} etiqueta={silenciado ? "Activar el sonido" : "Silenciar"} onPress={() => setSilenciado(!silenciado)} />
          </View>
        ) : null}
        {enVivo || reconectando || grabacion ? (
          <View style={{ position: "absolute", left: margen, top: espacio[3], zIndex: 1 }}>
            {enVivo ? <Etiqueta tono="ganador">En vivo</Etiqueta> : reconectando ? <Etiqueta tono="pendiente" icono="sin-red">Reconectando</Etiqueta> : <Etiqueta tono="neutra">Terminó</Etiqueta>}
          </View>
        ) : null}
        {grabacion ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <Boton variante="secundario" icono="reproducir" etiqueta={minutos > 0 ? `Ver la grabación, ${cantidad(minutos, "minuto")}` : "Ver la grabación"} onPress={() => onGrabacion(grabacion.enlace ?? "")}>
              Ver la grabación
            </Boton>
          </View>
        ) : video && seVe ? (
          <View style={{ flex: 1 }} />
        ) : (
          <View accessible accessibilityLiveRegion="polite" style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: espacio[1], paddingHorizontal: margen }}>
            <Texto nivel="h2" alineacion="center">
              {titulo}
            </Texto>
            {texto ? (
              <Texto nivel="pieFuerte" tono="verde" alineacion="center">
                {texto}
              </Texto>
            ) : null}
          </View>
        )}
        <Texto nivel="rotulo" alineacion="center" style={{ paddingVertical: espacio[2], paddingHorizontal: margen, backgroundColor: "rgba(0,0,0,0.6)" }}>
          {franja}
        </Texto>
      </View>
    </ProveedorTema>
  );
}

/** Mientras el sorteo va: los puntos que esperan el número y, apenas llega, el número. */
export function MarcadorEnVivo({ sorteo }: { sorteo: SorteoRifa }) {
  const n = sorteo.numeroAleatorio;
  const pedido = sorteo.pasos.find((p) => p.titulo.startsWith("Número pedido"))?.en;
  const c = sorteo.confirmaciones;
  const detalle =
    sorteo.transmision?.estado === "reconectando"
      ? "El número llega aquí aunque falle el video"
      : [pedido ? `Pedido a las ${horaConSegundos(pedido)}` : "Ya lo pedimos", c ? `${miles(c.recibidas)} de ${miles(c.pedidas)} confirmaciones` : ""].filter(Boolean).join(" · ");
  return (
    <Bloque tono="negro" testID="marcador-en-vivo" style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0 }}>
      <Texto nivel="pieFuerte">{n ? "Verificando el boleto" : "Número al azar"}</Texto>
      {n ? (
        <CifraMonumental tamano="numero" valor={n.ultimasCifras} />
      ) : (
        <View accessible accessibilityLabel="El número todavía no llega" style={{ flexDirection: "row", alignItems: "center", gap: espacio[4], height: 76 }}>
          {Array.from({ length: sorteo.rifa.cifras }, (_, i) => (
            <View key={i} style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: color.protagonista }} />
          ))}
        </View>
      )}
      <Texto nivel="pieFuerte">{n ? "Miramos si se vendió." : detalle}</Texto>
    </Bloque>
  );
}

/** El número al azar con las cifras que cuentan sobre Trébol. `completo` lo escribe entero, sin recortar. */
export function NumeroAzar({ numero, completo }: { numero: NumeroAleatorio; completo?: boolean }) {
  const corto = numeroAleatorioCorto(numero.valor, numero.cifras, 6);
  if (completo)
    return (
      <Texto nivel="datoPie" selectable>
        {numero.valor}
      </Texto>
    );
  return (
    <View accessible accessibilityLabel={`Número al azar terminado en ${corto.ultimas}`} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
      <Texto nivel="h2">{corto.inicio}</Texto>
      <View style={[{ paddingHorizontal: espacio[2], backgroundColor: color.protagonista }, esquina.celda]}>
        <Texto nivel="h2" style={{ color: color.sobreProtagonista }}>
          {corto.ultimas}
        </Texto>
      </View>
    </View>
  );
}

/** VoiceOver no tiene regiones en vivo: en iPhone se dice en voz alta cuando cambia lo importante, no al abrir. */
export function useAnuncio(texto: string) {
  const previo = useRef<string | null>(null);
  useEffect(() => {
    if (previo.current !== null && previo.current !== texto && texto && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(texto);
    previo.current = texto;
  }, [texto]);
}
