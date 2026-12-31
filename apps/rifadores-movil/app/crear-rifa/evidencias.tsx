/**
 * R10 · Evidencias. Factura (con la API se lee sola al subirla; en el ejemplo, opcional y de muestra), serial
 * del premio y prueba de propiedad. Coljuegos 2025 (A-13): factura y prueba de propiedad van solo
 * en los tipos de `LIMITES_ARCHIVO.evidencia` (hoy, solo PDF): se elige el archivo directo con
 * expo-document-picker, sin cámara ni galería, y se revisa con `validarArchivo`. La foto del chasis
 * o del serial sigue siendo una foto (`evidencia_foto`): hoja con cámara (pantalla previa y diálogo),
 * galería (pantalla previa) o archivo.
 * El resultado de leer la factura se revisa en la hoja «Lo que leímos» y se corrige en
 * «Corrige lo que haga falta»; nada se usa sin confirmarlo.
 * Modo corrección (`?modo=correccion&rifa=RF-…`), desde R13 «Corregir»: solo la factura observada.
 *
 * Variantes: leida, vacio, leyendo, no-pudo, ilegible, error-formato, error-tamano, otro-nombre,
 * valor-distinto, errores, hoja-documento, camara-previa, permiso-negado, hoja-lectura, hoja-corregir, camara.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Linking, Platform, StyleSheet, View, type ScrollViewInstance } from "react-native";
import { VistaConEtiqueta } from "@clover/ui-movil";
import { ErrorRepositorio, agruparMiles, datosDeFactura, facturaNoSirve, formatearFecha, formatearPesos, notaDeSerial, resumenDeFactura, serialPorEscribir, sinCompararSerial, textoArchivosPermitidos, type DatoFactura, type Evidencia, type PropositoArchivo, type Rifa } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { abrirArchivos, abrirGaleria } from "@/datos/selector";
import { useBorrador } from "@/estado/borrador";
import { usePermiso } from "@/permisos";
import { Boton, Campo, Cargando, Enlace, ErrorCarga, Fila, Hoja, Icono, Lista, Logo, Pantalla, Seccion, Separador, Tarjeta, Texto } from "@/locales";
import { claro, color, esquina, espacio } from "@/tema";
import { archivoLista, cambiarF5, leerF5, nuevoIdArchivo, subir, useDatosF5, type ArchivoLocal, type IdCarga } from "@/flujos/f5/almacen";
import { CamaraDocumento } from "@/flujos/f5/CamaraDocumento";
import { admiteImagenes, revisarArchivo, tiposSelector } from "@/flujos/f5/coljuegos";
import { Archivo, Encabezado, MarcoPaso, PantallaPermiso, TarjetaDocumento, sinCortar, useAvisoBreve, useIrAError } from "@/flujos/f5/componentes";
import { LECTURA_FACTURA, LIMITES, MB, horaLocal } from "@/flujos/f5/datos";
import { useParametrosF5, useSembrar } from "@/flujos/f5/variante";
import { comboEjemplo } from "@/flujos/combo/ejemplo";
import { CorregirCombo } from "@/flujos/combo/CorregirCombo";
import { EvidenciasCombo } from "@/flujos/combo/EvidenciasCombo";
import { IconoSorteo } from "@/flujos/f6/iconos-sorteo";

type IdDoc = Exclude<IdCarga, "poliza">;
type Errores = Partial<Record<"factura" | "vin" | "motor" | "chasis" | "propiedad", string>>;

const NOMBRE_ACCESIBLE: Record<IdDoc, string> = { factura: "factura", chasis: "foto del chasis", propiedad: "prueba de propiedad" };
/**
 * Propósito de cada carga (A-13). Factura y prueba de propiedad son documentos: `evidencia` (solo PDF).
 * Decisión: la foto del chasis o del serial sigue como imagen (las fotos no cambian con la norma); sube
 * con `evidencia_foto`: es una prueba para el equipo, no una foto del premio.
 */
const PROPOSITO: Record<IdDoc, PropositoArchivo> = { factura: "evidencia", chasis: "evidencia_foto", propiedad: "evidencia" };
/** Quien compró según la factura del ejemplo «a nombre de otro». */
const OTRO_COMPRADOR = "Comercializadora (marcador)";
const sinPermisoDeGaleria = Platform.OS === "android" && typeof Platform.Version === "number" && Platform.Version >= 33;

/** Lo leído es de la factura anterior: si se sube otra, no se conserva. */
const sinLeida = ({ leida, ...e }: Evidencia, referencia: string | undefined): Evidencia => ({ ...e, ...(leida && e.archivo === referencia ? { leida } : {}) });

/** El premio, sus papeles si es un combo, o la corrección de lo que devolvió el equipo. */
export default function Evidencias() {
  const { variante, desde, modo, rifa: rifaId } = useParametrosF5();
  const { premio } = useLocalSearchParams<{ premio?: string }>();
  const { borrador, hoy } = useBorrador();
  const deCombo = variante?.startsWith("combo");
  useSembrar(deCombo ? variante : undefined, ({ ejemplo }) => ejemplo(comboEjemplo(variante === "combo-listas" ? "listo" : undefined)));
  const corrige = useCarga(async (r) => (modo === "correccion" && rifaId ? Promise.all([r.obtenerRifa(rifaId), r.obtenerRifador()]) : null), [modo, rifaId]);
  if (modo === "correccion" && rifaId) {
    const volver = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/rifa/[id]/revision", params: { id: rifaId } }));
    if (!corrige.datos) return <Pantalla cabecera={{ titulo: "Corregir", atras: volver }}>{corrige.error ? <ErrorCarga onReintentar={corrige.recargar} /> : <Cargando />}</Pantalla>;
    const [suya, rifador] = corrige.datos;
    if (suya.combo) return <CorregirCombo rifa={suya} plan={suya.combo} titular={rifador.nombre} hoy={hoy} premioId={premio} />;
  } else if (borrador?.combo) return <EvidenciasCombo desde={desde} />;
  if (deCombo) return <MarcoPaso paso="evidencias"><Cargando /></MarcoPaso>;
  return <EvidenciasDelPremio />;
}

