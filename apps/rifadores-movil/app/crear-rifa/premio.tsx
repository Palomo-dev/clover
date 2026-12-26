/**
 * R7 · Premio. Nombre, categoría, descripción, valor, fotos (3 a 8, la primera es la portada)
 * y video opcional. Fotos con el permiso de galería: pantalla previa → diálogo del sistema →
 * negado con «Abrir Ajustes» o tomar la foto con la cámara. En Android 13 o superior el selector del sistema no pide permiso.
 *
 * Variantes (`?variante=`): lleno, vacio, errores, hoja-categoria, hoja-no-rifar, hoja-agregar,
 * permiso-previa, permiso-dialogo, permiso-negado, acceso-limitado, subiendo, error-archivo, sin-cupo.
 */
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Image, Platform, Pressable, StyleSheet, View, useWindowDimensions, type ScrollViewInstance, type TextInputInstance } from "react-native";
import { agruparMiles, formatearFecha, mesEnPalabras, type CategoriaPremio } from "@clover/datos-rifadores";
import { Ilustracion } from "@clover/ui-movil";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useBorrador } from "@/estado/borrador";
import { usePermiso } from "@/permisos";
import { Boton, BotonIcono, CajaIcono, Campo, Cargando, Enlace, Etiqueta, Fila, FotoPremio, Hoja, Icono, Lista, Progreso, Tarjeta, Texto, dibujoCategoria } from "@/locales";
import { claro, color, esquina, espacio, margen, sombra } from "@/tema";
import { cambiarF5, leerF5, nuevoIdArchivo, reiniciarF5, subir as subirArchivo, useDatosF5, type ArchivoLocal } from "@/flujos/f5/almacen";
import { CampoSeleccion, Encabezado, ErrorCampo, HojaOpciones, MarcoPaso, Nota, PantallaPermiso, useIrAError } from "@/flujos/f5/componentes";
import { CATEGORIAS, LIMITES, MB, NO_SE_PUEDE_RIFAR, formatearDuracion, formatearTamano } from "@/flujos/f5/datos";
import { useParametrosF5, useSembrar } from "@/flujos/f5/variante";

const dibujoDe = (texto: string | null) => (texto === "Bicicletas y deporte" ? "deportes" : dibujoCategoria(texto ?? undefined));
const mensajeFotos = (n: number) => `Agrega al menos ${LIMITES.fotosMin} fotos.${n > 0 ? ` Llevas ${n}.` : ""}`;

type Errores = Partial<Record<"nombre" | "categoria" | "descripcion" | "valor" | "fotos" | "video", string>>;

/** El selector de fotos del sistema de Android 13 o superior no pide permiso. */
const sinPermisoDeGaleria = Platform.OS === "android" && typeof Platform.Version === "number" && Platform.Version >= 33;

