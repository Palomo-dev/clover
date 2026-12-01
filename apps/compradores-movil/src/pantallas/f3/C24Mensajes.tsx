/** C24 · Mensajes. Bandeja de conversaciones con el asistente fijado arriba y el Permiso previo de notificaciones. */
import { fechaBandeja, type Conversacion, type TipoConversacion } from "@clover/datos-compradores";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, TextInput, View } from "react-native";
import { codigoError, useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, BotonIcono, Cabecera, CajaIcono, Chip, Esqueleto, Estado, Icono, Pantalla, Texto, useTema } from "@/locales";
import { abrirAjustesTelefono, usePermiso } from "@/permisos/permisos";
import { color, esquina, espacio, estilosTexto, margen, radio } from "@/tema";
import { iniciales } from "./comun/datos";
import { alternar, useEstadoF3 } from "./comun/estadoLocal";
import { AvatarAsistente, AvatarF3, ContadorNoLeidos, Insignia, MenuHoja, type OpcionMenu } from "./comun/piezas";

type Filtro = "todos" | "rifador" | "comprador" | "grupo" | "canal";
const FILTROS: { valor: Filtro; texto: string }[] = [
  { valor: "todos", texto: "Todos" },
  { valor: "rifador", texto: "Rifadores" },
  { valor: "comprador", texto: "Compradores" },
  { valor: "grupo", texto: "Grupos" },
  { valor: "canal", texto: "Canales" },
];

const VACIO_FILTRO: Record<Exclude<Filtro, "todos">, string> = {
  grupo: "No estás en ningún grupo.",
  rifador: "Todavía no le has escrito a ningún rifador.",
  comprador: "Todavía no le has escrito a ningún comprador.",
  canal: "Cuando compres un boleto, te unimos al canal de esa rifa.",
};

export function rutaConversacion(c: Pick<Conversacion, "id" | "tipo">): string {
  if (c.tipo === "asistente") return "/asistente";
  if (c.tipo === "grupo") return `/grupo/${c.id}`;
  if (c.tipo === "canal") return `/canal/${c.id}`;
  return `/chat/${c.id}`;
}

