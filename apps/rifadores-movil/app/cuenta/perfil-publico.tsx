/**
 * R19 · Perfil público. Nombre, foto y descripción que ven los compradores, con la vista previa
 * en vivo de C19. `?variante=` editando · cargando · error · telefono · enlace · promesa · largo ·
 * revision · inactiva · subiendo-foto · guardado · foto · insignia · salir · completa.
 */
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Linking, Platform, StyleSheet, View } from "react-native";
import { formatearCantidad, formatearFecha, formatearPesos, loteria, type Rifador } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Avatar, Boton, BotonIcono, ErrorCarga, Etiqueta, Hoja, Icono, Pantalla, Progreso, Separador, Tarjeta, Texto } from "@/locales";
import { usePermiso } from "@/permisos";
import { claro, color, espacio, margen } from "@/tema";
import { AvisoBreve, BloqueGris, CampoTexto, Dialogo, Enlace, Esqueleto, FilaAccion, useAvisoBreve } from "@/flujos/f7/comun";
import { DESCRIPCION_PERFIL, MAX_DESCRIPCION, MAX_NOMBRE } from "@/flujos/f7/guion";
import { errorContacto, promesaEn } from "@/flujos/f7/ocultos";
import { mesAnio, paraAvatar, VistaPreviaPerfil } from "@/flujos/f7/perfil";
import { Miniatura } from "@/flujos/f7/video";
import { InsigniaVerificado } from "@clover/ui-movil";

const SUFIJOS: Record<string, string> = {
  editando: " Atendemos de lunes a sábado.",
  telefono: " Escríbenos al 300 000 0000.",
  enlace: " Más fotos en motosdelvalle.co/rifas",
  promesa: " Con nosotros aquí sí ganas.",
  largo:
    " Tenemos taller propio, repuestos originales y asesoría para tu primera moto. Hacemos rifas cada dos meses con premios nuevos y entregamos siempre con factura, SOAT y matrícula, en nuestra sede de la avenida principal de Cali, con acta firmada.",
};

/** Si ya se guardó en esta sesión, manda lo del repositorio; si no, el texto del diseño. */
let descripcionGuardada = false;

export default function PerfilPublico() {
  const { variante = "" } = useLocalSearchParams<{ variante?: string }>();
  const repo = useRepositorio();
  const carga = useCarga((r) => r.obtenerRifador());

  if (variante === "completa") return <PantallaCompleta />;

  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={{ titulo: "Perfil público" }}>
        <ErrorCarga mensaje="No pudimos cargar tu perfil. Revisa tu conexión e inténtalo de nuevo." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || carga.estado === "cargando") {
    return (
      <Pantalla cabecera={{ titulo: "Perfil público" }}>
        <View style={{ alignItems: "center" }} accessibilityLabel="Cargando tu perfil" accessibilityRole="progressbar">
          <Esqueleto ancho={96} alto={96} redondo />
        </View>
        {[0, 1, 2].map((i) => (
          <Esqueleto key={i} alto={48} />
        ))}
        <Esqueleto alto={240} />
      </Pantalla>
    );
  }
  return <Formulario rifador={carga.datos} variante={variante} guardar={(c) => repo.actualizarPerfil(c)} />;
}

