/**
 * R25 · Un grupo: su conversación, su información, quiénes están, quiénes piden entrar, invitar, editarlo y cerrarlo.
 * Quien escribe sale con su alias; los teléfonos y los enlaces de pago se ocultan igual que en los demás mensajes.
 */
import { formatearCantidad, formatearFecha, type Conversacion, type Grupo as GrupoDatos, type Invitable, type MiembroGrupo, type ResultadoInvitar, type SolicitudGrupo } from "@clover/datos-rifadores";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Image, Platform, Share, View } from "react-native";
import { useAdjuntos } from "@/datos/adjuntos";
import { useAlVolver } from "@/datos/alVolver";
import { useMensajesNuevos } from "@/datos/enVivo";
import { mensajeServidor } from "@/datos/errores";
import { useFoto } from "@/datos/fotos";
import { useCarga, useRepositorio, useUltimos } from "@/datos/repositorio";
import { AvatarConversacion } from "@/flujos/f7/bandeja";
import { AvisoAbajo, BarraEscritura, BarraReemplazada, MarcoHilo, NotaHilo, TarjetaFlotante, useAviso } from "@/flujos/f7/chat";
import { CampoTexto, Dialogo, FilaMarca, FilasEsqueleto } from "@/flujos/f7/comun";
import { bandeja, conCambios, useAjustar, useBandeja } from "@/flujos/f7/estado-bandeja";
import { ANTES_DE_ENVIAR, AVISO_GRUPO } from "@/flujos/f7/guion";
import { HojaAdjuntar } from "@/flujos/f7/menus";
import { detectarContactos } from "@/flujos/f7/ocultos";
import { Boton, BotonIcono, Buscador, ErrorCarga, Fila, Grupo, Hoja, Icono, Lista, Pantalla, Seccion, Tarjeta, Texto, Vacio } from "@/locales";
import { color, espacio } from "@/tema";
import { HiloCargando } from "./comprador";
import { Desplazable, hoyDe, Mensajes, useEnvio } from "./hilo";
import { cuantosMiembros, diaDe, juntar, lineaDe } from "./logica";
import { HojaReporte, ReporteRecibido } from "./reporte";

export const administra = (g: GrupoDatos) => g.rol !== "Miembro";
export const piden = (n: number) => (n === 1 ? "1 persona pide entrar" : `${formatearCantidad(n)} personas piden entrar`);
export const textoMayores = (edad: number | undefined) => (edad ? `Solo mayores de ${edad} años.` : "Solo mayores de edad.");
export const verGrupo = (vista: "info" | "elegir", grupo: string) => router.push({ pathname: "/cuenta/grupos", params: { vista, grupo } });

/** Cuánto sirve un enlace nuevo. */
const DIAS_ENLACE = 7;
/** El servidor da la ruta; el sitio es el de compradores, que es donde se abre. */
export const enlaceCompleto = (ruta: string) => (/^https?:/.test(ruta) ? ruta : `${(process.env.EXPO_PUBLIC_CLOVER_COMPRADORES ?? "https://goclover.app").replace(/\/$/, "")}${ruta}`);

/** Lo que la siguiente pantalla debe decir al abrirse: «Cerraste el grupo», o la hoja de invitar al recién creado. */
export const alLlegar: { aviso: string | null; invitar: GrupoDatos | null } = { aviso: null, invitar: null };

export function CajaGrupo({ grupo, lado }: { grupo?: Pick<GrupoDatos, "id" | "conFoto" | "foto">; lado: number }) {
  const { uri } = useFoto(grupo?.conFoto ? `grupo:${grupo.id}:${grupo.foto ?? ""}` : null, (r) => r.leerFotoGrupo(grupo?.id ?? "", grupo?.foto));
  return <CuadroGrupo lado={lado} {...(uri ? { foto: uri } : {})} />;
}
export function CuadroGrupo({ lado, foto, icono = "usuarios" }: { lado: number; foto?: string; icono?: "usuarios" | "camara" }) {
  return (
    <View style={{ width: lado, height: lado, borderRadius: Math.round(lado / 3), borderTopRightRadius: 0, overflow: "hidden", backgroundColor: color.energia, alignItems: "center", justifyContent: "center" }}>
      {foto ? <Image source={{ uri: foto }} style={{ width: lado, height: lado }} accessibilityIgnoresInvertColors /> : <Icono nombre={icono} tamano={lado > 60 ? 24 : 20} color={color.sobreEnergia} />}
    </View>
  );
}

