/**
 * R19 · Perfil público. Lo que se edita y, al lado, cómo lo ven los compradores. `?variante=` editando · cargando ·
 * error · telefono · enlace · promesa · autorizada · largo · vacio · revision · inactiva · subiendo-foto · guardado ·
 * foto · insignia · salir · asi · completa.
 */
import { Campo, InsigniaVerificado, Selector } from "@clover/ui-movil";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Rifa, Rifador, RifaPasada } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Avatar, Aviso, Boton, BotonIcono, ErrorCarga, Fila, Grupo, Hoja, Icono, Lista, Pantalla, Progreso, Seccion, Segmentado, Tarjeta, Texto, TituloGrande } from "@/locales";
import { usePermiso } from "@/permisos";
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
    const [rifador, rifas, pasadas] = await Promise.all([r.obtenerRifador(), r.listarRifas(), r.listarHistorial()]);
    return { rifador, rifas, pasadas };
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
  return <Formulario datos={carga.datos} variante={variante} guardar={(c) => repo.actualizarPerfil(c)} />;
}

function Formulario({
  datos,
  variante,
  guardar,
}: {
  datos: DatosPerfil;
  variante: string;
  guardar: (c: Partial<Pick<Rifador, "nombre" | "descripcion" | "ciudad">>) => Promise<Rifador>;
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
  const [foto, setFoto] = useState<string | undefined>();
  const [hojaFoto, setHojaFoto] = useState(variante === "foto");
  const [hojaInsignia, setHojaInsignia] = useState(variante === "insignia");
  const [previa, setPrevia] = useState<null | "camara" | "fotos">(null);
  const [salir, setSalir] = useState(variante === "salir");
  const [subida, setSubida] = useState<number | null>(variante === "subiendo-foto" ? 62 : null);
  const fotoNueva = useRef<string | undefined>(undefined);
  const [guardando, setGuardando] = useState(false);
  const toast = useAvisoBreve();
  const camara = usePermiso("camara");
  const fotos = usePermiso("fotos");
  const insigniaActiva = variante === "inactiva" ? false : rifador.verificado;

  useEffect(() => {
    if (variante === "guardado") toast.mostrar("Tu perfil quedó actualizado.");
    // Solo al entrar con la variante.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variante]);

  // Subida simulada de la foto.
  useEffect(() => {
    if (subida === null || variante === "subiendo-foto") return;
    const t = setTimeout(() => {
      if (subida + 13 >= 100) {
        setSubida(null);
        setFoto(fotoNueva.current);
        toast.mostrar("Cambiamos tu foto.");
      } else setSubida(subida + 13);
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subida, variante]);

  const errorNombre = nombre.trim() ? null : "Escribe tu nombre público.";
  const errorCiudad = ciudad.trim() ? null : otraCiudad ? "Escribe tu ciudad." : "Elige tu ciudad.";
  const promesa = promesaEn(descripcion);
  const autorizacion = AUTORIZACION.exec(descripcion)?.[0];
  const sobran = descripcion.length - MAX_DESCRIPCION;
  const errorDescripcion =
    sobran > 0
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
    const nombreNuevo = nombre !== base.nombre;
    try {
      // El nombre nuevo lo revisa Clover antes de mostrarlo: se guarda aparte.
      await guardar({ descripcion, ciudad });
      descripcionGuardada = true;
      setBase({ nombre, descripcion, ciudad });
      if (nombreNuevo) setEnRevision(true);
      else setNombreVisible(nombre);
      toast.mostrar("Tu perfil quedó actualizado.");
    } catch {
      toast.mostrar("No pudimos guardar. Vuelve a intentar.");
    } finally {
      setGuardando(false);
    }
  };

  const irse = () => (router.canGoBack() ? router.back() : router.replace("/perfil"));
  const volver = () => (cambios ? setSalir(true) : irse());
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
          ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1] })
          : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1] });
      if (r.canceled) return;
      fotoNueva.current = r.assets[0]?.uri;
      setSubida(0);
    } catch {
      // En web sin cámara: se simula la foto elegida.
      fotoNueva.current = undefined;
      setSubida(0);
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
            <Enlace texto="Cancelar" onPress={() => setSubida(null)} />
          </View>
        ) : (
          <View style={{ flex: 1, gap: 6 }}>
            <Boton texto="Cambiar foto" variante="secundario" compacto onPress={() => setHojaFoto(true)} style={{ alignSelf: "flex-start" }} />
            <Texto nivel="rotulo" tono="secundario">
              Tu logo o una foto tuya.
            </Texto>
          </View>
        )}
      </View>

      <View style={{ gap: 10 }}>
        <CampoTexto
          etiqueta="Nombre público"
          valor={nombre}
          onCambiar={setNombre}
          max={MAX_NOMBRE}
          error={errorNombre}
          placeholder="Como te encuentran"
          ayuda={nombre !== base.nombre && nombre.trim() ? "Lo revisamos antes de mostrarlo a los compradores." : undefined}
        />
        {enRevision ? <Aviso tipo="exito" icono="reloj" texto={`Tu nuevo nombre está en revisión. Mientras tanto, los compradores ven «${nombreVisible}».`} /> : null}
      </View>
      <CampoTexto etiqueta="Descripción" valor={descripcion} onCambiar={setDescripcion} max={MAX_DESCRIPCION} lineas={5} error={errorDescripcion} placeholder="Quién eres y cómo entregas tus premios" />
      <View style={{ gap: espacio[3] }}>
        <Campo etiqueta="Ciudad" error={otraCiudad ? undefined : (errorCiudad ?? undefined)}>
          <Selector
            etiqueta="Ciudad"
            opciones={[...opcionesCiudad, { valor: OTRA, etiqueta: "Otra ciudad" }]}
            valor={otraCiudad ? OTRA : ciudad || undefined}
            marcador="Elige tu ciudad"
            alCambiar={(v) => {
              setOtraCiudad(v === OTRA);
              setCiudad(v === OTRA ? "" : v);
            }}
          />
        </Campo>
        {otraCiudad ? <CampoTexto etiqueta="¿Cuál ciudad?" valor={ciudad} onCambiar={setCiudad} error={errorCiudad} placeholder="Escribe el municipio" /> : null}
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
            <Fila icono="rifas" titulo={`${rifador.rifasRealizadas} rifas realizadas`} />
            <Fila icono="regalo" titulo={`${rifador.premiosEntregados} premios entregados`} />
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
          <VistaPreviaPerfil rifador={{ ...rifador, verificado: insigniaActiva }} nombre={nombreVisible} descripcion={descripcion} ciudad={ciudad} foto={foto} rifas={datos.rifas} pasadas={datos.pasadas} />
        </>
      )}

      <Hoja visible={hojaFoto} onCerrar={() => setHojaFoto(false)} titulo="Tu foto">
        <Lista suelta>
          <FilaAccion icono="camara" texto="Tomar una foto" onPress={() => (setHojaFoto(false), void elegirFoto("camara"))} />
          <FilaAccion icono="imagen" texto="Elegir de la galería" onPress={() => (setHojaFoto(false), void elegirFoto("fotos"))} />
          <FilaAccion icono="eliminar" texto="Quitar la foto" onPress={() => (setHojaFoto(false), setFoto(undefined), toast.mostrar("Quitamos tu foto. Se ven tus iniciales."))} />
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
            foto={enEdicion?.foto}
            rifas={datos.rifas}
            pasadas={datos.pasadas}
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
