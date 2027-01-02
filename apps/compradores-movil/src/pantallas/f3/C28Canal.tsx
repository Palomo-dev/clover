/** C28 · Canal de la rifa. Novedades del rifador para quienes compraron, solo lectura. */
import { boletoPrincipal, faltan, fecha, hora, miles, nivelDe, textoPorcentaje, textoTusBoletos, type Conversacion, type Mensaje, type Rifa, type Rifador } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, RefreshControl, View, type FlatListProps } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, BotonIcono, Cabecera, Dock, ErrorCarga, Esqueleto, Estado, Etiqueta, Icono, Pantalla, Progreso, Tarjeta, Texto, useHuecoInferior } from "@/locales";
import { FotoRifa } from "@/pantallas/comun/rifa";
import { color, espacio, margen } from "@/tema";
import { nombreCorto } from "@/pantallas/cuenta/textos";
import { rutaPoliza } from "./comun/datos";
import { useAjustesConversacion } from "./comun/estadoLocal";
import { AvatarAsistente, AvatarF3, MenuHoja, Nota } from "./comun/piezas";
import { RifaEnChat } from "./comun/tarjetas";

interface DatosC28 {
  conversacion: Conversacion;
  mensajes: Mensaje[];
  rifa: Rifa;
  rifador: Rifador;
  boleto: { id: string; ganador: boolean } | null;
  numeros: string[];
}

