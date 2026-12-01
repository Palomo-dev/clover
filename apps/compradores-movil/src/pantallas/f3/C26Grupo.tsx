/** C26 · Grupo, pestaña «Chat». Reglas a la vista, eco local y datos de contacto ocultos. */
import { AVISO_TARJETA, pareceTelefono } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Share, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "@/estado/app";
import { Aviso, Boton, Hoja, Icono, Texto } from "@/locales";
import { color, espacio, margen } from "@/tema";
import { AvisoBloqueoChat, BarraEscritura, BarraReemplazada, copiarTexto } from "./comun/chat";
import { useEstadoF3 } from "./comun/estadoLocal";
import { SelectorFoto } from "./comun/foto";
import { MarcoGrupo, useGrupo } from "./comun/grupo";
import { useHilo, type MensajeLocal } from "./comun/hilo";
import { ElementoHilo, construirFilas } from "./comun/mensajes";
import { MenuHoja } from "./comun/piezas";

export default function C26Grupo() {
  const { id = "g-moteros-medellin", nuevo, enlace } = useLocalSearchParams<{ id: string; nuevo?: string; enlace?: string }>();
  const app = useApp();
  const local = useEstadoF3();
  const zonas = useSafeAreaInsets();
  const carga = useGrupo(id);
  const hilo = useHilo(id);
  const [texto, setTexto] = useState("");
  const [avisoTarjeta, setAvisoTarjeta] = useState(false);
  const [reglas, setReglas] = useState(true);
  const [adjuntar, setAdjuntar] = useState(false);
  const [opcionesDe, setOpcionesDe] = useState<MensajeLocal | null>(null);
  const [invitar, setInvitar] = useState(false);
  const [hojaEnlace, setHojaEnlace] = useState(enlace === "1");
  const [noPuede, setNoPuede] = useState(false);

  const filas = useMemo(() => construirFilas([...(carga.datos?.mensajes ?? []), ...hilo.locales]).reverse(), [carga.datos?.mensajes, hilo.locales]);
  const salio = local.gruposSalidos.includes(id);
  const d = carga.datos;
  const enlaceGrupo = d?.grupo.enlaceInvitacion ?? "";

  const enviar = async (t: string = texto) => {
    setAvisoTarjeta(false);
    const r = await hilo.enviarTexto(t);
    if (r === "tarjeta") return setAvisoTarjeta(true);
    setTexto("");
    if (r === "bloqueado") setNoPuede(true);
  };
  const reportarMensaje = (m: MensajeLocal) => router.push({ pathname: "/reportar", params: { tipo: "mensaje", id: m.id, conv: id } });

  return (
    <MarcoGrupo id={id} pestana="chat" datos={d} cargando={carga.estado === "cargando"} error={carga.estado === "error"} onReintentar={carga.reintentar} invitarAbierto={invitar} onInvitarAbierto={setInvitar}>
      {d ? (
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
          <Pressable
            onPress={() => setReglas((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: reglas }}
            accessibilityLabel="Reglas del grupo"
            style={{ flexDirection: "row", gap: espacio[2], alignItems: "center", backgroundColor: color.neutro[50], paddingLeft: margen, paddingRight: espacio[2], paddingVertical: espacio[2], minHeight: 48 }}
          >
            <Icono nombre="info" tamano={20} />
            <Texto nivel="pie" style={{ flex: 1 }} numberOfLines={reglas ? undefined : 1}>
              Reglas del grupo: nada de ventas por fuera de Clover, teléfonos ni enlaces de pago.
            </Texto>
            <Icono nombre={reglas ? "arriba" : "abajo"} tamano={20} />
          </Pressable>
          <FlatList
            inverted
            initialNumToRender={60}
            data={filas}
            keyExtractor={(f) => f.clave}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: margen, paddingVertical: espacio[3], gap: espacio[3] }}
            ListHeaderComponent={
              nuevo === "1" ? (
                <Boton variante="secundario" icono="enlace" style={{ alignSelf: "center" }} onPress={() => setHojaEnlace(true)}>
                  Invitar con enlace
                </Boton>
              ) : undefined
            }
            renderItem={({ item }) => <ElementoHilo fila={item} rifas={d.rifas} grupo onLargo={setOpcionesDe} onReintentar={(m) => void hilo.enviarTexto(m.texto, m.id)} onReportar={reportarMensaje} />}
          />
          <View style={{ paddingBottom: zonas.bottom }}>
            {salio ? (
              <BarraReemplazada texto="Ya no eres parte de este grupo." />
            ) : noPuede ? (
              <BarraReemplazada texto="No puedes enviar mensajes en esta conversación." />
            ) : (
              <BarraEscritura
                valor={texto}
                onCambio={(t) => {
                  setTexto(t);
                  setAvisoTarjeta(false);
                }}
                onEnviar={() => void enviar()}
                marcador="Escribe al grupo"
                onAdjuntar={() => setAdjuntar(true)}
                arriba={
                  avisoTarjeta ? (
                    <View style={{ paddingHorizontal: margen, paddingTop: espacio[2] }}>
                      <AvisoBloqueoChat texto={AVISO_TARJETA} />
                    </View>
                  ) : pareceTelefono(texto) ? (
                    <View style={{ paddingHorizontal: margen, paddingTop: espacio[2] }} accessibilityLiveRegion="polite">
                      <Aviso>Parece un número de teléfono. Lo ocultaremos al enviar.</Aviso>
                    </View>
                  ) : null
                }
              />
            )}
          </View>
        </KeyboardAvoidingView>
      ) : null}

      <MenuHoja
        visible={opcionesDe !== null}
        onCerrar={() => setOpcionesDe(null)}
        opciones={
          opcionesDe
            ? [
                { texto: "Copiar", icono: "copiar", onPress: () => void copiarTexto(opcionesDe.texto).then((ok) => app.avisar(ok ? "Copiamos el mensaje." : "No pudimos copiar el mensaje.")) },
                ...(opcionesDe.autor === "otro" ? [{ texto: "Reportar mensaje", icono: "reportar" as const, onPress: () => reportarMensaje(opcionesDe) }] : []),
              ]
            : []
        }
      />
      <SelectorFoto
        visible={adjuntar}
        onCerrar={() => setAdjuntar(false)}
        titulo="Adjuntar"
        sinRecorte
        previo={{ titulo: "Usa tu cámara para enviar fotos", texto: "Solo abrimos la cámara cuando tú tomas una foto para este chat." }}
        onFoto={(uri) => hilo.agregarLocal({ tipo: "texto", texto: "Foto", imagen: uri, estado: "enviado" })}
        extra={[{ texto: "Compartir una rifa", icono: "rifas", onPress: () => router.push("/rifas") }]}
      />
      <Hoja visible={hojaEnlace} onCerrar={() => setHojaEnlace(false)} titulo="Comparte el enlace del grupo">
        <View style={{ backgroundColor: color.neutro[100], padding: espacio[4], borderRadius: 8 }}>
          <Texto nivel="dato" accessibilityLabel={`Enlace del grupo: ${enlaceGrupo}`}>
            {enlaceGrupo}
          </Texto>
        </View>
        <Boton
          bloque
          icono="copiar"
          onPress={() =>
            void copiarTexto(enlaceGrupo).then((ok) => {
              setHojaEnlace(false);
              app.avisar(ok ? "Copiamos el enlace." : "No pudimos copiar el enlace.");
            })
          }
        >
          Copiar enlace
        </Boton>
        <Boton bloque variante="secundario" icono="compartir" onPress={() => void Share.share({ message: enlaceGrupo }).catch(() => undefined)}>
          Compartir
        </Boton>
        <Boton bloque variante="texto" onPress={() => setHojaEnlace(false)}>
          Ahora no
        </Boton>
      </Hoja>
    </MarcoGrupo>
  );
}
