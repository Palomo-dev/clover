/**
 * R22 · Mensajes. Asistente fijado, banda de preguntas, filtros, filas que se deslizan
 * (silenciar, archivar, marcar leído), arrastrar para actualizar y permiso de notificaciones
 * la primera vez. `?variante=` cargando · vacio · deslizada · permiso · negado · sin-preguntas ·
 * error · sin-conexion · busqueda · menu · canales · grupos.
 */
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useMemo, useState } from "react";
import { Linking, Platform, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { formatearFecha, formatearHora, type Conversacion } from "@clover/datos-rifadores";
import { useCarga } from "@/datos/repositorio";
import { Boton, BotonIcono, Chip, ErrorCarga, Hoja, Icono, Pantalla, Texto, Vacio } from "@/locales";
import { usePermiso } from "@/permisos";
import { claro, color, esquina, espacio, estilosTexto, margen, medida } from "@/tema";
import { BandaPreguntas, FilaAsistente, FilaConversacion, FilaDeslizable, VistaPrevia, type DatosFila } from "@/flujos/f7/bandeja";
import { AvisoBreve, Enlace, Esqueleto, FilaAccion, useAvisoBreve } from "@/flujos/f7/comun";
import { HOY_F7 } from "@/flujos/f7/guion";

type Filtro = "todos" | "comprador" | "canal" | "grupo";
const FILTROS: { id: Filtro; texto: string }[] = [
  { id: "todos", texto: "Todos" },
  { id: "comprador", texto: "Compradores" },
  { id: "canal", texto: "Canales" },
  { id: "grupo", texto: "Grupos" },
];

/** Si el rifador cerró la línea de notificaciones negadas (no vuelve en 30 días). */
let lineaNegadaCerrada = false;
let tarjetaPermisoCerrada = false;

const cuando = (instante: string) => (instante.startsWith(HOY_F7) ? formatearHora(instante) : formatearFecha(instante));

export default function Mensajes() {
  const { variante = "" } = useLocalSearchParams<{ variante?: string }>();
  const carga = useCarga(async (r) => ({ conversaciones: await r.listarConversaciones(), preguntas: await r.listarPreguntas(), rifas: await r.listarRifas() }));
  const notificaciones = usePermiso("notificaciones");
  const [filtro, setFiltro] = useState<Filtro>(variante === "canales" ? "canal" : variante === "grupos" ? "grupo" : "todos");
  const [archivadas, setArchivadas] = useState<Conversacion[]>([]);
  const [leidas, setLeidas] = useState<Record<string, number>>({});
  const [buscando, setBuscando] = useState(variante === "busqueda");
  const [termino, setTermino] = useState(variante === "busqueda" ? "matrícula" : "");
  const [menu, setMenu] = useState(variante === "menu");
  const [lista, setLista] = useState<null | "bloqueados" | "archivados">(null);
  const [largo, setLargo] = useState<Conversacion | null>(null);
  const [, refrescar] = useState(0);
  const toast = useAvisoBreve();

  const verTarjetaPermiso =
    !tarjetaPermisoCerrada && notificaciones.estado === "sin-pedir" && (Platform.OS !== "web" || variante === "permiso");
  const verLineaNegada = !lineaNegadaCerrada && (variante === "negado" || (notificaciones.estado === "negado" && variante !== "permiso"));

  const conversaciones = useMemo(() => {
    if (carga.estado !== "listo" || variante === "vacio") return [];
    return carga.datos.conversaciones
      .filter((c) => !archivadas.some((a) => a.id === c.id))
      .map((c) => (leidas[c.id] !== undefined ? { ...c, sinLeer: leidas[c.id] ?? 0 } : c));
  }, [carga, archivadas, leidas, variante]);

  const acciones = (
    <>
      <BotonIcono icono="buscar" etiqueta="Buscar en mensajes" onPress={() => setBuscando((b) => !b)} />
      <BotonIcono icono="ajustes" etiqueta="Respuestas automáticas" onPress={() => setMenu(true)} />
    </>
  );
  const cabecera = { titulo: "Mensajes", atras: false, grande: true, acciones };

  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={cabecera} conPestanas>
        <ErrorCarga mensaje="No pudimos cargar tus mensajes. Revisa tu conexión e inténtalo de nuevo." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }

  const cargando = variante === "cargando" || carga.estado === "cargando";
  const pendientes = variante === "sin-preguntas" ? 0 : carga.estado === "listo" ? carga.datos.preguntas.filter((p) => !p.respuesta).length : 0;
  const tituloRifa = (id?: string) => (carga.estado === "listo" ? (carga.datos.rifas.find((r) => r.id === id)?.titulo ?? "") : "");

  const visibles = conversaciones
    .filter((c) => filtro === "todos" || c.tipo === filtro)
    .filter((c) => !termino.trim() || `${c.titulo} ${c.ultimo}`.toLowerCase().includes(termino.trim().toLowerCase()));

  const abrir = (c: Conversacion) => {
    setLeidas((l) => ({ ...l, [c.id]: 0 }));
    if (c.tipo === "canal") router.push({ pathname: "/mensajes/canal/[rifaId]", params: { rifaId: c.rifaId ?? "RF-00142" } });
    else router.push({ pathname: "/mensajes/[conversacion]", params: { conversacion: c.id } });
  };
  const archivar = (c: Conversacion) => {
    setArchivadas((a) => [...a, c]);
    toast.mostrar(`Archivamos la conversación con ${c.titulo}.`, () => {
      setArchivadas((a) => a.filter((x) => x.id !== c.id));
      toast.cerrar();
    });
  };
  const silenciar = (c: Conversacion) => toast.mostrar(`Silenciamos ${c.tipo === "comprador" ? "la conversación con " : ""}${c.titulo}.`);
  const alternarLeido = (c: Conversacion) => setLeidas((l) => ({ ...l, [c.id]: c.sinLeer ? 0 : 1 }));

  const datosFila = (c: Conversacion): DatosFila => {
    const automatica = c.ultimo.startsWith("Respuesta automática");
    const segunda =
      c.tipo === "canal" ? (
        <Texto nivel="pie" tono="secundario">
          Canal · <Texto nivel="pie" mono tono="secundario">{c.miembros ?? 0}</Texto> compradores
        </Texto>
      ) : c.tipo === "grupo" ? (
        <Texto nivel="pie" tono="secundario">
          Grupo · <Texto nivel="pie" mono tono="secundario">{c.miembros ?? 0}</Texto> miembros
        </Texto>
      ) : (
        <Texto nivel="pie" tono="secundario" numberOfLines={1}>
          {tituloRifa(c.rifaId)}
        </Texto>
      );
    return {
      titulo: c.titulo,
      segunda,
      vista: <VistaPrevia texto={c.ultimo} automatica={automatica} />,
      cuando: cuando(c.instante),
      sinLeer: c.sinLeer,
      avatar: c.tipo === "comprador" ? { tipo: "persona", nombre: c.titulo } : { tipo: "icono", icono: c.tipo === "canal" ? "canal" : "usuarios" },
      etiqueta: [c.titulo, c.tipo === "canal" ? "Canal" : c.tipo === "grupo" ? "Grupo" : tituloRifa(c.rifaId), c.ultimo, cuando(c.instante), c.sinLeer ? `${c.sinLeer} sin leer` : null]
        .filter(Boolean)
        .join(", "),
    };
  };

  const vacioFiltro =
    filtro === "canal"
      ? { titulo: "No tienes canales.", texto: "Cada rifa en venta tiene su canal. Se crea solo cuando empiezan las ventas." }
      : filtro === "grupo"
        ? { titulo: "No tienes grupos.", texto: undefined }
        : { titulo: "No tienes chats con compradores.", texto: undefined };

  return (
    <Pantalla
      cabecera={cabecera}
      conPestanas
      onActualizar={carga.recargar}
      actualizando={carga.actualizando}
      contenidoStyle={{ paddingHorizontal: 0, gap: espacio[4] }}
    >
      {variante === "sin-conexion" ? (
        <View style={estilos.sinConexion} accessibilityLiveRegion="polite">
          <Texto nivel="pie">Sin conexión. Te mostramos lo último que cargamos.</Texto>
        </View>
      ) : null}
      {buscando ? (
        <View style={estilos.buscar}>
          <Icono nombre="buscar" tamano={20} color={claro.texto2} />
          <TextInput
            value={termino}
            onChangeText={setTermino}
            placeholder="Buscar en mensajes"
            placeholderTextColor={claro.texto2}
            autoFocus
            accessibilityLabel="Buscar en mensajes"
            style={[estilosTexto.cuerpo, { flex: 1, color: claro.texto }]}
          />
          {termino ? <BotonIcono icono="cerrar" etiqueta="Borrar la búsqueda" onPress={() => setTermino("")} /> : null}
        </View>
      ) : null}

      <FilaAsistente onPress={() => router.push("/mensajes/asistente")} />

      {verTarjetaPermiso ? (
        <View style={estilos.permiso}>
          <Icono nombre="notificaciones" tamano={24} />
          <Texto nivel="h3">Entérate cuando te escriban</Texto>
          <Texto>Te avisamos de mensajes de compradores, preguntas nuevas y de la revisión de tus rifas y videos. Nada de publicidad.</Texto>
          <Boton
            texto="Activar notificaciones"
            onPress={async () => {
              await notificaciones.pedir();
              tarjetaPermisoCerrada = true;
              refrescar((n) => n + 1);
            }}
            bloque
          />
          <Boton texto="Ahora no" variante="texto" onPress={() => ((tarjetaPermisoCerrada = true), refrescar((n) => n + 1))} bloque />
        </View>
      ) : null}
      {verLineaNegada ? (
        <View style={estilos.lineaNegada}>
          <Icono nombre="sin-notificaciones" tamano={20} />
          <View style={{ flex: 1, gap: 2 }}>
            <Texto nivel="pie">Las notificaciones están desactivadas. Revisa Mensajes con frecuencia o actívalas en Ajustes.</Texto>
            <Enlace texto={Platform.OS === "android" ? "Abrir configuración" : "Abrir Ajustes"} onPress={() => void Linking.openSettings()} pequeno />
          </View>
          <BotonIcono icono="cerrar" etiqueta="Cerrar el aviso" onPress={() => ((lineaNegadaCerrada = true), refrescar((n) => n + 1))} />
        </View>
      ) : null}
      {notificaciones.dialogo}

      {!cargando && pendientes > 0 ? <BandaPreguntas cuenta={pendientes} onPress={() => router.push("/mensajes/preguntas")} /> : null}

      {cargando ? (
        <View style={{ gap: espacio[4], paddingHorizontal: margen }} accessibilityLabel="Cargando tus mensajes" accessibilityRole="progressbar">
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} style={{ flexDirection: "row", gap: espacio[3] }}>
              <Esqueleto ancho={48} alto={48} redondo />
              <View style={{ flex: 1, gap: espacio[2] }}>
                <Esqueleto ancho="50%" alto={14} />
                <Esqueleto ancho="90%" alto={12} />
              </View>
            </View>
          ))}
        </View>
      ) : conversaciones.length === 0 ? (
        <Vacio
          icono="mensajes"
          titulo="Aún no tienes mensajes"
          texto="Cuando un comprador te escriba o pregunte por tu rifa, lo verás aquí."
          accion={<Boton texto="Ver mis rifas" variante="secundario" onPress={() => router.push("/mis-rifas")} />}
        />
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio[2], paddingHorizontal: margen, alignItems: "center" }}>
            {FILTROS.map((f) => (
              <Chip key={f.id} texto={f.texto} activo={filtro === f.id} onPress={() => setFiltro(f.id)} />
            ))}
          </ScrollView>
          <View style={estilos.cabezaLista}>
            <Texto nivel="rotulo" tono="secundario" style={{ flex: 1 }}>
              Conversaciones
            </Texto>
            <Enlace texto="Ver grupos" onPress={() => router.push("/cuenta/grupos")} pequeno />
          </View>
          {visibles.length === 0 ? (
            termino.trim() ? (
              <Texto tono="secundario" centrado style={{ paddingHorizontal: margen }}>
                No encontramos “{termino.trim()}” en tus mensajes.
              </Texto>
            ) : (
              <View style={{ paddingHorizontal: margen, gap: espacio[2] }}>
                <Texto nivel="cuerpoFuerte">{vacioFiltro.titulo}</Texto>
                {vacioFiltro.texto ? <Texto tono="secundario">{vacioFiltro.texto}</Texto> : null}
                {filtro === "grupo" ? <Boton texto="Crear un grupo" variante="secundario" onPress={() => router.push({ pathname: "/cuenta/grupos", params: { variante: "crear" } })} /> : null}
              </View>
            )
          ) : (
            <View>
              {visibles.map((c, i) => (
                <FilaDeslizable
                  key={c.id}
                  abierta={variante === "deslizada" && i === 0}
                  izquierda={{ texto: c.sinLeer ? "Marcar como leído" : "Marcar como no leído", icono: "check", onPress: () => alternarLeido(c) }}
                  derecha={[
                    { texto: "Silenciar", icono: "silencio", onPress: () => silenciar(c) },
                    ...(c.tipo === "canal" ? [] : [{ texto: "Archivar", icono: "archivar" as const, oscura: true, onPress: () => archivar(c) }]),
                  ]}
                >
                  <FilaConversacion datos={datosFila(c)} onPress={() => abrir(c)} onLargo={() => setLargo(c)} />
                </FilaDeslizable>
              ))}
            </View>
          )}
        </>
      )}

      <AvisoBreve
        texto={toast.aviso?.texto ?? ""}
        visible={Boolean(toast.aviso)}
        onCerrar={toast.cerrar}
        accion={toast.aviso?.deshacer ? "Deshacer" : undefined}
        onAccion={toast.aviso?.deshacer}
      />

      <Hoja visible={Boolean(largo)} onCerrar={() => setLargo(null)} titulo={largo?.titulo} accion={<Boton texto="Cancelar" variante="secundario" onPress={() => setLargo(null)} bloque />}>
        {largo ? (
          <>
            <FilaAccion icono="silencio" texto="Silenciar" onPress={() => (setLargo(null), silenciar(largo))} />
            {largo.tipo !== "canal" ? <FilaAccion icono="archivar" texto="Archivar" onPress={() => (setLargo(null), archivar(largo))} /> : null}
            {largo.tipo === "comprador" ? (
              <>
                <FilaAccion
                  icono="reportar"
                  texto="Reportar"
                  onPress={() => (setLargo(null), router.push({ pathname: "/mensajes/[conversacion]", params: { conversacion: largo.id, variante: "reportar" } }))}
                />
                <FilaAccion
                  icono="bloquear"
                  texto="Bloquear"
                  onPress={() => (setLargo(null), router.push({ pathname: "/mensajes/[conversacion]", params: { conversacion: largo.id, variante: "bloquear" } }))}
                />
              </>
            ) : null}
          </>
        ) : null}
      </Hoja>

      <Hoja visible={menu} onCerrar={() => setMenu(false)} accion={<Boton texto="Cancelar" variante="secundario" onPress={() => setMenu(false)} bloque />}>
        <FilaAccion icono="automatica" texto="Respuestas automáticas" onPress={() => (setMenu(false), router.push("/cuenta/respuestas-automaticas" as Href))} />
        <FilaAccion icono="bloquear" texto="Bloqueados" onPress={() => (setMenu(false), setLista("bloqueados"))} />
        <FilaAccion icono="archivar" texto="Archivados" onPress={() => (setMenu(false), setLista("archivados"))} />
      </Hoja>

      <Hoja visible={lista !== null} onCerrar={() => setLista(null)} titulo={lista === "bloqueados" ? "Bloqueados" : "Archivados"}>
        {lista === "bloqueados" ? (
          (carga.estado === "listo" ? carga.datos.conversaciones.filter((c) => c.bloqueada) : []).length === 0 ? (
            <Texto tono="secundario">No has bloqueado a nadie.</Texto>
          ) : (
            (carga.estado === "listo" ? carga.datos.conversaciones.filter((c) => c.bloqueada) : []).map((c) => (
              <View key={c.id} style={estilos.filaLista}>
                <Texto style={{ flex: 1 }}>{c.titulo}</Texto>
                <Boton texto="Desbloquear" variante="secundario" onPress={() => toast.mostrar(`Desbloqueaste a ${c.titulo}.`)} />
              </View>
            ))
          )
        ) : archivadas.length === 0 ? (
          <Texto tono="secundario">No tienes conversaciones archivadas.</Texto>
        ) : (
          archivadas.map((c) => (
            <View key={c.id} style={estilos.filaLista}>
              <Texto style={{ flex: 1 }}>{c.titulo}</Texto>
              <Boton texto="Desarchivar" variante="secundario" onPress={() => setArchivadas((a) => a.filter((x) => x.id !== c.id))} />
            </View>
          ))
        )}
      </Hoja>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  sinConexion: { backgroundColor: claro.superficie2, paddingHorizontal: margen, paddingVertical: espacio[2], marginTop: -espacio[2] },
  buscar: {
    marginHorizontal: margen,
    minHeight: medida.controlAlto,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: claro.lineaControl,
    paddingLeft: espacio[4],
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[2],
  },
  permiso: { ...esquina.m, marginHorizontal: margen, borderWidth: 1, borderColor: claro.linea, padding: espacio[4], gap: espacio[3] },
  lineaNegada: { flexDirection: "row", alignItems: "center", gap: espacio[2], backgroundColor: claro.superficie, paddingLeft: margen, paddingVertical: espacio[1] },
  cabezaLista: { flexDirection: "row", alignItems: "center", paddingHorizontal: margen },
  filaLista: { flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 56, borderBottomWidth: 1, borderBottomColor: color.neutro[200] },
});