export default function Premio() {
  const repo = useRepositorio();
  const { variante, desde, foco } = useParametrosF5();
  const campoValor = useRef<TextInputInstance | null>(null);
  const { borrador, reglas, hoy, cambiar, guardar } = useBorrador();
  const f5 = useDatosF5();
  const permiso = usePermiso("fotos", { texto: "Para agregar imágenes de tus premios." });
  const camara = usePermiso("camara");
  const inicio = useCarga((repo) => repo.obtenerInicio(), []);
  const rifador = useCarga((repo) => repo.obtenerRifador(), []).datos;
  const scroll = useRef<ScrollViewInstance | null>(null);
  const { registrar, irA } = useIrAError(scroll);

  const [errores, setErrores] = useState<Errores>({});
  const [hoja, setHoja] = useState<null | "categoria" | "no-rifar" | "agregar">(null);
  /** Lo que se iba a agregar cuando hubo que pedir el permiso. */
  const [agregando, setAgregando] = useState<"foto" | "video">("foto");
  const [previa, setPrevia] = useState(false);
  const [verNegado, setVerNegado] = useState(false);
  const [moviendo, setMoviendo] = useState<number | null>(null);
  const [sinCupoForzado, setSinCupoForzado] = useState(false);

  useSembrar(variante, ({ ejemplo, cambiar: c }) => {
    const vacio = () => {
      reiniciarF5();
      c({ premio: {}, paso: 1 });
    };
    switch (variante) {
      case "vacio":
        return vacio();
      case "errores":
        vacio();
        setErrores({
          nombre: "Escribe el nombre del premio.",
          categoria: "Elige una categoría.",
          descripcion: "Cuenta qué incluye el premio.",
          valor: "Escribe el valor del premio.",
          fotos: mensajeFotos(0),
        });
        return;
      case "hoja-categoria":
        ejemplo();
        return setHoja("categoria");
      case "hoja-no-rifar":
        ejemplo();
        return setHoja("no-rifar");
      case "hoja-agregar":
        ejemplo();
        return setHoja("agregar");
      case "permiso-previa":
        vacio();
        return setPrevia(true);
      case "permiso-dialogo":
        vacio();
        setPrevia(true);
        void permiso.pedir().then(() => setPrevia(false));
        return;
      case "permiso-negado":
        vacio();
        return setVerNegado(true);
      case "acceso-limitado":
        ejemplo();
        return cambiarF5((d) => ({ fotos: d.fotos.slice(0, 3), accesoLimitado: true }));
      case "subiendo":
        ejemplo();
        return cambiarF5((d) => ({ fotos: d.fotos.map((f, i) => (i === 4 ? { ...f, estado: "subiendo", progreso: 62 } : f)) }));
      case "error-archivo":
        ejemplo();
        cambiarF5((d) => ({ fotos: d.fotos.map((f, i) => (i === 3 ? { ...f, bytes: 14.2 * MB, estado: "error-tamano", progreso: 0 } : f)) }));
        return setErrores({ fotos: "Foto 4: pesa 14,2 MB. Súbela de hasta 10 MB." });
      case "sin-cupo":
        ejemplo();
        return setSinCupoForzado(true);
      default:
        ejemplo();
    }
  });

  // «Cambiar el valor del premio» desde R8 llega con el campo de valor enfocado.
  useEffect(() => {
    if (foco !== "valor") return;
    const t = setTimeout(() => {
      irA("valor");
      campoValor.current?.focus();
    }, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foco]);

  // Las fotos listas cuentan en el borrador al pasar de paso (el paquete guarda la cantidad, no los archivos).
  const listas = f5.fotos.filter((f) => f.estado === "lista").length;
  const conVideo = f5.video?.estado === "lista";
  const fotosRef = f5.fotos.flatMap((f) => (f.estado === "lista" && f.referencia ? [f.referencia] : []));
  const videoRef = conVideo ? f5.video?.referencia : undefined;
  const referencias = { ...(fotosRef.length ? { fotosRef } : {}), ...(videoRef ? { videoRef } : {}) };

  if (!borrador || !reglas) {
    return (
      <MarcoPaso paso={1} scrollRef={scroll}>
        <Cargando />
      </MarcoPaso>
    );
  }

  const premio = borrador.premio;
  const cambiarPremio = (c: Partial<typeof premio>) => {
    cambiar({ premio: { ...premio, ...c } });
    const claves = Object.keys(c) as (keyof Errores)[];
    if (claves.some((k) => errores[k])) setErrores((e) => ({ ...e, ...Object.fromEntries(claves.map((k) => [k, undefined])) }));
  };
  const categoriaTexto =
    f5.categoriaTexto ?? (premio.categoria ? (CATEGORIAS.find((c) => c.valor === premio.categoria)?.texto ?? premio.categoria) : null);
  const negado = !sinPermisoDeGaleria && permiso.estado === "negado";

  // ---- Cupo
  const mes = mesEnPalabras(hoy);
  const maximo = reglas.rifasPorMes;
  const cupo = inicio.datos?.cupo;
  const sinCupo = sinCupoForzado || Boolean(cupo && cupo.usadas >= cupo.maximo);
  const [a, m] = hoy.split("-").map(Number) as [number, number];
  const proxima = cupo?.proximaFecha ?? `${m === 12 ? a + 1 : a}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01`;

  // ---- Fotos y video
  const quitarFoto = (id: string) => cambiarF5((d) => ({ fotos: d.fotos.filter((f) => f.id !== id) }));
  const moverFoto = (de: number, a2: number) =>
    cambiarF5((d) => {
      const fotos = [...d.fotos];
      const [f] = fotos.splice(de, 1);
      if (f) fotos.splice(Math.max(0, Math.min(fotos.length, a2)), 0, f);
      return { fotos };
    });

  const subir = (archivo: ArchivoLocal, tipo: "foto" | "video", mime?: string | null) => {
    const enLista = { ...archivo, estado: "subiendo" as const, progreso: 0 };
    if (tipo === "foto") cambiarF5((d) => ({ fotos: [...d.fotos, enLista] }));
    else cambiarF5({ video: enLista });
    subirArchivo(repo, tipo === "foto" ? "foto_premio" : "video_premio", archivo, mime, (cambio) => {
      if (cambio.mensaje) setErrores((e) => ({ ...e, [tipo === "foto" ? "fotos" : "video"]: cambio.mensaje }));
      const nuevo = (x: ArchivoLocal): ArchivoLocal => ({ ...x, ...cambio });
      if (tipo === "foto") cambiarF5((d) => ({ fotos: d.fotos.map((x) => (x.id === archivo.id ? nuevo(x) : x)) }));
      else cambiarF5((d) => ({ video: d.video && d.video.id === archivo.id ? nuevo(d.video) : d.video }));
    });
  };

  const elegirDeGaleria = async (tipo: "foto" | "video") => {
    const libres = LIMITES.fotosMax - leerF5().fotos.length;
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: tipo === "foto" ? ["images"] : ["videos"],
      allowsMultipleSelection: tipo === "foto",
      selectionLimit: tipo === "foto" ? Math.max(1, libres) : 1,
      quality: 1,
    });
    if (!r.canceled) recibir(r.assets.slice(0, tipo === "foto" ? libres : 1), tipo);
  };

  const tomarFoto = async () => {
    setHoja(null);
    setVerNegado(false);
    if ((await camara.pedir()) !== "concedido") return setErrores((e) => ({ ...e, fotos: "La cámara está desactivada. Actívala en Ajustes o elige una foto." }));
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1 });
    if (!r.canceled) recibir(r.assets, "foto");
  };

  const recibir = (assets: ImagePicker.ImagePickerAsset[], tipo: "foto" | "video") => {
    for (const asset of assets) {
      const nombre = asset.fileName ?? asset.uri.split("/").pop() ?? (tipo === "foto" ? "foto.jpg" : "video.mp4");
      const bytes = asset.fileSize ?? 0;
      const base: ArchivoLocal = { id: nuevoIdArchivo(), nombre, bytes, uri: asset.uri, estado: "lista", progreso: 0 };
      if (tipo === "foto") {
        const numero = leerF5().fotos.length + 1;
        const esFoto = /image\/(jpe?g|png)/i.test(asset.mimeType ?? "") || /\.(jpe?g|png)$/i.test(nombre);
        if (!esFoto) {
          cambiarF5((d) => ({ fotos: [...d.fotos, { ...base, estado: "error-formato" }] }));
          setErrores((e) => ({ ...e, fotos: `Foto ${numero}: no es JPG ni PNG. Elige otra.` }));
          continue;
        }
        if (bytes > LIMITES.fotoMB * MB) {
          cambiarF5((d) => ({ fotos: [...d.fotos, { ...base, estado: "error-tamano" }] }));
          setErrores((e) => ({ ...e, fotos: `Foto ${numero}: pesa ${formatearTamano(bytes)}. Súbela de hasta ${LIMITES.fotoMB} MB.` }));
          continue;
        }
        setErrores((e) => ({ ...e, fotos: undefined }));
        subir(base, "foto", asset.mimeType);
      } else {
        const segundos = (asset.duration ?? 0) / 1000;
        if (segundos > LIMITES.videoSegundos) {
          setErrores((e) => ({ ...e, video: `El video dura ${formatearDuracion(segundos)}. Súbelo de hasta ${LIMITES.videoSegundos} segundos.` }));
          continue;
        }
        if (asset.width > asset.height) {
          setErrores((e) => ({ ...e, video: "El video debe ser vertical." }));
          continue;
        }
        setErrores((e) => ({ ...e, video: undefined }));
        subir({ ...base, duracion: segundos }, "video", asset.mimeType);
      }
    }
  };

  /** Primero el permiso (pantalla propia y diálogo del sistema); con acceso, el selector del sistema. */
  const pedirGaleria = async (tipo: "foto" | "video") => {
    setHoja(null);
    setAgregando(tipo);
    if (sinPermisoDeGaleria || permiso.estado === "concedido") return elegirDeGaleria(tipo);
    if (permiso.estado === "sin-pedir") return setPrevia(true);
    // Pudo activarlo en Ajustes: en el celular se vuelve a consultar antes de decir que no.
    if (Platform.OS !== "web" && (await permiso.pedir()) === "concedido") return elegirDeGaleria(tipo);
    setVerNegado(true);
  };

  const continuarPermiso = async () => {
    const e = await permiso.pedir();
    setPrevia(false);
    if (e === "concedido") return elegirDeGaleria(agregando);
    setVerNegado(true);
  };

  // ---- Siguiente
  const siguiente = () => {
    const e: Errores = {};
    if (!premio.nombre?.trim()) e.nombre = "Escribe el nombre del premio.";
    if (!premio.categoria) e.categoria = "Elige una categoría.";
    if (!premio.descripcion?.trim()) e.descripcion = "Cuenta qué incluye el premio.";
    if (!premio.valor) e.valor = "Escribe el valor del premio.";
    if (listas < LIMITES.fotosMin) e.fotos = mensajeFotos(listas);
    setErrores(e);
    const primero = (["fotos", "nombre", "categoria", "valor", "descripcion"] as const).find((k) => e[k]);
    if (primero) return irA(primero);
    cambiar({ paso: Math.max(borrador.paso, 2), premio: { ...premio, fotos: listas, tieneVideo: conVideo, ...referencias } });
    void guardar();
    if (desde) router.back();
    else router.push("/crear-rifa/numeros");
  };

  return (
    <MarcoPaso paso={1} scrollRef={scroll} siguiente={{ texto: desde === "resumen" ? "Volver al resumen" : "Siguiente", onPress: siguiente }}>
      <Encabezado titulo="¿Qué vas a rifar?" bajada="Así lo verán quienes te compran." />

      {sinCupo ? (
        <Tarjeta style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <CajaIcono icono="fecha" />
          <View style={{ flex: 1 }} accessibilityRole="alert">
            <Texto nivel="h3">
              Ya creaste {maximo} rifas en {mes}
            </Texto>
            <Texto nivel="pie" tono="secundario">
              Déjala lista como borrador y envíala desde el {formatearFecha(proxima)}.
            </Texto>
          </View>
        </Tarjeta>
      ) : null}

      <View onLayout={registrar("fotos")} style={{ gap: espacio[2] }}>
        <Fotos
          fotos={f5.fotos}
          categoria={categoriaTexto}
          moviendo={moviendo}
          conError={Boolean(errores.fotos) && f5.fotos.length === 0}
          onAgregar={() => setHoja("agregar")}
          onQuitar={(id) => {
            quitarFoto(id);
            setErrores((e) => ({ ...e, fotos: undefined }));
          }}
          onMantener={setMoviendo}
          onTocar={(i) => {
            if (moviendo !== null && moviendo !== i) moverFoto(moviendo, i);
            setMoviendo(null);
          }}
          onMover={moverFoto}
        />
        {f5.fotos.length > 0 ? (
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: espacio[3], marginTop: 2 }}>
            <Texto nivel="rotulo" tono="secundario">
              {f5.fotos.length} de {LIMITES.fotosMax} fotos · mínimo {LIMITES.fotosMin}
            </Texto>
            <Texto nivel="rotulo" tono="secundario" accessibilityLiveRegion="polite">
              {moviendo === null ? "Mantén una para moverla" : "Toca el lugar donde va"}
            </Texto>
          </View>
        ) : null}
        {errores.fotos ? <ErrorCampo texto={errores.fotos} /> : null}
        {f5.accesoLimitado && !negado ? (
          <Tarjeta style={{ flexDirection: "row", alignItems: "center", paddingVertical: espacio[3], marginTop: espacio[2] }}>
            <Icono nombre="imagen" tamano={20} color={claro.textoSecundario} />
            <Texto nivel="pieFuerte" style={{ flex: 1 }}>
              Clover solo ve las fotos que elegiste.
            </Texto>
            <View style={{ alignSelf: "center" }}>
              <Enlace onPress={() => void elegirDeGaleria("foto")}>Elegir más</Enlace>
            </View>
          </Tarjeta>
        ) : null}
      </View>

      <View onLayout={registrar("nombre")}>
        <Campo
          etiqueta="Nombre del premio"
          placeholder="Marca, modelo y año"
          value={premio.nombre ?? ""}
          onChangeText={(t) => cambiarPremio({ nombre: t.slice(0, LIMITES.nombreMax) })}
          maxLength={LIMITES.nombreMax}
          ayuda="Sin precios ni promesas."
          error={errores.nombre}
          accesorio={<Contador cuenta={premio.nombre?.length ?? 0} maximo={LIMITES.nombreMax} />}
        />
      </View>

      <View onLayout={registrar("categoria")}>
        <CampoSeleccion etiqueta="Categoría" valor={categoriaTexto} vacio="Elige una" error={errores.categoria} onPress={() => setHoja("categoria")} />
      </View>

      <View onLayout={registrar("valor")}>
        <Campo
          ref={campoValor}
          etiqueta="Valor del premio"
          prefijo="$"
          placeholder="0"
          keyboardType="number-pad"
          inputMode="numeric"
          value={premio.valor ? agruparMiles(premio.valor) : ""}
          onChangeText={(t) => {
            const n = Number(t.replace(/\D/g, ""));
            cambiarPremio({ valor: n > 0 ? n : undefined });
          }}
          ayuda="El valor de la factura, con IVA. Con él revisamos que alcance para tu rifa."
          error={errores.valor}
        />
      </View>

      <View onLayout={registrar("descripcion")} style={{ gap: espacio[3] }}>
        <Campo
          etiqueta="Descripción"
          placeholder="Qué incluye, estado y color"
          value={premio.descripcion ?? ""}
          onChangeText={(t) => cambiarPremio({ descripcion: t.slice(0, LIMITES.descripcionMax) })}
          maxLength={LIMITES.descripcionMax}
          multiline
          numberOfLines={4}
          error={errores.descripcion}
        />
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Enlace etiqueta="Redactar con el asistente de Clover, inteligencia artificial" onPress={() => router.push({ pathname: "/mensajes/asistente", params: { contexto: "rifa" } })}>
            Redactar con el asistente
          </Enlace>
          <Contador cuenta={premio.descripcion?.length ?? 0} maximo={LIMITES.descripcionMax} />
        </View>
      </View>

      <View style={{ gap: espacio[2] }}>
        <TarjetaVideo video={f5.video} onAgregar={() => void pedirGaleria("video")} onQuitar={() => cambiarF5({ video: null })} />
        {errores.video ? <ErrorCampo texto={errores.video} /> : null}
        {f5.video ? (
          <Texto nivel="rotulo" tono="secundario">
            Va en la ficha de la rifa. Los videos para Descubrir se suben aparte, cuando esté en venta.
          </Texto>
        ) : null}
      </View>

      <View style={{ gap: espacio[2] }}>
        <Texto nivel="h3">Reglas del premio</Texto>
        <Texto nivel="pie" tono="secundario">
          Nuevo, sin uso y con factura a nombre de {rifador?.nombre ?? "tu empresa"}
          {rifador?.nombre.endsWith(".") ? "" : "."}
        </Texto>
        <Enlace onPress={() => setHoja("no-rifar")}>Qué no se puede rifar</Enlace>
      </View>

      {sinCupo ? null : <Nota texto={`Al enviarla a revisión, usas 1 de tus ${maximo} rifas de ${mes}.`} />}

      <HojaOpciones
        visible={hoja === "categoria"}
        onCerrar={() => setHoja(null)}
        titulo="Categoría"
        opciones={CATEGORIAS.map((c) => ({ valor: c.valor, texto: c.texto, clave: c.texto, izquierda: <Dibujo categoria={c.texto} tamano={32} /> }))}
        elegida={categoriaTexto}
        onElegir={(o) => {
          cambiarF5({ categoriaTexto: o.texto });
          cambiarPremio({ categoria: o.valor as CategoriaPremio });
          setHoja(null);
        }}
        pie={
          <View style={{ paddingVertical: espacio[3] }}>
            <Enlace onPress={() => setHoja("no-rifar")}>Qué no se puede rifar</Enlace>
          </View>
        }
      />

      <Hoja
        visible={hoja === "no-rifar"}
        onCerrar={() => setHoja(null)}
        titulo="No se puede rifar"
        accion={
          <View style={{ gap: espacio[4], paddingBottom: espacio[2] }}>
            <Boton texto="Entendido" bloque onPress={() => setHoja(null)} />
            <Enlace
              centrado
              onPress={() => {
                setHoja(null);
                router.push("/mensajes");
              }}
            >
              Escribir a soporte
            </Enlace>
          </View>
        }
      >
        <View style={{ gap: 14 }}>
          {NO_SE_PUEDE_RIFAR.map((t) => (
            <View key={t} style={{ flexDirection: "row", gap: espacio[3] }}>
              <Icono nombre="cerrar" tamano={20} color={claro.alertaTexto} />
              <Texto style={{ flex: 1 }}>{t}</Texto>
            </View>
          ))}
          <Texto nivel="pie" tono="secundario">
            Si tu premio no encaja en ninguna categoría, escríbenos antes de crear la rifa.
          </Texto>
        </View>
      </Hoja>

      <Hoja visible={hoja === "agregar"} onCerrar={() => setHoja(null)} titulo="Agregar">
        <Lista suelta>
          <Fila icono="camara" titulo="Tomar una foto" onPress={() => void tomarFoto()} />
          <Fila icono="imagen" titulo="Elegir de mis fotos" detalle={`JPG o PNG hasta ${LIMITES.fotoMB} MB`} onPress={() => void pedirGaleria("foto")} />
          <Fila icono="video" titulo={f5.video ? "Cambiar el video" : "Agregar un video"} detalle={`MP4 o MOV, vertical, hasta ${LIMITES.videoSegundos} s`} onPress={() => void pedirGaleria("video")} />
        </Lista>
      </Hoja>

      <PantallaPermiso
        visible={previa}
        icono="imagen"
        titulo="Elige las fotos de tu premio"
        texto="Clover solo ve las que tú escojas. Tu celular te pedirá el permiso."
        puntos={["Puedes dar acceso a unas pocas", "Lo cambias cuando quieras en Ajustes"]}
        onContinuar={() => void continuarPermiso()}
        segundo={{ texto: "Ahora no", onPress: () => setPrevia(false) }}
        onCerrar={() => setPrevia(false)}
      >
        {permiso.dialogo}
      </PantallaPermiso>
      <PantallaPermiso
        visible={verNegado}
        icono="imagen"
        titulo="Las fotos están desactivadas"
        texto="Actívalas en Ajustes, Clover, Fotos. Al volver sigues donde ibas."
        puntos={["También puedes tomar la foto aquí mismo"]}
        segundo={{ texto: "Tomar una foto", onPress: () => void tomarFoto() }}
        onCerrar={() => setVerNegado(false)}
      />
      {previa ? null : permiso.dialogo}
      {camara.dialogo}
    </MarcoPaso>
  );
}