export default function C24Mensajes() {
  const app = useApp();
  const local = useEstadoF3();
  const permiso = usePermiso("notificaciones");
  const carga = useCarga((r) => r.conversaciones(), []);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [buscando, setBuscando] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [acciones, setAcciones] = useState<Conversacion | null>(null);

  const todas = (carga.datos ?? []).filter((c) => !local.archivadas.includes(c.id));
  const asistente = todas.find((c) => c.tipo === "asistente");
  const resto = todas.filter((c) => c.tipo !== "asistente");
  const q = busqueda.trim().toLowerCase();
  const visibles = resto
    .filter((c) => filtro === "todos" || c.tipo === filtro)
    .filter((c) => !q || c.nombre.toLowerCase().includes(q) || c.vistaPrevia.toLowerCase().includes(q));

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
    const silenciada = local.silenciadas.includes(c.id);
    const silenciar: OpcionMenu = { texto: silenciada ? "Quitar silencio" : "Silenciar", icono: "silencio", onPress: () => alternar("silenciadas", c.id, !silenciada) };
    if (c.tipo === "asistente") return [silenciar];
    const reportar: OpcionMenu = {
      texto: "Reportar",
      icono: "reportar",
      onPress: () => router.push({ pathname: "/reportar", params: { tipo: c.tipo === "grupo" ? "grupo" : "conversacion", id: c.id } }),
    };
    if (c.tipo === "canal") return [silenciar, reportar];
    const archivar: OpcionMenu = { texto: "Archivar", icono: "guardar", onPress: () => alternar("archivadas", c.id, true) };
    if (c.tipo === "grupo") return [silenciar, archivar, reportar, { texto: "Salir del grupo", icono: "salir", onPress: () => router.push(`/grupo/${c.id}`) }];
    return [silenciar, archivar, reportar, { texto: "Bloquear", icono: "bloquear", onPress: () => router.push(`/chat/${c.id}`) }];
  };

  const cabecera = buscando ? (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[1], paddingHorizontal: espacio[1], minHeight: 56 }}>
      <BotonIcono
        icono="atras"
        etiqueta="Cerrar la búsqueda"
        onPress={() => {
          setBuscando(false);
          setBusqueda("");
        }}
      />
      <BuscadorCampo valor={busqueda} onCambio={setBusqueda} />
    </View>
  ) : (
    <Cabecera
      titulo="Mensajes"
      acciones={
        <>
          <BotonIcono icono="buscar" etiqueta="Buscar" onPress={() => setBuscando(true)} />
          <BotonIcono icono="mas" etiqueta="Crear grupo" onPress={() => router.push("/grupo/nuevo")} />
        </>
      }
    />
  );

  const encabezadoLista = (
    <View style={{ gap: espacio[3], paddingBottom: espacio[2] }}>
      <ScrollView horizontal style={{ flexGrow: 0, flexShrink: 0 }} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio[2], paddingHorizontal: margen }}>
        {FILTROS.map((f) => (
          <Chip key={f.valor} activo={filtro === f.valor} onPress={() => setFiltro(f.valor)}>
            {f.texto}
          </Chip>
        ))}
      </ScrollView>
      {codigoError(carga.error) === "sin_conexion" ? (
        <Aviso style={{ marginHorizontal: margen }}>Sin conexión. Te mostramos lo último que cargó.</Aviso>
      ) : null}
      <View style={{ paddingHorizontal: margen, gap: espacio[3] }}>
        <FilaAsistente c={asistente} silenciada={local.silenciadas.includes("asistente")} onLargo={() => asistente && setAcciones(asistente)} />
        {mostrarTarjeta ? (
          <TarjetaPermiso
            negadas={negadas}
            onActivar={() => void activar()}
            onAhoraNo={() => {
              app.marcarNotificacionesPreguntadas();
              void permiso.refrescar();
            }}
          />
        ) : null}
      </View>
      {filtro === "canal" && visibles.length > 0 ? (
        <Texto nivel="pie" tono="2" style={{ paddingHorizontal: margen }}>
          Te unimos al canal de cada rifa en la que compras.
        </Texto>
      ) : null}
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
      <Estado icono="error-circulo" titulo="No pudimos cargar tus mensajes." accion={{ texto: "Reintentar", onPress: carga.reintentar }} />
    ) : q ? (
      <Estado icono="buscar" titulo={`No encontramos conversaciones con “${busqueda.trim()}”.`} />
    ) : filtro !== "todos" ? (
      <Estado
        icono="mensajes"
        titulo={VACIO_FILTRO[filtro]}
        accionSecundaria={filtro === "grupo" ? { texto: "Crear un grupo", onPress: () => router.push("/grupo/nuevo") } : undefined}
      />
    ) : (
      <Estado
        icono="mensajes"
        titulo="Todavía no tienes conversaciones"
        texto="Aquí verás tus chats con rifadores y compradores, tus grupos y los canales de las rifas en las que compres."
        accion={{ texto: "Crear un grupo", variante: "secundario", onPress: () => router.push("/grupo/nuevo") }}
      />
    );

  return (
    <Pantalla sinZonaInferior>
      {cabecera}
      <FlatList
        data={carga.estado === "listo" ? visibles : []}
        keyExtractor={(c) => c.id}
        ListHeaderComponent={encabezadoLista}
        ListEmptyComponent={vacio}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={carga.actualizando} onRefresh={() => void carga.recargar()} />}
        contentContainerStyle={{ paddingBottom: espacio[6] }}
        renderItem={({ item }) => <FilaConversacion c={item} silenciada={local.silenciadas.includes(item.id)} onLargo={() => setAcciones(item)} />}
      />
      <MenuHoja visible={acciones !== null} onCerrar={() => setAcciones(null)} titulo={acciones?.nombre} opciones={acciones ? opcionesDe(acciones) : []} />
    </Pantalla>
  );
}

function BuscadorCampo({ valor, onCambio }: { valor: string; onCambio: (t: string) => void }) {
  const tema = useTema();
  return (
    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: espacio[2], height: 48, paddingHorizontal: espacio[4], borderWidth: 1, borderColor: tema.lineaControl, borderRadius: radio.pildora, marginRight: espacio[3] }}>
      <Icono nombre="buscar" tamano={20} color={tema.texto2} />
      <TextInput
        autoFocus
        value={valor}
        onChangeText={onCambio}
        placeholder="Busca por nombre o mensaje"
        placeholderTextColor={tema.texto2}
        accessibilityLabel="Busca por nombre o mensaje"
        returnKeyType="search"
        style={[estilosTexto.cuerpo, { flex: 1, color: tema.texto }]}
      />
    </View>
  );
}

function FilaAsistente({ c, silenciada, onLargo }: { c?: Conversacion; silenciada: boolean; onLargo: () => void }) {
  return (
    <Pressable
      onPress={() => router.push("/asistente")}
      onLongPress={onLargo}
      accessibilityRole="button"
      accessibilityLabel="Asistente de Clover, inteligencia artificial, fijado. Pregúntame por rifas, garantías o tus boletos."
      style={({ pressed }) => ({ flexDirection: "row", gap: espacio[3], padding: espacio[4], backgroundColor: pressed ? color.neutro[100] : color.neutro[50], ...esquina.m })}
    >
      <AvatarAsistente tamano={48} />
      <View style={{ flex: 1, gap: 4 }}>
        <Texto nivel="cuerpoFuerte">Asistente de Clover</Texto>
        <View style={{ alignSelf: "flex-start", height: 24, paddingHorizontal: 8, justifyContent: "center", backgroundColor: color.neutro[100], ...esquina.s }}>
          <Texto nivel="pieFuerte">Inteligencia artificial</Texto>
        </View>
        <Texto tono="2" numberOfLines={2}>
          {c?.vistaPrevia ?? "Pregúntame por rifas, garantías o tus boletos."}
        </Texto>
      </View>
      <View style={{ gap: espacio[1], alignItems: "center" }}>
        <Icono nombre="fijar" tamano={20} etiqueta="Fijado" />
        {silenciada ? <Icono nombre="silencio" tamano={16} etiqueta="Silenciado" /> : null}
      </View>
    </Pressable>
  );
}

