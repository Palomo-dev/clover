/**
 * R25 · Grupos: los que creaste o donde estás, y crear uno. La información (`?vista=info&grupo=`) y elegir seguidores
 * (`?vista=elegir&grupo=`) viven en `pantallas/mensajes/grupo`. `?variante=` vacio · crear · crear-lleno · crear-error ·
 * invitar · cargando · error · limite · deslizada (el menú) · cerrar · elegidos.
 */
import { formatearCantidad, type Conversacion, type Grupo as GrupoDatos } from "@clover/datos-rifadores";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { useAdjuntos } from "@/datos/adjuntos";
import { useAlVolver } from "@/datos/alVolver";
import { useMensajesNuevos } from "@/datos/enVivo";
import { mensajeServidor } from "@/datos/errores";
import { useCarga, useRepositorio, useUltimos } from "@/datos/repositorio";
import { contenidoParaSubir } from "@/datos/subir";
import { AvisoAbajo, useAviso } from "@/flujos/f7/chat";
import { CampoTexto, FilaMarca, FilasEsqueleto } from "@/flujos/f7/comun";
import { conCambios, useBandeja } from "@/flujos/f7/estado-bandeja";
import { MAX_GRUPOS } from "@/flujos/f7/guion";
import { detectarContactos, sinMarcas } from "@/flujos/f7/ocultos";
import { Boton, BotonIcono, ErrorCarga, Etiqueta, Grupo, Icono, Insignia, Pantalla, Texto, TituloGrande, useTema, Vacio } from "@/locales";
import { alLlegar, CajaGrupo, CuadroGrupo, ElegirSeguidores, InfoGrupo, piden, textoMayores, useAccionesGrupo } from "@/pantallas/mensajes/grupo";
import { cuantosMiembros } from "@/pantallas/mensajes/logica";
import { espacio } from "@/tema";

const volver = () => (router.canGoBack() ? router.back() : router.replace("/cuenta/grupos"));

export default function Grupos() {
  const { vista, grupo = "GR-1", variante = "" } = useLocalSearchParams<{ vista?: string; grupo?: string; variante?: string }>();
  if (vista === "crear" || variante.startsWith("crear")) return <CrearGrupo />;
  if (vista === "elegir") return <ElegirSeguidores key={grupo} id={grupo} variante={variante} />;
  if (vista === "info") return <InfoGrupo key={grupo} id={grupo} variante={variante} />;
  return <ListaGrupos variante={variante} />;
}

const conversacionDe = (g: GrupoDatos, todas: readonly Conversacion[]) => todas.find((c) => c.tipo === "grupo" && (c.id === g.id || c.titulo === g.nombre));
/** Los cerrados no cuentan para el máximo. */
const creadosDe = (grupos: readonly GrupoDatos[]) => grupos.filter((g) => g.rol === "Creador" && !g.cerrado).length;