function Contador({ cuenta, maximo }: { cuenta: number; maximo: number }) {
  return (
    <Texto nivel="rotulo" tono="secundario" accessibilityLabel={`${cuenta} de ${maximo} caracteres`}>
      {`${cuenta}/${maximo}`}
    </Texto>
  );
}

function Dibujo({ categoria, tamano }: { categoria: string | null; tamano: number }) {
  const dibujo = dibujoDe(categoria);
  return dibujo ? <Ilustracion categoria={dibujo} tamano={tamano} /> : <Icono nombre="premio" tamano={24} color={claro.textoSecundario} />;
}

interface PropsFotos {
  fotos: ArchivoLocal[];
  categoria: string | null;
  moviendo: number | null;
  conError: boolean;
  onAgregar: () => void;
  onQuitar: (id: string) => void;
  onMantener: (i: number) => void;
  onTocar: (i: number) => void;
  onMover: (de: number, a: number) => void;
}

/** La portada en grande y las demás en una rejilla de cinco, con «+» al final. Vacía, el bloque Menta que las pide. */
function Fotos({ fotos, categoria, moviendo, conError, onAgregar, onQuitar, onMantener, onTocar, onMover }: PropsFotos) {
  const { width } = useWindowDimensions();
  const lado = { width: Math.floor((width - margen * 2 - espacio[2] * 4) / 5) };
  if (fotos.length === 0) {
    return (
      <Pressable
        onPress={onAgregar}
        accessibilityRole="button"
        accessibilityLabel="Agrega fotos de tu premio. De 3 a 8. La primera es la portada."
        style={[estilos.vacia, conError ? { borderWidth: 2, borderColor: color.alerta } : null]}
      >
        <View style={estilos.cajaCamara}>
          <Icono nombre="camara" tamano={32} color={color.sobreEnergia} />
        </View>
        <Texto nivel="h3" tono="verde" centrado style={{ marginTop: espacio[4] }}>
          Agrega fotos de tu premio
        </Texto>
        <Texto nivel="pie" tono="verde" centrado>
          De {LIMITES.fotosMin} a {LIMITES.fotosMax}. La primera es la portada.
        </Texto>
      </Pressable>
    );
  }
  const foto = (f: ArchivoLocal, i: number) => {
    const portada = i === 0;
    const subiendo = f.estado === "subiendo";
    const mala = f.estado.startsWith("error");
    const sobre = subiendo ? `${f.progreso} %` : f.estado === "error-tamano" ? formatearTamano(f.bytes) : mala ? "No sirve" : null;
    return (
      <Pressable
        key={f.id}
        onLongPress={() => onMantener(i)}
        onPress={() => onTocar(i)}
        accessibilityRole="imagebutton"
        accessibilityLabel={subiendo ? `Subiendo foto ${i + 1}, ${f.progreso} %` : `Foto ${i + 1}${portada ? ", portada" : ""}${mala ? ", no sirve" : ""}${moviendo === i ? ", lista para mover" : ""}`}
        accessibilityHint="Mantén presionada para moverla."
        accessibilityActions={[
          { name: "antes", label: "Mover antes" },
          { name: "despues", label: "Mover después" },
        ]}
        onAccessibilityAction={(e) => onMover(i, e.nativeEvent.actionName === "antes" ? i - 1 : i + 1)}
        style={portada ? estilos.portada : [estilos.mini, lado]}
      >
        {portada && !f.uri ? (
          <FotoPremio categoria={dibujoDe(categoria)} style={estilos.marcador} />
        ) : f.uri ? (
          <Image source={{ uri: f.uri }} resizeMode="cover" style={StyleSheet.absoluteFill} />
        ) : (
          <Dibujo categoria={categoria} tamano={40} />
        )}
        {sobre ? (
          <>
            <View style={[StyleSheet.absoluteFill, { backgroundColor: color.estructura, opacity: 0.62 }]} />
            <Texto nivel="rotulo" mono tono="sobreTinta">
              {sobre}
            </Texto>
          </>
        ) : null}
        {mala || moviendo === i ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, portada ? esquina.tarjeta : esquina.chica, { borderWidth: 2, borderColor: mala ? color.alerta : claro.accion }]} /> : null}
        {portada && !sobre ? <Etiqueta texto="Portada" style={estilos.etiqueta} /> : null}
        <Pressable onPress={() => onQuitar(f.id)} accessibilityRole="button" accessibilityLabel={`Quitar foto ${i + 1}`} hitSlop={portada ? 10 : 6} style={portada ? estilos.quitarGrande : estilos.quitar}>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: color.estructura, opacity: 0.72, borderRadius: 14 }]} />
          <View>
            <Icono nombre="cerrar" tamano={16} color={color.lienzo} />
          </View>
        </Pressable>
      </Pressable>
    );
  };
  const [primera, ...resto] = fotos;
  return (
    <>
      {primera ? foto(primera, 0) : null}
      <View style={estilos.rejilla}>
        {resto.map((f, k) => foto(f, k + 1))}
        {fotos.length < LIMITES.fotosMax ? (
          <Pressable onPress={onAgregar} accessibilityRole="button" accessibilityLabel="Agregar" style={[estilos.mini, lado, { backgroundColor: color.energia }]}>
            <Icono nombre="mas" tamano={24} color={color.sobreEnergia} />
          </Pressable>
        ) : null}
      </View>
    </>
  );
}