const ETIQUETA_TIPO: Partial<Record<TipoConversacion, string>> = { grupo: "Grupo", canal: "Canal" };

export function FilaConversacion({ c, silenciada, onLargo }: { c: Conversacion; silenciada?: boolean; onLargo?: () => void }) {
  const tema = useTema();
  const hoy = new Date();
  const etiquetaTipo = ETIQUETA_TIPO[c.tipo];
  const avatar =
    c.tipo === "grupo" ? (
      <AvatarF3 icono="usuarios" tamano={48} />
    ) : c.tipo === "canal" ? (
      <View style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center", backgroundColor: color.neutro[200], ...esquina.s }}>
        <Icono nombre="canal" tamano={20} color={color.tinta} />
      </View>
    ) : (
      <AvatarF3 iniciales={iniciales(c.nombre)} tamano={48} empresa={c.tipo === "rifador"} />
    );
  const cuando = fechaBandeja(c.fecha, hoy);
  const etiqueta = [c.nombre, c.verificado ? "verificado" : null, etiquetaTipo, c.vistaPrevia, cuando, c.noLeidos > 0 ? `${c.noLeidos} sin leer` : null, silenciada ? "silenciada" : null].filter(Boolean).join(", ");
  return (
    <Pressable
      onPress={() => router.push(rutaConversacion(c))}
      onLongPress={onLargo}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityHint="Mantén presionado para ver más opciones"
      style={({ pressed }) => ({ flexDirection: "row", gap: espacio[3], alignItems: "center", paddingHorizontal: margen, paddingVertical: espacio[3], backgroundColor: pressed ? tema.superficie : tema.fondo })}
    >
      {avatar}
      <View style={{ flex: 1, minWidth: 0, gap: 2, borderBottomWidth: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[1] }}>
          <Texto nivel="cuerpoFuerte" numberOfLines={1} style={{ flexShrink: 1 }}>
            {c.nombre}
          </Texto>
          {c.verificado ? <Insignia tamano={16} etiqueta="" /> : null}
          {etiquetaTipo ? (
            <View style={{ height: 24, paddingHorizontal: 6, justifyContent: "center", borderWidth: 1, borderColor: tema.linea, ...esquina.s }}>
              <Texto nivel="pie" tono="2">
                {etiquetaTipo}
              </Texto>
            </View>
          ) : null}
          {silenciada ? <Icono nombre="silencio" tamano={16} color={tema.texto2} /> : null}
        </View>
        <Texto tono="2" numberOfLines={1}>
          {c.vistaPrevia}
        </Texto>
      </View>
      <View style={{ alignItems: "flex-end", gap: espacio[2], alignSelf: "flex-start", paddingTop: 2 }}>
        <Texto nivel="datoPie" tono="2">
          {cuando}
        </Texto>
        <ContadorNoLeidos n={c.noLeidos} />
      </View>
    </Pressable>
  );
}

function TarjetaPermiso({ negadas, onActivar, onAhoraNo }: { negadas: boolean; onActivar: () => void; onAhoraNo: () => void }) {
  const tema = useTema();
  return (
    <View accessibilityLiveRegion="polite" style={{ borderWidth: 1, borderColor: tema.linea, backgroundColor: tema.fondo, padding: espacio[4], gap: espacio[3], ...esquina.m }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
        <CajaIcono icono="notificaciones" />
        <BotonIcono icono="cerrar" etiqueta="Ahora no" onPress={onAhoraNo} style={{ marginTop: -espacio[2], marginRight: -espacio[2] }} />
      </View>
      <Texto nivel="h3" accessibilityRole="header">
        {negadas ? "Las notificaciones están apagadas" : "Entérate cuando te respondan"}
      </Texto>
      <Texto tono="2">
        {negadas
          ? "Así no te enterarás a tiempo de las respuestas ni del resultado de tus sorteos. Puedes activarlas en los ajustes del teléfono."
          : "Te avisamos cuando te escriba un rifador, cuando haya novedades en el canal de tus rifas y cuando salga el resultado de tus sorteos. Tú eliges cuáles recibir en Cuenta y soporte."}
      </Texto>
      {negadas ? (
        <Boton bloque variante="secundario" onPress={abrirAjustesTelefono}>
          Abrir ajustes del teléfono
        </Boton>
      ) : (
        <Boton bloque onPress={onActivar}>
          Activar notificaciones
        </Boton>
      )}
      <Boton bloque variante="texto" onPress={onAhoraNo}>
        Ahora no
      </Boton>
    </View>
  );
}
