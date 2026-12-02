/**
 * R10 · Evidencias. Factura (con lectura opcional del Asistente de Clover, simulada), serial
 * del premio y prueba de propiedad. Coljuegos 2025 (A-13): factura y prueba de propiedad van solo
 * en los tipos de `LIMITES_ARCHIVO.evidencia` (hoy, solo PDF): se elige el archivo directo con
 * expo-document-picker, sin cámara ni galería, y se revisa con `validarArchivo`. La foto del chasis
 * o del serial sigue siendo una foto (`foto_premio`): hoja con cámara (pantalla previa y diálogo),
 * galería (pantalla previa) o archivo.
 * Modo corrección (`?modo=correccion&rifa=RF-…`), desde R13 «Corregir»: solo la factura observada.
 *
 * Variantes: leida, vacio, leyendo, no-pudo, ilegible, error-formato, error-tamano, otro-nombre,
 * valor-distinto, errores, hoja-documento, camara-previa, permiso-negado.
 */
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, View, type ScrollViewInstance } from "react-native";
import { formatearFecha, formatearPesos, textoArchivosPermitidos, type PropositoArchivo, type Rifa } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useBorrador } from "@/estado/borrador";
import { usePermiso } from "@/permisos";
import { Boton, Campo, Cargando, Hoja, Icono, Separador, Texto } from "@/locales";
import { claro, color, esquina, espacio } from "@/tema";
import { archivoLista, cambiarF5, nuevoIdArchivo, simularSubida, useDatosF5, type ArchivoLocal, type IdCarga } from "@/flujos/f5/almacen";
import { CamaraDocumento } from "@/flujos/f5/CamaraDocumento";
import { admiteImagenes, revisarArchivo, tiposSelector } from "@/flujos/f5/coljuegos";
import {
  CargaArchivo,
  Encabezado,
  Enlace,
  ErrorCampo,
  Esqueleto,
  FilaDato,
  MarcoPaso,
  PantallaPermiso,
  Verificado,
  useAvisoBreve,
  useIrAError,
} from "@/flujos/f5/componentes";
import { LECTURA_FACTURA, LIMITES, MB } from "@/flujos/f5/datos";
import { useParametrosF5, useSembrar } from "@/flujos/f5/variante";

type IdDoc = Exclude<IdCarga, "poliza">;
type Errores = Partial<Record<"factura" | "vin" | "motor" | "chasis" | "propiedad", string>>;

const NOMBRE_ACCESIBLE: Record<IdDoc, string> = { factura: "factura", chasis: "foto del chasis", propiedad: "prueba de propiedad" };
/**
 * Propósito de cada carga (A-13). Factura y prueba de propiedad son documentos: `evidencia` (solo PDF).
 * Decisión: la foto del chasis o del serial sigue como imagen (las fotos no cambian con la norma); se revisa
 * con los tipos de `foto_premio` hasta que la API publique un propósito propio para esa foto.
 */
const PROPOSITO: Record<IdDoc, PropositoArchivo> = { factura: "evidencia", chasis: "foto_premio", propiedad: "evidencia" };
const sinPermisoDeGaleria = Platform.OS === "android" && typeof Platform.Version === "number" && Platform.Version >= 33;

