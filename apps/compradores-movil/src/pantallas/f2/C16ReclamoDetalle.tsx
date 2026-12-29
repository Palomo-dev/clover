/** C16 · Un reclamo (`/reclamo/REC-…`): en qué va, la conversación con soporte y agregar información. */
import { type ReclamoCuentaDetalle, ErrorDatos, fecha, hora, numeroBoleto } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Cabecera, Dialogo, Enlace, Etiqueta, Pantalla, Pasos, Seccion, Tarjeta, Texto, TituloGrande } from "@/locales";
import { espacio, margen } from "@/tema";
import { useAlVolver } from "../cuenta/gustos-comun";
import { Centrado, Esperando, MarcoCuenta, NoCargo } from "../cuenta/piezas";
import { BarraEscritura, BarraReemplazada, Burbuja, MarcoHilo } from "../f3/comun/chat";
import { estadoReclamo } from "./C16Reclamos";

const cuando = (iso: string) => (fecha(iso) === fecha(new Date()) ? hora(iso) : `${fecha(iso)} · ${hora(iso)}`);

export default function C16ReclamoDetalle() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const repo = useRepositorio();
  const { avisar } = useApp();
  const c = useCarga(async (r) => {
    const reclamo = await r.reclamoCuenta(id).catch((e: unknown) => {
      if (e instanceof ErrorDatos && e.codigo === "no_encontrado") return null;
      throw e;
    });
    const boleto = reclamo?.rifaId ? (await r.boletos().catch(() => [])).find((b) => b.rifa.id === reclamo.rifaId) : undefined;
    return { reclamo, boleto };
  }, [id]);
  useAlVolver(() => void c.refrescar());
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [cerrando, setCerrando] = useState(false);

  const volver = () => (router.canGoBack() ? router.back() : router.replace("/reclamo"));

  if (c.estado !== "listo" || !c.datos.reclamo)
    return (
      <MarcoCuenta titulo={id} respaldo="/reclamo" centrada={c.estado !== "cargando"} testID="reclamo">
        {c.estado === "cargando" ? (
          <Esperando etiqueta="Cargando el reclamo" altos={[40, 160, 80]} />
        ) : c.estado === "error" ? (
          <NoCargo titulo="No pudimos cargar el reclamo" onReintentar={c.reintentar} />
        ) : (
          <Centrado icono="buscar" titulo="No encontramos este reclamo" texto={`Revisa el número ${id} o búscalo en tu lista.`} acciones={[{ texto: "Ver mis reclamos", onPress: () => router.replace("/reclamo") }]} />
        )}
      </MarcoCuenta>
    );

  const { reclamo, boleto } = c.datos;
  const { estado } = reclamo;
  const abierto = estado !== "cerrado";

  const hacer = async (accion: () => Promise<ReclamoCuentaDetalle>, falla: string) => {
    if (ocupado) return false;
    setOcupado(true);
    try {
      const nuevo = await accion();
      c.actualizar((d) => ({ ...d, reclamo: nuevo }));
      return true;
    } catch (e) {
      avisar(e instanceof ErrorDatos && e.codigo !== "sin_conexion" && e.message ? e.message : falla, "falla");
      return false;
    } finally {
      setOcupado(false);
    }
  };
  const enviar = async () => {
    if (!texto.trim()) return;
    if (await hacer(() => repo.escribirEnReclamo(id, texto.trim()), "No pudimos enviar tu mensaje. Sigue aquí; intenta de nuevo.")) setTexto("");
  };

  return (
    <Pantalla sinZonaInferior>
      <Cabecera titulo={reclamo.id} onAtras={volver} />
      <MarcoHilo pie={abierto ? <BarraEscritura valor={texto} onCambio={setTexto} onEnviar={() => void enviar()} marcador="Agregar información" /> : <BarraReemplazada texto="Este reclamo está resuelto." />}>
        {(hueco) => (
          <ScrollView testID="reclamo" keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: margen, paddingTop: espacio[1], paddingBottom: hueco + espacio[4], gap: espacio[6] }}>
            <View style={{ gap: espacio[2] }}>
              <Etiqueta tono="activa" icono={abierto ? "reloj" : "check"}>
                {estadoReclamo(reclamo)}
              </Etiqueta>
              <TituloGrande>{reclamo.tema}</TituloGrande>
              {boleto ? <Texto tono="2">{`${boleto.rifa.nombre} · Boleto ${numeroBoleto(boleto.boleto.numero, boleto.rifa.cifras)}`}</Texto> : null}
            </View>
            <Tarjeta>
              <Pasos
                pasos={[
                  { titulo: "Lo recibimos", estado: "hecho", fecha: `${fecha(reclamo.fecha)} · ${hora(reclamo.fecha)}` },
                  { titulo: "Lo estamos revisando", estado: estado === "abierto" ? "actual" : "hecho" },
                  abierto
                    ? {
                        titulo: estado === "respondido" ? "Te respondimos" : "Respuesta",
                        estado: estado === "respondido" ? "actual" : "pendiente",
                        fecha: estado === "abierto" && reclamo.respuestaAntesDe ? `A más tardar el ${fecha(reclamo.respuestaAntesDe)}` : undefined,
                      }
                    : { titulo: "Resuelto", estado: "hecho", fecha: reclamo.cerradoEn ? fecha(reclamo.cerradoEn) : undefined },
                ]}
              />
            </Tarjeta>
            <Seccion titulo="Conversación">
              <View style={{ gap: espacio[3] }} accessibilityLiveRegion="polite">
                {reclamo.mensajes.map((m) => {
                  const mio = m.autor === "yo";
                  const archivos = m.adjuntos ? `\n${m.adjuntos === 1 ? "1 archivo" : `${m.adjuntos} archivos`}` : "";
                  return (
                    <Burbuja key={m.id} propia={mio} hora={cuando(m.fecha)} etiqueta={`${mio ? "Tú" : "Soporte de Clover"}: ${m.texto}${archivos}. ${cuando(m.fecha)}`}>
                      {`${m.texto}${archivos}`}
                    </Burbuja>
                  );
                })}
              </View>
              {abierto ? <Enlace onPress={() => setCerrando(true)}>Cerrar el reclamo</Enlace> : null}
            </Seccion>
          </ScrollView>
        )}
      </MarcoHilo>
      <Dialogo
        visible={cerrando}
        titulo="¿Cerrar el reclamo?"
        texto="Dejamos de revisarlo. Si te falta algo después, abres uno nuevo."
        confirmar={{
          texto: "Cerrar el reclamo",
          onPress: () => {
            setCerrando(false);
            void hacer(() => repo.cerrarReclamo(id), "No pudimos cerrar el reclamo. Intenta de nuevo.");
          },
        }}
        cancelar={{ texto: "Cancelar", onPress: () => setCerrando(false) }}
      />
    </Pantalla>
  );
}
