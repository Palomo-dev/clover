/** C24 · Mensajes. Bandeja de conversaciones con el asistente fijado arriba y el Permiso previo de notificaciones. */
import { fechaBandeja, type Conversacion } from "@clover/datos-compradores";
import { Bloque, Buscador } from "@clover/ui-movil";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { codigoError, useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { useExcluida } from "@/estado/control";
import { Aviso, Boton, BotonIcono, CajaIcono, Chip, ErrorCarga, Esqueleto, Estado, Fila, FilaChips, Grupo, Icono, Pantalla, Seccion, Tarjeta, Texto, TituloGrande, useHuecoInferior, useTema } from "@/locales";
import { abrirAjustesTelefono, usePermiso } from "@/permisos/permisos";
import { color, espacio, margen, radio } from "@/tema";
import { iniciales } from "./comun/datos";
import { useAlVolver } from "@/pantallas/cuenta/gustos-comun";
import { useSondeo } from "@/pantallas/cuenta/regalo-comun";
import { FilaSolicitudes } from "@/pantallas/cuenta/solicitud-piezas";
import { nombreCorto } from "@/pantallas/cuenta/textos";
import { useAjustesConversacion } from "./comun/estadoLocal";
import { AvatarAsistente, AvatarChatGrupo, AvatarF3, ContadorNoLeidos, MenuHoja, Nota, type OpcionMenu } from "./comun/piezas";

type Filtro = "todos" | "rifador" | "comprador" | "grupo" | "canal";
const FILTROS: { valor: Filtro; texto: string }[] = [
  { valor: "todos", texto: "Todos" },
  { valor: "rifador", texto: "Rifadores" },
  { valor: "comprador", texto: "Compradores" },
  { valor: "grupo", texto: "Grupos" },
  { valor: "canal", texto: "Canales" },
];

const VACIO_FILTRO: Record<Exclude<Filtro, "todos">, { titulo: string; texto: string; accion: { texto: string; onPress: () => void } }> = {
  grupo: { titulo: "Todavía no hay grupos", texto: "Crea uno con compradores que sigues.", accion: { texto: "Crear un grupo", onPress: () => router.push("/grupo/nuevo") } },
  rifador: { titulo: "Todavía no hay chats con rifadores", texto: "Escríbele a un rifador desde su perfil o su rifa.", accion: { texto: "Ver rifas", onPress: () => router.push("/rifas") } },
  comprador: { titulo: "Todavía no hay chats con compradores", texto: "Escríbele a alguien desde su perfil o desde un grupo.", accion: { texto: "Crear un grupo", onPress: () => router.push("/grupo/nuevo") } },
  canal: { titulo: "Todavía no hay canales", texto: "Cuando compres un boleto, te unimos al canal de esa rifa.", accion: { texto: "Ver rifas", onPress: () => router.push("/rifas") } },
};

export function rutaConversacion(c: Pick<Conversacion, "id" | "tipo">): string {
  if (c.tipo === "asistente") return "/asistente";
  if (c.tipo === "grupo") return `/grupo/${c.id}`;
  if (c.tipo === "canal") return `/canal/${c.id}`;
  return `/chat/${c.id}`;
}

export default function C24Mensajes() {
  const app = useApp();
  const { estaSilenciada, estaArchivada, ajustar } = useAjustesConversacion();
  const permiso = usePermiso("notificaciones");
  const carga = useCarga((r) => r.conversaciones(), []);
  // Se piden de nuevo con la bandeja; si no cargan, la bandeja sigue sin esa fila.
  const solicitudes = useCarga((r) => r.solicitudesMensajes().catch(() => []), [carga.datos]);
  // La pestaña no se cierra: al volver de un chat o de un grupo recién aceptado, y mientras se mira, se pide de nuevo.
  const refrescar = () => void carga.refrescar();
  useAlVolver(refrescar);
  useSondeo(useRepositorio().modo === "api", 12_000, refrescar);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [nuevo, setNuevo] = useState(false);
  const hueco = useHuecoInferior();
  const [busqueda, setBusqueda] = useState("");
  const [acciones, setAcciones] = useState<Conversacion | null>(null);
  /* Con la autoexclusión activa los grupos y canales quedan aparte y en silencio; nada invita a ver rifas. */
  const excluida = useExcluida();

  const todas = (carga.datos ?? []).filter((c) => !estaArchivada(c));
  const asistente = todas.find((c) => c.tipo === "asistente");
  const deVenta = (c: Conversacion) => c.tipo === "grupo" || c.tipo === "canal";
  const resto = todas.filter((c) => c.tipo !== "asistente");
  const silenciados = excluida ? resto.filter(deVenta) : [];
  const q = busqueda.trim().toLowerCase();
  const visibles = (excluida ? resto.filter((c) => !deVenta(c)) : resto)
    .filter((c) => filtro === "todos" || c.tipo === filtro)
    .filter((c) => !q || c.nombre.toLowerCase().includes(q) || c.vistaPrevia.toLowerCase().includes(q));

  const porResponder = q || filtro !== "todos" ? [] : (solicitudes.datos ?? []);
  const filas: ("solicitudes" | Conversacion)[] = carga.estado === "listo" ? [...(porResponder.length > 0 ? ["solicitudes" as const] : []), ...visibles] : [];

  const mostrarTarjeta = !app.notificacionesPreguntadas && (permiso.estado === "sin_preguntar" || permiso.estado === "negado" || permiso.estado === "bloqueado");
  const negadas = permiso.estado === "negado" || permiso.estado === "bloqueado";

  const activar = async () => {
    const r = await permiso.solicitar();
    if (r === "concedido") {
      app.marcarNotificacionesPreguntadas();
      app.avisar("Listo. Te avisamos de mensajes, canales y sorteos.");
    }
  };

  const opcionesDe = (c: Conversacion): OpcionMenu[] => {
    const silenciada = estaSilenciada(c);
    const silenciar: OpcionMenu = { texto: "Silenciar", activo: silenciada, icono: "silencio", onPress: () => void ajustar(c, { silenciada: !silenciada }) };
    if (c.tipo === "asistente") return [silenciar];
    const reportar: OpcionMenu = {
      texto: "Reportar",
      icono: "reportar",
      onPress: () => router.push({ pathname: "/reportar", params: { tipo: c.tipo === "grupo" ? "grupo" : "conversacion", id: c.id } }),
    };
    if (c.tipo === "canal") return [silenciar, reportar];
    const archivar: OpcionMenu = { texto: "Archivar", icono: "guardar", onPress: () => void ajustar(c, { archivada: true }) };
    if (c.tipo === "grupo") return [silenciar, archivar, reportar, { texto: "Salir del grupo", icono: "salir", onPress: () => router.push(`/grupo/${c.id}`) }];
    return [silenciar, archivar, reportar, { texto: "Bloquear", icono: "bloquear", onPress: () => router.push(`/chat/${c.id}`) }];
  };

  const encabezadoLista = (
    <View style={{ gap: espacio[4], paddingHorizontal: margen, paddingTop: espacio[3], paddingBottom: espacio[2] }}>
      <TituloGrande derecha={excluida ? undefined : <BotonIcono variante="tinta" icono="mas" etiqueta="Nuevo mensaje" onPress={() => setNuevo(true)} />}>Mensajes</TituloGrande>
      <Buscador valor={busqueda} alCambiar={setBusqueda} etiqueta="Busca por nombre o mensaje" ayuda="Busca por nombre o mensaje" />
      {excluida ? null : (
        <FilaChips corrida>
          {FILTROS.map((f) => (
            <Chip key={f.valor} activo={filtro === f.valor} onPress={() => setFiltro(f.valor)}>
              {f.texto}
            </Chip>
          ))}
        </FilaChips>
      )}
      {codigoError(carga.error) === "sin_conexion" ? <Aviso>Sin conexión. Esto es lo último que cargó.</Aviso> : null}
      {q ? null : <FilaAsistente c={asistente} silenciada={estaSilenciada(asistente)} onLargo={() => asistente && setAcciones(asistente)} />}
      {mostrarTarjeta && !q ? (
        <TarjetaPermiso
          negadas={negadas}
          onActivar={() => void activar()}
          onAhoraNo={() => {
            app.marcarNotificacionesPreguntadas();
            void permiso.refrescar();
          }}
        />
      ) : null}
      {filtro === "canal" && visibles.length > 0 ? <Nota>Te unimos al canal de cada rifa en la que compras.</Nota> : null}
      {q && visibles.length > 0 ? <Nota>{`${visibles.length} ${visibles.length === 1 ? "conversación" : "conversaciones"}`}</Nota> : null}
    </View>
  );

  const vacio =
    carga.estado === "cargando" ? (
      <View style={{ paddingHorizontal: margen, gap: espacio[4] }} accessibilityRole="progressbar" accessibilityLabel="Cargando mensajes">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <View key={i} style={{ flexDirection: "row", gap: espacio[3], alignItems: "center" }}>
            <Esqueleto alto={48} ancho={48} style={{ borderRadius: 24 }} />
            <View style={{ flex: 1, gap: espacio[2] }}>
              <Esqueleto alto={16} ancho="60%" />
              <Esqueleto alto={14} ancho="85%" />
            </View>
          </View>
        ))}
      </View>
    ) : carga.estado === "error" ? (
      <ErrorCarga onReintentar={carga.reintentar} />
    ) : q ? (
      <Estado icono="buscar" titulo="No encontramos nada" texto={`Ninguna conversación tiene “${busqueda.trim()}”.`} accion={{ texto: "Limpiar la búsqueda", variante: "secundario", onPress: () => setBusqueda("") }} />
    ) : filtro !== "todos" ? (
      <Estado icono={filtro === "canal" ? "canal" : filtro === "grupo" ? "usuarios" : "mensajes"} titulo={VACIO_FILTRO[filtro].titulo} texto={VACIO_FILTRO[filtro].texto} accion={{ ...VACIO_FILTRO[filtro].accion, variante: "secundario" }} />
    ) : (
      <Estado
        icono="mensajes"
        titulo="Todavía no tienes conversaciones"
        texto={excluida ? "Aquí siguen tus chats sobre boletos y premios, y soporte." : "Aquí verás tus chats con rifadores y compradores, tus grupos y los canales de tus rifas."}
        accion={excluida ? undefined : { texto: "Crear un grupo", variante: "secundario", onPress: () => router.push("/grupo/nuevo") }}
      />
    );

  return (
    <Pantalla sinZonaInferior>
      <FlatList
        data={filas}
        keyExtractor={(c) => (c === "solicitudes" ? c : c.id)}
        ListHeaderComponent={encabezadoLista}
        ListEmptyComponent={vacio}
        ListFooterComponent={
          silenciados.length > 0 && !q ? (
            <View style={{ paddingHorizontal: margen, paddingTop: espacio[6] }}>
              <Seccion titulo="Silenciados">
                <Grupo>
                  {silenciados.map((c, i) => (
                    <Fila
                      key={c.id}
                      icono={c.tipo === "grupo" ? "usuarios" : "canal"}
                      titulo={c.nombre}
                      detalle={c.tipo === "grupo" ? "Puedes leerlo. No llegan avisos" : "No se muestra mientras dure la autoexclusión"}
                      onPress={c.tipo === "grupo" ? () => router.push(rutaConversacion(c)) : undefined}
                      linea={i < silenciados.length - 1}
                    />
                  ))}
                </Grupo>
              </Seccion>
            </View>
          ) : undefined
        }
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={carga.actualizando} onRefresh={() => void carga.recargar()} />}
        contentContainerStyle={{ paddingBottom: hueco + espacio[6] }}
        renderItem={({ item, index }) => (
          <Renglon primero={index === 0} ultimo={index === filas.length - 1}>
            {item === "solicitudes" ? <FilaSolicitudes solicitudes={porResponder} /> : <FilaConversacion c={item} silenciada={estaSilenciada(item)} onLargo={() => setAcciones(item)} />}
          </Renglon>
        )}
      />
      <MenuHoja
        visible={nuevo}
        onCerrar={() => setNuevo(false)}
        titulo="Nuevo"
        opciones={[
          { texto: "Escribirle a un rifador", detalle: "Desde su perfil o su rifa", icono: "rifas", onPress: () => router.push("/rifas") },
          { texto: "Crear un grupo", detalle: "Con compradores que sigues", icono: "usuarios", onPress: () => router.push("/grupo/nuevo") },
          { texto: "Preguntarle al Asistente", detalle: "Inteligencia artificial de Clover", icono: "asistente", onPress: () => router.push("/asistente") },
        ]}
      />
      <MenuHoja visible={acciones !== null} onCerrar={() => setAcciones(null)} titulo={acciones?.nombre} opciones={acciones ? opcionesDe(acciones) : []} />
    </Pantalla>
  );
}