export default function Evidencias() {
  const { variante, desde, modo, rifa: rifaId } = useParametrosF5();
  const correccion = modo === "correccion";
  const repo = useRepositorio();
  const { borrador, reglas, cambiar, guardar } = useBorrador();
  const f5 = useDatosF5();
  const cuenta = useCarga((r) => r.obtenerRifador(), []);
  const rifa = useCarga((r): Promise<Rifa | null> => (rifaId ? r.obtenerRifa(rifaId) : Promise.resolve(null)), [rifaId]);
  const camaraPermiso = usePermiso("camara");
  const fotosPermiso = usePermiso("fotos");
  const aviso = useAvisoBreve();
  const scroll = useRef<ScrollViewInstance | null>(null);
  const { registrar, irA } = useIrAError(scroll);

  const [errores, setErrores] = useState<Errores>({});
  const [hoja, setHoja] = useState<IdDoc | null>(null);
  const [sinAcceso, setSinAcceso] = useState<null | "camara" | "fotos">(null);
  const [previa, setPrevia] = useState<null | "camara" | "fotos">(null);
  const [camara, setCamara] = useState(false);
  const [destino, setDestino] = useState<IdDoc>("factura");
  const [valorLeido, setValorLeido] = useState<number | null>(null);
  const [otroNombre, setOtroNombre] = useState(false);
  const [negadoForzado, setNegadoForzado] = useState(false);
  const [nuevaFactura, setNuevaFactura] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const cancelar = useRef<Partial<Record<IdDoc, () => void>>>({});

  useSembrar(correccion ? "correccion" : variante, ({ ejemplo }) => {
    const v = correccion ? "correccion" : variante;
    // En modo corrección no se toca el borrador: los archivos son los de la rifa enviada.
    if (v !== "correccion") ejemplo();
    const sub = (id: IdDoc, a: Partial<ArchivoLocal>) => cambiarF5((d) => ({ cargas: { ...d.cargas, [id]: { ...(d.cargas[id] ?? archivoLista("archivo.pdf", MB)), ...a } } }));
    /** Archivo que no pasa la revisión previa, con el mensaje de `validarArchivo`. */
    const rechazado = (id: IdDoc, nombre: string, bytes: number, tipo: string) => {
      const r = revisarArchivo(PROPOSITO[id], { nombre, tipo, bytes });
      return sub(id, { nombre, bytes, ...(r ? { estado: r.estado, mensaje: r.mensaje } : {}) });
    };
    switch (v) {
      case "correccion":
        return cambiarF5({
          cargas: {
            factura: { ...archivoLista("factura-moto.pdf", 3.1 * MB), estado: "ilegible" },
            chasis: archivoLista("chasis.jpg", 2.4 * MB),
            propiedad: archivoLista("certificado-inventario.pdf", 1.6 * MB),
          },
          vin: LECTURA_FACTURA.vin,
          motor: LECTURA_FACTURA.motor,
          lectura: "ninguna",
        });
      case "vacio":
        return cambiarF5({ cargas: {}, vin: "", motor: "", lectura: "ninguna" });
      case "leyendo":
        cambiarF5({ lectura: "leyendo", vin: "", motor: "" });
        return sub("propiedad", { nombre: "certificado-inventario.pdf", estado: "subiendo", progreso: 62 });
      case "no-pudo":
        return cambiarF5({ lectura: "no-pudo", vin: "", motor: "" });
      case "ilegible":
        cambiarF5({ lectura: "ninguna" });
        return sub("factura", { nombre: "factura-moto.pdf", bytes: 3.1 * MB, estado: "ilegible" });
      case "error-formato":
        // Una foto de la factura ya no sirve: los documentos van solo en PDF (A-13).
        return rechazado("factura", "factura-moto.jpg", 2 * MB, "image/jpeg");
      case "error-tamano":
        return rechazado("factura", "factura-moto.pdf", 14.2 * MB, "application/pdf");
      case "otro-nombre":
        cambiarF5({ lectura: "leida", vin: "", motor: "" });
        return setOtroNombre(true);
      case "valor-distinto":
        cambiarF5({ lectura: "leida", vin: "", motor: "" });
        return setValorLeido(31_500_000);
      case "errores":
        cambiarF5({ cargas: {}, vin: "000000000000000", motor: "", lectura: "ninguna" });
        return setErrores({
          factura: "Sube la factura de compra.",
          vin: "El número de chasis tiene 17 caracteres. Llevas 15.",
          motor: "Escribe el número de motor.",
          chasis: "Sube la foto del número de chasis.",
          propiedad: "Sube la prueba de propiedad.",
        });
      case "hoja-documento":
        // La hoja de origen solo queda para la foto del chasis: factura y prueba de propiedad van directo al archivo.
        cambiarF5({ cargas: {}, lectura: "ninguna" });
        setDestino("chasis");
        return setHoja("chasis");
      case "camara-previa":
        cambiarF5({ cargas: {}, lectura: "ninguna" });
        setDestino("chasis");
        return setPrevia("camara");
      case "permiso-negado":
        cambiarF5({ cargas: {}, lectura: "ninguna" });
        setNegadoForzado(true);
        setDestino("chasis");
        return setHoja("chasis");
      default:
        // «leida»: la factura leída por el asistente y la prueba subiendo (mesa R10a).
        cambiarF5({ lectura: "leida" });
        return sub("propiedad", { nombre: "certificado-inventario.pdf", estado: "subiendo", progreso: 62 });
    }
  });

  // Estado de las evidencias en el borrador (el paquete guarda nombre y estado, no el archivo).
  const factura = f5.cargas.factura;
  const chasis = f5.cargas.chasis;
  const propiedad = f5.cargas.propiedad;
  const categoria = borrador?.premio.categoria;
  const esMoto = categoria === "Motos" || categoria === undefined;
  const serialLargo = esMoto ? LIMITES.vin : 0;
  const listaFactura = factura?.estado === "lista" && !otroNombre;
  const listoSerial = Boolean(f5.vin.trim()) && (!esMoto || (f5.vin.trim().length === LIMITES.vin && Boolean(f5.motor.trim()))) && chasis?.estado === "lista";
  const listaPropiedad = propiedad?.estado === "lista";
  const listas = [listaFactura, listoSerial, listaPropiedad].filter(Boolean).length;
  useEffect(() => {
    if (!borrador || correccion) return;
    const estado = (ok: boolean) => (ok ? ("Cargada" as const) : ("Pendiente" as const));
    const nuevas = borrador.evidencias.map((e) =>
      e.id === "factura"
        ? { ...e, estado: estado(listaFactura), ...(factura && listaFactura ? { archivo: factura.nombre } : {}) }
        : e.id === "serial"
          ? {
              ...e,
              estado: estado(listoSerial),
              ...(chasis && listoSerial
                ? {
                    archivo: chasis.nombre,
                    // La API exige el serial con la evidencia: chasis y motor en motos, serial en lo demás.
                    datos: esMoto ? { vin: f5.vin.trim(), numero_motor: f5.motor.trim() } : { serial: f5.vin.trim() },
                  }
                : {}),
            }
          : { ...e, estado: estado(listaPropiedad), ...(propiedad && listaPropiedad ? { archivo: propiedad.nombre } : {}) },
    );
    if (JSON.stringify(nuevas) !== JSON.stringify(borrador.evidencias)) cambiar({ evidencias: nuevas });
  }, [borrador, correccion, listaFactura, listoSerial, listaPropiedad, factura, chasis, propiedad, cambiar, esMoto, f5.vin, f5.motor]);

  if (!borrador || !reglas) {
    return (
      <MarcoPaso paso={correccion ? null : 4}>
        <Cargando />
      </MarcoPaso>
    );
  }

  const rifador = cuenta.datos;
  const valorPremio = (correccion ? rifa.datos?.premio.valor : borrador.premio.valor) ?? 0;
  const etiquetaSerial = esMoto ? "Número de chasis (VIN)" : categoria === "Celulares" ? "IMEI" : "Número de serie";
  const enElPremio = esMoto ? "la moto" : "el premio";

  // ---- Archivos
  const ponerCarga = (id: IdDoc, a: ArchivoLocal | undefined) => cambiarF5((d) => ({ cargas: { ...d.cargas, [id]: a } }));
  const recibir = (id: IdDoc, nombre: string, bytes: number, uri: string, mime?: string | null) => {
    const base: ArchivoLocal = { id: nuevoIdArchivo(), nombre, bytes, uri, estado: "subiendo", progreso: 0 };
    setErrores((e) => ({ ...e, [id]: undefined }));
    if (id === "factura") {
      setOtroNombre(false);
      cambiarF5({ lectura: "ninguna" });
    }
    // Revisión previa con los tipos y el tamaño del propósito (A-13); la API vuelve a revisar el contenido.
    const revision = revisarArchivo(PROPOSITO[id], { nombre, tipo: mime, bytes });
    if (revision) return ponerCarga(id, { ...base, estado: revision.estado, mensaje: revision.mensaje });
    ponerCarga(id, base);
    if (id === "factura" && correccion) setNuevaFactura(true);
    cancelar.current[id] = simularSubida((progreso, fin) =>
      cambiarF5((d) => {
        const actual = d.cargas[id];
        if (!actual || actual.id !== base.id) return {};
        return { cargas: { ...d.cargas, [id]: { ...actual, progreso, estado: fin ? "lista" : "subiendo" } } };
      }),
    );
  };

  const elegirArchivo = async (id: IdDoc) => {
    setHoja(null);
    const r = await DocumentPicker.getDocumentAsync({ type: tiposSelector(PROPOSITO[id]), copyToCacheDirectory: true });
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    recibir(id, a.name, a.size ?? 0, a.uri, a.mimeType);
  };

  const abrirGaleria = async (id: IdDoc) => {
    setHoja(null);
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    recibir(id, a.fileName ?? a.uri.split("/").pop() ?? "foto.jpg", a.fileSize ?? 0, a.uri, a.mimeType);
  };

  const negadoCamara = negadoForzado || camaraPermiso.estado === "negado";
  const negadoFotos = !sinPermisoDeGaleria && fotosPermiso.estado === "negado";

  const elegirGaleria = (id: IdDoc) => {
    if (negadoFotos) return setSinAcceso("fotos");
    if (!sinPermisoDeGaleria && fotosPermiso.estado === "sin-pedir") {
      setHoja(null);
      return setPrevia("fotos");
    }
    void abrirGaleria(id);
  };
  const tomarFoto = () => {
    if (negadoCamara) return setSinAcceso("camara");
    setHoja(null);
    if (camaraPermiso.estado === "concedido") return setCamara(true);
    setPrevia("camara");
  };
  const continuarPermiso = async () => {
    const tipo = previa;
    const e = tipo === "camara" ? await camaraPermiso.pedir() : await fotosPermiso.pedir();
    setPrevia(null);
    if (e !== "concedido") return;
    if (tipo === "camara") setCamara(true);
    else void abrirGaleria(destino);
  };
  const agregar = (id: IdDoc) => {
    setDestino(id);
    setSinAcceso(null);
    // Solo PDF: sin cámara ni galería, se abre el selector de archivos directo.
    if (!admiteImagenes(PROPOSITO[id])) return void elegirArchivo(id);
    setHoja(id);
  };

  // ---- Asistente (simulado)
  const leer = () => {
    cambiarF5({ lectura: "leyendo" });
    setTimeout(() => cambiarF5({ lectura: "leida" }), 1200);
  };
  const usarDatos = (corregir?: boolean) => {
    cambiarF5({ lectura: "confirmada", vin: LECTURA_FACTURA.vin, motor: LECTURA_FACTURA.motor });
    setErrores((e) => ({ ...e, vin: undefined, motor: undefined }));
    if (corregir) setTimeout(() => irA("vin"), 100);
  };

  // ---- Siguiente
  const siguiente = () => {
    const e: Errores = {};
    if (!factura || factura.estado !== "lista") e.factura = "Sube la factura de compra.";
    else if (otroNombre) e.factura = `La factura está a nombre de otra persona o empresa. El premio debe estar facturado a nombre de ${rifador?.nombre ?? "tu empresa"}`;
    const vin = f5.vin.trim();
    if (!vin) e.vin = esMoto ? "Escribe el número de chasis." : `Escribe el ${etiquetaSerial}.`;
    else if (esMoto && vin.length !== LIMITES.vin) e.vin = `El número de chasis tiene ${LIMITES.vin} caracteres. Llevas ${vin.length}.`;
    if (esMoto && !f5.motor.trim()) e.motor = "Escribe el número de motor.";
    if (!chasis || chasis.estado !== "lista") e.chasis = esMoto ? "Sube la foto del número de chasis." : "Sube la foto del número de serie.";
    if (!propiedad || propiedad.estado !== "lista") e.propiedad = "Sube la prueba de propiedad.";
    setErrores(e);
    const primero = (["factura", "vin", "motor", "chasis", "propiedad"] as const).find((k) => e[k]);
    if (primero) return irA(primero);
    cambiar({ paso: Math.max(borrador.paso, 5) });
    void guardar();
    if (desde) router.back();
    else router.push("/crear-rifa/poliza");
  };

  const reenviar = async () => {
    if (!rifaId || !factura) return;
    setEnviando(true);
    try {
      await repo.corregirRifa(rifaId, "factura", factura.nombre);
      router.replace({ pathname: "/rifa/[id]/revision", params: { id: rifaId, aviso: "correccion" } });
    } catch {
      aviso.mostrar("No pudimos enviar tu corrección. Intenta de nuevo.");
    } finally {
      setEnviando(false);
    }
  };

  const observacion = rifa.datos?.linea.find((h) => h.estado === "Con observaciones");
  const barraCorreccion = (
    <>
      <Texto nivel="pie" tono="secundario">
        No tienes que pagar de nuevo.
      </Texto>
      <Boton texto="Reenviar a revisión" bloque deshabilitado={!nuevaFactura || factura?.estado !== "lista"} cargando={enviando} onPress={() => void reenviar()} />
    </>
  );

  const tarjetaCarga = (id: IdDoc, textoAgregar: string, opciones: { bloqueada?: boolean; resaltada?: boolean } = {}) => {
    // Lo que se acepta se dice antes de subir, con el texto del paquete («Solo PDF, hasta 10 MB.»).
    const ayuda = textoArchivosPermitidos(PROPOSITO[id]);
    const a = f5.cargas[id];
    return (
      <CargaArchivo
        archivo={a}
        textoAgregar={textoAgregar}
        ayuda={ayuda}
        icono={id === "chasis" ? "imagen" : "documento"}
        nombreAccesible={NOMBRE_ACCESIBLE[id]}
        onAgregar={() => agregar(id)}
        onCancelar={() => {
          cancelar.current[id]?.();
          ponerCarga(id, undefined);
        }}
        onVer={() => a?.uri && void Linking.openURL(a.uri).catch(() => undefined)}
        onCambiar={() => agregar(id)}
        onReintentar={() => (a?.estado === "ilegible" && admiteImagenes(PROPOSITO[id]) ? tomarFoto() : agregar(id))}
        textoReintentar={a?.estado === "ilegible" && admiteImagenes(PROPOSITO[id]) ? "Tomar otra foto" : "Elegir otro archivo"}
        error={errores[id] ?? null}
        {...opciones}
      />
    );
  };

  return (
    <MarcoPaso
      paso={correccion ? null : 4}
      titulo={correccion ? "Corregir rifa" : "Crear rifa"}
      sinGuardar={correccion}
      scrollRef={scroll}
      {...(correccion
        ? {
            barra: barraCorreccion,
            onAtras: () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/rifa/[id]/revision", params: { id: rifaId ?? "" } })),
          }
        : { siguiente: { texto: desde === "resumen" ? "Volver al resumen" : "Siguiente", onPress: siguiente } })}
      encima={aviso.nodo}
    >
      {correccion ? (
        <View style={estilos.observacion} accessibilityRole="alert">
          <Icono nombre="alerta" tamano={20} />
          <View style={{ flex: 1, gap: espacio[1] }}>
            <Texto nivel="cuerpoFuerte">
              Observación del <Texto nivel="cuerpoFuerte" mono>{formatearFecha(observacion?.fecha ?? "2026-11-12")}</Texto>
            </Texto>
            <Texto nivel="pie">
              La factura no se lee: no se distinguen el número ni la fecha. Sube el PDF original, completo y legible.
            </Texto>
          </View>
        </View>
      ) : null}

      <Encabezado
        titulo="Pruebas del premio"
        bajada="Con estos documentos verificamos que el premio es nuevo y es tuyo."
        derecha={
          correccion ? null : (
            <Texto nivel="pie" accessibilityLabel={`${listas} de 3 listas`}>
              <Texto nivel="pie" mono>{listas}</Texto> de <Texto nivel="pie" mono>3</Texto> listas
            </Texto>
          )
        }
      />

      <View onLayout={registrar("factura")} style={[{ gap: espacio[3] }, correccion && estilos.resaltada]}>
        <Texto nivel="h3">Factura de compra</Texto>
        <Texto nivel="pie" tono="secundario">
          A nombre de {rifador?.nombre ?? "tu empresa"}, con NIT, fecha y valor a la vista. {textoArchivosPermitidos(PROPOSITO.factura)}
        </Texto>
        {tarjetaCarga("factura", "Agregar factura en PDF")}
        {otroNombre ? (
          <ErrorCampo texto={`La factura está a nombre de otra persona o empresa. El premio debe estar facturado a nombre de ${rifador?.nombre ?? "tu empresa"}`} />
        ) : null}
        {!correccion && factura?.estado === "lista" ? (
          <LecturaAsistente
            estado={f5.lectura}
            rifador={rifador ? { nombre: rifador.nombre, nit: rifador.nit ?? "" } : null}
            valorPremio={valorPremio}
            valorLeido={valorLeido ?? valorPremio}
            otroNombre={otroNombre}
            onLeer={leer}
            onUsar={() => usarDatos()}
            onCorregir={() => usarDatos(true)}
            onVer={() => cambiarF5({ lectura: "leida" })}
          />
        ) : null}
      </View>

      <View style={{ gap: espacio[3] }}>
        <Texto nivel="h3">Serial del premio</Texto>
        <Texto nivel="pie" tono="secundario">
          Están en la factura y grabados en {enElPremio}.
        </Texto>
        <View onLayout={registrar("vin")}>
          <Campo
            etiqueta={etiquetaSerial}
            value={f5.vin}
            mono
            autoCapitalize="characters"
            maxLength={serialLargo || 40}
            onChangeText={(t) => {
              cambiarF5({ vin: t.replace(/[^0-9A-Za-z]/g, "").toUpperCase() });
              setErrores((e) => ({ ...e, vin: undefined }));
            }}
            editable={!correccion}
            deshabilitado={correccion}
            ayuda={esMoto ? `${LIMITES.vin} letras y números.` : undefined}
            error={errores.vin}
            sufijo={serialLargo ? `${f5.vin.length}/${serialLargo}` : undefined}
          />
        </View>
        {esMoto ? (
          <View onLayout={registrar("motor")}>
            <Campo
              etiqueta="Número de motor"
              value={f5.motor}
              mono
              autoCapitalize="characters"
              onChangeText={(t) => {
                cambiarF5({ motor: t.toUpperCase() });
                setErrores((e) => ({ ...e, motor: undefined }));
              }}
              deshabilitado={correccion}
              error={errores.motor}
            />
          </View>
        ) : null}
        <View onLayout={registrar("chasis")} style={{ gap: espacio[2] }}>
          <Texto nivel="pie">{esMoto ? "Foto del número de chasis en la moto" : "Foto del número de serie en el premio"}</Texto>
          {tarjetaCarga("chasis", esMoto ? "Agregar foto del chasis" : "Agregar foto del serial", { bloqueada: correccion })}
        </View>
      </View>

      <View onLayout={registrar("propiedad")} style={{ gap: espacio[3] }}>
        <Texto nivel="h3">Prueba de propiedad</Texto>
        <Texto nivel="pie" tono="secundario">
          Un documento que muestre que {esMoto ? "la moto es nueva" : "el premio es nuevo"} y está en tu poder: certificado del distribuidor o certificado de inventario firmado por tu contador.{" "}
          {textoArchivosPermitidos(PROPOSITO.propiedad)}
        </Texto>
        {tarjetaCarga("propiedad", "Agregar prueba de propiedad en PDF", { bloqueada: correccion })}
      </View>

      <Hoja visible={hoja !== null} onCerrar={() => setHoja(null)} titulo={esMoto ? "Agregar foto del chasis" : "Agregar foto del serial"}>
        {sinAcceso ? (
          <View style={{ gap: espacio[3] }} accessibilityLiveRegion="polite">
            <Texto>
              {sinAcceso === "camara"
                ? "Clover no tiene acceso a tu cámara. Actívalo en Ajustes o elige un archivo."
                : "Clover no tiene acceso a tus fotos. Actívalo en Ajustes o elige un archivo."}
            </Texto>
            <Boton texto={Platform.OS === "android" ? "Abrir configuración" : "Abrir Ajustes"} bloque onPress={() => void Linking.openSettings()} />
            <Boton texto="Elegir un archivo" variante="secundario" bloque onPress={() => void elegirArchivo(destino)} />
          </View>
        ) : (
          <View>
            <OpcionOrigen icono="camara" texto="Tomar foto" nota={negadoCamara ? "Sin acceso. Actívalo en Ajustes." : undefined} onPress={tomarFoto} />
            <Separador />
            <OpcionOrigen icono="imagen" texto="Elegir de la galería" nota={negadoFotos ? "Sin acceso. Actívalo en Ajustes." : undefined} onPress={() => elegirGaleria(destino)} />
            <Separador />
            <OpcionOrigen icono="documento" texto="Elegir un archivo" onPress={() => void elegirArchivo(destino)} />
            <Boton texto="Cancelar" variante="texto" bloque onPress={() => setHoja(null)} />
          </View>
        )}
      </Hoja>

      <PantallaPermiso
        visible={previa !== null}
        icono={previa === "camara" ? "camara" : "imagen"}
        titulo={previa === "camara" ? "Toma la foto del serial" : "Elige la foto del serial"}
        texto={
          previa === "camara"
            ? `Clover necesita tu cámara para fotografiar el número ${esMoto ? "de chasis de la moto" : "de serie del premio"}. La foto solo se usa para revisar tu rifa.`
            : `Clover necesita acceso a tus fotos para subir la foto del número ${esMoto ? "de chasis" : "de serie"}. Solo subimos lo que elijas.`
        }
        onContinuar={() => void continuarPermiso()}
        onAhoraNo={() => setPrevia(null)}
      >
        {previa === "camara" ? camaraPermiso.dialogo : fotosPermiso.dialogo}
      </PantallaPermiso>

      <CamaraDocumento
        visible={camara}
        guia={esMoto ? "Encuadra el número de chasis completo y sin reflejos." : "Encuadra el número de serie completo y sin reflejos."}
        onCancelar={() => setCamara(false)}
        onUsar={(f) => {
          setCamara(false);
          recibir(destino, f.nombre, f.bytes, f.uri, "image/jpeg");
        }}
      />
    </MarcoPaso>
  );
}

