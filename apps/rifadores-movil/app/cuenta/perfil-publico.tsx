/**
 * R19 · Perfil público. Lo que se edita y, al lado, cómo lo ven los compradores. `?variante=` editando · cargando ·
 * error · telefono · enlace · promesa · autorizada · largo · vacio · revision · inactiva · subiendo-foto · guardado ·
 * foto · insignia · salir · asi · completa.
 */
import { Campo, InsigniaVerificado, Selector } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { RepositorioRifadores, Rifa, Rifador, RifaPasada, Video } from "@clover/datos-rifadores";
import { validarArchivo } from "@clover/datos-rifadores";
import { campoServidor, mensajeServidor } from "@/datos/errores";
import { useFotoPerfil } from "@/datos/fotos";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { abrirCamara, abrirGaleria } from "@/datos/selector";
import { subirAlServidor, type ArchivoElegido } from "@/datos/subir";
import { Avatar, Aviso, Boton, BotonIcono, ErrorCarga, Fila, Grupo, Hoja, Icono, Lista, Pantalla, Progreso, Seccion, Segmentado, Tarjeta, Texto, TituloGrande } from "@/locales";
import { puntoActual, usePermiso } from "@/permisos";
import { color, espacio, margen } from "@/tema";
import { AvisoBreve, BloqueGris, CampoTexto, Dialogo, Enlace, Esqueleto, FilaAccion, FilasEsqueleto, NotaError, useAvisoBreve } from "@/flujos/f7/comun";
import { DESCRIPCION_PERFIL, MAX_DESCRIPCION, MAX_NOMBRE } from "@/flujos/f7/guion";
import { errorContacto, promesaEn } from "@/flujos/f7/ocultos";
import { CIUDADES, mesAnio, paraAvatar, VistaPreviaPerfil } from "@/flujos/f7/perfil";

const SUFIJOS: Record<string, string> = {
  editando: " Atendemos de lunes a sábado.",
  salir: " Atendemos de lunes a sábado.",
  telefono: " Escríbenos al 300 000 0000.",
  enlace: " Más fotos en motosdelvalle.co/rifas",
  promesa: " Con nosotros aquí sí ganas.",
  autorizada: " Todas nuestras rifas son autorizadas.",
  largo:
    " Tenemos taller propio, repuestos originales y asesoría para tu primera moto. Hacemos rifas cada dos meses con premios nuevos y entregamos siempre con factura, SOAT y matrícula, en nuestra sede de la avenida principal de Cali, con acta firmada.",
};

const OTRA = "otra";
/** La autorización es de cada rifa y la muestra Clover: no se escribe en el perfil. */
const AUTORIZACION = /\b(autorizad[oa]s?|coljuegos)\b/i;

/** Si ya se guardó en esta sesión, manda lo del repositorio; si no, el texto del diseño. */
let descripcionGuardada = false;
/** Lo que se está editando, para verlo a pantalla completa antes de guardar. */
let enEdicion: { nombre: string; descripcion: string; ciudad: string; foto?: string } | null = null;

interface DatosPerfil {
  videos: Video[];
  rifador: Rifador;
  rifas: Rifa[];
  pasadas: RifaPasada[];
}

const cabeceraTitulo = <TituloGrande detalle="Es lo que ven los compradores antes de confiar en ti.">Tu perfil público</TituloGrande>;