function EvidenciasDelPremio() {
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
  /** Permiso negado: pantalla con «Abrir Ajustes» y la salida por archivo. */
  const [sinAcceso, setSinAcceso] = useState<null | "camara" | "fotos">(null);
  const [hojaLectura, setHojaLectura] = useState<null | "leimos" | "corregir">(null);
  const [previa, setPrevia] = useState<null | "camara" | "fotos">(null);
  const [camara, setCamara] = useState(false);
  const [destino, setDestino] = useState<IdDoc>("factura");
  const [valorLeido, setValorLeido] = useState<number | null>(null);
  const [otroNombre, setOtroNombre] = useState(false);
  const [productoLeido, setProductoLeido] = useState<string>(LECTURA_FACTURA.producto);
  const [nuevaFactura, setNuevaFactura] = useState(false);
  const [datosNuevos, setDatosNuevos] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  /** En el ejemplo son marcadores; con la API, lo que de verdad dice la factura. */
  const deEjemplo = repo.origen === "ejemplo";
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
        // Con la API los archivos son los de la rifa; aquí solo se siembran los del ejemplo.
        if (repo.origen === "api") return cambiarF5({ cargas: {}, vin: "", motor: "", lectura: "ninguna" });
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
          factura: "Sube la factura en PDF.",
          vin: "El chasis tiene 17 caracteres. Van 15.",
          motor: "Escribe el número de motor.",
          chasis: "Agrega la foto del chasis.",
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
        setDestino("chasis");
        return setSinAcceso("camara");
      case "camara":
        cambiarF5({ cargas: {}, lectura: "ninguna" });
        setDestino("chasis");
        return setCamara(true);
      case "hoja-lectura":
      case "hoja-corregir":
        cambiarF5({ lectura: "leida", vin: "", motor: "" });
        return setHojaLectura(v === "hoja-lectura" ? "leimos" : "corregir");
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
    // El archivo que no sirvió sale del borrador: el servidor ya no lo tiene y, si sigue ahí, nada se vuelve a guardar.
    const quitada = (a?: ArchivoLocal) => (a && a.estado !== "lista" && a.estado !== "subiendo" ? { archivo: undefined } : {});
    const nuevas = borrador.evidencias.map((e) =>
      e.id === "factura"
        ? { ...sinLeida(e, factura?.referencia), estado: estado(listaFactura), ...(factura && listaFactura ? { archivo: factura.referencia ?? factura.nombre } : quitada(factura)) }
        : e.id === "serial"
          ? {
              ...e,
              estado: estado(listoSerial),
              ...(chasis && listoSerial
                ? {
                    archivo: chasis.referencia ?? chasis.nombre,
                    // La API exige el serial con la evidencia: chasis y motor en motos, serial en lo demás.
                    datos: esMoto ? { vin: f5.vin.trim(), numero_motor: f5.motor.trim() } : { [categoria === "Celulares" ? "imei" : "serial"]: f5.vin.trim() },
                  }
                : quitada(chasis)),
            }
          : { ...e, estado: estado(listaPropiedad), ...(propiedad && listaPropiedad ? { archivo: propiedad.referencia ?? propiedad.nombre } : quitada(propiedad)) },
    );
    if (JSON.stringify(nuevas) !== JSON.stringify(borrador.evidencias)) cambiar({ evidencias: nuevas });
  }, [borrador, correccion, listaFactura, listoSerial, listaPropiedad, factura, chasis, propiedad, cambiar, categoria, esMoto, f5.vin, f5.motor]);

  if (!borrador || !reglas) {
    return (
      <MarcoPaso paso={correccion ? null : "evidencias"} scrollRef={scroll}>
        <Cargando />
      </MarcoPaso>
    );
  }

  const rifador = cuenta.datos;
  const valorPremio = (correccion ? rifa.datos?.premio.valor : borrador.premio.valor) ?? 0;
  const etiquetaSerial = esMoto ? "Número de chasis" : categoria === "Celulares" ? "IMEI" : "Número de serie";
  const nombreFoto = esMoto ? "Foto del chasis" : "Foto del serial";
  const nombreRifador = rifador?.nombre ?? "tu empresa";
  const conPunto = (t: string) => (t.endsWith(".") ? t : `${t}.`);
  const errorOtroNombre = `Está a nombre de ${conPunto(OTRO_COMPRADOR)} Debe estar a nombre de ${conPunto(nombreRifador)}`;

  // ---- Archivos
  const ponerCarga = (id: IdDoc, a: ArchivoLocal | undefined) => cambiarF5((d) => ({ cargas: { ...d.cargas, [id]: a } }));
  const recibir = (id: IdDoc, nombre: string, bytes: number, uri: string, mime?: string | null) => {
    const base: ArchivoLocal = { id: nuevoIdArchivo(), nombre, bytes, uri, estado: "subiendo", progreso: 0 };
    setErrores((e) => ({ ...e, [id]: undefined }));
    if (id === "factura") {
      setOtroNombre(false);
      cambiarF5({ lectura: "ninguna", facturaLeida: null });
    }
    if (id === "chasis") cambiarF5({ serialLeido: null });
    // Revisión previa con los tipos y el tamaño del propósito (A-13); la API vuelve a revisar el contenido.
    const revision = revisarArchivo(PROPOSITO[id], { nombre, tipo: mime, bytes });
    if (revision) return ponerCarga(id, { ...base, estado: revision.estado, mensaje: revision.mensaje });
    ponerCarga(id, base);
    if (correccion) setNuevaFactura(true);
    cancelar.current[id] = subir(repo, PROPOSITO[id], base, mime, (cambio) => {
      cambiarF5((d) => {
        const actual = d.cargas[id];
        if (!actual || actual.id !== base.id) return {};
        return { cargas: { ...d.cargas, [id]: { ...actual, ...cambio, ...(cambio.estado === "lista" ? { subida: horaLocal() } : {}) } } };
      });
      if (id === "factura" && !correccion && cambio.estado === "lista" && cambio.referencia) void leerDeVerdad(base.id, cambio.referencia);
      if (id === "chasis" && !correccion && cambio.estado === "lista" && cambio.referencia) void leerDeFoto(base.id, cambio.referencia);
    });
  };

  /** Lee el número en su foto y lo escribe si el campo está vacío. Es una ayuda: si no sale, no pasa nada. */
  const leerDeFoto = async (idArchivo: string, referencia: string) => {
    if (deEjemplo || !borrador) return;
    const siSigue = (fn: (d: ReturnType<typeof leerF5>) => Partial<ReturnType<typeof leerF5>>) => cambiarF5((d) => (d.cargas.chasis?.id === idArchivo ? fn(d) : {}));
    siSigue(() => ({ serialLeido: "leyendo" }));
    const suFactura = leerF5().cargas.factura;
    const leido = await repo.leerSerial(borrador.id, referencia, suFactura?.estado === "lista" && suFactura.referencia ? { factura: suFactura.referencia } : {}).catch(() => null);
    siSigue((d) => {
      const { serial, motor } = serialPorEscribir(leido, { serial: d.vin, motor: d.motor });
      setErrores((e) => ({ ...e, ...(serial ? { vin: undefined } : {}), ...(motor ? { motor: undefined } : {}) }));
      return { serialLeido: leido, ...(serial ? { vin: serial } : {}), ...(motor ? { motor } : {}) };
    });
  };

  /** Lee la factura subida. Si no sirve o es de otra persona, se dice en su tarjeta y no se guarda. */
  const leerDeVerdad = async (idArchivo: string, referencia: string) => {
    if (deEjemplo || !borrador) return;
    const siSigue = (fn: (d: ReturnType<typeof leerF5>) => Partial<ReturnType<typeof leerF5>>) => cambiarF5((d) => (d.cargas.factura?.id === idArchivo ? fn(d) : {}));
    siSigue(() => ({ lectura: "leyendo", facturaLeida: null }));
    try {
      const serial = leerF5().vin.trim();
      const leida = await repo.leerFactura(borrador.id, referencia, serial ? { serial } : {});
      siSigue(() => ({ lectura: leida ? "leida" : "no-pudo", facturaLeida: leida }));
    } catch (e) {
      const motivo = facturaNoSirve(e);
      siSigue((d) => {
        const actual = d.cargas.factura;
        if (!motivo || !actual) return { lectura: "no-pudo" };
        return { lectura: "ninguna", cargas: { ...d.cargas, factura: { ...actual, estado: "ilegible", mensaje: motivo } } };
      });
    }
  };

  const elegirArchivo = async (id: IdDoc) => {
    setHoja(null);
    const r = await abrirArchivos({ type: tiposSelector(PROPOSITO[id]), copyToCacheDirectory: true }).catch(() => null);
    if (!r) return setErrores((e) => ({ ...e, [id]: "No pudimos abrir tus archivos. Cierra la app e inténtalo de nuevo." }));
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    recibir(id, a.name, a.size ?? 0, a.uri, a.mimeType);
  };

  const abrirFotos = async (id: IdDoc) => {
    setHoja(null);
    const r = await abrirGaleria({ mediaTypes: ["images"], quality: 1 }).catch(() => null);
    if (!r) return setErrores((e) => ({ ...e, [id]: "No pudimos abrir tus fotos. Cierra la app e inténtalo de nuevo." }));
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    recibir(id, a.fileName ?? a.uri.split("/").pop() ?? "foto.jpg", a.fileSize ?? 0, a.uri, a.mimeType);
  };

  /** En el celular vuelve a consultar un permiso negado: pudo activarlo en Ajustes. */
  const sigueNegado = async (p: typeof camaraPermiso) => p.estado === "negado" && (Platform.OS === "web" || (await p.pedir()) !== "concedido");

  const elegirGaleria = async (id: IdDoc) => {
    setHoja(null);
    if (!sinPermisoDeGaleria && fotosPermiso.estado === "sin-pedir") return setPrevia("fotos");
    if (!sinPermisoDeGaleria && (await sigueNegado(fotosPermiso))) return setSinAcceso("fotos");
    void abrirFotos(id);
  };
  const tomarFoto = async () => {
    setHoja(null);
    if (camaraPermiso.estado === "sin-pedir") return setPrevia("camara");
    if (await sigueNegado(camaraPermiso)) return setSinAcceso("camara");
    setCamara(true);
  };
  const continuarPermiso = async () => {
    const tipo = previa;
    const e = tipo === "camara" ? await camaraPermiso.pedir() : await fotosPermiso.pedir();
    setPrevia(null);
    if (e !== "concedido") return setSinAcceso(tipo);
    if (tipo === "camara") setCamara(true);
    else void abrirFotos(destino);
  };
  const agregar = (id: IdDoc) => {
    setDestino(id);
    // Solo PDF: sin cámara ni galería, se abre el selector de archivos directo.
    if (!admiteImagenes(PROPOSITO[id])) return void elegirArchivo(id);
    setHoja(id);
  };

  // ---- Lectura de la factura
  const leer = () => {
    if (!deEjemplo) {
      if (factura?.referencia) void leerDeVerdad(factura.id, factura.referencia);
      return;
    }
    cambiarF5({ lectura: "leyendo" });
    setTimeout(() => cambiarF5({ lectura: "leida" }), 1200);
  };
  const guardarLectura = (datos: { vin: string; motor: string }) => {
    cambiarF5({ lectura: "confirmada", ...datos });
    setErrores((e) => ({ ...e, vin: undefined, motor: undefined }));
    setHojaLectura(null);
  };
  const leida = f5.facturaLeida ?? (f5.lectura === "ninguna" && factura?.referencia ? borrador.evidencias.find((e) => e.id === "factura" && e.archivo === factura.referencia)?.leida : undefined);
  const lectura = leida && f5.lectura === "ninguna" ? "confirmada" : f5.lectura;
  const conLectura = deEjemplo || lectura !== "ninguna";
  const leido = valorLeido ?? leida?.total ?? valorPremio;
  const deLaFactura = deEjemplo ? { vin: LECTURA_FACTURA.vin as string, motor: LECTURA_FACTURA.motor as string } : { vin: leida?.serial ?? "", motor: leida?.motor ?? "" };
  /** Lo que la factura trae y todavía no está escrito igual. */
  const porEscribir = {
    ...(deLaFactura.vin && deLaFactura.vin !== f5.vin.trim() ? { vin: deLaFactura.vin } : {}),
    ...(esMoto && deLaFactura.motor && deLaFactura.motor !== f5.motor.trim() ? { motor: deLaFactura.motor } : {}),
  };

  // ---- Siguiente
  const siguiente = () => {
    const e: Errores = {};
    if (!factura || factura.estado !== "lista") e.factura = "Sube la factura en PDF.";
    else if (otroNombre) e.factura = errorOtroNombre;
    const vin = f5.vin.trim();
    if (!vin) e.vin = esMoto ? "Escribe el número de chasis." : `Escribe el ${categoria === "Celulares" ? "IMEI" : "número de serie"}.`;
    else if (esMoto && vin.length !== LIMITES.vin) e.vin = `El chasis tiene ${LIMITES.vin} caracteres. Van ${vin.length}.`;
    if (esMoto && !f5.motor.trim()) e.motor = "Escribe el número de motor.";
    if (!chasis || chasis.estado !== "lista") e.chasis = esMoto ? "Agrega la foto del chasis." : "Agrega la foto del serial.";
    if (!propiedad || propiedad.estado !== "lista") e.propiedad = "Sube la prueba de propiedad.";
    setErrores(e);
    const primero = (["factura", "vin", "motor", "chasis", "propiedad"] as const).find((k) => e[k]);
    if (primero) return irA(primero);
    cambiar({ paso: Math.max(borrador.paso, 5) });
    void guardar();
    if (desde) router.back();
    // Una «Verificada por Clover» no lleva póliza.
    else router.push(reglas.porcentajes.sinPagoPrevio ? "/crear-rifa/resumen" : "/crear-rifa/poliza");
  };

  // ---- Corrección: la prueba que el equipo pidió cambiar. El serial se puede corregir sin otra foto.
  const pruebas = rifa.datos?.evidencias ?? [];
  const pedida = pruebas.find((x) => x.estado === "Por corregir")?.id;
  const observada = pedida === "serial" || pedida === "propiedad" ? pedida : "factura";
  const idObservada: IdDoc = observada === "serial" ? "chasis" : observada;
  const cargaObservada = f5.cargas[idObservada];
  const datosGuardados = pruebas.find((x) => x.id === "serial")?.datos ?? {};
  const claveSerial = "vin" in datosGuardados || rifa.datos?.premio.categoria === "Motos" ? "vin" : "imei" in datosGuardados ? "imei" : "serial";
  const camposSerial = observada !== "serial" ? [] : claveSerial === "vin" ? ["vin", "numero_motor"] : [claveSerial];
  const datoSerial = (k: string) => datosNuevos[k] ?? String(datosGuardados[k] ?? "");
  const cambiados = Object.fromEntries(camposSerial.filter((k) => datoSerial(k).trim() !== String(datosGuardados[k] ?? "")).map((k) => [k, datoSerial(k).trim()]));
  const serialMal = Object.entries(cambiados).some(([k, v]) => !v || (k === "vin" && v.length !== LIMITES.vin));
  const archivoSirve = nuevaFactura ? cargaObservada?.estado === "lista" : Object.keys(cambiados).length > 0;

  const reenviar = async () => {
    if (!rifaId) return;
    setEnviando(true);
    setErrorEnvio(null);
    try {
      const nuevo = nuevaFactura ? cargaObservada : undefined;
      await repo.corregirRifa(rifaId, observada, nuevo ? (nuevo.referencia ?? nuevo.nombre) : undefined, Object.keys(cambiados).length > 0 ? cambiados : undefined);
      router.replace({ pathname: "/rifa/[id]/revision", params: { id: rifaId, aviso: "correccion" } });
    } catch (e) {
      setErrorEnvio(e instanceof ErrorRepositorio && e.codigo !== "red" ? e.message : "No pudimos enviar la corrección. Lo que cambiaste sigue aquí.");
    } finally {
      setEnviando(false);
    }
  };

  const observacion = rifa.datos?.linea.find((h) => h.estado === "Con observaciones");
  const barraCorreccion = (
    <>
      <Texto nivel="pie" tono="secundario" centrado>
        {rifa.datos?.nivelGarantias === "verificada" ? "La revisamos otra vez y te avisamos." : "No tienes que pagar de nuevo."}
      </Texto>
      <Boton
        variante="compra"
        texto={errorEnvio ? "Intentar de nuevo" : "Reenviar a revisión"}
        bloque
        deshabilitado={!archivoSirve || serialMal}
        cargando={enviando}
        onPress={() => void reenviar()}
      />
    </>
  );

  const carga = (id: IdDoc, textoAgregar: string, extra: { etiquetaAgregar?: string; leyendo?: string | null; tituloLista?: string; detalleLista?: string } = {}) => {
    const a = f5.cargas[id];
    return (
      <Archivo
        // Una factura que se lee bien pero está a nombre de otro tampoco sirve: se dice en su tarjeta.
        archivo={id === "factura" && otroNombre && a ? { ...a, estado: "ilegible", mensaje: errorOtroNombre } : a}
        textoAgregar={textoAgregar}
        ayuda={textoArchivosPermitidos(PROPOSITO[id])}
        nombreAccesible={NOMBRE_ACCESIBLE[id]}
        onAgregar={() => agregar(id)}
        onCancelar={() => {
          cancelar.current[id]?.();
          ponerCarga(id, undefined);
          if (id === "chasis") cambiarF5({ serialLeido: null });
        }}
        onVer={a?.uri ? () => void Linking.openURL(a.uri ?? "").catch(() => undefined) : undefined}
        onCambiar={() => agregar(id)}
        error={errores[id] ?? null}
        {...extra}
      />
    );
  };

  const tarjetaFactura = (
    <TarjetaDocumento icono="factura" titulo="Factura de compra" detalle={`PDF a nombre de ${nombreRifador}`}>
      {carga("factura", "Subir PDF", {
        etiquetaAgregar: "Subir factura en PDF",
        leyendo: f5.lectura === "leyendo" ? "Subida. Leyendo los datos…" : null,
        ...(correccion && nuevaFactura && factura ? { detalleLista: `Factura nueva${factura.subida ? ` · subida hoy ${factura.subida}` : ""}` } : {}),
      })}
      {conLectura && !correccion && factura?.estado === "lista" && !otroNombre ? (
        <FranjaLectura estado={lectura} leido={leido} valorPremio={valorPremio} datos={datosLeidos()} onLeer={leer} onRevisar={() => setHojaLectura("leimos")} />
      ) : null}
    </TarjetaDocumento>
  );

  function datosLeidos(): DatoFactura[] {
    if (!deEjemplo) return leida ? datosDeFactura(leida, { titular: nombreRifador, premio: borrador?.premio.nombre ?? "", valorPremio, esMoto, serial: f5.vin, motor: f5.motor }) : [];
    const nombre = (borrador?.premio.nombre ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    const mismoArticulo = nombre.length > 0 && nombre.every((palabra) => productoLeido.toLowerCase().includes(palabra));
    const serial = f5.vin.trim();
    const motor = f5.motor.trim();
    return [
      { etiqueta: "Comprador", valor: nombreRifador, coincide: true, nota: "Coincide con tu cuenta" },
      ...(rifador?.nit ? [{ etiqueta: "NIT", valor: rifador.nit, coincide: true, nota: "Coincide" }] : []),
      { etiqueta: "Artículo", valor: productoLeido, coincide: mismoArticulo, nota: mismoArticulo ? "Coincide con el premio" : "Revisa que sea el mismo" },
      { etiqueta: "Valor", valor: formatearPesos(leido), coincide: leido === valorPremio, nota: leido === valorPremio ? "Coincide con el premio" : `En el premio escribiste ${formatearPesos(valorPremio)}` },
      {
        etiqueta: esMoto ? "Chasis" : "Serial",
        valor: LECTURA_FACTURA.vin,
        ...(serial ? { coincide: serial === LECTURA_FACTURA.vin, nota: serial === LECTURA_FACTURA.vin ? "Coincide" : `Escribiste ${serial}` } : { nota: "Lo escribimos por ti" }),
      },
      ...(esMoto
        ? [
            {
              etiqueta: "Motor",
              valor: LECTURA_FACTURA.motor,
              ...(motor ? { coincide: motor === LECTURA_FACTURA.motor, nota: motor === LECTURA_FACTURA.motor ? "Coincide" : `Escribiste ${motor}` } : { nota: "Lo escribimos por ti" }),
            },
          ]
        : []),
      { etiqueta: "Fecha", valor: formatearFecha(LECTURA_FACTURA.fecha) },
      { etiqueta: "Factura", valor: LECTURA_FACTURA.numero },
      { etiqueta: "Vendedor", valor: LECTURA_FACTURA.vendedor },
    ];
  }

  if (correccion) {
    return (
      <MarcoPaso
        paso={null}
        titulo="Corregir"
        sinGuardar
        barra={barraCorreccion}
        onAtras={() => (router.canGoBack() ? router.back() : router.replace({ pathname: "/rifa/[id]/revision", params: { id: rifaId ?? "" } }))}
        encima={aviso.nodo}
      >
        {errorEnvio ? (
          <Tarjeta style={{ flexDirection: "row", alignItems: "center", paddingVertical: espacio[3] }}>
            <Icono nombre="sin-red" tamano={20} color={claro.textoSecundario} />
            <Texto nivel="pieFuerte" style={{ flex: 1 }} accessibilityRole="alert">
              {errorEnvio}
            </Texto>
          </Tarjeta>
        ) : (
          <Tarjeta style={{ gap: espacio[2], padding: 18 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Icono nombre="alerta" tamano={24} color={claro.alertaTexto} />
              <Texto nivel="h2" accessibilityRole="header">
                Qué corregir
              </Texto>
            </View>
            <Texto>{[observacion?.nota ? conPunto(observacion.nota) : "", observada === "factura" ? "Sube el PDF original que te dio el vendedor, completo y legible." : ""].filter(Boolean).join(" ")}</Texto>
            <Texto nivel="pie" tono="secundario">
              Equipo de Clover{observacion ? ` · ${formatearFecha(observacion.fecha)}` : ""}
            </Texto>
          </Tarjeta>
        )}
        {observada === "factura" ? (
          tarjetaFactura
        ) : (
          <TarjetaDocumento
            icono={observada === "serial" ? "etiqueta" : "documento"}
            {...(observada === "serial" ? { dibujo: DIBUJO_SERIAL } : {})}
            titulo={observada === "serial" ? "Serial del premio" : "Prueba de propiedad"}
            detalle={observada === "serial" ? "Como está grabado en el premio" : "En PDF"}
          >
            {camposSerial.map((k) => (
              <Campo
                key={k}
                etiqueta={k === "vin" ? "Número de chasis" : k === "numero_motor" ? "Número de motor" : k === "imei" ? "IMEI" : "Número de serie"}
                value={datoSerial(k)}
                autoCapitalize="characters"
                maxLength={k === "vin" ? LIMITES.vin : 40}
                onChangeText={(t) => setDatosNuevos((d) => ({ ...d, [k]: k === "vin" ? t.replace(/[^0-9A-Za-z]/g, "").toUpperCase() : t.toUpperCase() }))}
                error={k === "vin" && cambiados.vin !== undefined && cambiados.vin.length !== LIMITES.vin ? `El chasis tiene ${LIMITES.vin} caracteres. Van ${cambiados.vin.length}.` : undefined}
              />
            ))}
            {carga(idObservada, observada === "serial" ? "Cambiar la foto" : "Subir PDF")}
          </TarjetaDocumento>
        )}
        <Seccion titulo="Sin cambios">
          <Lista>
            {observada === "factura" ? null : <Fila icono="factura" titulo="Factura de compra" detalle="Aprobada" derecha={<Icono nombre="check" tamano={20} color={claro.textoSecundario} />} chevron={false} />}
            {observada === "serial" ? null : <Fila izquierda={<CajaSerial />} titulo="Serial del premio" detalle="Aprobado" derecha={<Icono nombre="check" tamano={20} color={claro.textoSecundario} />} chevron={false} />}
            {observada === "propiedad" ? null : <Fila icono="documento" titulo="Prueba de propiedad" detalle="Aprobada" derecha={<Icono nombre="check" tamano={20} color={claro.textoSecundario} />} chevron={false} />}
          </Lista>
        </Seccion>
      </MarcoPaso>
    );
  }

  return (
    <MarcoPaso paso="evidencias" scrollRef={scroll} siguiente={{ texto: desde === "resumen" ? "Volver al resumen" : "Siguiente", onPress: siguiente }} encima={aviso.nodo}>
      <Encabezado titulo="Pruebas del premio" bajada="Con esto el equipo de Clover verifica, uno por uno, que el premio es nuevo y es tuyo." />

      <VistaConEtiqueta style={{ flexDirection: "row", alignItems: "center", gap: 10 }} accessible accessibilityLabel={`${listas} de 3 pruebas listas`}>
        <Texto nivel="h1">{listas} de 3</Texto>
        <Texto nivel="pie" tono="secundario">
          pruebas listas
        </Texto>
      </VistaConEtiqueta>

      <View onLayout={registrar("factura")} style={{ gap: espacio[3] }}>
        {tarjetaFactura}
        {otroNombre ? (
          <Texto nivel="pie" tono="secundario">
            Pídele al vendedor una factura a nombre de tu empresa. Sin eso no podemos revisar la rifa.
          </Texto>
        ) : null}
        {factura?.estado === "lista" && !otroNombre && lectura !== "ninguna" && lectura !== "leyendo" && lectura !== "no-pudo" && leido !== valorPremio ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <Boton compacto texto="Cambiar el premio" onPress={() => router.push({ pathname: "/crear-rifa/premio", params: { foco: "valor", desde: "evidencias" } })} />
            <Boton compacto variante="secundario" texto="Subir otra factura" onPress={() => agregar("factura")} />
          </View>
        ) : null}
      </View>

      <View onLayout={registrar("serial")}>
        <TarjetaDocumento icono="etiqueta" dibujo={DIBUJO_SERIAL} titulo="Serial del premio" detalle={esMoto ? "Como están grabados en la moto" : "Como está grabado en el premio"}>
          <View onLayout={registrar("vin", "serial")}>
            <Campo
              etiqueta={etiquetaSerial}
              placeholder={esMoto ? `${LIMITES.vin} caracteres` : "Como sale en la factura"}
              value={f5.vin}
              autoCapitalize="characters"
              maxLength={serialLargo || 40}
              onChangeText={(t) => {
                cambiarF5((d) => ({ vin: t.replace(/[^0-9A-Za-z]/g, "").toUpperCase(), facturaLeida: d.facturaLeida && sinCompararSerial(d.facturaLeida) }));
                setErrores((e) => ({ ...e, vin: undefined }));
              }}
              error={errores.vin}
              ayuda={notaDeSerial(f5.serialLeido, f5.vin)}
              accesorio={
                serialLargo ? (
                  <Texto nivel="rotulo" tono="secundario" accessibilityLabel={`${f5.vin.length} de ${serialLargo} caracteres`}>
                    {`${f5.vin.length}/${serialLargo}`}
                  </Texto>
                ) : undefined
              }
            />
          </View>
          {esMoto ? (
            <View onLayout={registrar("motor", "serial")}>
              <Campo
                etiqueta="Número de motor"
                placeholder="Como sale en la factura"
                value={f5.motor}
                autoCapitalize="characters"
                onChangeText={(t) => {
                  cambiarF5({ motor: t.toUpperCase() });
                  setErrores((e) => ({ ...e, motor: undefined }));
                }}
                error={errores.motor}
              />
            </View>
          ) : null}
          <View onLayout={registrar("chasis", "serial")}>{carga("chasis", esMoto ? "Agregar foto del chasis" : "Agregar foto del serial", { tituloLista: nombreFoto })}</View>
        </TarjetaDocumento>
      </View>

      <View onLayout={registrar("propiedad")}>
        <TarjetaDocumento icono="documento" titulo="Prueba de propiedad" detalle={esMoto ? "Tarjeta de propiedad o certificado, en PDF" : "Certificado del distribuidor o de tu contador, en PDF"}>
          {carga("propiedad", "Subir PDF", { etiquetaAgregar: "Subir prueba de propiedad en PDF" })}
        </TarjetaDocumento>
      </View>

      <Hoja visible={hoja !== null} onCerrar={() => setHoja(null)} titulo={nombreFoto}>
        <Lista suelta>
          <Fila icono="camara" titulo="Tomar la foto" detalle="Completo y sin reflejos" onPress={() => void tomarFoto()} />
          <Fila icono="imagen" titulo="Elegir de mis fotos" onPress={() => void elegirGaleria(destino)} />
          <Fila icono="documento" titulo="Elegir un archivo" detalle={textoArchivosPermitidos(PROPOSITO[destino]).replace(/\.$/, "")} onPress={() => void elegirArchivo(destino)} />
        </Lista>
        <Texto nivel="pie" tono="secundario" style={{ paddingVertical: espacio[3] }}>
          La factura y la prueba de propiedad solo se reciben en PDF.
        </Texto>
      </Hoja>

      <HojaLectura
        visible={hojaLectura === "leimos"}
        datos={datosLeidos()}
        deEjemplo={deEjemplo}
        confirmada={deEjemplo ? lectura === "confirmada" : !Object.keys(porEscribir).length}
        onCerrar={() => setHojaLectura(null)}
        onUsar={() => guardarLectura(deEjemplo ? deLaFactura : { vin: f5.vin, motor: f5.motor, ...porEscribir })}
        onCorregir={() => setHojaLectura("corregir")}
      />
      {hojaLectura === "corregir" ? (
        <HojaCorregir
          esMoto={esMoto}
          etiquetaSerial={etiquetaSerial}
          inicial={{ producto: productoLeido, valor: leido, vin: f5.vin || LECTURA_FACTURA.vin, motor: f5.motor || LECTURA_FACTURA.motor }}
          onCerrar={() => setHojaLectura(null)}
          onGuardar={(d) => {
            setProductoLeido(d.producto);
            setValorLeido(d.valor);
            guardarLectura({ vin: d.vin, motor: d.motor });
          }}
        />
      ) : null}

      <PantallaPermiso
        visible={previa !== null}
        icono={previa === "fotos" ? "imagen" : "camara"}
        titulo={previa === "fotos" ? `Elige la ${nombreFoto.toLowerCase()}` : `Toma la ${nombreFoto.toLowerCase()}`}
        texto={previa === "fotos" ? "Clover solo ve las que tú escojas. Tu celular te pedirá el permiso." : "Solo la usamos para revisar tu rifa. Tu celular te pedirá el permiso de la cámara."}
        puntos={previa === "fotos" ? ["Puedes dar acceso a unas pocas", "Lo cambias cuando quieras en Ajustes"] : ["Que el número salga completo y sin reflejos", "Lo cambias cuando quieras en Ajustes"]}
        onContinuar={() => void continuarPermiso()}
        segundo={{ texto: "Ahora no", onPress: () => setPrevia(null) }}
        onCerrar={() => setPrevia(null)}
      >
        {previa === "fotos" ? fotosPermiso.dialogo : camaraPermiso.dialogo}
      </PantallaPermiso>
      <PantallaPermiso
        visible={sinAcceso !== null}
        icono={sinAcceso === "fotos" ? "imagen" : "camara"}
        titulo={sinAcceso === "fotos" ? "Las fotos están desactivadas" : "La cámara está desactivada"}
        texto={sinAcceso === "fotos" ? "Actívalas en Ajustes, Clover, Fotos. También puedes tomar la foto o elegir un archivo." : "Actívala en Ajustes, Clover, Cámara. También puedes elegir una foto o un archivo."}
        segundo={{
          texto: "Elegir un archivo",
          onPress: () => {
            setSinAcceso(null);
            void elegirArchivo(destino);
          },
        }}
        onCerrar={() => setSinAcceso(null)}
      />

      <CamaraDocumento
        visible={camara}
        titulo={nombreFoto}
        onCancelar={() => setCamara(false)}
        onArchivo={() => {
          setCamara(false);
          void elegirArchivo(destino);
        }}
        onUsar={(f) => {
          setCamara(false);
          recibir(destino, f.nombre, f.bytes, f.uri, "image/jpeg");
        }}
      />
    </MarcoPaso>
  );
}

const DIBUJO_SERIAL = <IconoSorteo nombre="en-vivo" tamano={24} color={color.sobreEnergia} />;

const CajaSerial = () => <View style={estilos.cajaSerial}>{DIBUJO_SERIAL}</View>;

/** Franja gris del asistente dentro de la tarjeta de la factura: ofrece leerla, dice cómo va y qué encontró. */
function FranjaLectura({
  estado,
  datos,
  leido,
  valorPremio,
  onLeer,
  onRevisar,
}: {
  estado: ReturnType<typeof useDatosF5>["lectura"];
  datos: DatoFactura[];
  leido: number;
  valorPremio: number;
  onLeer: () => void;
  onRevisar: () => void;
}) {
  const [titulo, detalle, accion] = ((): [string, string, { texto: string; onPress: () => void } | null] => {
    if (estado === "ninguna") return ["Leer la factura con el asistente", "Opcional. Es inteligencia artificial", { texto: "Leer", onPress: onLeer }];
    if (estado === "leyendo") return ["Leyendo tu factura…", "Puedes seguir con lo demás", null];
    if (estado === "no-pudo") return ["No pudimos leer esta factura", "No es un error: el equipo la revisa igual. Escribe tú el serial.", { texto: "Reintentar", onPress: onLeer }];
    const r = resumenDeFactura(datos, leido, valorPremio);
    return [r.titulo, r.detalle, { texto: estado === "confirmada" ? "Ver" : "Revisar", onPress: onRevisar }];
  })();
  return (
    <View style={estilos.franja} accessibilityLiveRegion="polite">
      <SelloAsistente />
      <View style={{ flex: 1 }}>
        <Texto nivel="pieFuerte">{sinCortar(titulo)}</Texto>
        <Texto nivel="rotulo" tono="secundario">
          {sinCortar(detalle)}
        </Texto>
      </View>
      {accion ? (
        <View style={{ alignSelf: "center" }}>
          <Enlace onPress={accion.onPress} etiqueta={`${accion.texto}: ${titulo}`}>
            {accion.texto}
          </Enlace>
        </View>
      ) : null}
    </View>
  );
}

const SelloAsistente = () => (
  <View style={estilos.sello}>
    <Logo variante="simbolo" negativo ancho={16} />
  </View>
);

/** «Lo que leímos»: cada dato con lo que se pudo comparar. Nada se usa hasta tocar «Sí, usar estos datos». */
function HojaLectura({ visible, datos, deEjemplo, confirmada, onCerrar, onUsar, onCorregir }: { visible: boolean; deEjemplo: boolean; datos: DatoFactura[]; confirmada: boolean; onCerrar: () => void; onUsar: () => void; onCorregir: () => void }) {
  return (
    <Hoja
      visible={visible}
      onCerrar={onCerrar}
      titulo="Lo que leímos"
      accion={
        <View style={{ gap: 10 }}>
          <Boton texto={confirmada ? "Entendido" : "Sí, usar estos datos"} variante={confirmada ? "primario" : "compra"} bloque onPress={confirmada ? onCerrar : onUsar} />
          {deEjemplo ? <Boton texto="Corregir un dato" variante="secundario" bloque onPress={onCorregir} /> : null}
        </View>
      }
    >
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center", paddingBottom: espacio[2] }}>
        <SelloAsistente />
        <Texto nivel="pie" tono="secundario" style={{ flex: 1 }}>
          {deEjemplo ? "Lo leyó el asistente con inteligencia artificial. Puede equivocarse: revisa cada dato." : "Lo leímos en tu factura. Revisa cada dato: al final los confirma una persona de Clover."}
        </Texto>
      </View>
      {datos.map((d, i) => (
        <View key={d.etiqueta}>
          {i > 0 ? <Separador /> : null}
          <VistaConEtiqueta style={estilos.dato} accessible accessibilityLabel={`${d.etiqueta}: ${d.valor}.${d.nota ? ` ${d.nota}.` : ""}`}>
            <View style={{ flexShrink: 0, maxWidth: "46%" }}>
              <Texto>{d.etiqueta}</Texto>
              {d.nota ? (
                <Texto nivel="rotulo" tono={d.coincide === false ? "error" : "secundario"}>
                  {d.nota}
                </Texto>
              ) : null}
            </View>
            <Texto nivel="dato" style={{ flex: 1, textAlign: "right" }}>
              {d.valor}
            </Texto>
          </VistaConEtiqueta>
        </View>
      ))}
    </Hoja>
  );
}

interface DatosCorregidos {
  producto: string;
  valor: number;
  vin: string;
  motor: string;
}

/** «Corrige lo que haga falta»: ajusta lo que leyó el asistente y deja el serial escrito. */
function HojaCorregir({ inicial, esMoto, etiquetaSerial, onCerrar, onGuardar }: { inicial: DatosCorregidos; esMoto: boolean; etiquetaSerial: string; onCerrar: () => void; onGuardar: (d: DatosCorregidos) => void }) {
  const [d, setD] = useState(inicial);
  return (
    <Hoja visible onCerrar={onCerrar} titulo="Corrige lo que haga falta" accion={<Boton variante="compra" texto="Guardar los datos" bloque onPress={() => onGuardar({ ...d, producto: d.producto.trim() || inicial.producto, vin: d.vin.trim(), motor: d.motor.trim() })} />}>
      <View style={{ gap: espacio[4] }}>
        <Campo etiqueta="Artículo" value={d.producto} onChangeText={(t) => setD({ ...d, producto: t })} />
        <Campo etiqueta="Valor" prefijo="$" placeholder="0" keyboardType="number-pad" inputMode="numeric" value={d.valor ? agruparMiles(d.valor) : ""} onChangeText={(t) => setD({ ...d, valor: Number(t.replace(/\D/g, "")) })} />
        <Campo
          etiqueta={etiquetaSerial}
          value={d.vin}
          autoCapitalize="characters"
          maxLength={esMoto ? LIMITES.vin : 40}
          onChangeText={(t) => setD({ ...d, vin: t.replace(/[^0-9A-Za-z]/g, "").toUpperCase() })}
          accesorio={
            esMoto ? (
              <Texto nivel="rotulo" tono="secundario">
                {`${d.vin.length}/${LIMITES.vin}`}
              </Texto>
            ) : undefined
          }
        />
        {esMoto ? <Campo etiqueta="Número de motor" placeholder="Como sale en la factura" value={d.motor} autoCapitalize="characters" onChangeText={(t) => setD({ ...d, motor: t.toUpperCase() })} /> : null}
      </View>
    </Hoja>
  );
}

const estilos = StyleSheet.create({
  franja: { ...esquina.chica, borderTopRightRadius: esquina.chica.borderTopLeftRadius, flexDirection: "row", alignItems: "center", gap: 10, padding: espacio[3], paddingHorizontal: 14, backgroundColor: claro.pagina },
  sello: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: color.estructura },
  cajaSerial: { ...esquina.celda, width: 44, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: color.energia },
  dato: { flexDirection: "row", alignItems: "flex-start", gap: espacio[4], paddingVertical: espacio[3] },
});