// ---------------------------------------------------------------- Menú, invitar, editar, cerrar y salir

export function useAccionesGrupo({ mostrar, alCambiar, alSalir, dentro }: { mostrar: ReturnType<typeof useAviso>["mostrar"]; alCambiar: () => void; /** El grupo ya no se puede ver aquí. */ alSalir?: () => void; dentro?: "chat" | "info" }) {
  const repo = useRepositorio();
  const cambios = useBandeja();
  const alerta = useCallback((m: string) => mostrar(m, { icono: "alerta" }), [mostrar]);
  const ajustar = useAjustar(alerta);
  const [menu, setMenu] = useState<{ g: GrupoDatos; conv?: Conversacion } | null>(null);
  const [invitar, setInvitar] = useState<GrupoDatos | null>(null);
  const [cerrar, setCerrar] = useState<GrupoDatos | null>(null);
  const [salir, setSalir] = useState<GrupoDatos | null>(null);
  const [editar, setEditar] = useState<GrupoDatos | null>(null);
  const [reportar, setReportar] = useState<GrupoDatos | null>(null);
  const [reportado, setReportado] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const g = menu?.g;
  // El grupo y su conversación comparten código: sin conversación a la mano, sirve el del grupo.
  const hilo = g ? conCambios(menu.conv ?? { id: g.id, tipo: "grupo", titulo: g.nombre, ultimo: "", instante: "", sinLeer: 0 }, cambios) : null;
  const silenciado = Boolean(hilo?.silenciada);
  const con = (accion: (g: GrupoDatos) => void) => () => {
    if (g) accion(g);
    setMenu(null);
  };
  const hacer = async (accion: () => Promise<void>, listo: string, fallo: string, terminar: () => void, seVa = false) => {
    setOcupado(true);
    try {
      await accion();
      if (seVa && alSalir) {
        alLlegar.aviso = listo;
        alSalir();
      } else mostrar(listo);
      alCambiar();
    } catch (e) {
      alerta(mensajeServidor(e) ?? fallo);
    }
    setOcupado(false);
    terminar();
  };
  const compartir = async (de: GrupoDatos) => {
    setOcupado(true);
    let enlace: string;
    try {
      enlace = enlaceCompleto(de.enlace ?? (await repo.crearEnlaceGrupo(de.id, DIAS_ENLACE)).url);
    } catch (e) {
      setOcupado(false);
      setInvitar(null);
      return alerta(mensajeServidor(e) ?? "No pudimos crear el enlace. Inténtalo de nuevo.");
    }
    setOcupado(false);
    try {
      const r = await Share.share({ message: `Únete a ${de.nombre} en Clover. ${enlace}`, title: de.nombre });
      if (r.action !== Share.dismissedAction) setInvitar(null);
    } catch {
      // Sin hoja de compartir (algunos navegadores), el enlace queda copiado.
      if (Platform.OS === "web") {
        await Clipboard.setStringAsync(enlace);
        setInvitar(null);
        mostrar("Copiamos el enlace.", { icono: "copiar" });
      }
    }
  };

  const abierto = Boolean(g && !g.cerrado);
  const hojas = (
    <>
      <Hoja visible={menu !== null} onCerrar={() => setMenu(null)} titulo={g?.nombre}>
        <Lista suelta>
          {dentro === "info" ? null : <Fila icono="info" titulo="Ver el grupo" onPress={con((x) => verGrupo("info", x.id))} />}
          {g && abierto && administra(g) ? <Fila icono="compartir" titulo="Invitar" onPress={con(setInvitar)} /> : null}
          {g && abierto && administra(g) ? <Fila icono="editar" titulo="Editar el grupo" onPress={con(setEditar)} /> : null}
          <Fila
            icono={silenciado ? "volumen" : "silencio"}
            titulo={silenciado ? "Volver a avisarme" : "Silenciar"}
            onPress={con((x) => {
              if (hilo) void ajustar(hilo, { silenciada: !silenciado }).then((si) => si && mostrar(silenciado ? `Ya te avisamos de ${x.nombre}.` : `Silenciaste ${x.nombre}.`, { icono: silenciado ? "volumen" : "silencio" }));
            })}
          />
          {dentro === "chat" ? <Fila icono="reportar" titulo="Reportar" onPress={con(setReportar)} /> : null}
          {!abierto ? null : g?.rol === "Creador" ? <Fila icono="cerrar" titulo="Cerrar el grupo" onPress={con(setCerrar)} /> : <Fila icono="salir" titulo="Salir del grupo" onPress={con(setSalir)} />}
        </Lista>
      </Hoja>
      <Hoja
        visible={invitar !== null}
        onCerrar={() => setInvitar(null)}
        titulo={`Invita a ${invitar?.nombre ?? "tu grupo"}`}
        accion={
          <>
            <Boton bloque icono="compartir" texto="Compartir el enlace" cargando={ocupado} onPress={() => invitar && void compartir(invitar)} />
            <Boton
              bloque
              variante="secundario"
              texto="Elegir entre tus seguidores"
              onPress={() => {
                if (invitar) verGrupo("elegir", invitar.id);
                setInvitar(null);
              }}
            />
            <Boton bloque variante="texto" texto="Después" onPress={() => setInvitar(null)} />
          </>
        }
      >
        <Texto>Quien abra el enlace pide entrar y acepta las reglas.{invitar?.enlace ? "" : ` Sirve ${DIAS_ENLACE} días.`}</Texto>
      </Hoja>
      <Dialogo
        visible={cerrar !== null}
        titulo={`¿Cerrar ${cerrar?.nombre ?? "el grupo"}?`}
        texto={`${cerrar && cerrar.miembros > 1 ? `Los ${cuantosMiembros(cerrar.miembros)} dejan` : "Dejas"} de poder escribir. No se puede volver a abrir.`}
        onCerrar={() => setCerrar(null)}
        botones={[
          { texto: "Cerrar el grupo", peligro: true, onPress: () => cerrar && !ocupado && void hacer(() => repo.cerrarGrupo(cerrar.id), `Cerraste ${cerrar.nombre}.`, "No pudimos cerrar el grupo. Inténtalo de nuevo.", () => setCerrar(null)) },
          { texto: "Cancelar", onPress: () => setCerrar(null) },
        ]}
      />
      <Dialogo
        visible={salir !== null}
        titulo={`¿Salir de ${salir?.nombre ?? "el grupo"}?`}
        texto={salir && administra(salir) ? "Dejas de ver sus mensajes y de administrarlo." : "Dejas de ver sus mensajes."}
        onCerrar={() => setSalir(null)}
        botones={[
          { texto: "Salir del grupo", peligro: true, onPress: () => salir && !ocupado && void hacer(() => repo.salirDelGrupo(salir.id), `Saliste de ${salir.nombre}.`, "No pudimos sacarte del grupo. Inténtalo de nuevo.", () => setSalir(null), true) },
          { texto: "Cancelar", onPress: () => setSalir(null) },
        ]}
      />
      {editar ? (
        <HojaEditar
          grupo={editar}
          onCerrar={() => setEditar(null)}
          onListo={() => {
            setEditar(null);
            mostrar("Guardamos los cambios del grupo.");
            alCambiar();
          }}
        />
      ) : null}
      <HojaReporte
        grupo
        visible={reportar !== null}
        id={reportar?.id ?? ""}
        alias={reportar?.nombre ?? ""}
        onCerrar={() => setReportar(null)}
        onListo={() => {
          setReportar(null);
          setReportado(true);
        }}
        onFallo={(e) => {
          setReportar(null);
          alerta(mensajeServidor(e) ?? "No pudimos enviar tu reporte. Inténtalo de nuevo.");
        }}
      />
    </>
  );
  return { hojas, reportado, olvidarReporte: () => setReportado(false), abrirMenu: (x: GrupoDatos, conv?: Conversacion) => setMenu({ g: x, ...(conv ? { conv } : {}) }), invitarA: setInvitar, pedirCierre: setCerrar };
}