function FilaAsistente({ c, silenciada, onLargo }: { c?: Conversacion; silenciada: boolean; onLargo: () => void }) {
  return (
    <Pressable
      onPress={() => router.push("/asistente")}
      onLongPress={onLargo}
      accessibilityRole="button"
      accessibilityLabel={`Asistente de Clover, inteligencia artificial, fijado. ${c?.vistaPrevia || "Pregúntame por rifas, garantías o tus boletos."}`}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
    >
      <Bloque tono="pino" style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: espacio[4] }}>
        <AvatarAsistente tamano={48} />
        <View style={{ flex: 1, gap: 1 }}>
          <Texto nivel="h3">Asistente de Clover</Texto>
          <Texto nivel="pieFuerte" tono="verde">
            Inteligencia artificial
          </Texto>
        </View>
        {silenciada ? <Icono nombre="silencio" tamano={16} etiqueta="Silenciado" /> : null}
        <Icono nombre="adelante" tamano={24} color={color.protagonista} />
      </Bloque>
    </Pressable>
  );
}

/** Todas las filas van en una sola tarjeta blanca, aunque la lista se pinte por partes. */
function Renglon({ primero, ultimo, children }: { primero: boolean; ultimo: boolean; children: ReactNode }) {
  const tema = useTema();
  return (
    <View
      style={[
        { marginHorizontal: margen, paddingHorizontal: espacio[4], backgroundColor: tema.superficieElevada, borderColor: tema.borde, borderLeftWidth: 1, borderRightWidth: 1 },
        primero ? { paddingTop: espacio[1], borderTopWidth: 1, borderTopLeftRadius: radio.tarjeta } : null,
        ultimo ? { paddingBottom: espacio[1], borderBottomWidth: 1, borderBottomLeftRadius: radio.tarjeta, borderBottomRightRadius: radio.tarjeta } : null,
      ]}
    >
      <View style={{ borderBottomWidth: ultimo ? 0 : 1, borderBottomColor: tema.borde }}>{children}</View>
    </View>
  );
}

