/**
 * R25 · Grupos: los que el rifador creó o administra, crear uno (`repo.crearGrupo`), invitar, ver y cerrar.
 * `?variante=` vacio · crear · crear-lleno · crear-error · invitar · cargando · error · limite · deslizada (el menú) · cerrar.
 * Adentro, por `?vista=`: crear · elegir (`grupo`, `variante=elegidos`) · info (`grupo`).
 */
import { Buscador } from "@clover/ui-movil";
import * as ImagePicker from "expo-image-picker";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Image, Pressable, Share, View } from "react-native";
import { ErrorRepositorio, formatearCantidad, type Grupo as GrupoRepo, type RepositorioRifadores } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Avatar, Boton, BotonIcono, ErrorCarga, Fila, Grupo, Hoja, Icono, Insignia, Lista, Pantalla, Seccion, Texto, TituloGrande, useTema, Vacio } from "@/locales";
import { color, espacio } from "@/tema";
import { AvatarConversacion } from "@/flujos/f7/bandeja";
import { AvisoBreve, CampoTexto, Dialogo, FilaAccion, FilaMarca, FilasEsqueleto, useAvisoBreve } from "@/flujos/f7/comun";
import { GRUPOS_F7, MAX_GRUPOS, type GrupoF7 } from "@/flujos/f7/guion";
import { detectarContactos } from "@/flujos/f7/ocultos";
import { paraAvatar } from "@/flujos/f7/perfil";

type Entrada = "invitacion" | "seguidores";
interface GrupoVisto extends Omit<GrupoF7, "rol"> {
  rol: GrupoF7["rol"] | "Participas";
  enlace?: string;
  descripcion?: string;
  /** `MM/AAAA`. */
  desde?: string;
}

/** Lo que pasó en esta sesión: lo que el repositorio todavía no guarda. */
const sesion = {
  nuevos: [] as GrupoVisto[],
  cerrados: new Set<string>(),
  silenciados: new Set<string>(),
  /** El grupo recién creado: al volver a la lista se ofrece invitar. */
  invitar: null as string | null,
  aviso: null as string | null,
  /** Con la API, los grupos del servidor (última carga). Sin definir = datos de ejemplo. */
  api: null as GrupoVisto[] | null,
};

const deServidor = (g: GrupoRepo): GrupoVisto => ({
  id: g.id,
  nombre: g.nombre,
  rol: g.rol === "Creador" ? "Creado por ti" : g.rol === "Administrador" ? "Administras" : "Participas",
  miembros: g.miembros,
  vista: g.solicitudesPendientes ? `${g.solicitudesPendientes} ${g.solicitudesPendientes === 1 ? "solicitud" : "solicitudes"} por aprobar` : "",
  fecha: "",
  sinLeer: 0,
  ...(g.descripcion ? { descripcion: g.descripcion } : {}),
  ...(g.enlace ? { enlace: g.enlace } : {}),
});
/** Trae los grupos y, con la API, los deja como los únicos que se muestran. */
async function cargarGrupos(r: RepositorioRifadores): Promise<GrupoVisto[]> {
  const lista = (await r.listarGrupos()).map(deServidor);
  sesion.api = r.origen === "api" ? lista : null;
  return lista;
}

const DETALLES: Record<string, Pick<GrupoVisto, "descripcion" | "desde">> = {
  "GR-1": { descripcion: "Rodadas, consejos y noticias de la sede.", desde: "05/2025" },
};
const MIEMBROS: Record<string, { nombre: string; rol: string }[]> = {
  "GR-1": [
    { nombre: "camilo.p", rol: "Administra" },
    { nombre: "andres.m", rol: "Miembro" },
    { nombre: "Laura R.", rol: "Miembro" },
  ],
};
/** Seguidores de ejemplo: el repositorio aún no los lista. */
const SEGUIDORES = [
  { nombre: "Laura R.", detalle: "Compró en 3 de tus rifas" },
  { nombre: "jcvalle", detalle: "Compró en 5 de tus rifas" },
  { nombre: "Paola M.", detalle: "Compró en 2 de tus rifas" },
  { nombre: "andresb", detalle: "Te sigue desde 10/2026" },
  { nombre: "Kike8", detalle: "Compró en 1 de tus rifas" },
  { nombre: "rosa.t", detalle: "Te sigue desde 04/2026" },
] as const;