export default function C28Canal() {
  const { id = "canal-moto-yamaha-mt03" } = useLocalSearchParams<{ id: string }>();
  const repo = useRepositorio();
  const { avisar } = useApp();
  const { estaSilenciada, ajustar } = useAjustesConversacion();
  const carga = useCarga<DatosC28>(async (r) => {
    const [conversacion, mensajes] = await Promise.all([r.conversacion(id), r.mensajes(id)]);
    if (!conversacion.rifaId) throw new Error("Canal sin rifa");
    const [{ rifa, rifador }, boletos] = await Promise.all([r.rifa(conversacion.rifaId), r.boletos().catch(() => [])]);
    const suyos = boletos.filter((x) => x.rifa.id === rifa.id);
    const b = boletoPrincipal(suyos)?.boleto;
    return { conversacion, mensajes, rifa, rifador, boleto: b ? { id: b.id, ganador: b.estado === "ganador" } : null, numeros: b?.estado === "ganador" ? [b.numero] : suyos.map((x) => x.boleto.numero) };
  }, [id]);
  const [menu, setMenu] = useState(false);
  const silenciado = estaSilenciada(carga.datos?.conversacion ?? { id });
  const volver = () => (router.canGoBack() ? router.back() : router.replace("/mensajes"));

  const silenciar = () => {
    void ajustar(carga.datos?.conversacion ?? { id }, { silenciada: !silenciado }).then((ok) => ok && !silenciado && avisar("Silenciaste este canal. Igual te avisamos el resultado del sorteo."));
  };

  const escribirle = async (rifadorId: string) => {
    try {
      const conv = (await repo.conversaciones()).find((c) => c.contraparteId === rifadorId && c.tipo === "rifador");
      if (conv) router.push(`/chat/${conv.id}`);
      else router.push({ pathname: "/chat/[id]", params: { id: "nuevo", con: rifadorId } });
    } catch {
      avisar("No pudimos abrir la conversación. Intenta de nuevo.", "falla");
    }
  };

  const d = carga.datos;
  const cabecera = (
    <Cabecera
      onAtras={volver}
      inicio={
        // `flex: 99`: la cabecera reserva un hueco detrás de lo que va aquí, y el nombre necesita ese ancho.
        <View accessible accessibilityRole="header" accessibilityLabel={d ? `${d.rifa.nombre}. Canal de ${d.rifador.nombre}${silenciado ? ". Silenciado" : ""}` : "Canal"} style={{ flex: 99, flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
          <AvatarF3 icono="canal" tamano={40} empresa />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Texto nivel="h3" numberOfLines={1}>
              {d?.rifa.nombre ?? ""}
            </Texto>
            <Texto nivel="rotulo" tono="2" numberOfLines={1}>
              {d ? `Canal · ${nombreCorto(d.rifador.nombre)}${silenciado ? " · Silenciado" : ""}` : ""}
            </Texto>
          </View>
        </View>
      }
      acciones={<BotonIcono variante="relleno" icono="mas-opciones" etiqueta="Más opciones" onPress={() => setMenu(true)} deshabilitado={!d} />}
    />
  );

  if (carga.estado === "cargando" || carga.estado === "error") {
    return (
      <Pantalla sinZonaInferior>
        {cabecera}
        {carga.estado === "error" ? (
          <ErrorCarga onReintentar={carga.reintentar} />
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

  const { rifa, rifador, mensajes, boleto, numeros } = carga.datos;
  const enVenta = rifa.estado === "en_venta";
  const publicaciones = [...mensajes].sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha));

  return (
    <Pantalla sinZonaInferior>
      {cabecera}
      <View style={{ paddingHorizontal: margen, paddingBottom: espacio[2] }}>
        <RifaEnChat
          rifa={rifa}
          titulo={`${enVenta ? "Sortea" : "Se sorteó"} el ${fecha(rifa.fechaSorteo)}`}
          detalle={boleto ? `${textoTusBoletos(numeros)}${boleto.ganador ? " · Ganador" : ""}` : rifador.nombre}
        />
      </View>
      <ListaCanal
        data={publicaciones}
        refreshControl={<RefreshControl refreshing={carga.actualizando} onRefresh={() => void carga.recargar()} />}
        ListHeaderComponent={
          <View style={{ gap: espacio[3] }}>
            {silenciado ? <Aviso icono="silencio">Silenciaste este canal. Igual te avisamos el resultado del sorteo.</Aviso> : null}
            <Nota centrada>{`Estás aquí porque compraste un boleto. Solo ${nombreCorto(rifador.nombre)} publica.`}</Nota>
          </View>
        }
        ListEmptyComponent={<Estado icono="canal" titulo="Todavía no hay novedades" texto={`Aquí verás lo que publique ${rifador.nombre} sobre esta rifa.`} />}
        renderItem={({ item }) => <Publicacion m={item} rifa={rifa} rifador={rifador} />}
      />
      <Dock nota="Canal de solo lectura">
        <Boton style={{ flex: 1 }} variante="secundario" etiqueta="Escribirle al rifador" onPress={() => void escribirle(rifador.id)}>
          Escribirle
        </Boton>
        {boleto ? (
          <Boton style={{ flex: 1 }} onPress={() => router.push(`/boleto/${boleto.id}`)}>
            {numeros.length > 1 ? "Ver mis boletos" : "Ver mi boleto"}
          </Boton>
        ) : (
          <Boton style={{ flex: 1 }} onPress={() => router.push(`/rifa/${rifa.id}`)}>
            Ver la rifa
          </Boton>
        )}
      </Dock>
      <MenuHoja
        visible={menu}
        onCerrar={() => setMenu(false)}
        titulo="Canal de la rifa"
        opciones={[
          { texto: "Silenciar", activo: silenciado, detalle: "Igual te avisamos el resultado del sorteo", icono: "silencio", onPress: silenciar },
          { texto: "Ver la rifa", icono: "rifas", onPress: () => router.push(`/rifa/${rifa.id}`) },
          { texto: "Ver perfil del rifador", icono: "perfil", onPress: () => router.push(`/rifador/${rifador.id}`) },
          { texto: "Reportar el canal", icono: "reportar", onPress: () => router.push({ pathname: "/reportar", params: { tipo: "conversacion", id } }) },
        ]}
      />
    </Pantalla>
  );
}

/** Lo más reciente arriba; pasa por detrás de los botones flotantes. */
function ListaCanal(props: Omit<FlatListProps<Mensaje>, "keyExtractor">) {
  const hueco = useHuecoInferior();
  return (
    <FlatList
      {...props}
      initialNumToRender={60}
      keyExtractor={(m) => m.id}
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: margen, paddingTop: espacio[2], paddingBottom: hueco + espacio[4], gap: espacio[3], flexGrow: 1 }}
    />
  );
}

function Publicacion({ m, rifa, rifador }: { m: Mensaje; rifa: Rifa; rifador: Rifador }) {
  const deClover = m.autor === "sistema";
  const avance = m.titulo === "Avance de ventas";
  // La póliza solo existe en una rifa con las cinco garantías.
  const poliza = m.titulo === "Póliza al día" && nivelDe(rifa) === "cinco" && !rifa.garantias.respaldo;
  const recordatorio = m.titulo === "Recordatorio del sorteo" && rifa.estado === "en_venta";
  const vendido = `${textoPorcentaje(rifa.vendidos, rifa.cantidadBoletos)} vendido`;
  return (
    <Tarjeta style={{ gap: espacio[3] }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
        {deClover ? <AvatarAsistente tamano={40} /> : <AvatarF3 iniciales={rifador.iniciales} tamano={40} empresa sello={rifador.verificado} />}
        <View style={{ flex: 1 }}>
          <Texto nivel="cuerpoFuerte">{deClover ? "Clover" : nombreCorto(rifador.nombre)}</Texto>
          <Texto nivel="pie" tono="2">{`${fecha(m.fecha)} · ${hora(m.fecha)}`}</Texto>
        </View>
        {deClover ? <Etiqueta tono="activa">{recordatorio ? "Recordatorio" : "Dato de Clover"}</Etiqueta> : null}
      </View>
      {avance ? (
        <>
          <Texto nivel="h3">{`Vamos en ${vendido.toLowerCase()}`}</Texto>
          <Progreso valor={(rifa.vendidos * 100) / rifa.cantidadBoletos} etiqueta={vendido} />
          <Nota>{`${miles(rifa.vendidos)} vendidos de ${miles(rifa.cantidadBoletos)}`}</Nota>
        </>
      ) : recordatorio ? (
        <>
          <Texto nivel="h3">{`Faltan ${faltan(new Date(), rifa.fechaSorteo)} para el sorteo`}</Texto>
          <Texto>{m.texto}</Texto>
        </>
      ) : (
        <>
          {/* A veces el título es el comienzo del mismo texto: no se dice dos veces. */}
          {m.titulo && !m.texto.startsWith(m.titulo.replace(/…$/, "")) ? <Texto nivel="h3">{m.titulo}</Texto> : null}
          <Texto>{m.texto}</Texto>
        </>
      )}
      {m.videoId ? (
        <Pressable onPress={() => router.push({ pathname: "/descubrir", params: { video: m.videoId } })} accessibilityRole="button" accessibilityLabel={`Ver el video ${m.texto}`}>
          <FotoRifa rifa={rifa} proporcion="16:9" />
          <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, alignItems: "center", justifyContent: "center" }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: color.estructura, alignItems: "center", justifyContent: "center" }}>
              <Icono nombre="reproducir" tamano={24} color={color.lienzo} />
            </View>
          </View>
        </Pressable>
      ) : null}
      {poliza ? (
        <Boton compacto variante="secundario" icono="poliza" style={{ alignSelf: "flex-start" }} onPress={() => router.push(rutaPoliza(rifa))}>
          Ver la póliza
        </Boton>
      ) : null}
    </Tarjeta>
  );
}