function TarjetaVideo({ video, onAgregar, onQuitar }: { video: ArchivoLocal | null; onAgregar: () => void; onQuitar: () => void }) {
  if (!video) {
    return (
      <Tarjeta onPress={onAgregar} etiqueta="Agregar un video. Opcional." style={estilos.video}>
        <CajaIcono icono="video" />
        <View style={{ flex: 1 }}>
          <Texto nivel="cuerpoFuerte">Agregar un video</Texto>
          <Texto nivel="pie" tono="secundario">
            Opcional. Vertical, hasta {LIMITES.videoSegundos} segundos
          </Texto>
        </View>
        <Icono nombre="mas" tamano={24} color={claro.textoTerciario} />
      </Tarjeta>
    );
  }
  const subiendo = video.estado === "subiendo";
  return (
    <Tarjeta style={estilos.video}>
      <CajaIcono icono="video" />
      <View style={{ flex: 1, gap: 2 }}>
        <Texto nivel="cuerpoFuerte" numberOfLines={1}>
          {video.nombre}
        </Texto>
        {subiendo ? (
          <Progreso fina valor={video.progreso} texto={`Subiendo… ${video.progreso} %`} etiqueta={`Subiendo video, ${video.progreso} %`} />
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
            <Texto nivel="pie" tono="secundario">
              {formatearDuracion(video.duracion ?? 0)} · {formatearTamano(video.bytes)}
            </Texto>
            <Enlace onPress={onAgregar} etiqueta="Cambiar video">
              Cambiar
            </Enlace>
          </View>
        )}
      </View>
      {subiendo ? null : <BotonIcono icono="eliminar" etiqueta="Quitar video" onPress={onQuitar} />}
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  vacia: { ...esquina.tarjeta, height: 236, alignItems: "center", justifyContent: "center", backgroundColor: color.energia, padding: espacio[4] },
  cajaCamara: { ...esquina.chica, width: 64, height: 64, alignItems: "center", justifyContent: "center", backgroundColor: color.lienzo },
  portada: { ...esquina.tarjeta, height: 236, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: claro.superficieHundida },
  marcador: { position: "absolute", top: 0, left: 0, width: "100%", height: 236, borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  etiqueta: { position: "absolute", left: espacio[3], bottom: espacio[3], backgroundColor: color.lienzo },
  rejilla: { flexDirection: "row", flexWrap: "wrap", gap: espacio[2] },
  mini: { ...esquina.chica, ...sombra.tarjeta, height: 78, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: color.lienzo },
  quitarGrande: { position: "absolute", top: espacio[2], right: espacio[2], width: 28, height: 28, alignItems: "center", justifyContent: "center" },
  quitar: { position: "absolute", top: 4, right: 4, width: 22, height: 22, alignItems: "center", justifyContent: "center" },
  video: { flexDirection: "row", alignItems: "center", gap: 14 },
});