function HojaEditar({ grupo, onCerrar, onListo }: { grupo: GrupoDatos; onCerrar: () => void; onListo: () => void }) {
  const repo = useRepositorio();
  const [nombre, setNombre] = useState(grupo.nombre);
  const [descripcion, setDescripcion] = useState(grupo.descripcion);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const contactos = detectarContactos(nombre);
  const mal = contactos.includes("telefono") ? "Ese nombre tiene un teléfono. Quítalo." : contactos.length ? "Ese nombre tiene un enlace. Quítalo." : error;
  const guardar = async () => {
    setOcupado(true);
    try {
      await repo.editarGrupo(grupo.id, { nombre: nombre.trim(), descripcion: descripcion.trim() });
      onListo();
    } catch (e) {
      setError(mensajeServidor(e) ?? "No pudimos guardar los cambios. Inténtalo de nuevo.");
      setOcupado(false);
    }
  };
  return (
    <Hoja visible onCerrar={onCerrar} titulo="Editar el grupo" bloqueada={ocupado} accion={<Boton bloque texto="Guardar" cargando={ocupado} deshabilitado={!nombre.trim() || contactos.length > 0} onPress={() => void guardar()} />}>
      <CampoTexto
        etiqueta="Nombre"
        valor={nombre}
        onCambiar={(v) => {
          setNombre(v.slice(0, 40));
          setError(null);
        }}
        max={40}
        error={mal}
      />
      <CampoTexto etiqueta="Descripción, si quieres" valor={descripcion} onCambiar={(v) => setDescripcion(v.slice(0, 200))} max={200} lineas={3} />
    </Hoja>
  );
}