export default function PerfilPublico() {
  const { variante = "" } = useLocalSearchParams<{ variante?: string }>();
  const repo = useRepositorio();
  const carga = useCarga(async (r) => {
    // Con la API la descripción es la guardada; la del diseño es solo del ejemplo.
    if (r.origen === "api") descripcionGuardada = true;
    const [rifador, rifas, pasadas, videos] = await Promise.all([r.obtenerRifador(), r.listarRifas(), r.listarHistorial(), r.listarVideos().catch(() => [])]);
    return { rifador, rifas, pasadas, videos };
  });

  const error = variante === "error" || carga.estado === "error";
  const cargando = !error && (variante === "cargando" || carga.estado === "cargando");
  if (variante === "completa") return <PantallaCompleta datos={carga.estado === "listo" ? carga.datos : null} error={error} onReintentar={carga.reintentar} />;
  if (error) {
    return (
      <Pantalla cabecera={{}}>
        <TituloGrande>Tu perfil público</TituloGrande>
        <ErrorCarga titulo="No pudimos cargar tu perfil" mensaje="Los compradores lo siguen viendo igual. Revisa tu conexión y vuelve a intentar." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (cargando || carga.estado !== "listo") {
    return (
      <Pantalla cabecera={{}}>
        {cabeceraTitulo}
        <View style={{ gap: espacio[5] }} accessibilityLabel="Cargando tu perfil" accessibilityRole="progressbar">
          <Esqueleto alto={52} />
          <Esqueleto ancho={84} alto={84} />
          <Esqueleto alto={56} />
          <Esqueleto alto={140} />
          <Esqueleto alto={56} />
        </View>
      </Pantalla>
    );
  }
  return <Formulario datos={carga.datos} sugerirCiudad={repo.sugerirCiudad} variante={variante} guardar={(c) => repo.actualizarPerfil(c)} subirFoto={(a) => subirAlServidor(repo, "foto_perfil", a)} conApi={repo.origen === "api"} />;
}

function Formulario({
  datos,
  variante,
  guardar,
  subirFoto,
  sugerirCiudad,
  conApi,
}: {
  datos: DatosPerfil;
  variante: string;
  guardar: (c: Partial<Pick<Rifador, "descripcion" | "ciudad" | "fotoRef">>) => Promise<Rifador>;
  subirFoto: (a: ArchivoElegido) => Promise<string>;
  sugerirCiudad: RepositorioRifadores["sugerirCiudad"];
  /** El nombre sale de la verificación: con el servidor no se edita aquí. */
  conApi: boolean;
}) {
  const { rifador } = datos;
  const [base, setBase] = useState(() => ({
    nombre: rifador.nombre,
    descripcion: descripcionGuardada ? rifador.descripcion : DESCRIPCION_PERFIL,
    ciudad: rifador.ciudad,
  }));
  const [vista, setVista] = useState<"editar" | "asi">(variante === "asi" ? "asi" : "editar");
  const [nombre, setNombre] = useState(variante === "vacio" ? "" : base.nombre);
  const [descripcion, setDescripcion] = useState(base.descripcion + (SUFIJOS[variante] ?? ""));
  const [ciudad, setCiudad] = useState(variante === "vacio" ? "" : base.ciudad);
  const [otraCiudad, setOtraCiudad] = useState(false);
  const [nombreVisible, setNombreVisible] = useState(rifador.nombre);
  const [enRevision, setEnRevision] = useState(variante === "revision");
  /** `undefined`: la guardada. `null`: la quitó. */
  const [fotoPropia, setFoto] = useState<string | null | undefined>();
  const guardada = useFotoPerfil(fotoPropia === undefined ? rifador.fotoRef : undefined);
  const foto = fotoPropia === undefined ? guardada : (fotoPropia ?? undefined);
  const [errorFoto, setErrorFoto] = useState("");
  const [errorApi, setErrorApi] = useState<{ campo: "descripcion" | "ciudad"; texto: string } | null>(null);
  const [hojaFoto, setHojaFoto] = useState(variante === "foto");
  const [hojaInsignia, setHojaInsignia] = useState(variante === "insignia");
  const [previa, setPrevia] = useState<null | "camara" | "fotos">(null);
  const [salir, setSalir] = useState(variante === "salir");
  const [subida, setSubida] = useState<number | null>(variante === "subiendo-foto" ? 62 : null);
  /** Cambia al cancelar: lo que llegue de una subida vieja no se usa. */
  const turno = useRef(0);
  /** Ya eligió o escribió una ciudad: la propuesta que llegue tarde no la pisa. */
  const tocadaCiudad = useRef(false);
  const [guardando, setGuardando] = useState(false);
  const toast = useAvisoBreve();
  const camara = usePermiso("camara");
  const fotos = usePermiso("fotos");
  const ubicacion = usePermiso("ubicacion");
  /** La que propuso Clover y de dónde salió. La persona la deja o la cambia. */
  const [propuesta, setPropuesta] = useState<{ ciudad: string; de: "ubicacion" | "cedula" } | null>(null);
  const [buscandoCiudad, setBuscandoCiudad] = useState(false);
  const [falloCiudad, setFalloCiudad] = useState<string | null>(null);
  const [tocoCiudad, setTocoCiudad] = useState(false);
  const insigniaActiva = variante === "inactiva" ? false : rifador.verificado;

  useEffect(() => {
    if (variante === "guardado") toast.mostrar("Tu perfil quedó actualizado.");
    // Solo al entrar con la variante.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variante]);

  /** Pone la ciudad de donde está el celular. */
  const usarUbicacion = async () => {
    setBuscandoCiudad(true);
    setFalloCiudad(null);
    try {
      if (ubicacion.estado !== "concedido" && (await ubicacion.pedir()) !== "concedido") return setFalloCiudad("No tenemos permiso para ver tu ubicación. Elige tu ciudad en la lista.");
      const punto = await puntoActual();
      const suya = punto && (await sugerirCiudad(punto));
      if (!suya) return setFalloCiudad("No pudimos saber en qué ciudad estás. Elígela en la lista.");
      setPropuesta({ ciudad: suya, de: "ubicacion" });
      setOtraCiudad(false);
      setCiudad(suya);
      setErrorApi(null);
    } catch {
      setFalloCiudad("No pudimos saber en qué ciudad estás. Elígela en la lista.");
    } finally {
      setBuscandoCiudad(false);
    }
  };

  // Sin ciudad guardada se propone una: la del celular si ya dio permiso o, si no, la de su cédula. No se guarda sola.
  const sinCiudad = conApi && !variante && !base.ciudad;
  useEffect(() => {
    if (!sinCiudad) return;
    let vivo = true;
    void (async () => {
      const punto = await puntoActual();
      const deAqui = punto ? await sugerirCiudad(punto).catch(() => null) : null;
      const suya = deAqui ?? (await sugerirCiudad().catch(() => null));
      if (!vivo || !suya || tocadaCiudad.current) return;
      setPropuesta({ ciudad: suya, de: deAqui ? "ubicacion" : "cedula" });
      setCiudad(suya);
    })();
    return () => {
      vivo = false;
    };
  }, [sinCiudad, sugerirCiudad]);

  // La subida no dice cuánto lleva: la barra avanza sola hasta el 90 % y se completa cuando el servidor responde.
  useEffect(() => {
    if (subida === null || subida >= 90 || variante === "subiendo-foto") return;
    const t = setTimeout(() => setSubida((s) => (s === null ? null : Math.min(90, s + 9))), 220);
    return () => clearTimeout(t);
  }, [subida, variante]);

  const cambiarFoto = async (a: ArchivoElegido & { tamano?: number }) => {
    const problema = validarArchivo("foto_perfil", { nombre: a.nombre, tipo: a.tipo ?? undefined, tamano: a.tamano ?? 1 });
    if (problema) return setErrorFoto(problema.mensaje);
    setErrorFoto("");
    const mio = ++turno.current;
    setSubida(4);
    try {
      const fotoRef = await subirFoto(a);
      if (mio !== turno.current) return;
      await guardar({ fotoRef });
      if (mio !== turno.current) return;
      setFoto(a.uri);
      toast.mostrar("Cambiamos tu foto.");
    } catch (e) {
      if (mio === turno.current) setErrorFoto(mensajeServidor(e) ?? "No pudimos subir la foto. Inténtalo de nuevo.");
    } finally {
      if (mio === turno.current) setSubida(null);
    }
  };
  const quitarFoto = async () => {
    setHojaFoto(false);
    setErrorFoto("");
    try {
      await guardar({ fotoRef: "" });
      setFoto(null);
      toast.mostrar("Quitamos tu foto. Se ven tus iniciales.");
    } catch (e) {
      setErrorFoto(mensajeServidor(e) ?? "No pudimos quitar la foto. Inténtalo de nuevo.");
    }
  };

  const errorNombre = nombre.trim() ? null : "Escribe tu nombre público.";
  const errorCiudad = ciudad.trim() ? (errorApi?.campo === "ciudad" ? errorApi.texto : null) : otraCiudad ? "Escribe tu ciudad." : "Elige tu ciudad.";
  const promesa = promesaEn(descripcion);
  const autorizacion = AUTORIZACION.exec(descripcion)?.[0];
  const sobran = descripcion.length - MAX_DESCRIPCION;
  const errorDescripcion =
    errorApi?.campo === "descripcion"
      ? errorApi.texto
      : sobran > 0
      ? `Te pasaste por ${sobran} ${sobran === 1 ? "letra" : "letras"}.`
      : (errorContacto(descripcion, {
          telefono: "Quita el teléfono. Los compradores te escriben por Clover.",
          "enlace-pago": "Quita el enlace. Tu perfil no puede llevar a otra página.",
        }) ??
        (promesa
          ? `«${promesa.charAt(0).toUpperCase()}${promesa.slice(1)}» es una promesa. Nadie puede asegurar un premio.`
          : autorizacion
            ? `Quita «${autorizacion}». La autorización la muestra Clover en cada rifa.`
            : null));
  const errores = [errorNombre, errorDescripcion ? "Corrige la descripción" : null, errorCiudad].filter((e): e is string => e !== null);
  const cambios = nombre !== base.nombre || descripcion !== base.descripcion || ciudad !== base.ciudad;
  const puedeGuardar = cambios && errores.length === 0;
  const cambiados = [nombre !== base.nombre ? "del nombre" : null, descripcion !== base.descripcion ? "de la descripción" : null, ciudad !== base.ciudad ? "de la ciudad" : null].filter(Boolean);

  const alGuardar = async () => {
    setGuardando(true);
    setErrorApi(null);
    const nombreNuevo = nombre !== base.nombre;
    try {
      // El nombre nuevo lo revisa Clover antes de mostrarlo: se guarda aparte.
      await guardar({ descripcion, ciudad });
      descripcionGuardada = true;
      setBase({ nombre, descripcion, ciudad });
      if (nombreNuevo) setEnRevision(true);
      else setNombreVisible(nombre);
      toast.mostrar("Tu perfil quedó actualizado.");
    } catch (e) {
      const texto = mensajeServidor(e);
      if (texto) setErrorApi({ campo: campoServidor(e) === "ciudad" || /ciudad/i.test(texto) ? "ciudad" : "descripcion", texto });
      else toast.mostrar("No pudimos guardar. Vuelve a intentar.");
    } finally {
      setGuardando(false);
    }
  };

  const irse = () => (router.canGoBack() ? router.back() : router.replace("/perfil"));
  /** La ciudad que puso Clover y nadie tocó no es un cambio que se pierda. */
  const soloPropuesta = nombre === base.nombre && descripcion === base.descripcion && ciudad === propuesta?.ciudad && !base.ciudad;
  const volver = () => (cambios && !soloPropuesta ? setSalir(true) : irse());
  const verCompleta = () => {
    enEdicion = { nombre: nombreVisible, descripcion, ciudad, foto };
    router.push({ pathname: "/cuenta/perfil-publico", params: { variante: "completa" } });
  };

  const elegirFoto = async (origen: "camara" | "fotos") => {
    const permiso = origen === "camara" ? camara : fotos;
    if (permiso.estado === "sin-pedir") return setPrevia(origen);
    if (permiso.estado === "negado") return setPrevia(origen);
    await abrirSelector(origen);
  };
  const abrirSelector = async (origen: "camara" | "fotos") => {
    try {
      const r =
        origen === "camara"
          ? await abrirCamara({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1] })
          : await abrirGaleria({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1] });
      const a = r.canceled ? undefined : r.assets[0];
      if (!a) return;
      await cambiarFoto({ uri: a.uri, nombre: a.fileName ?? "foto-perfil.jpg", tipo: a.mimeType ?? "image/jpeg", ...(a.fileSize ? { tamano: a.fileSize } : {}) });
    } catch {
      setErrorFoto(origen === "camara" ? "No pudimos abrir la cámara. Elige una foto de la galería." : "No pudimos abrir tus fotos. Inténtalo de nuevo.");
    }
  };
  const continuarPrevia = async () => {
    if (!previa) return;
    const permiso = previa === "camara" ? camara : fotos;
    const e = permiso.estado === "negado" ? "negado" : await permiso.pedir();
    const origen = previa;
    if (e === "concedido") {
      setPrevia(null);
      await abrirSelector(origen);
    }
  };
  const estadoPrevia = previa === "camara" ? camara.estado : previa === "fotos" ? fotos.estado : "sin-pedir";

  const opcionesCiudad = [...CIUDADES, ...(ciudad && !otraCiudad && !(CIUDADES as readonly string[]).includes(ciudad) ? [ciudad] : [])].map((c) => ({ valor: c, etiqueta: c }));

  const editar = (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[4] }}>
        <View style={subida !== null ? { opacity: 0.45 } : null}>
          <Avatar nombre={paraAvatar(nombreVisible)} tamano={84} imagen={foto} />
        </View>
        {subida !== null ? (
          <View style={{ flex: 1, gap: 10 }}>
            <Texto nivel="pieFuerte" accessibilityLiveRegion="polite">
              Subiendo foto… {Math.round(subida)} %
            </Texto>
            <Progreso valor={subida} fina etiqueta="Avance de la foto" />
            <Enlace texto="Cancelar" onPress={() => (turno.current++, setSubida(null))} />
          </View>
        ) : (
          <View style={{ flex: 1, gap: 6 }}>
            <Boton texto="Cambiar foto" variante="secundario" compacto onPress={() => setHojaFoto(true)} style={{ alignSelf: "flex-start" }} />
            {errorFoto ? (
              <NotaError>{errorFoto}</NotaError>
            ) : (
              <Texto nivel="rotulo" tono="secundario">
                Tu logo o una foto tuya.
              </Texto>
            )}
          </View>
        )}
      </View>

      <View style={{ gap: 10 }}>
        <CampoTexto
          etiqueta="Nombre público"
          valor={nombre}
          onCambiar={setNombre}
          max={conApi ? undefined : MAX_NOMBRE}
          deshabilitado={conApi}
          error={errorNombre}
          placeholder="Como te encuentran"
          ayuda={conApi ? "Tu nombre sale de tu verificación de identidad." : nombre !== base.nombre && nombre.trim() ? "Lo revisamos antes de mostrarlo a los compradores." : undefined}
        />
        {enRevision ? <Aviso tipo="exito" icono="reloj" texto={`Tu nuevo nombre está en revisión. Mientras tanto, los compradores ven «${nombreVisible}».`} /> : null}
      </View>
      <CampoTexto etiqueta="Descripción" valor={descripcion} onCambiar={(t) => (setDescripcion(t), errorApi?.campo === "descripcion" ? setErrorApi(null) : undefined)} max={MAX_DESCRIPCION} lineas={5} error={errorDescripcion} placeholder="Quién eres y cómo entregas tus premios" />
      <View style={{ gap: espacio[3] }}>
        <Campo etiqueta="Ciudad" error={otraCiudad || (!tocoCiudad && !errorApi) ? undefined : (errorCiudad ?? undefined)}>
          <Selector
            etiqueta="Ciudad"
            opciones={[...opcionesCiudad, { valor: OTRA, etiqueta: "Otra ciudad" }]}
            valor={otraCiudad ? OTRA : ciudad || undefined}
            marcador="Elige tu ciudad"
            alCambiar={(v) => {
              if (errorApi?.campo === "ciudad") setErrorApi(null);
              tocadaCiudad.current = true;
              setTocoCiudad(true);
              setFalloCiudad(null);
              setOtraCiudad(v === OTRA);
              setCiudad(v === OTRA ? "" : v);
            }}
          />
        </Campo>
        {otraCiudad ? <CampoTexto etiqueta="¿Cuál ciudad?" valor={ciudad} onCambiar={setCiudad} error={errorCiudad} placeholder="Escribe el municipio" /> : null}
        {propuesta && ciudad === propuesta.ciudad && ciudad !== base.ciudad ? (
          <Texto nivel="pie" tono="secundario" accessibilityLiveRegion="polite">
            {propuesta.de === "ubicacion" ? "Es donde estás ahora. Cámbiala si no es la tuya." : "Es la de tu cédula. Cámbiala si vives en otra."}
          </Texto>
        ) : null}
        {conApi ? <Boton texto="Usar mi ubicación" icono="ubicacion" variante="secundario" compacto cargando={buscandoCiudad} onPress={() => void usarUbicacion()} /> : null}
        {falloCiudad ? <NotaError>{falloCiudad}</NotaError> : null}
      </View>

      {errores.length === 0 ? (
        <Seccion titulo="Lo pone Clover">
          {insigniaActiva ? null : (
            <Tarjeta style={{ padding: 18 }}>
              <View>
                <Texto nivel="h3">Tu insignia está apagada</Texto>
                <Texto nivel="pie" tono="secundario">
                  Tu verificación necesita una actualización. Cuando la aprobemos, vuelve sola.
                </Texto>
              </View>
              <Boton texto="Actualizar la verificación" onPress={() => router.push("/alta/estado")} bloque />
            </Tarjeta>
          )}
          <Grupo>
            {insigniaActiva ? <Fila icono="autorizacion" titulo="Rifador verificado" detalle="Identidad, cuenta y certificado al día" onPress={() => setHojaInsignia(true)} /> : null}
            <Fila icono="rifas" titulo={rifador.rifasRealizadas === 1 ? "1 rifa realizada" : `${rifador.rifasRealizadas} rifas realizadas`} />
            <Fila icono="regalo" titulo={rifador.premiosEntregados === 1 ? "1 premio entregado" : `${rifador.premiosEntregados} premios entregados`} />
            <Fila icono="fecha" titulo={`En Clover desde ${mesAnio(rifador.enCloverDesde)}`} />
          </Grupo>
          {insigniaActiva ? null : <Enlace texto="Cómo se gana la insignia" onPress={() => setHojaInsignia(true)} />}
        </Seccion>
      ) : null}
    </>
  );

  return (
    <Pantalla
      cabecera={{ atras: volver, acciones: vista === "asi" ? <BotonIcono icono="ojo" etiqueta="Ver en pantalla completa" variante="relleno" onPress={verCompleta} /> : undefined }}
      accion={
        cambios || errores.length > 0 ? (
          <>
            {errores.length > 0 ? <NotaError>{errores.length > 1 ? `Faltan ${errores.length} datos` : (errores[0] ?? "").replace(/\.$/, "")}</NotaError> : null}
            <Boton texto="Guardar cambios" deshabilitado={!puedeGuardar} cargando={guardando} onPress={() => void alGuardar()} bloque />
          </>
        ) : undefined
      }
      encima={<AvisoBreve icono="check" texto={toast.aviso?.texto ?? ""} visible={Boolean(toast.aviso)} onCerrar={toast.cerrar} />}
    >
      {vista === "editar" ? cabeceraTitulo : <TituloGrande>Tu perfil público</TituloGrande>}
      <Segmentado
        etiqueta="Editar o ver tu perfil"
        opciones={[
          { valor: "editar", texto: "Editar" },
          { valor: "asi", texto: "Así te ven" },
        ]}
        valor={vista}
        onCambiar={setVista}
      />
      {vista === "editar" ? (
        editar
      ) : (
        <>
          <Texto nivel="pie" tono="secundario">
            Los botones no funcionan aquí.
          </Texto>
          <VistaPreviaPerfil rifador={{ ...rifador, verificado: insigniaActiva }} nombre={nombreVisible} descripcion={descripcion} ciudad={ciudad} foto={foto} rifas={datos.rifas} pasadas={datos.pasadas} videos={datos.videos} />
        </>
      )}

      <Hoja visible={hojaFoto} onCerrar={() => setHojaFoto(false)} titulo="Tu foto">
        <Lista suelta>
          <FilaAccion icono="camara" texto="Tomar una foto" onPress={() => (setHojaFoto(false), void elegirFoto("camara"))} />
          <FilaAccion icono="imagen" texto="Elegir de la galería" onPress={() => (setHojaFoto(false), void elegirFoto("fotos"))} />
          {foto || !conApi ? <FilaAccion icono="eliminar" texto="Quitar la foto" onPress={() => void quitarFoto()} /> : null}
        </Lista>
        <Texto nivel="pie" tono="secundario">
          Usa tu logo o una foto tuya. Sin dinero, sin menores y sin datos de contacto.
        </Texto>
      </Hoja>

      <Hoja
        visible={previa !== null}
        onCerrar={() => setPrevia(null)}
        titulo={previa === "camara" ? "Necesitamos tu cámara" : "Necesitamos tus fotos"}
        accion={
          estadoPrevia === "negado" ? (
            <>
              <Boton texto={Platform.OS === "android" ? "Abrir configuración" : "Abrir Ajustes"} onPress={() => void Linking.openSettings()} bloque />
              <Boton texto="Ahora no" variante="secundario" onPress={() => setPrevia(null)} bloque />
            </>
          ) : (
            <>
              <Boton texto="Continuar" onPress={() => void continuarPrevia()} bloque />
              <Boton texto="Ahora no" variante="secundario" onPress={() => setPrevia(null)} bloque />
            </>
          )
        }
      >
        {estadoPrevia === "negado" ? (
          <BloqueGris icono="candado" texto={previa === "camara" ? "No tenemos acceso a tu cámara. Actívalo en Ajustes." : "No tenemos acceso a tus fotos. Actívalo en Ajustes."} />
        ) : (
          <>
            <View style={{ flexDirection: "row", gap: espacio[3] }}>
              <Icono nombre={previa === "camara" ? "camara" : "imagen"} tamano={24} />
              <Texto style={{ flex: 1 }}>{previa === "camara" ? "Para tomar la foto de tu perfil desde la app." : "Para elegir tu logo o una foto tuya."}</Texto>
            </View>
            <Texto nivel="pie" tono="secundario">
              Solo la usamos cuando tú tomas o eliges una foto. Puedes cambiar el permiso en Ajustes.
            </Texto>
          </>
        )}
      </Hoja>
      {previa === "camara" ? camara.dialogo : fotos.dialogo}
      {ubicacion.dialogo}

      <Hoja visible={hojaInsignia} onCerrar={() => setHojaInsignia(false)} titulo="Cómo se gana la insignia" accion={<Boton texto="Entendido" onPress={() => setHojaInsignia(false)} bloque />}>
        <View style={estilos.insignia}>
          <View style={{ transform: [{ scale: 2 }] }}>
            <InsigniaVerificado tamano={40} decorativo />
          </View>
        </View>
        <Texto>Aparece cuando Clover aprueba tu identidad, tu cuenta bancaria y, si eres empresa, tu certificado de existencia. Si algo vence, se apaga hasta que lo actualices.</Texto>
        <Texto nivel="pie" tono="secundario">
          La insignia habla de ti. Las garantías de cada rifa se ven en su ficha.
        </Texto>
      </Hoja>

      <Dialogo
        visible={salir}
        titulo="¿Salir sin guardar?"
        texto={`Vas a perder los cambios ${cambiados.length === 1 ? cambiados[0] : "de tu perfil"}.`}
        onCerrar={() => setSalir(false)}
        botones={[
          { texto: "Seguir editando", onPress: () => setSalir(false), principal: true },
          { texto: "Salir sin guardar", onPress: () => (setSalir(false), irse()) },
        ]}
      />
    </Pantalla>
  );
}