const TIPO: Partial<Record<Conversacion["tipo"], string>> = { grupo: "Grupo", canal: "Canal" };

export function FilaConversacion({ c, silenciada, onLargo }: { c: Conversacion; silenciada?: boolean; onLargo?: () => void }) {
  const tema = useTema();
  const tipo = TIPO[c.tipo];
  const cuando = fechaBandeja(c.fecha, new Date());
  const sinLeer = c.noLeidos > 0;
  const etiqueta = [c.nombre, c.verificado ? "verificado" : null, tipo, c.vistaPrevia, cuando, sinLeer ? `${c.noLeidos} sin leer` : null, silenciada ? "silenciada" : null].filter(Boolean).join(", ");
  return (
    <Pressable
      onPress={() => router.push(rutaConversacion(c))}
      onLongPress={onLargo}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityHint="Mantén presionado para ver más opciones"
      style={({ pressed }) => ({ flexDirection: "row", gap: espacio[3], alignItems: "center", paddingVertical: 10, opacity: pressed ? 0.6 : 1 })}
    >
      {tipo ? (
        c.tipo === "grupo" ? <AvatarChatGrupo foto={c.foto} tamano={48} /> : <AvatarF3 icono="canal" tamano={48} />
      ) : (
        <AvatarF3 iniciales={iniciales(c.nombre)} foto={c.foto} tamano={48} empresa={c.tipo === "rifador"} sello={c.verificado} />
      )}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[1] }}>
          <Texto nivel="cuerpoFuerte" numberOfLines={1} style={{ flexShrink: 1 }}>
            {c.tipo === "rifador" ? nombreCorto(c.nombre) : c.nombre}
          </Texto>
        </View>
        <Texto nivel={sinLeer ? "pieFuerte" : "pie"} tono={sinLeer ? "1" : "2"} numberOfLines={1}>
          {c.tipo === "canal" || !c.vistaPrevia ? [tipo, c.vistaPrevia].filter(Boolean).join(" · ") : c.vistaPrevia}
        </Texto>
      </View>
      <View style={{ alignItems: "flex-end", gap: 4, alignSelf: "flex-start", paddingTop: 3 }}>
        <Texto nivel="pie" tono="2">
          {cuando}
        </Texto>
        <ContadorNoLeidos n={c.noLeidos} />
        {silenciada && !sinLeer ? <Icono nombre="silencio" tamano={16} color={tema.textoSecundario} /> : null}
      </View>
    </Pressable>
  );
}