// ---------------------------------------------------------------- Conversación

export function ChatGrupo({ conv: leida, variante }: { conv: Conversacion; variante: string }) {
  const repo = useRepositorio();
  const id = leida.id;
  const conv = conCambios(leida, useBandeja());
  const carga = useCarga(async (r) => {
    const [mensajes, grupos] = await Promise.all([r.listarMensajes(id), r.listarGrupos().catch(() => [])]);
    return { mensajes: mensajes.map((m) => lineaDe(m, true)), grupo: grupos.find((g) => g.id === id || g.nombre === leida.titulo) };
  }, [id]);
  const d = useUltimos(carga.datos);
  const { aviso, mostrar, cerrar } = useAviso();
  const alFallar = useCallback(
    (e: unknown) => {
      const m = mensajeServidor(e);
      if (m) mostrar(m, { icono: "alerta" });
    },
    [mostrar],
  );
  const { locales, enviar, reintentar } = useEnvio(id, true, { alFallar });
  useMensajesNuevos(carga.recargar);
  useAlVolver(carga.recargar);
  const instante = conv.instante;
  useEffect(() => {
    bandeja.marcar({ id, instante }, 0);
  }, [id, instante]);
  const acciones = useAccionesGrupo({ mostrar, alCambiar: carga.recargar, alSalir: () => router.replace("/cuenta/grupos"), dentro: "chat" });
  const [borrador, setBorrador] = useState("");
  const [revisar, setRevisar] = useState(false);
  const [adjuntar, setAdjuntar] = useState(variante === "adjuntar");
  const fotos = useAdjuntos("adjunto_mensaje");

  const g = d?.grupo;
  const nombre = g?.nombre ?? conv.titulo;
  const cabecera = {
    titulo: nombre,
    subtitulo: cuantosMiembros(g?.miembros ?? conv.miembros ?? 1),
    inicio: <CajaGrupo grupo={g} lado={44} />,
    acciones: g ? <BotonIcono relleno icono="mas-opciones" etiqueta="Más opciones del grupo" onPress={() => acciones.abrirMenu(g, conv)} /> : undefined,
  };
  if (acciones.reportado) return <ReporteRecibido alias={nombre} onVolver={acciones.olvidarReporte} />;
  if (!d || variante === "cargando") {
    if (carga.estado === "error") {
      return (
        <Pantalla cabecera={{ titulo: nombre }}>
          <ErrorCarga titulo="No pudimos cargar la conversación" mensaje="Los mensajes siguen guardados. Vuelve a intentar." onReintentar={carga.reintentar} />
        </Pantalla>
      );
    }
    return <HiloCargando cabecera={cabecera} />;
  }
  const lineas = juntar(d.mensajes, locales);
  const contactos = detectarContactos(borrador);
  const antes = revisar && contactos[0] ? ANTES_DE_ENVIAR[contactos.includes("telefono") ? "telefono" : "enlace-pago"] : null;
  const mandar = () => {
    enviar({ texto: borrador.trim() });
    setBorrador("");
    setRevisar(false);
  };
  return (
    <Pantalla fija cabecera={cabecera}>
      <MarcoHilo
        aviso={(abajo) => <AvisoAbajo aviso={aviso} onCerrar={cerrar} abajo={abajo} />}
        pie={
          g?.cerrado ? (
            <BarraReemplazada texto="Este grupo está cerrado. Lo que se escribió queda para consulta." />
          ) : (
            <BarraEscritura
              valor={borrador}
              onCambio={(v) => {
                setBorrador(v);
                setRevisar(false);
              }}
              onEnviar={() => (contactos.length ? setRevisar(true) : mandar())}
              onAdjuntar={() => setAdjuntar(true)}
              arriba={
                antes ? (
                  <TarjetaFlotante icono="candado" titulo={antes.titulo} texto={contactos.includes("telefono") ? "Lo vamos a ocultar. En el grupo nadie lo ve." : antes.texto(nombre)}>
                    <Boton compacto style={{ flex: 1 }} texto="Editar" onPress={() => setRevisar(false)} />
                    <Boton compacto style={{ flex: 1 }} variante="secundario" texto="Enviar oculto" onPress={mandar} />
                  </TarjetaFlotante>
                ) : null
              }
            />
          )
        }
      >
        {(hueco) => (
          <Desplazable cuantos={lineas.length} hueco={hueco}>
            {g?.solicitudesPendientes && !g.cerrado ? (
              <Tarjeta variante="menta" onPress={() => verGrupo("info", g.id)} etiqueta={`${piden(g.solicitudesPendientes)}. Ver quiénes`} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 14 }}>
                <Icono nombre="usuarios" tamano={20} color={color.sobreEnergia} />
                <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
                  {piden(g.solicitudesPendientes)}
                </Texto>
                <Icono nombre="adelante" tamano={20} color={color.sobreEnergia} />
              </Tarjeta>
            ) : null}
            <NotaHilo>{AVISO_GRUPO}</NotaHilo>
            {lineas.length ? <Mensajes grupo lineas={lineas} hoy={hoyDe(repo.origen)} alias="El grupo" onReintentar={reintentar} /> : <NotaHilo>Aún no hay mensajes. Invita a tu grupo.</NotaHilo>}
          </Desplazable>
        )}
      </MarcoHilo>
      <HojaAdjuntar visible={adjuntar} onCerrar={() => setAdjuntar(false)} fotos={fotos} onFoto={(foto) => enviar({ texto: "", foto })} />
      {acciones.hojas}
    </Pantalla>
  );
}