function Formulario({
  rifador,
  variante,
  guardar,
}: {
  rifador: Rifador;
  variante: string;
  guardar: (c: Partial<Pick<Rifador, "nombre" | "descripcion" | "ciudad">>) => Promise<Rifador>;
}) {
  const [base, setBase] = useState(() => ({
    nombre: rifador.nombre,
    descripcion: descripcionGuardada ? rifador.descripcion : DESCRIPCION_PERFIL,
    ciudad: rifador.ciudad,
  }));
  const [nombre, setNombre] = useState(base.nombre);
  const [descripcion, setDescripcion] = useState(base.descripcion + (SUFIJOS[variante] ?? ""));
  const [ciudad, setCiudad] = useState(base.ciudad);
  const [nombreVisible, setNombreVisible] = useState(rifador.nombre);
  const [enRevision, setEnRevision] = useState(variante === "revision");
  const [hojaFoto, setHojaFoto] = useState(variante === "foto");
  const [hojaInsignia, setHojaInsignia] = useState(variante === "insignia");
  const [previa, setPrevia] = useState<null | "camara" | "fotos">(null);
  const [salir, setSalir] = useState(variante === "salir");
  const [subida, setSubida] = useState<number | null>(variante === "subiendo-foto" ? 48 : null);
  const [guardando, setGuardando] = useState(false);
  const toast = useAvisoBreve();
  const camara = usePermiso("camara");
  const fotos = usePermiso("fotos");
  const insigniaActiva = variante === "inactiva" ? false : rifador.verificado;

  useEffect(() => {
    if (variante === "guardado") toast.mostrar("Guardamos tu perfil.");
    // Solo al entrar con la variante.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variante]);

  // Subida simulada de la foto.
  useEffect(() => {
    if (subida === null || variante === "subiendo-foto") return;
    const t = setTimeout(() => {
      if (subida + 13 >= 100) {
        setSubida(null);
        toast.mostrar("Cambiamos tu foto.");
      } else setSubida(subida + 13);
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subida, variante]);

  const errorNombre = nombre.trim() ? null : "Escribe tu nombre público.";
  const promesa = promesaEn(descripcion);
  const errorDescripcion =
    descripcion.length > MAX_DESCRIPCION
      ? `Máximo ${MAX_DESCRIPCION} caracteres. Llevas ${descripcion.length}.`
      : (errorContacto(descripcion, {
          telefono: "Quita el número de teléfono. Los datos de contacto no se publican en Clover.",
          "enlace-pago": "Quita el enlace. Tu perfil no puede llevar enlaces.",
        }) ?? (promesa ? `Quita “${promesa}”. En Clover no se promete ganar.` : null));
  const cambios = nombre !== base.nombre || descripcion !== base.descripcion || ciudad !== base.ciudad;
  const puedeGuardar = cambios && !errorNombre && !errorDescripcion && Boolean(ciudad.trim());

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
      toast.mostrar("Guardamos tu perfil.");
    } finally {
      setGuardando(false);
    }
  };

  const volver = () => (cambios ? setSalir(true) : router.canGoBack() ? router.back() : router.replace("/perfil"));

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
      if (!r.canceled) setSubida(0);
    } catch {
      // En web sin cámara: se simula la foto elegida.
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

  return (
    <Pantalla
     
      cabecera={{
        titulo: "Perfil público",
        atras: volver,
        acciones: <Boton texto="Guardar" variante="texto" deshabilitado={!puedeGuardar} cargando={guardando} onPress={alGuardar} />,
      }}
    >
      <Texto tono="secundario">Esto es lo que ven los compradores cuando entran a tu perfil desde un video, una rifa o un chat.</Texto>

      <View style={{ alignItems: "center", gap: espacio[2] }}>
        <View>
          <Avatar nombre={paraAvatar(nombreVisible)} tamano={96} persona />
          {subida !== null ? <View style={estilos.anillo} /> : null}
        </View>
        {subida !== null ? (
          <View style={{ width: 160 }}>
            <Progreso valor={subida} />
            <Texto nivel="pie" tono="secundario" centrado accessibilityLiveRegion="polite">
              Subiendo foto… <Texto nivel="pie" mono tono="secundario">{Math.round(subida)} %</Texto>
            </Texto>
          </View>
        ) : (
          <Boton texto="Cambiar foto" variante="texto" onPress={() => setHojaFoto(true)} />
        )}
        <Texto nivel="pie" tono="secundario" centrado>
          Usa tu logo o una foto tuya. Sin dinero, sin menores y sin datos de contacto.
        </Texto>
      </View>

      <View style={{ gap: espacio[2] }}>
        <CampoTexto
          etiqueta="Nombre público"
          valor={nombre}
          onCambiar={setNombre}
          max={MAX_NOMBRE}
          error={errorNombre}
          ayuda="Es el nombre con el que te encuentran. Si lo cambias, el equipo de Clover lo revisa antes de mostrarlo."
        />
        {enRevision ? (
          <BloqueGris icono="reloj" texto={`Tu nuevo nombre está en revisión. Mientras tanto, los compradores ven “${nombreVisible}”.`} />
        ) : null}
      </View>
      <CampoTexto
        etiqueta="Descripción"
        valor={descripcion}
        onCambiar={setDescripcion}
        max={MAX_DESCRIPCION}
        lineas={4}
        error={errorDescripcion}
        ayuda="Cuenta quién eres y cómo entregas tus premios. No pongas teléfonos, enlaces ni promesas de ganar."
      />
      <CampoTexto etiqueta="Ciudad" valor={ciudad} onCambiar={setCiudad} ayuda="Se muestra junto a tu nombre." />

      <Tarjeta variante="gris">
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Texto nivel="h3" style={{ flex: 1 }}>
            Lo pone Clover
          </Texto>
          <Icono nombre="candado" tamano={20} etiqueta="No editable" />
        </View>
        <View style={{ gap: espacio[2] }}>
          <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "center" }}>
            <InsigniaVerificado tamano={24} decorativo />
            <Texto style={{ flex: 1 }}>Insignia de rifador verificado</Texto>
            <Etiqueta texto={insigniaActiva ? "Activa" : "Inactiva"} tipo={insigniaActiva ? "activa" : "neutra"} />
          </View>
          <Texto nivel="pie" tono="secundario">
            {insigniaActiva
              ? "Clover la pone cuando apruebas la verificación de identidad y la quita si la verificación deja de estar vigente. No la puedes editar ni quitar desde aquí."
              : "Tu verificación necesita una actualización. La insignia vuelve cuando Clover la apruebe."}
          </Texto>
          {!insigniaActiva ? <Enlace texto="Actualizar verificación" onPress={() => router.push("/alta/estado")} /> : null}
        </View>
        <Separador />
        <FilaDato etiqueta="Rifas realizadas" valor={formatearCantidad(rifador.rifasRealizadas)} />
        <FilaDato etiqueta="Premios entregados" valor={formatearCantidad(rifador.premiosEntregados)} />
        <FilaDato etiqueta="En Clover desde" valor={mesAnio(rifador.enCloverDesde)} />
        <Texto nivel="pie" tono="secundario">
          Estas cifras las calcula Clover con tus rifas cerradas y tus actas de entrega.
        </Texto>
        <Enlace texto="Cómo se gana la insignia" onPress={() => setHojaInsignia(true)} verde />
      </Tarjeta>

      <View style={{ gap: espacio[2] }}>
        <Texto nivel="h3">Así te ven los compradores</Texto>
        <Texto nivel="pie" tono="secundario">
          Vista previa. Los botones no funcionan aquí.
        </Texto>
      </View>
      <Tarjeta>
        <VistaPreviaPerfil rifador={{ ...rifador, verificado: insigniaActiva }} nombre={nombreVisible} descripcion={descripcion} ciudad={ciudad} />
      </Tarjeta>
      <Enlace texto="Ver a pantalla completa" onPress={() => router.push({ pathname: "/cuenta/perfil-publico", params: { variante: "completa" } })} />

      <AvisoBreve texto={toast.aviso?.texto ?? ""} visible={Boolean(toast.aviso)} onCerrar={toast.cerrar} />

      <Hoja visible={hojaFoto} onCerrar={() => setHojaFoto(false)} titulo="Foto del perfil" accion={<Boton texto="Cancelar" variante="secundario" onPress={() => setHojaFoto(false)} bloque />}>
        <FilaAccion icono="camara" texto="Tomar foto" onPress={() => (setHojaFoto(false), void elegirFoto("camara"))} />
        <FilaAccion icono="imagen" texto="Elegir de la galería" onPress={() => (setHojaFoto(false), void elegirFoto("fotos"))} />
        <FilaAccion icono="eliminar" texto="Quitar foto" onPress={() => (setHojaFoto(false), toast.mostrar("Quitamos tu foto. Se ven tus iniciales."))} />
      </Hoja>

      <Hoja
        visible={previa !== null}
        onCerrar={() => setPrevia(null)}
        titulo={previa === "camara" ? "Para tomar la foto de tu perfil, necesitamos tu cámara" : "Para elegir la foto de tu perfil, necesitamos acceso a tus fotos"}
        accion={
          estadoPrevia === "negado" ? (
            <Boton texto="Ahora no" variante="secundario" onPress={() => setPrevia(null)} bloque />
          ) : (
            <>
              <Boton texto="Continuar" onPress={() => void continuarPrevia()} bloque />
              <Boton texto="Ahora no" variante="texto" onPress={() => setPrevia(null)} bloque />
            </>
          )
        }
      >
        {estadoPrevia === "negado" ? (
          <BloqueGris icono="candado" texto={previa === "camara" ? "No tenemos acceso a tu cámara. Actívalo en Ajustes." : "No tenemos acceso a tus fotos. Actívalo en Ajustes."}>
            <Enlace texto={Platform.OS === "android" ? "Abrir configuración" : "Abrir Ajustes"} onPress={() => void Linking.openSettings()} />
          </BloqueGris>
        ) : (
          <>
            <View style={{ flexDirection: "row", gap: espacio[3] }}>
              <Icono nombre={previa === "camara" ? "camara" : "imagen"} tamano={24} />
              <Texto style={{ flex: 1 }}>{previa === "camara" ? "Cámara: para tomar la foto de tu perfil desde la app." : "Fotos: para elegir tu logo o una foto tuya para tu perfil."}</Texto>
            </View>
            <Texto nivel="pie" tono="secundario">
              Solo usamos estos permisos cuando tú tomas o eliges una foto. Puedes cambiarlos cuando quieras en Ajustes.
            </Texto>
          </>
        )}
      </Hoja>
      {previa === "camara" ? camara.dialogo : fotos.dialogo}

      <Hoja visible={hojaInsignia} onCerrar={() => setHojaInsignia(false)} titulo="Cómo se gana la insignia" accion={<Boton texto="Entendido" onPress={() => setHojaInsignia(false)} bloque />}>
        <Texto>
          La insignia de rifador verificado aparece cuando Clover aprueba tu identidad, tus datos bancarios y, si eres empresa, tu certificado de existencia. Si alguno vence o se rechaza, la insignia se quita hasta que lo actualices.
        </Texto>
      </Hoja>

      <Dialogo
        visible={salir}
        titulo="¿Salir sin guardar?"
        texto="Perderás los cambios en tu perfil."
        onCerrar={() => setSalir(false)}
        botones={[
          { texto: "Seguir editando", onPress: () => setSalir(false), principal: true },
          { texto: "Salir sin guardar", onPress: () => (setSalir(false), router.canGoBack() ? router.back() : router.replace("/perfil")) },
        ]}
      />
    </Pantalla>
  );
}