function OpcionOrigen({ icono, texto, nota, onPress }: { icono: "camara" | "imagen" | "documento"; texto: string; nota?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={nota ? `${texto}. ${nota}` : texto} style={estilos.origen}>
      <Icono nombre={icono} tamano={24} />
      <View style={{ flex: 1, gap: 2 }}>
        <Texto>{texto}</Texto>
        {nota ? (
          <Texto nivel="pie" tono="secundario">
            {nota}
          </Texto>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Tarjeta de lectura del Asistente de Clover (simulada; los datos se confirman antes de usarse). */
function LecturaAsistente({
  estado,
  rifador,
  valorPremio,
  valorLeido,
  otroNombre,
  onLeer,
  onUsar,
  onCorregir,
  onVer,
}: {
  estado: ReturnType<typeof useDatosF5>["lectura"];
  rifador: { nombre: string; nit: string } | null;
  valorPremio: number;
  valorLeido: number;
  otroNombre: boolean;
  onLeer: () => void;
  onUsar: () => void;
  onCorregir: () => void;
  onVer: () => void;
}) {
  const cabecera = (
    <View style={estilos.envolver}>
      <Icono nombre="asistente" tamano={20} />
      <Texto nivel="cuerpoFuerte">Asistente de Clover</Texto>
      <View style={estilos.chipIA}>
        <Texto nivel="pie">Inteligencia artificial</Texto>
      </View>
    </View>
  );
  if (estado === "ninguna") {
    return (
      <View style={{ gap: espacio[2] }}>
        <Boton texto="Leer la factura con el asistente" icono="asistente" variante="secundario" bloque onPress={onLeer} />
        <Texto nivel="pie" tono="secundario">
          Asistente de Clover · Inteligencia artificial. Es opcional.
        </Texto>
      </View>
    );
  }
  if (estado === "confirmada") {
    return (
      <View style={[estilos.envolver, { flexWrap: "nowrap" }]}>
        <Icono nombre="check-circulo" tamano={20} color={color.verdeTrebol} />
        <Texto style={{ flex: 1 }}>Datos de la factura confirmados.</Texto>
        <Enlace texto="Ver" etiqueta="Ver los datos de la factura" onPress={onVer} />
      </View>
    );
  }
  if (estado === "leyendo") {
    return (
      <View style={estilos.lectura} accessibilityLiveRegion="polite" accessibilityLabel="Leyendo tu factura…">
        {cabecera}
        <Texto>Leyendo tu factura…</Texto>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={{ gap: 6 }}>
            <Esqueleto ancho={80} alto={12} />
            <Esqueleto ancho="70%" alto={16} />
          </View>
        ))}
      </View>
    );
  }
  if (estado === "no-pudo") {
    return (
      <View style={estilos.lectura} accessibilityLiveRegion="polite">
        {cabecera}
        <Texto>No pudimos leer los datos. Puedes seguir sin el asistente: el equipo de Clover revisa la factura igual.</Texto>
      </View>
    );
  }
  const coincide = valorLeido === valorPremio;
  return (
    <View style={estilos.lectura} accessibilityLiveRegion="polite">
      {cabecera}
      <Texto>Leímos tu factura. Revisa que estos datos estén bien:</Texto>
      <FilaDato etiqueta="Vendedor" valor={LECTURA_FACTURA.vendedor} />
      <FilaDato
        etiqueta="Comprador"
        valor={otroNombre ? "Comercializadora (marcador) · NIT 901.000.000-0" : rifador ? `${rifador.nombre} · NIT ${rifador.nit}` : "—"}
        extra={otroNombre ? null : <Verificado texto="Coincide con tu cuenta" />}
      />
      <FilaDato etiqueta="Factura N.º" valor={LECTURA_FACTURA.numero} mono />
      <FilaDato etiqueta="Fecha" valor={formatearFecha(LECTURA_FACTURA.fecha)} mono />
      <FilaDato etiqueta="Producto" valor={LECTURA_FACTURA.producto} />
      <FilaDato
        etiqueta="Valor total"
        valor={formatearPesos(valorLeido)}
        mono
        extra={
          coincide ? (
            <Verificado texto="Coincide con el valor del premio" />
          ) : (
            <View style={{ gap: espacio[1] }}>
              <View style={[estilos.envolver, { flexWrap: "nowrap", alignItems: "flex-start" }]}>
                <Icono nombre="alerta" tamano={20} />
                <Texto nivel="pie" style={{ flex: 1 }}>
                  La factura dice {formatearPesos(valorLeido)} y el premio vale {formatearPesos(valorPremio)}. Revisa el valor en el paso 1.
                </Texto>
              </View>
              <Enlace texto="Ir al paso 1" onPress={() => router.push({ pathname: "/crear-rifa/premio", params: { foco: "valor", desde: "evidencias" } })} />
            </View>
          )
        }
      />
      <FilaDato etiqueta="Número de chasis (VIN)" valor={LECTURA_FACTURA.vin} mono />
      <Texto nivel="pie" tono="secundario">
        El asistente puede equivocarse. Revisa cada dato antes de confirmar.
      </Texto>
      <Boton texto="Sí, usar estos datos" variante="secundario" bloque onPress={onUsar} />
      <Boton texto="Corregir un dato" variante="texto" bloque onPress={onCorregir} />
    </View>
  );
}

const estilos = StyleSheet.create({
  observacion: { ...esquina.m, flexDirection: "row", gap: espacio[3], padding: espacio[4], borderWidth: 1, borderColor: color.tinta },
  resaltada: { ...esquina.m, borderWidth: 2, borderColor: color.tinta, padding: espacio[3] },
  envolver: { flexDirection: "row", alignItems: "center", gap: espacio[2], flexWrap: "wrap" },
  chipIA: { ...esquina.s, borderWidth: 1, borderColor: claro.lineaControl, paddingHorizontal: espacio[2], paddingVertical: 2 },
  lectura: { ...esquina.m, borderWidth: 1, borderColor: claro.linea, padding: espacio[4], gap: espacio[3] },
  origen: { flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 56, paddingVertical: espacio[2] },
});