// ---------------------------------------------------------------- Información: quiénes están y quiénes piden entrar

const papel = (m: MiembroGrupo) => (m.soyYo ? (m.rol === "miembro" ? "Tú" : "Tú · administras") : m.rol === "creador" ? "Creó el grupo" : m.rol === "administrador" ? "Administra" : "Miembro");

export function InfoGrupo({ id, variante }: { id: string; variante: string }) {
  const repo = useRepositorio();
  const volver = () => (router.canGoBack() ? router.back() : router.replace("/cuenta/grupos"));
  const { aviso, mostrar, cerrar } = useAviso();
  const [buscar, setBuscar] = useState("");
  const carga = useCarga(
    async (r) => {
      const [grupos, conversaciones] = await Promise.all([r.listarGrupos(), r.listarConversaciones().catch(() => [])]);
      const grupo = grupos.find((x) => x.id === id);
      if (!grupo) return null;
      const manda = administra(grupo) && !grupo.cerrado;
      const [miembros, solicitudes, reglas] = await Promise.all([
        r.listarMiembrosGrupo(id, buscar.trim()),
        manda ? r.listarSolicitudesGrupo(id).catch(() => [] as SolicitudGrupo[]) : [],
        r.obtenerReglas().catch(() => null),
      ]);
      return { grupo, conv: conversaciones.find((c) => c.tipo === "grupo" && (c.id === grupo.id || c.titulo === grupo.nombre)), miembros, solicitudes, edad: reglas?.edadMinima };
    },
    [id, buscar.trim()],
  );
  const d = useUltimos(carga.datos);
  const acciones = useAccionesGrupo({ mostrar, alCambiar: carga.recargar, alSalir: volver, dentro: "info" });
  useAlVolver(() => {
    carga.recargar();
    if (alLlegar.aviso) mostrar(alLlegar.aviso);
    alLlegar.aviso = null;
  });
  const [persona, setPersona] = useState<MiembroGrupo | null>(null);
  const [sacar, setSacar] = useState<MiembroGrupo | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  /** Las que ya contestaste salen de una vez, sin esperar a que se vuelva a leer el grupo. */
  const [resueltas, setResueltas] = useState<readonly string[]>([]);

  if (d === undefined || variante === "cargando") {
    return (
      <Pantalla cabecera={{ atras: volver }}>
        {carga.estado === "error" ? <ErrorCarga titulo="No pudimos cargar el grupo" mensaje="Vuelve a intentar." onReintentar={carga.reintentar} /> : <FilasEsqueleto filas={4} etiqueta="Cargando el grupo" />}
      </Pantalla>
    );
  }
  if (!d) {
    return (
      <Pantalla cabecera={{ atras: volver }}>
        <Vacio icono="usuarios" titulo="Ya no estás en este grupo" accion={<Boton texto="Ver mis grupos" onPress={() => router.replace("/cuenta/grupos")} bloque />} />
      </Pantalla>
    );
  }
  const { grupo: g, conv, miembros, edad } = d;
  const manda = administra(g) && !g.cerrado;
  const solicitudes = d.solicitudes.filter((s) => !resueltas.includes(s.persona));
  const hacer = async (quien: string, accion: () => Promise<void>, listo: string, fallo: string) => {
    setOcupado(quien);
    try {
      await accion();
      mostrar(listo);
    } catch (e) {
      mostrar(mensajeServidor(e) ?? fallo, { icono: "alerta" });
    }
    setOcupado(null);
    setSacar(null);
    carga.recargar();
  };
  const contestar = (s: SolicitudGrupo, si: boolean) =>
    void hacer(
      s.persona,
      async () => {
        await repo.resolverSolicitudGrupo(id, s.persona, si);
        setResueltas((xs) => [...xs, s.persona]);
      },
      si ? `${s.nombre} ya está en el grupo.` : `No aceptaste a ${s.nombre}.`,
      "No pudimos guardar tu respuesta. Inténtalo de nuevo.",
    );
  const puedeRol = (m: MiembroGrupo) => manda && g.rol === "Creador" && !m.soyYo;
  const conOpciones = (m: MiembroGrupo) => puedeRol(m) || (manda && m.puedoSacar);
  const conBuscador = Boolean(buscar) || miembros.length > 8 || g.miembros > miembros.length;

  return (
    <Pantalla
      cabecera={{ atras: volver, acciones: <BotonIcono relleno icono="mas-opciones" etiqueta="Más opciones del grupo" onPress={() => acciones.abrirMenu(g, conv)} /> }}
      encima={<AvisoAbajo aviso={aviso} onCerrar={cerrar} />}
      onActualizar={carga.recargar}
      actualizando={carga.actualizando}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[4] }}>
        <CajaGrupo grupo={g} lado={76} />
        <View style={{ flex: 1 }}>
          <Texto nivel="h1" style={{ fontSize: 24, lineHeight: 29 }}>
            {g.nombre}
          </Texto>
          <Texto nivel="pie" tono="secundario">
            {cuantosMiembros(g.miembros)}
            {g.creado ? ` · desde ${formatearFecha(g.creado).slice(3)}` : ""}
          </Texto>
        </View>
      </View>
      {g.descripcion ? <Texto>{g.descripcion}</Texto> : null}
      {g.cerrado ? (
        <Tarjeta variante="gris">
          <Texto nivel="cuerpoFuerte">Este grupo está cerrado. Ya nadie puede escribir ni entrar.</Texto>
        </Tarjeta>
      ) : manda ? (
        <Boton bloque icono="mas" texto="Invitar" onPress={() => acciones.invitarA(g)} />
      ) : null}

      {solicitudes.length ? (
        <Seccion titulo="Piden entrar">
          <Lista>
            {solicitudes.map((s) => (
              <View key={s.persona} style={{ paddingVertical: 14, gap: espacio[3] }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                  <AvatarConversacion lado={44} avatar={{ tipo: "persona", nombre: s.nombre, foto: s.foto }} />
                  <View style={{ flex: 1 }}>
                    <Texto nivel="cuerpoFuerte">{s.nombre}</Texto>
                    <Texto nivel="pie" tono="secundario">
                      Pidió entrar · {diaDe(s.instante.slice(0, 10), hoyDe(repo.origen)).toLowerCase()}
                    </Texto>
                  </View>
                </View>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Boton compacto style={{ flex: 1 }} texto="Aceptar" etiqueta={`Aceptar a ${s.nombre}`} cargando={ocupado === s.persona} deshabilitado={ocupado !== null} onPress={() => contestar(s, true)} />
                  <Boton compacto style={{ flex: 1 }} variante="secundario" texto="No aceptar" etiqueta={`No aceptar a ${s.nombre}`} deshabilitado={ocupado !== null} onPress={() => contestar(s, false)} />
                </View>
              </View>
            ))}
          </Lista>
        </Seccion>
      ) : null}

      <Seccion titulo="Miembros">
        {conBuscador ? <Buscador valor={buscar} alCambiar={setBuscar} etiqueta="Buscar en el grupo" /> : null}
        {miembros.length ? (
          <Grupo>
            {miembros.map((m) => (
              <Fila
                key={m.persona}
                izquierda={<AvatarConversacion lado={44} avatar={{ tipo: "persona", nombre: m.nombre, foto: m.foto }} />}
                titulo={m.nombre}
                detalle={papel(m)}
                derecha={conOpciones(m) ? <BotonIcono icono="mas-opciones" etiqueta={`Opciones de ${m.nombre}`} onPress={() => setPersona(m)} /> : undefined}
              />
            ))}
          </Grupo>
        ) : (
          <Texto tono="secundario" accessibilityLiveRegion="polite">
            Nadie del grupo se llama «{buscar.trim()}».
          </Texto>
        )}
        {!buscar && g.miembros > miembros.length ? (
          <Texto nivel="pie" tono="secundario">
            Ves {miembros.length} de {formatearCantidad(g.miembros)}. Busca a quien necesites.
          </Texto>
        ) : null}
      </Seccion>
      <Texto nivel="pie" tono="secundario">
        {textoMayores(edad)} Nadie entra sin aceptar. También aquí se ocultan los teléfonos y los enlaces de pago.
      </Texto>

      <Hoja visible={persona !== null} onCerrar={() => setPersona(null)} titulo={persona?.nombre}>
        <Lista suelta>
          {persona && puedeRol(persona) ? (
            <Fila
              icono="autorizacion"
              titulo={persona.rol === "administrador" ? "Quitarle la administración" : "Que también administre"}
              onPress={() => {
                const era = persona.rol === "administrador";
                setPersona(null);
                void hacer(
                  persona.persona,
                  () => repo.cambiarRolGrupo(id, persona.persona, era ? "miembro" : "administrador"),
                  era ? `${persona.nombre} ya no administra el grupo.` : `${persona.nombre} ahora administra el grupo.`,
                  "No pudimos cambiar su papel. Inténtalo de nuevo.",
                );
              }}
            />
          ) : null}
          {persona?.puedoSacar && manda ? (
            <Fila
              icono="eliminar"
              titulo="Sacar del grupo"
              onPress={() => {
                setSacar(persona);
                setPersona(null);
              }}
            />
          ) : null}
        </Lista>
      </Hoja>
      <Dialogo
        visible={sacar !== null}
        titulo={`¿Sacar a ${sacar?.nombre ?? ""}?`}
        texto="Deja de ver el grupo y de recibir sus mensajes. Lo que ya compró en tus rifas no cambia."
        onCerrar={() => setSacar(null)}
        botones={[
          { texto: "Sacar del grupo", peligro: true, onPress: () => sacar && !ocupado && void hacer(sacar.persona, () => repo.sacarDelGrupo(id, sacar.persona), `Sacaste a ${sacar.nombre} del grupo.`, "No pudimos sacar a esta persona. Inténtalo de nuevo.") },
          { texto: "Cancelar", onPress: () => setSacar(null) },
        ]}
      />
      {acciones.hojas}
    </Pantalla>
  );
}

