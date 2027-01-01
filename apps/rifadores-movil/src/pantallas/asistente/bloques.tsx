/** Las tarjetas que acompañan cada respuesta del asistente, con lo que mandó el servidor. */
import type { BloqueAsistente } from "@clover/datos-rifadores";
import { router } from "expo-router";
import { View } from "react-native";
import { AvanceRifa, BloqueGuion, BloqueRegla, BloqueSubtitulos, Botones, ListaRevision, Parrafo, TablaDatos, TarjetaPropuesta } from "@/flujos/f7/asistente";
import { sinCorte } from "@/flujos/f6/partes";
import { Boton, Icono, Texto } from "@/locales";
import { claro } from "@/tema";
import type { Conversacion, Propuesta } from "./conversacion";
import { pasoDe, type Escena } from "./escena";

export type RutaCrear = ReturnType<typeof pasoDe>["ruta"];

export interface AccionesBloque {
  /** Abre la hoja con el antes y el después. */
  onProponer: (p: Propuesta) => void;
  onPreguntar: (texto: string) => void;
  onCopiar: (texto: string, dicho?: string) => void;
  onOtroArchivo: () => void;
  onCrear: (ruta: RutaCrear) => void;
}

export function Bloque({ b, e, c, onProponer, onPreguntar, onCopiar, onOtroArchivo, onCrear }: { b: BloqueAsistente; e: Escena; c: Conversacion } & AccionesBloque) {
  const resuelta = "accionId" in b && c.resuelta(b.accionId);
  const usada = "accionId" in b && c.usada(b.accionId);
  switch (b.tipo) {
    case "calculo":
      return (
        <>
          <BloqueRegla minimo={sinCorte(b.minimo)} cuenta={sinCorte(b.detalle)} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Icono nombre={b.cumple ? "check" : "alerta"} tamano={20} color={b.cumple ? claro.textoVerde : claro.textoSecundario} />
            <Texto nivel="pieFuerte" style={{ flex: 1 }}>
              {b.estado}
            </Texto>
          </View>
          {e.borrador ? (
            <Botones>
              <Boton compacto variante="secundario" texto="Ver números y precio" onPress={() => onCrear("/crear-rifa/numeros")} />
            </Botones>
          ) : null}
        </>
      );
    case "pendientes": {
      const primera = b.filas.find((f) => !f.listo);
      const siguiente = primera ? pasoDe(e, primera.paso).ruta : "/crear-rifa/resumen";
      return (
        <>
          <AvanceRifa
            filas={b.filas.map((f) => {
              const paso = pasoDe(e, f.paso);
              // «Premio: Sube al menos 3 fotos.» llega en una sola línea.
              const [titulo = f.texto, ...falta] = f.texto.split(": ");
              return { texto: titulo, listo: f.listo, detalle: falta.join(": ") || paso.nombre, onPress: () => onCrear(paso.ruta) };
            })}
          />
          {b.pie ? (
            <Texto nivel="pie" tono="secundario">
              {b.pie}
            </Texto>
          ) : null}
          <Boton bloque texto={!primera ? "Revisar y enviar" : primera.texto === "Factura del premio" ? "Subir la factura" : "Seguir donde ibas"} onPress={() => onCrear(siguiente)} />
        </>
      );
    }
    case "sugerencia":
      return (
        <>
          <TarjetaPropuesta>{sinCorte(b.texto)}</TarjetaPropuesta>
          <Botones>
            {b.cambio ? (
              <>
                <Boton compacto icono={usada ? "check" : undefined} texto={usada ? "Ya usas este texto" : "Usar este texto"} deshabilitado={resuelta} onPress={() => onProponer(b)} />
                <Boton compacto variante="secundario" texto="Escribir otra" onPress={() => onPreguntar("Escribe otra versión de la descripción")} />
              </>
            ) : null}
            <Boton compacto variante={b.cambio ? "secundario" : "primario"} icono="copiar" texto={b.cambio ? "Copiar" : "Copiar este texto"} onPress={() => onCopiar(b.texto)} />
          </Botones>
        </>
      );
    case "factura":
      return (
        <>
          <TablaDatos datos={b.filas} />
          {b.nota ? <Parrafo>{b.nota}</Parrafo> : null}
          <Botones>
            <Boton compacto texto="Llenar evidencias" deshabilitado={resuelta} onPress={() => onProponer(b)} />
            <Boton compacto variante="secundario" texto="No, gracias" deshabilitado={resuelta} onPress={() => c.descartar(b.accionId)} />
            <Boton compacto variante="secundario" texto="Elegir otro archivo" onPress={onOtroArchivo} />
          </Botones>
        </>
      );
    case "guion":
      return (
        <>
          <BloqueGuion tramos={b.tramos} />
          <Botones>
            {e.rifa?.estado === "En venta" ? <Boton compacto icono={usada ? "check" : undefined} texto={usada ? "Ya usas este texto" : "Usar como texto"} deshabilitado={resuelta} onPress={() => onProponer(b)} /> : null}
            <Boton compacto variante="secundario" texto="Escribir otro" onPress={() => onPreguntar("Escribe otro guion")} />
            <Boton compacto variante="secundario" icono="copiar" texto="Copiar" onPress={() => onCopiar(b.tramos.map((t) => `${t.tiempo}: ${t.dices} (se ve: ${t.imagen})`).join("\n"), "Copiaste el guion.")} />
          </Botones>
        </>
      );
    case "subtitulos":
      return (
        <>
          <BloqueSubtitulos lineas={b.lineas} premio={e.rifa?.premio ?? { categoria: e.categoria }} duracion={e.video?.duracion} />
          {b.observaciones.map((o) => (
            <Parrafo key={o}>{o}</Parrafo>
          ))}
          <Texto nivel="pie" tono="secundario">
            Léelos antes de usarlos: una palabra puede quedar mal. Cópialos y ponlos con tu editor de video; Clover todavía no los pega al video.
          </Texto>
          <Botones>
            <Boton compacto icono="copiar" texto="Copiar los subtítulos" onPress={() => onCopiar(b.lineas.map((l) => `${l.tiempo} ${l.texto}`).join("\n"), "Copiaste los subtítulos.")} />
            <Boton compacto variante="secundario" texto="Cambiar el video" onPress={() => router.dismissTo("/videos/subir")} />
          </Botones>
        </>
      );
    case "revision":
      return (
        <>
          <ListaRevision filas={b.filas.map((f) => ({ id: f.regla, texto: f.regla, cumple: f.cumple, observacion: f.observacion }))} />
          <Texto nivel="pie" tono="secundario">
            {b.pie}
          </Texto>
          <Botones>
            <Boton compacto texto="Cambiar el video" onPress={() => router.dismissTo("/videos/subir")} />
          </Botones>
        </>
      );
    case "garantias":
      return (
        <>
          <ListaRevision filas={b.filas.map((f) => ({ id: f.titulo, texto: f.titulo, cumple: f.cumple, observacion: f.cumple || /todavía/i.test(f.explicacion) ? f.explicacion : `Todavía no. ${f.explicacion}` }))} />
          {b.aviso ? (
            <Texto nivel="pie" tono="secundario">
              {b.aviso}
            </Texto>
          ) : null}
          <Botones>
            <Boton compacto variante="secundario" texto="Ver la rifa" onPress={() => router.push({ pathname: "/rifa/[id]/panel", params: { id: b.rifaId } })} />
          </Botones>
        </>
      );
    case "pausa":
      return (
        <Botones>
          <Boton compacto variante="secundario" texto={b.texto} onPress={() => void c.pausar()} />
        </Botones>
      );
  }
}