const todos = (): GrupoVisto[] => (sesion.api ?? [...GRUPOS_F7.map((g) => ({ ...g, ...DETALLES[g.id] })), ...sesion.nuevos]).filter((g) => !sesion.cerrados.has(g.id));
const abrir = (vista: "crear" | "elegir" | "info", grupo?: string) => router.push({ pathname: "/cuenta/grupos", params: grupo ? { vista, grupo } : { vista } });
const volver = () => (router.canGoBack() ? router.back() : router.replace("/cuenta/grupos"));

export default function Grupos() {
  const { vista, variante = "" } = useLocalSearchParams<{ vista?: string; variante?: string }>();
  if (vista === "crear" || variante.startsWith("crear")) return <CrearGrupo />;
  if (vista === "elegir") return <ElegirSeguidores />;
  if (vista === "info") return <InfoGrupo />;
  return <ListaGrupos />;
}

// ---------------------------------------------------------------- Lista

function ListaGrupos() {
  const { variante = "" } = useLocalSearchParams<{ variante?: string }>();
  const carga = useCarga(cargarGrupos);
  const acciones = useAccionesGrupo(variante);
  const [, refrescar] = useState(0);
  const { invitarA, avisar } = acciones;
  useFocusEffect(
    useCallback(() => {
      refrescar((n) => n + 1);
      if (sesion.api && sesion.invitar) carga.recargar();
      const nuevo = sesion.nuevos.find((g) => g.id === sesion.invitar);
      if (nuevo) invitarA(nuevo);
      if (sesion.aviso) avisar(sesion.aviso);
      sesion.invitar = null;
      sesion.aviso = null;
      // Solo al volver a la lista.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const titulo = <TituloGrande detalle="Para conversar con quienes te siguen. Las ventas y los pagos van siempre por la rifa, nunca por el grupo.">Grupos</TituloGrande>;
  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={{}}>
        <TituloGrande>Grupos</TituloGrande>
        <ErrorCarga titulo="No pudimos cargar tus grupos" mensaje="Revisa tu conexión y vuelve a intentar." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || carga.estado === "cargando") {
    return (
      <Pantalla cabecera={{}}>
        {titulo}
        <FilasEsqueleto filas={3} etiqueta="Cargando tus grupos" />
      </Pantalla>
    );
  }

  const grupos = variante === "vacio" ? sesion.nuevos.filter((g) => !sesion.cerrados.has(g.id)) : todos();
  const creados = variante === "limite" ? MAX_GRUPOS : grupos.filter((g) => g.rol === "Creado por ti").length;
  const dock =
    creados >= MAX_GRUPOS ? (
      <NotaLimite />
    ) : (
      <Boton texto="Crear un grupo" variante="compra" onPress={() => abrir("crear")} bloque />
    );

  return (
    <Pantalla cabecera={{}} accion={dock} onActualizar={carga.recargar} actualizando={carga.actualizando} encima={acciones.toast}>
      {grupos.length === 0 ? (
        <Vacio icono="usuarios" titulo="Reúne a quienes te siguen" texto="Un grupo sirve para conversar. Las ventas van siempre por la rifa." />
      ) : (
        <>
          {titulo}
          <Grupo>
            {grupos.map((g, i) => (
              <FilaGrupo key={g.id} grupo={g} linea={i > 0} onMas={() => acciones.abrirMenu(g)} />
            ))}
          </Grupo>
        </>
      )}
      {acciones.hojas}
    </Pantalla>
  );
}

function NotaLimite() {
  return (
    <Texto nivel="cuerpoFuerte" centrado style={{ fontSize: 15, lineHeight: 21 }}>
      Ya creaste {MAX_GRUPOS} grupos, el máximo. Para crear otro, cierra uno.
    </Texto>
  );
}

function FilaGrupo({ grupo: g, linea, onMas }: { grupo: GrupoVisto; linea: boolean; onMas: () => void }) {
  const tema = useTema();
  const miembros = `${formatearCantidad(g.miembros)} ${g.miembros === 1 ? "miembro" : "miembros"}`;
  const rol = g.rol === "Creado por ti" ? "Lo creaste tú" : g.rol;
  const silenciado = sesion.silenciados.has(g.id);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", borderTopWidth: linea ? 1 : 0, borderTopColor: tema.borde }}>
      <Pressable
        onPress={() => router.push({ pathname: "/mensajes/[conversacion]", params: { conversacion: g.id === "GR-1" ? "CV-moteros" : g.id } })}
        accessibilityRole="button"
        accessibilityLabel={`${g.nombre}, ${rol}, ${miembros}, ${g.vista}${g.sinLeer ? `, ${g.sinLeer} sin leer` : ""}${silenciado ? ", en silencio" : ""}`}
        style={({ pressed }) => [{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14 }, pressed ? { opacity: 0.7 } : null]}
      >
        <CajaGrupo lado={52} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto nivel="cuerpoFuerte" numberOfLines={1} style={{ fontWeight: "700" }}>
            {g.nombre}
          </Texto>
          <Texto nivel="datoPie" tono="secundario">
            {rol} · {miembros}
          </Texto>
          {g.vista ? <Texto nivel={g.sinLeer ? "pieFuerte" : "pie"} tono={g.sinLeer ? "primario" : "secundario"} numberOfLines={1}>
            {g.vista}
          </Texto> : null}
        </View>
        {silenciado ? <Icono nombre="silencio" tamano={16} color={tema.textoTerciario} /> : null}
        {g.sinLeer ? <Insignia valor={g.sinLeer} /> : null}
      </Pressable>
      <View style={{ marginRight: -espacio[2] }}>
        <BotonIcono icono="mas-opciones" etiqueta={`Más opciones de ${g.nombre}`} onPress={onMas} />
      </View>
    </View>
  );
}

function CajaGrupo({ lado, foto, icono = "usuarios" }: { lado: number; foto?: string; icono?: "usuarios" | "camara" }) {
  const radio = Math.round(lado / 3);
  return (
    <View style={{ width: lado, height: lado, borderRadius: radio, borderTopRightRadius: 0, overflow: "hidden", backgroundColor: color.energia, alignItems: "center", justifyContent: "center" }}>
      {foto ? <Image source={{ uri: foto }} style={{ width: lado, height: lado }} accessibilityIgnoresInvertColors /> : <Icono nombre={icono} tamano={lado > 60 ? 24 : 20} color={color.sobreEnergia} />}
    </View>
  );
}

// ---------------------------------------------------------------- Menú, invitar y cerrar (lista e información)

function useAccionesGrupo(variante: string, alCerrar?: () => void) {
  const primero = todos()[0] ?? null;
  const [menu, setMenu] = useState<GrupoVisto | null>(variante === "deslizada" ? primero : null);
  const [invitar, setInvitar] = useState<GrupoVisto | null>(variante === "invitar" ? primero : null);
  const [cerrar, setCerrar] = useState<GrupoVisto | null>(variante === "cerrar" ? primero : null);
  const toast = useAvisoBreve();
  const silenciado = menu ? sesion.silenciados.has(menu.id) : false;
  const silenciar = (g: GrupoVisto) => {
    if (sesion.silenciados.delete(g.id)) toast.mostrar(`Vuelves a recibir avisos de ${g.nombre}.`);
    else {
      sesion.silenciados.add(g.id);
      toast.mostrar(`Silenciamos ${g.nombre}.`);
    }
  };
  /** Cierra el menú y hace lo pedido con ese grupo. */
  const con = (accion: (g: GrupoVisto) => void) => () => {
    if (menu) accion(menu);
    setMenu(null);
  };

  return {
    abrirMenu: setMenu,
    invitarA: setInvitar,
    avisar: (texto: string) => toast.mostrar(texto),
    toast: <AvisoBreve icono="check" texto={toast.aviso?.texto ?? ""} visible={Boolean(toast.aviso)} onCerrar={toast.cerrar} />,
    hojas: (
      <>
        <Hoja visible={menu !== null} onCerrar={() => setMenu(null)} titulo={menu?.nombre}>
          <Lista suelta>
            {alCerrar ? null : <FilaAccion icono="info" texto="Ver el grupo" onPress={con((g) => abrir("info", g.id))} />}
            <FilaAccion icono="compartir" texto="Invitar" onPress={con(setInvitar)} />
            <FilaAccion icono={silenciado ? "volumen" : "silencio"} texto={silenciado ? "Volver a recibir avisos" : "Silenciar"} onPress={con(silenciar)} />
            {menu?.rol === "Creado por ti" && !sesion.api ? <FilaAccion icono="cerrar" texto="Cerrar el grupo" onPress={con(setCerrar)} /> : null}
          </Lista>
        </Hoja>
        <Hoja
          visible={invitar !== null}
          onCerrar={() => setInvitar(null)}
          titulo={`Invita a ${invitar?.nombre ?? "tu grupo"}`}
          accion={
            <>
              <Boton texto="Compartir el enlace" icono="compartir" onPress={() => void Share.share({ message: `Únete a ${invitar?.nombre ?? ""} en Clover.${invitar?.enlace ? ` ${invitar.enlace}` : ""}` }).catch(() => undefined)} bloque />
              {sesion.api ? null : <Boton
                texto="Elegir entre tus seguidores"
                variante="secundario"
                onPress={() => {
                  if (invitar) abrir("elegir", invitar.id);
                  setInvitar(null);
                }}
                bloque
              />}
              <Boton texto="Después" variante="secundario" onPress={() => setInvitar(null)} bloque />
            </>
          }
        >
          <Texto>Quien abra el enlace pide entrar y acepta las reglas.</Texto>
        </Hoja>
        <Dialogo
          visible={cerrar !== null}
          titulo={`¿Cerrar ${cerrar?.nombre ?? "el grupo"}?`}
          texto={`${cerrar && cerrar.miembros > 1 ? `Los ${formatearCantidad(cerrar.miembros)} miembros dejan` : "Nadie más va a poder entrar y dejas"} de poder escribir. No se puede volver a abrir.`}
          onCerrar={() => setCerrar(null)}
          botones={[
            {
              texto: "Cerrar el grupo",
              peligro: true,
              onPress: () => {
                if (cerrar) {
                  sesion.cerrados.add(cerrar.id);
                  if (alCerrar) sesion.aviso = `Cerramos ${cerrar.nombre}.`;
                  else toast.mostrar(`Cerramos ${cerrar.nombre}.`);
                }
                setCerrar(null);
                alCerrar?.();
              },
            },
            { texto: "Cancelar", onPress: () => setCerrar(null) },
          ]}
        />
      </>
    ),
  };
}

// ---------------------------------------------------------------- Información

function InfoGrupo() {
  const { grupo: id = "GR-1", variante = "" } = useLocalSearchParams<{ grupo?: string; variante?: string }>();
  const rifador = useCarga((r) => r.obtenerRifador());
  const repo = useRepositorio();
  const servidor = useCarga(async (r) => ({ grupos: await cargarGrupos(r), solicitudes: r.origen === "api" ? await r.listarSolicitudesGrupo(id).catch(() => []) : [] }), [id]);
  const solicitudes = servidor.estado === "listo" ? servidor.datos.solicitudes : [];
  const acciones = useAccionesGrupo(variante, volver);
  const resolver = async (persona: string, nombre: string, aceptar: boolean) => {
    try {
      await repo.resolverSolicitudGrupo(id, persona, aceptar);
      acciones.avisar(aceptar ? `${nombre} ya está en el grupo.` : `No aceptaste a ${nombre}.`);
      servidor.recargar();
    } catch {
      acciones.avisar("No pudimos guardar tu respuesta. Vuelve a intentar.");
    }
  };
  const g = todos().find((x) => x.id === id);
  const { avisar } = acciones;
  useFocusEffect(
    useCallback(() => {
      if (sesion.aviso) avisar(sesion.aviso);
      sesion.aviso = null;
      // Solo al volver de invitar.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );
  if (!g && repo.origen === "api" && servidor.estado === "cargando") {
    return (
      <Pantalla cabecera={{ atras: volver }}>
        <FilasEsqueleto filas={3} etiqueta="Cargando el grupo" />
      </Pantalla>
    );
  }
  if (!g) {
    return (
      <Pantalla cabecera={{ atras: volver }}>
        <Vacio icono="usuarios" titulo="Este grupo ya no está abierto" accion={<Boton texto="Ver mis grupos" onPress={volver} bloque />} />
      </Pantalla>
    );
  }
  const conocidos = sesion.api ? [] : (MIEMBROS[g.id] ?? []);
  const visibles = conocidos.length + 1;
  return (
    <Pantalla
      cabecera={{ atras: volver, acciones: <BotonIcono icono="mas-opciones" etiqueta="Más opciones del grupo" variante="relleno" onPress={() => acciones.abrirMenu(g)} /> }}
      encima={acciones.toast}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[4] }}>
        <CajaGrupo lado={76} />
        <View style={{ flex: 1 }}>
          <Texto nivel="h1" style={{ fontSize: 24, lineHeight: 29 }}>
            {g.nombre}
          </Texto>
          <Texto nivel="pie" tono="secundario">
            {formatearCantidad(g.miembros)} {g.miembros === 1 ? "miembro" : "miembros"}
            {g.desde ? ` · desde ${g.desde}` : ""}
          </Texto>
        </View>
      </View>
      {g.descripcion ? <Texto>{g.descripcion}</Texto> : null}
      <Boton texto="Invitar" icono="mas" onPress={() => acciones.invitarA(g)} bloque />
      {solicitudes.length > 0 ? (
        <Seccion titulo="Quieren entrar">
          {solicitudes.map((s) => (
            <View key={s.persona} style={{ gap: espacio[2] }}>
              <Texto nivel="cuerpoFuerte">{s.nombre}</Texto>
              <View style={{ flexDirection: "row", gap: espacio[2] }}>
                <Boton compacto texto="Aceptar" etiqueta={`Aceptar a ${s.nombre}`} onPress={() => void resolver(s.persona, s.nombre, true)} />
                <Boton compacto variante="secundario" texto="No aceptar" etiqueta={`No aceptar a ${s.nombre}`} onPress={() => void resolver(s.persona, s.nombre, false)} />
              </View>
            </View>
          ))}
        </Seccion>
      ) : null}
      <Seccion titulo="Miembros">
        <Grupo>
          {rifador.estado === "listo" ? <Fila izquierda={<Avatar nombre={paraAvatar(rifador.datos.nombre)} tamano={44} />} titulo={rifador.datos.nombre} detalle={g.rol === "Participas" ? "Tú" : "Tú · administras"} /> : null}
          {conocidos.map((m) => (
            <Fila key={m.nombre} izquierda={<AvatarConversacion lado={44} avatar={{ tipo: "persona", nombre: m.nombre }} />} titulo={m.nombre} detalle={m.rol} />
          ))}
        </Grupo>
        {g.miembros > visibles ? (
          <Texto nivel="pie" tono="secundario">
            Ves {visibles} de {formatearCantidad(g.miembros)}.
          </Texto>
        ) : null}
      </Seccion>
      {acciones.hojas}
    </Pantalla>
  );
}

// ---------------------------------------------------------------- Elegir seguidores

function ElegirSeguidores() {
  const { variante, grupo } = useLocalSearchParams<{ variante?: string; grupo?: string }>();
  const rifador = useCarga((r) => r.obtenerRifador());
  const [busca, setBusca] = useState("");
  const [elegidos, setElegidos] = useState<readonly string[]>(variante === "elegidos" ? SEGUIDORES.slice(0, 3).map((s) => s.nombre) : []);
  const cuantos = rifador.estado === "listo" ? rifador.datos.seguidores : null;
  const texto = cuantos === null ? "Buscar entre tus seguidores" : `Buscar entre ${formatearCantidad(cuantos)} seguidores`;
  const visibles = SEGUIDORES.filter((s) => s.nombre.toLowerCase().includes(busca.trim().toLowerCase()));
  const invitar = () => {
    const nombre = todos().find((g) => g.id === grupo)?.nombre;
    sesion.aviso = `Invitamos a ${elegidos.length} ${elegidos.length === 1 ? "persona" : "personas"}${nombre ? ` a ${nombre}` : ""}.`;
    volver();
  };
  return (
    <Pantalla cabecera={{ titulo: "Invitar seguidores", atras: volver }} accion={<Boton texto={elegidos.length ? `Invitar a ${elegidos.length}` : "Invitar"} deshabilitado={elegidos.length === 0} onPress={invitar} bloque />}>
      <Buscador valor={busca} alCambiar={setBusca} etiqueta={texto} />
      {visibles.length === 0 ? (
        <Texto tono="secundario" accessibilityLiveRegion="polite">
          Nadie que te siga tiene ese nombre.
        </Texto>
      ) : (
        <Grupo>
          {visibles.map((s) => (
            <FilaMarca
              key={s.nombre}
              tipo="casilla"
              marcada={elegidos.includes(s.nombre)}
              titulo={s.nombre}
              detalle={s.detalle}
              izquierda={<AvatarConversacion lado={44} avatar={{ tipo: "persona", nombre: s.nombre }} />}
              onPress={() => setElegidos((e) => (e.includes(s.nombre) ? e.filter((n) => n !== s.nombre) : [...e, s.nombre]))}
            />
          ))}
        </Grupo>
      )}
    </Pantalla>
  );
}

// ---------------------------------------------------------------- Crear

function CrearGrupo() {
  const { vista, variante = "" } = useLocalSearchParams<{ vista?: string; variante?: string }>();
  const repo = useRepositorio();
  const [nombre, setNombre] = useState(variante === "crear-lleno" ? "Moteros del Valle" : "");
  const [descripcion, setDescripcion] = useState(variante === "crear-lleno" ? "Rodadas, consejos y noticias de la sede." : "");
  const [entrada, setEntrada] = useState<Entrada>("invitacion");
  const [foto, setFoto] = useState<string | undefined>();
  const [intento, setIntento] = useState(variante === "crear-error");
  const [creando, setCreando] = useState(false);
  const toast = useAvisoBreve();

  const errorNombre = !nombre.trim() ? (intento ? "Escribe un nombre para el grupo." : null) : detectarContactos(nombre).includes("enlace-pago") ? "Ese nombre tiene un enlace. Quítalo." : null;
  const enLimite = todos().filter((g) => g.rol === "Creado por ti").length >= MAX_GRUPOS;
  const elegirFoto = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1] });
      const a = r.canceled ? undefined : r.assets[0];
      if (a) setFoto(a.uri);
    } catch {
      toast.mostrar("No pudimos abrir tus fotos. Vuelve a intentar.");
    }
  };
  const alCrear = async () => {
    setIntento(true);
    if (!nombre.trim() || errorNombre) return;
    setCreando(true);
    try {
      const g = await repo.crearGrupo({ nombre: nombre.trim(), descripcion: descripcion.trim() });
      sesion.nuevos.push({
        id: g.id,
        nombre: g.nombre,
        rol: "Creado por ti",
        miembros: g.miembros,
        vista: "Creaste el grupo.",
        fecha: "30/11/2026",
        sinLeer: 0,
        ...(g.enlace ? { enlace: g.enlace } : {}),
        descripcion: descripcion.trim() || undefined,
        desde: "11/2026",
      });
      sesion.invitar = g.id;
      sesion.aviso = `Creamos el grupo ${g.nombre}.`;
      // Desde Mensajes se entra directo a crear: ahí se sigue en la lista, que ofrece invitar.
      if (vista === "crear") volver();
      else router.replace("/cuenta/grupos");
    } catch (e) {
      toast.mostrar(e instanceof ErrorRepositorio && e.codigo !== "red" ? e.message : "No pudimos crear el grupo. Vuelve a intentar.");
    } finally {
      setCreando(false);
    }
  };

  return (
    <Pantalla
      cabecera={{ cerrar: volver }}
      accion={
        enLimite ? <NotaLimite /> : <>
          <Texto nivel="datoPie" tono="secundario">
            Solo mayores de 18 años. Nadie entra sin aceptar. También aquí se ocultan los teléfonos y los enlaces de pago.
          </Texto>
          <Boton texto="Crear el grupo" variante="compra" onPress={() => void alCrear()} deshabilitado={Boolean(errorNombre)} cargando={creando} bloque />
        </>
      }
      encima={<AvisoBreve icono="alerta" texto={toast.aviso?.texto ?? ""} visible={Boolean(toast.aviso)} onCerrar={toast.cerrar} />}
    >
      <TituloGrande>Crear un grupo</TituloGrande>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[4] }}>
        <CajaGrupo lado={84} icono="camara" foto={foto} />
        <View>
          <Boton texto={foto ? "Cambiar foto" : "Agregar foto"} variante="secundario" compacto onPress={() => void elegirFoto()} />
        </View>
      </View>
      <CampoTexto etiqueta="Nombre" valor={nombre} onCambiar={setNombre} max={40} placeholder="Por ejemplo: Moteros del Valle" error={errorNombre} />
      <CampoTexto etiqueta="Descripción, si quieres" valor={descripcion} onCambiar={setDescripcion} max={200} placeholder="De qué se habla en el grupo" lineas={3} />
      <View style={{ gap: espacio[2] }}>
        <Texto nivel="pieFuerte">Quién puede entrar</Texto>
        <View accessibilityRole="radiogroup" accessibilityLabel="Quién puede entrar">
          <Grupo>
            <FilaMarca tipo="radio" marcada={entrada === "invitacion"} titulo="Quien tenga la invitación" detalle="Recibe el enlace y lo acepta" onPress={() => setEntrada("invitacion")} />
            <FilaMarca tipo="radio" marcada={entrada === "seguidores"} titulo="Quienes te siguen" detalle="Lo ven en tu perfil y piden entrar" onPress={() => setEntrada("seguidores")} />
          </Grupo>
        </View>
      </View>
    </Pantalla>
  );
}
