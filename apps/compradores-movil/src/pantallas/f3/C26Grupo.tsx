/** C26 · El chat del grupo. Reglas a la vista, eco local y datos de contacto ocultos. */
import { AVISO_TARJETA, pareceTarjeta, pareceTelefono, type Rifa } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Share, View } from "react-native";
import { useApp } from "@/estado/app";
import { Aviso, Boton, Hoja, Tarjeta, Texto } from "@/locales";
import { espacio, margen } from "@/tema";
import { AvisoBloqueoChat, BarraEscritura, BarraReemplazada, MarcoHilo, copiarTexto } from "./comun/chat";
import { useEstadoF3 } from "./comun/estadoLocal";
import { HojaElegirRifa } from "./comun/elegir-rifa";
import { SelectorFoto } from "./comun/foto";
import { MarcoGrupo, useGrupo } from "./comun/grupo";
import { useHilo, useMensajesNuevos, type MensajeLocal } from "./comun/hilo";
import { ElementoHilo, construirFilas } from "./comun/mensajes";
import { NotaIcono } from "@/pantallas/cuenta/piezas";
import { MenuHoja } from "./comun/piezas";

export default function C26Grupo() {
  const { id = "g-moteros-medellin", nuevo, enlace, invitadas } = useLocalSearchParams<{ id: string; nuevo?: string; enlace?: string; invitadas?: string }>();
  const cuantas = Number(invitadas) || 0;
  const app = useApp();
  const local = useEstadoF3();
  const carga = useGrupo(id);
  const hilo = useHilo(id);
  const [texto, setTexto] = useState("");
  const [avisoTarjeta, setAvisoTarjeta] = useState(false);
  const [adjuntar, setAdjuntar] = useState(false);
  const [elegirRifa, setElegirRifa] = useState(false);
  /** Las que acaba de compartir: todavía no vienen en los datos del grupo. */
  const [nuevas, setNuevas] = useState<Record<string, Rifa>>({});
  const [opcionesDe, setOpcionesDe] = useState<MensajeLocal | null>(null);
  const [invitar, setInvitar] = useState(false);
  const [hojaEnlace, setHojaEnlace] = useState(enlace === "1");
  const [noPuede, setNoPuede] = useState(false);

  const salio = local.gruposSalidos.includes(id);
  useMensajesNuevos(id, carga.estado === "listo" && !salio, (l) => {
    if (l.some((m) => m.rifaId && !carga.datos?.rifas[m.rifaId] && !nuevas[m.rifaId])) void carga.refrescar();
    else carga.actualizar((d) => ({ ...d, mensajes: l }));
  });
  const filas = useMemo(() => construirFilas([...(carga.datos?.mensajes ?? []), ...hilo.locales]).reverse(), [carga.datos?.mensajes, hilo.locales]);
  const d = carga.datos;
  const enlaceGrupo = d?.grupo.enlaceInvitacion ?? "";

  const enviar = async (t: string = texto) => {
    setAvisoTarjeta(pareceTarjeta(t));
    if (pareceTarjeta(t)) return;
    // La caja queda libre de una vez: el mensaje ya se ve en el hilo.
    setTexto("");
    const r = await hilo.enviarTexto(t);
    if (r === "bloqueado") setNoPuede(true);
  };
  const reportarMensaje = (m: MensajeLocal) => router.push({ pathname: "/reportar", params: { tipo: "mensaje", id: m.id, conv: id } });

  return (
    <MarcoGrupo id={id} pestana="chat" datos={d} cargando={carga.estado === "cargando"} error={carga.estado === "error"} onReintentar={carga.reintentar} invitarAbierto={invitar} onInvitarAbierto={setInvitar}>
      {d ? (
        <MarcoHilo
          pie={
            salio ? (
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
                <>
                  {avisoTarjeta ? (
                    <View style={{ paddingHorizontal: margen, paddingTop: espacio[2] }}>
                      <AvisoBloqueoChat texto={AVISO_TARJETA} />
                    </View>
                  ) : pareceTelefono(texto) ? (
                    <View style={{ paddingHorizontal: margen, paddingTop: espacio[2] }} accessibilityLiveRegion="polite">
                      <Aviso>Parece un número de teléfono. Lo ocultaremos al enviar.</Aviso>
                    </View>
                  ) : null}
                </>
                }
              />
            )
          }
        >
          {(hueco) => (
            <FlatList
              inverted
              initialNumToRender={60}
              data={filas}
              keyExtractor={(f) => f.clave}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingHorizontal: margen, paddingTop: hueco, paddingBottom: espacio[3], gap: espacio[3] }}
              ListHeaderComponent={
                nuevo === "1" ? (
                  <Boton variante="secundario" icono="enlace" style={{ alignSelf: "center" }} onPress={() => setHojaEnlace(true)}>
                    Invitar con enlace
                  </Boton>
                ) : undefined
              }
              ListFooterComponent={
                <View style={{ paddingVertical: espacio[2] }}>
                  <NotaIcono icono="info">Nada de ventas por fuera de Clover, teléfonos ni enlaces de pago.</NotaIcono>
                </View>
              }
              renderItem={({ item }) => <ElementoHilo fila={item} rifas={{ ...d.rifas, ...nuevas }} grupo onLargo={setOpcionesDe} onReintentar={(m) => void hilo.enviarTexto(m.texto, m.id)} onReportar={reportarMensaje} />}
            />
          )}
        </MarcoHilo>
      ) : null}

      <MenuHoja
        visible={opcionesDe !== null}
        onCerrar={() => setOpcionesDe(null)}
        titulo="Mensaje"
        opciones={
          opcionesDe
            ? [
                { texto: "Copiar", icono: "copiar", onPress: () => void copiarTexto(opcionesDe.texto).then((ok) => app.avisar(ok ? "Copiamos el mensaje." : "No pudimos copiar el mensaje.", "falla")) },
                ...(opcionesDe.autor === "otro" ? [{ texto: "Reportar mensaje", icono: "reportar" as const, onPress: () => reportarMensaje(opcionesDe) }] : []),
              ]
            : []
        }
      />
      <SelectorFoto
        visible={adjuntar}
        onCerrar={() => setAdjuntar(false)}
        titulo="Compartir"
        sinRecorte
        previo={{ titulo: "Usa tu cámara para enviar fotos", texto: "Solo abrimos la cámara cuando tú tomas una foto para este chat." }}
        onFoto={(uri) => hilo.adjuntar({ tipo: "texto", texto: "Foto", imagen: uri })}
        extra={[{ texto: "Compartir una rifa", icono: "rifas", onPress: () => setElegirRifa(true) }]}
      />
      <HojaElegirRifa
        visible={elegirRifa}
        onCerrar={() => setElegirRifa(false)}
        onElegir={(r) => {
          setNuevas((x) => ({ ...x, [r.id]: r }));
          hilo.adjuntar({ tipo: "rifa", texto: r.nombre, rifaId: r.id });
        }}
      />
      <Hoja
        visible={hojaEnlace}
        onCerrar={() => setHojaEnlace(false)}
        titulo={nuevo === "1" ? "Tu grupo está listo" : "Enlace del grupo"}
        acciones={
          <>
            <Boton bloque icono="compartir" onPress={() => void Share.share({ message: enlaceGrupo }).catch(() => undefined)}>
              Compartir enlace
            </Boton>
            <Boton
              bloque
              variante="secundario"
              icono="copiar"
              onPress={() =>
                void copiarTexto(enlaceGrupo).then((ok) => {
                  setHojaEnlace(false);
                  app.avisar(ok ? "Copiamos el enlace." : "No pudimos copiar el enlace.", "falla");
                })
              }
            >
              Copiar enlace
            </Boton>
            <Boton bloque variante="texto" onPress={() => setHojaEnlace(false)}>
              Ir al grupo
            </Boton>
          </>
        }
      >
        <Texto>
          {cuantas > 0
            ? `Invitamos a ${cuantas === 1 ? "1 persona" : `${cuantas} personas`}. También puedes compartir el enlace: quien lo tenga puede pedir entrar.`
            : "Comparte el enlace para invitar: quien lo tenga puede pedir entrar."}
        </Texto>
        <Tarjeta gris>
          <Texto nivel="cuerpoFuerte" accessibilityLabel={`Enlace del grupo: ${enlaceGrupo}`}>
            {enlaceGrupo}
          </Texto>
        </Tarjeta>
      </Hoja>
    </MarcoGrupo>
  );
}