// ---------------------------------------------------------------- Elegir a quiénes se invita

export const detalleInvitable = (p: Invitable) =>
  p.estado === "adentro" ? "Ya está en el grupo" : p.estado === "invitado" ? "Ya la invitaste" : !p.recibe ? "No recibe invitaciones a grupos" : p.rifas ? `Compró en ${p.rifas === 1 ? "1 de tus rifas" : `${p.rifas} de tus rifas`}` : "Te sigue";

/** «Invitaste a 3 personas. A 1 no pudimos.» */
export function resumenInvitar({ invitadas, fuera }: ResultadoInvitar): string {
  const uno = fuera.length === 1;
  const no = fuera.length ? ` A ${fuera.length} no pudimos: ya ${uno ? "estaba" : "estaban"} o no ${uno ? "recibe" : "reciben"} invitaciones.` : "";
  return invitadas ? `Invitaste a ${invitadas === 1 ? "1 persona" : `${invitadas} personas`}.${no}` : `No invitamos a nadie.${no}`;
}

export function ElegirSeguidores({ id, variante }: { id: string; variante: string }) {
  const repo = useRepositorio();
  const volver = () => (router.canGoBack() ? router.back() : router.replace("/cuenta/grupos"));
  const rifador = useCarga((r) => r.obtenerRifador());
  const [busca, setBusca] = useState("");
  const carga = useCarga((r) => r.listarInvitables(id, busca.trim()), [id, busca.trim()]);
  const gente = useUltimos(carga.datos);
  const [marcados, setMarcados] = useState<readonly string[] | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const { aviso, mostrar, cerrar } = useAviso();
  const puede = (p: Invitable) => p.estado === "fuera" && p.recibe;
  const elegidos = marcados ?? (variante === "elegidos" ? (gente ?? []).filter(puede).slice(0, 3).map((p) => p.persona) : []);
  const cuantos = rifador.estado === "listo" ? rifador.datos.seguidores : null;
  const invitar = async () => {
    setOcupado(true);
    try {
      alLlegar.aviso = resumenInvitar(await repo.invitarAlGrupo(id, [...elegidos]));
      volver();
    } catch (e) {
      mostrar(mensajeServidor(e) ?? "No pudimos enviar las invitaciones. Inténtalo de nuevo.", { icono: "alerta" });
      setOcupado(false);
    }
  };
  let cuerpo: ReactNode;
  if (!gente) {
    cuerpo = carga.estado === "error" ? <ErrorCarga titulo="No pudimos cargar a tus seguidores" mensaje="Vuelve a intentar." onReintentar={carga.reintentar} /> : <FilasEsqueleto filas={5} etiqueta="Cargando a tus seguidores" />;
  } else if (gente.length) {
    cuerpo = (
      <Grupo>
        {gente.map((p) => (
          <FilaMarca
            key={p.persona}
            tipo="casilla"
            marcada={elegidos.includes(p.persona)}
            deshabilitada={!puede(p)}
            titulo={p.nombre}
            detalle={detalleInvitable(p)}
            izquierda={<AvatarConversacion lado={44} avatar={{ tipo: "persona", nombre: p.nombre, foto: p.foto }} />}
            onPress={() => setMarcados(elegidos.includes(p.persona) ? elegidos.filter((x) => x !== p.persona) : [...elegidos, p.persona])}
          />
        ))}
      </Grupo>
    );
  } else {
    cuerpo = busca.trim() ? (
      <Texto tono="secundario" accessibilityLiveRegion="polite">
        Nadie que te siga se llama «{busca.trim()}».
      </Texto>
    ) : (
      <Vacio icono="usuarios" titulo="Aún no te sigue nadie" texto="Cuando alguien te siga, aparece aquí. Mientras tanto, comparte el enlace del grupo." />
    );
  }
  return (
    <Pantalla
      cabecera={{ titulo: "Invitar seguidores", atras: volver }}
      encima={<AvisoAbajo aviso={aviso} onCerrar={cerrar} />}
      accion={<Boton bloque texto={elegidos.length ? `Invitar a ${elegidos.length}` : "Invitar"} deshabilitado={!elegidos.length} cargando={ocupado} onPress={() => void invitar()} />}
    >
      {gente?.length || busca ? <Buscador valor={busca} alCambiar={setBusca} etiqueta={cuantos ? `Buscar entre ${formatearCantidad(cuantos)} seguidores` : "Buscar entre tus seguidores"} /> : null}
      {cuerpo}
    </Pantalla>
  );
}

