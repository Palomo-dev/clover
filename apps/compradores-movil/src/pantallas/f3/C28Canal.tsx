/** C28 · Canal de la rifa. Novedades del rifador para quienes compraron, solo lectura. */
import { faltan, fecha, fechaHora, hora, miles, nombreLoteria, pesos, porcentaje, type Conversacion, type Mensaje, type Rifa, type Rifador } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { FlatList, Platform, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, BotonIcono, Esqueleto, Estado, Etiqueta, FotoMarcador, Icono, LineaResponsable, Pantalla, Progreso, Texto, useTema } from "@/locales";
import { color, esquina, espacio, margen } from "@/tema";
import { rutaPoliza } from "./comun/datos";
import { alternar, useEstadoF3 } from "./comun/estadoLocal";
import { AvatarAsistente, AvatarF3, Insignia, MarcadorPremio, MenuHoja, Nota } from "./comun/piezas";

interface DatosC28 {
  conversacion: Conversacion;
  mensajes: Mensaje[];
  rifa: Rifa;
  rifador: Rifador;
  boleto: { id: string; numero: string; ganador: boolean } | null;
}

export default function C28Canal() {
  const { id = "canal-moto-yamaha-mt03" } = useLocalSearchParams<{ id: string }>();
  const repo = useRepositorio();
  const { avisar } = useApp();
  const local = useEstadoF3();
  const zonas = useSafeAreaInsets();
  const tema = useTema();
  const carga = useCarga<DatosC28>(async (r) => {
    const [conversacion, mensajes] = await Promise.all([r.conversacion(id), r.mensajes(id)]);
    if (!conversacion.rifaId) throw new Error("Canal sin rifa");
    const [{ rifa, rifador }, boletos] = await Promise.all([r.rifa(conversacion.rifaId), r.boletos().catch(() => [])]);
    const b = boletos.find((x) => x.rifa.id === rifa.id)?.boleto;
    return { conversacion, mensajes, rifa, rifador, boleto: b ? { id: b.id, numero: b.numero, ganador: b.estado === "ganador" } : null };
  }, [id]);
  const [menu, setMenu] = useState(false);
  const silenciado = local.silenciadas.includes(id);
  const volver = () => (router.canGoBack() ? router.back() : router.replace("/mensajes"));

  const silenciar = () => {
    alternar("silenciadas", id, !silenciado);
    if (!silenciado) avisar("Silenciaste este canal. Igual te avisamos del resultado del sorteo.");
  };

  const escribirle = async (rifadorId: string) => {
    try {
      const conv = (await repo.conversaciones()).find((c) => c.contraparteId === rifadorId && c.tipo === "rifador");
      if (conv) router.push(`/chat/${conv.id}`);
      else router.push({ pathname: "/chat/[id]", params: { id: "nuevo", con: rifadorId } });
    } catch {
      avisar("No pudimos abrir la conversación. Intenta de nuevo.");
    }
  };

  const d = carga.datos;
  const cabecera = (
    <View style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: espacio[1], paddingHorizontal: espacio[1], borderBottomWidth: 1, borderBottomColor: tema.linea }}>
      <BotonIcono icono="atras" etiqueta="Volver" onPress={volver} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto nivel="cuerpoFuerte" numberOfLines={1} accessibilityRole="header">
          {d?.rifa.nombre ?? ""}
        </Texto>
        {d ? <Texto nivel="pie" tono="2" numberOfLines={1}>{`Canal · ${d.rifador.nombre}`}</Texto> : null}
      </View>
      <BotonIcono icono={silenciado ? "silencio" : "notificaciones"} etiqueta={silenciado ? "Quitar silencio" : "Silenciar"} activo={silenciado} onPress={silenciar} deshabilitado={!d} />
      <BotonIcono icono="mas-opciones" etiqueta="Más opciones" onPress={() => setMenu(true)} deshabilitado={!d} />
    </View>
  );

  if (carga.estado === "cargando" || carga.estado === "error") {
    return (
      <Pantalla>
        {cabecera}
        {carga.estado === "error" ? (
          <Estado icono="error-circulo" titulo="No pudimos cargar el canal." accion={{ texto: "Reintentar", onPress: carga.reintentar }} />
        ) : (
          <View style={{ padding: margen, gap: espacio[4] }} accessibilityRole="progressbar" accessibilityLabel="Cargando el canal">
            <Esqueleto alto={88} />
            <Esqueleto alto={140} />
            <Esqueleto alto={140} />
            <Esqueleto alto={140} />
          </View>
        )}
      </Pantalla>
    );
  }

  const { rifa, rifador, mensajes, boleto } = carga.datos;
  const enVenta = rifa.estado === "en_venta";
  const publicaciones = [...mensajes].sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha));

  return (
    <Pantalla sinZonaInferior>
      {cabecera}
      <View style={{ paddingHorizontal: margen, paddingVertical: espacio[2], borderBottomWidth: 1, borderBottomColor: tema.linea }}>
        <View style={{ flexDirection: "row", gap: espacio[3], padding: espacio[3], borderWidth: 1, borderColor: tema.linea, ...esquina.m }}>
          <MarcadorPremio tamano={48} />
          <View style={{ flex: 1, gap: 2 }}>
            <Texto nivel="cuerpoFuerte">{`Premio de ${pesos(rifa.valorPremio)}`}</Texto>
            <Texto nivel="datoPie" tono="2">{`${pesos(rifa.precioBoleto)} · ${miles(rifa.cantidadBoletos)} boletos · Sorteo ${fechaHora(rifa.fechaSorteo)}`}</Texto>
            <Texto nivel="datoPie" tono="2">
              {nombreLoteria(rifa.loteria)}
            </Texto>
            {boleto ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
                <Texto nivel="dato">{`Tu boleto: ${boleto.numero}`}</Texto>
                {boleto.ganador ? (
                  <Etiqueta tono="ganador" icono="ganador">
                    Ganador
                  </Etiqueta>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      </View>
      <FlatList
        inverted
        initialNumToRender={60}
        data={publicaciones}
        keyExtractor={(m) => m.id}
        /* En web, react-native-web voltea mal una lista invertida con RefreshControl: solo en el teléfono. */
        refreshControl={Platform.OS === "web" ? undefined : <RefreshControl refreshing={carga.actualizando} onRefresh={() => void carga.recargar()} />}
        contentContainerStyle={{ paddingHorizontal: margen, paddingVertical: espacio[3], gap: espacio[3], flexGrow: 1 }}
        ListHeaderComponent={silenciado ? <Aviso icono="silencio">Silenciaste este canal. Igual te avisamos del resultado del sorteo.</Aviso> : undefined}
        ListFooterComponent={
          <View style={{ paddingVertical: espacio[2] }}>
            <Nota icono="info" centrada>{`Estás en este canal porque compraste un boleto. Solo ${rifador.nombre} publica aquí.`}</Nota>
          </View>
        }
        ListEmptyComponent={<Estado icono="canal" titulo={`Aún no hay novedades. Aquí verás lo que publique ${rifador.nombre} sobre esta rifa.`} />}
        renderItem={({ item }) => <Publicacion m={item} rifa={rifa} rifador={rifador} />}
      />
      <View style={{ borderTopWidth: 1, borderTopColor: tema.linea, paddingHorizontal: margen, paddingTop: espacio[3], paddingBottom: Math.max(zonas.bottom, espacio[3]), gap: espacio[2] }}>
        <Nota centrada>Canal de solo lectura.</Nota>
        {enVenta || !boleto ? (
          <Boton bloque onPress={() => router.push(`/rifa/${rifa.id}`)}>
            Ver la rifa
          </Boton>
        ) : (
          <Boton bloque onPress={() => router.push(`/boleto/${boleto.id}`)}>
            Ver mi boleto
          </Boton>
        )}
        <Boton bloque variante="texto" onPress={() => void escribirle(rifador.id)}>
          Escribirle al rifador
        </Boton>
        {enVenta ? <LineaResponsable /> : null}
      </View>
      <MenuHoja
        visible={menu}
        onCerrar={() => setMenu(false)}
        opciones={[
          { texto: "Ver perfil del rifador", icono: "perfil", onPress: () => router.push(`/rifador/${rifador.id}`) },
          { texto: silenciado ? "Quitar silencio" : "Silenciar", icono: "silencio", onPress: silenciar },
          { texto: "Reportar el canal", icono: "reportar", onPress: () => router.push({ pathname: "/reportar", params: { tipo: "conversacion", id } }) },
        ]}
      />
    </Pantalla>
  );
}

function Publicacion({ m, rifa, rifador }: { m: Mensaje; rifa: Rifa; rifador: Rifador }) {
  const tema = useTema();
  const deClover = m.autor === "sistema";
  const avance = m.titulo === "Avance de ventas";
  const poliza = m.titulo === "Póliza al día";
  const recordatorio = m.titulo === "Recordatorio del sorteo";
  const p = porcentaje(rifa.vendidos, rifa.cantidadBoletos);
  return (
    <View style={{ borderWidth: 1, borderColor: tema.linea, padding: espacio[4], gap: espacio[2], backgroundColor: tema.fondo, ...esquina.m }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
        {deClover ? <AvatarAsistente tamano={24} /> : <AvatarF3 iniciales={rifador.iniciales} tamano={24} empresa />}
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Texto nivel="pieFuerte">{deClover ? "Clover" : rifador.nombre}</Texto>
            {!deClover && rifador.verificado ? <Insignia tamano={16} /> : null}
          </View>
          {deClover ? (
            <Texto nivel="pie" tono="2">
              Dato de Clover
            </Texto>
          ) : null}
        </View>
        <Texto nivel="datoPie" tono="2">{`${fecha(m.fecha)} · ${hora(m.fecha)}`}</Texto>
      </View>
      {m.titulo ? (
        <Texto nivel="cuerpoFuerte" accessibilityRole="header">
          {m.titulo}
        </Texto>
      ) : null}
      {m.videoId ? (
        <Pressable onPress={() => router.push({ pathname: "/descubrir", params: { video: m.videoId } })} accessibilityRole="button" accessibilityLabel={`Ver el video ${m.texto}`} style={{ gap: espacio[2] }}>
          <View style={{ width: 140 }}>
            <FotoMarcador proporcion={9 / 16} />
            <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, alignItems: "center", justifyContent: "center" }}>
              <Icono nombre="reproducir" tamano={32} color={color.tinta} />
            </View>
          </View>
          <Texto>{m.texto}</Texto>
          <Texto nivel="datoPie" tono="2">
            {rifa.garantias.autorizacion}
          </Texto>
        </Pressable>
      ) : (
        <Texto>{m.texto}</Texto>
      )}
      {recordatorio && rifa.estado === "en_venta" ? <Texto nivel="dato">{`Faltan ${faltan(new Date(), rifa.fechaSorteo)}`}</Texto> : null}
      {avance ? <Progreso valor={p} derecha={`${p} %`} etiqueta={`${p} % vendido`} /> : null}
      {poliza ? (
        <Boton variante="texto" style={{ alignSelf: "flex-start", marginLeft: -espacio[3] }} onPress={() => router.push(rutaPoliza(rifa))}>
          Ver la póliza
        </Boton>
      ) : null}
    </View>
  );
}