function FilaDato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline" }} accessible accessibilityLabel={`${etiqueta}: ${valor}`}>
      <Texto style={{ flex: 1 }}>{etiqueta}</Texto>
      <Texto mono>{valor}</Texto>
    </View>
  );
}

/** Variante 10: la ficha C19 entera, con banda negra fija arriba. */
function PantallaCompleta() {
  const datos = useCarga(async (r) => ({ rifador: await r.obtenerRifador(), rifas: await r.listarRifas(), pasadas: await r.listarHistorial() }));
  const cerrar = useCallback(() => (router.canGoBack() ? router.back() : router.replace("/cuenta/perfil-publico")), []);
  return (
    <Pantalla cabecera={false} contenidoStyle={{ paddingHorizontal: 0, paddingTop: 0 }}>
      <View style={estilos.banda}>
        <Texto nivel="pie" tono="sobreTinta" style={{ flex: 1 }}>
          Vista previa · Así te ven los compradores
        </Texto>
        <BotonIcono icono="cerrar" etiqueta="Cerrar la vista previa" onPress={cerrar} sobreTinta />
      </View>
      {datos.estado === "cargando" ? <View style={{ padding: margen }}><Esqueleto alto={240} /></View> : null}
      {datos.estado === "error" ? <ErrorCarga onReintentar={datos.reintentar} /> : null}
      {datos.estado === "listo" ? (
        <View style={{ paddingHorizontal: margen, gap: espacio[5] }}>
          <VistaPreviaPerfil
            rifador={datos.datos.rifador}
            nombre={datos.datos.rifador.nombre}
            descripcion={descripcionGuardada ? datos.datos.rifador.descripcion : DESCRIPCION_PERFIL}
            ciudad={datos.datos.rifador.ciudad}
            completa
          />
          <View style={{ flexDirection: "row", gap: espacio[2] }}>
            <Miniatura ancho={112} alto={200} duracion="00:41" />
            <Miniatura ancho={112} alto={200} duracion="00:30" />
          </View>
          <Texto nivel="h3">Rifas activas</Texto>
          {datos.datos.rifas
            .filter((r) => r.estado === "En venta")
            .map((r) => (
              <Tarjeta key={r.id}>
                <Texto nivel="cuerpoFuerte">{r.titulo}</Texto>
                <Texto nivel="pie" mono tono="secundario">
                  {formatearPesos(r.precio)} · {formatearFecha(r.fechaSorteo)} · {Math.round((r.vendidos / r.boletos) * 100)} % vendido
                </Texto>
                <Progreso valor={(r.vendidos / r.boletos) * 100} fina />
                <Texto nivel="pie" tono="secundario">
                  {loteria(r.loteria).nombre}
                </Texto>
              </Tarjeta>
            ))}
          <Texto nivel="h3">Rifas pasadas</Texto>
          {datos.datos.pasadas.map((p) => (
            <View key={p.id} style={{ gap: 2 }}>
              <Texto nivel="cuerpoFuerte">{p.titulo}</Texto>
              <Texto nivel="pie" mono tono="secundario">
                Sorteo {formatearFecha(p.fechaSorteo)} · Premio entregado {formatearFecha(p.entregado)}
              </Texto>
            </View>
          ))}
          <Texto nivel="pie" tono="secundario" centrado>
            Juega con responsabilidad · +18 · Aplican condiciones
          </Texto>
        </View>
      ) : null}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  anillo: { position: "absolute", top: -4, left: -4, right: -4, bottom: -4, borderRadius: 52, borderWidth: 3, borderColor: color.verdeTrebol },
  banda: { flexDirection: "row", alignItems: "center", backgroundColor: color.tinta, paddingLeft: margen, minHeight: 48, borderBottomWidth: 1, borderBottomColor: claro.linea },
});