/** La ficha entera, con una franja negra arriba que recuerda que es una vista previa. */
function PantallaCompleta({ datos, error, onReintentar }: { datos: DatosPerfil | null; error: boolean; onReintentar: () => void }) {
  const zona = useSafeAreaInsets();
  const guardada = useFotoPerfil(enEdicion ? undefined : datos?.rifador.fotoRef);
  const cerrar = useCallback(() => {
    enEdicion = null;
    if (router.canGoBack()) router.back();
    else router.replace("/cuenta/perfil-publico");
  }, []);
  return (
    <Pantalla cabecera={false} contenidoStyle={{ paddingHorizontal: 0, paddingTop: 0, gap: 0 }} scrollProps={{ stickyHeaderIndices: [1], style: { flex: 1, marginTop: -zona.top } }}>
      <StatusBar style="light" />
      <View style={[estilos.banda, { paddingTop: zona.top + espacio[2] }]}>
        <Texto nivel="pieFuerte" tono="sobreTinta" style={{ flex: 1 }}>
          Así te ven los compradores
        </Texto>
        <BotonIcono icono="cerrar" etiqueta="Cerrar la vista previa" variante="sobre-video" onPress={cerrar} />
      </View>
      <View style={{ paddingHorizontal: margen, paddingTop: margen }}>
        {error ? (
          <ErrorCarga titulo="No pudimos cargar tu perfil" mensaje="Los compradores lo siguen viendo igual." onReintentar={onReintentar} />
        ) : datos ? (
          <VistaPreviaPerfil
            rifador={datos.rifador}
            nombre={enEdicion?.nombre ?? datos.rifador.nombre}
            descripcion={enEdicion?.descripcion ?? (descripcionGuardada ? datos.rifador.descripcion : DESCRIPCION_PERFIL)}
            ciudad={enEdicion?.ciudad ?? datos.rifador.ciudad}
            foto={enEdicion ? enEdicion.foto : guardada}
            rifas={datos.rifas}
            pasadas={datos.pasadas}
            videos={datos.videos}
          />
        ) : (
          <FilasEsqueleto bloque={212} filas={3} etiqueta="Cargando tu perfil" />
        )}
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  insignia: { height: 88, alignItems: "center", justifyContent: "center" },
  banda: { flexDirection: "row", alignItems: "center", backgroundColor: color.estructura, paddingLeft: margen, paddingRight: espacio[2], paddingBottom: espacio[2] },
});