function ListaGrupos({ variante }: { variante: string }) {
  const carga = useCarga(async (r) => {
    const [grupos, conversaciones] = await Promise.all([r.listarGrupos(), r.listarConversaciones().catch(() => [])]);
    return { grupos, conversaciones };
  });
  const d = useUltimos(carga.datos);
  const { aviso, mostrar, cerrar } = useAviso();
  const acciones = useAccionesGrupo({ mostrar, alCambiar: carga.recargar });
  useAlVolver(carga.recargar);
  useMensajesNuevos(carga.recargar);
  const { invitarA, abrirMenu, pedirCierre } = acciones;
  useFocusEffect(
    useCallback(() => {
      if (alLlegar.invitar) invitarA(alLlegar.invitar);
      if (alLlegar.aviso) mostrar(alLlegar.aviso);
      alLlegar.invitar = null;
      alLlegar.aviso = null;
    }, [invitarA, mostrar]),
  );
  const primero = d?.grupos[0];
  const abierto = useRef(false);
  useEffect(() => {
    if (!primero || abierto.current) return;
    abierto.current = true;
    if (variante === "invitar") invitarA(primero);
    if (variante === "deslizada") abrirMenu(primero);
    if (variante === "cerrar") pedirCierre(primero);
  }, [primero, variante, invitarA, abrirMenu, pedirCierre]);

  const titulo = <TituloGrande detalle="Para conversar con quienes te siguen. Las ventas y los pagos van siempre por la rifa, nunca por el grupo.">Grupos</TituloGrande>;
  if (variante === "error" || (!d && carga.estado === "error")) {
    return (
      <Pantalla cabecera={{}}>
        <TituloGrande>Grupos</TituloGrande>
        <ErrorCarga titulo="No pudimos cargar tus grupos" mensaje="Siguen ahí. Vuelve a intentar." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || !d) {
    return (
      <Pantalla cabecera={{}}>
        {titulo}
        <FilasEsqueleto filas={3} etiqueta="Cargando tus grupos" />
      </Pantalla>
    );
  }
  const grupos = variante === "vacio" ? [] : d.grupos;
  const lleno = variante === "limite" || creadosDe(grupos) >= MAX_GRUPOS;
  return (
    <Pantalla
      cabecera={{}}
      accion={lleno ? <NotaLimite /> : <Boton bloque variante="compra" texto="Crear un grupo" onPress={() => router.push({ pathname: "/cuenta/grupos", params: { vista: "crear" } })} />}
      onActualizar={carga.recargar}
      actualizando={carga.actualizando}
      encima={<AvisoAbajo aviso={aviso} onCerrar={cerrar} />}
    >
      {grupos.length === 0 ? (
        <Vacio icono="usuarios" titulo="Reúne a quienes te siguen" texto="Un grupo sirve para conversar. Las ventas van siempre por la rifa." />
      ) : (
        <>
          {titulo}
          <Grupo>
            {grupos.map((g, i) => {
              const conv = conversacionDe(g, d.conversaciones);
              return <FilaGrupo key={g.id} grupo={g} {...(conv ? { conv } : {})} linea={i > 0} onMas={() => abrirMenu(g, conv)} />;
            })}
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

function FilaGrupo({ grupo: g, conv: leida, linea, onMas }: { grupo: GrupoDatos; conv?: Conversacion; linea: boolean; onMas: () => void }) {
  const tema = useTema();
  const cambios = useBandeja();
  const conv = leida ? conCambios(leida, cambios) : undefined;
  const rol = g.cerrado ? "Cerrado" : g.rol === "Creador" ? "Lo creaste tú" : g.rol === "Administrador" ? "Administras" : "Miembro";
  const miembros = cuantosMiembros(g.miembros);
  const vista = conv ? sinMarcas(conv.ultimo) : "";
  const pendientes = g.cerrado ? 0 : (g.solicitudesPendientes ?? 0);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", borderTopWidth: linea ? 1 : 0, borderTopColor: tema.borde }}>
      <Pressable
        onPress={() => router.push({ pathname: "/mensajes/[conversacion]", params: { conversacion: conv?.id ?? g.id } })}
        accessibilityRole="button"
        accessibilityLabel={[g.nombre, rol, miembros, vista, pendientes ? piden(pendientes) : "", conv?.sinLeer ? `${conv.sinLeer} sin leer` : "", conv?.silenciada ? "en silencio" : ""].filter(Boolean).join(", ")}
        style={({ pressed }) => [{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14 }, pressed ? { opacity: 0.7 } : null]}
      >
        <CajaGrupo grupo={g} lado={52} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto nivel="cuerpoFuerte" numberOfLines={1} style={{ fontWeight: "700" }}>
            {g.nombre}
          </Texto>
          <Texto nivel="datoPie" tono="secundario">
            {rol} · {miembros}
          </Texto>
          {vista ? (
            <Texto nivel={conv?.sinLeer ? "pieFuerte" : "pie"} tono={conv?.sinLeer ? "primario" : "secundario"} numberOfLines={1}>
              {vista}
            </Texto>
          ) : null}
          {pendientes ? (
            <View style={{ alignSelf: "flex-start", marginTop: 6 }}>
              <Etiqueta tipo="pendiente" texto={piden(pendientes)} />
            </View>
          ) : null}
        </View>
        {conv?.silenciada ? <Icono nombre="silencio" tamano={16} color={tema.textoTerciario} /> : null}
        {conv?.sinLeer ? <Insignia valor={conv.sinLeer} /> : null}
      </Pressable>
      <View style={{ marginRight: -espacio[2] }}>
        <BotonIcono icono="mas-opciones" etiqueta={`Más opciones de ${g.nombre}`} onPress={onMas} />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- Crear

function CrearGrupo() {
  const { vista, variante = "" } = useLocalSearchParams<{ vista?: string; variante?: string }>();
  const repo = useRepositorio();
  const carga = useCarga(async (r) => {
    const [grupos, rifador, reglas] = await Promise.all([r.listarGrupos(), r.obtenerRifador(), r.obtenerReglas().catch(() => null)]);
    return { lleno: creadosDe(grupos) >= MAX_GRUPOS, seguidores: rifador.seguidores, edad: reglas?.edadMinima };
  });
  const [nombre, setNombre] = useState(variante === "crear-lleno" ? "Moteros del Valle" : "");
  const [descripcion, setDescripcion] = useState(variante === "crear-lleno" ? "Rodadas, consejos y noticias de la sede." : "");
  const [entrada, setEntrada] = useState<"invitacion" | "seguidores">("invitacion");
  const [intento, setIntento] = useState(variante === "crear-error");
  const [creando, setCreando] = useState(false);
  const foto = useAdjuntos("foto_grupo");
  const { aviso, mostrar, cerrar } = useAviso();

  const contactos = detectarContactos(nombre);
  const errorNombre = !nombre.trim() ? (intento ? "Escribe un nombre para el grupo." : null) : contactos.includes("telefono") ? "Ese nombre tiene un teléfono. Quítalo." : contactos.length ? "Ese nombre tiene un enlace. Quítalo." : null;
  const suFoto = foto.archivos[0];
  const { seguidores, edad, lleno } = carga.datos ?? { seguidores: null, edad: undefined, lleno: false };
  const crear = async () => {
    setIntento(true);
    if (!nombre.trim() || errorNombre) return;
    setCreando(true);
    try {
      alLlegar.invitar = await repo.crearGrupo({ nombre: nombre.trim(), descripcion: descripcion.trim(), entrada, ...(suFoto ? { foto: await contenidoParaSubir(suFoto) } : {}) });
      // Desde Mensajes se entra directo a crear: se sigue en la lista, que ofrece invitar.
      if (vista === "crear" && router.canGoBack()) router.back();
      else router.replace("/cuenta/grupos");
    } catch (e) {
      mostrar(mensajeServidor(e) ?? "No pudimos crear el grupo. Lo que escribiste sigue aquí. Vuelve a intentar.", { icono: "alerta" });
      setCreando(false);
    }
  };

  return (
    <Pantalla
      cabecera={{ cerrar: volver }}
      accion={
        lleno ? (
          <NotaLimite />
        ) : (
          <>
            <Texto nivel="datoPie" tono="secundario">
              {textoMayores(edad)} Nadie entra sin aceptar. También aquí se ocultan los teléfonos y los enlaces de pago.
            </Texto>
            <Boton bloque variante="compra" texto="Crear el grupo" deshabilitado={Boolean(errorNombre)} cargando={creando} onPress={() => void crear()} />
          </>
        )
      }
      encima={<AvisoAbajo aviso={aviso} onCerrar={cerrar} />}
    >
      <TituloGrande>Crear un grupo</TituloGrande>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[4] }}>
        <CuadroGrupo lado={84} icono="camara" {...(suFoto ? { foto: suFoto.uri } : {})} />
        <View style={{ flex: 1, alignItems: "flex-start", gap: espacio[2] }}>
          <Boton compacto variante="secundario" texto={suFoto ? "Cambiar foto" : "Agregar foto"} onPress={() => void foto.elegir()} />
          {foto.error ? (
            <Texto nivel="pie" tono="error" accessibilityLiveRegion="polite">
              {foto.error}
            </Texto>
          ) : null}
        </View>
      </View>
      <CampoTexto etiqueta="Nombre" valor={nombre} onCambiar={(v) => setNombre(v.slice(0, 40))} max={40} placeholder="Por ejemplo: Moteros del Valle" error={errorNombre} />
      <CampoTexto etiqueta="Descripción, si quieres" valor={descripcion} onCambiar={(v) => setDescripcion(v.slice(0, 200))} max={200} placeholder="De qué se habla en el grupo" lineas={3} />
      <View style={{ gap: espacio[2] }}>
        <Texto nivel="pieFuerte">Quién puede entrar</Texto>
        <View accessibilityRole="radiogroup" accessibilityLabel="Quién puede entrar">
          <Grupo>
            <FilaMarca tipo="radio" marcada={entrada === "invitacion"} titulo="Quien tenga la invitación" detalle="Recibe el enlace y lo acepta" onPress={() => setEntrada("invitacion")} />
            <FilaMarca tipo="radio" marcada={entrada === "seguidores"} titulo="Quienes te siguen" detalle="Lo ven en tu perfil y piden entrar" onPress={() => setEntrada("seguidores")} />
          </Grupo>
        </View>
        {entrada === "seguidores" && seguidores ? (
          <Texto nivel="pie" tono="secundario">
            Cualquiera de tus {formatearCantidad(seguidores)} seguidores puede pedir entrar.
          </Texto>
        ) : null}
      </View>
    </Pantalla>
  );
}