function TarjetaPermiso({ negadas, onActivar, onAhoraNo }: { negadas: boolean; onActivar: () => void; onAhoraNo: () => void }) {
  return (
    <View accessibilityLiveRegion="polite">
      <Tarjeta style={{ gap: espacio[3] }}>
        <View style={{ flexDirection: "row", gap: 14 }}>
          <CajaIcono icono="notificaciones" tono="verde" />
          <View style={{ flex: 1, gap: 2 }}>
            <Texto nivel="h3">{negadas ? "Las notificaciones están apagadas" : "Entérate cuando te respondan"}</Texto>
            <Texto nivel="pie" tono="2">
              {negadas ? "Actívalas en los ajustes del teléfono para saber de tus sorteos a tiempo." : "Te avisamos de mensajes, de los canales de tus rifas y del resultado de tus sorteos."}
            </Texto>
          </View>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
          {negadas ? (
            <Boton compacto onPress={abrirAjustesTelefono}>
              Abrir ajustes del teléfono
            </Boton>
          ) : (
            <Boton compacto onPress={onActivar}>
              Activar notificaciones
            </Boton>
          )}
          <Boton compacto variante="secundario" onPress={onAhoraNo}>
            Ahora no
          </Boton>
        </View>
      </Tarjeta>
    </View>
  );
}
