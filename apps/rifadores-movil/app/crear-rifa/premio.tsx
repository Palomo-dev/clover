/**
 * R7 · Premio. Nombre, categoría, descripción, valor, fotos (3 a 8, la primera es la portada)
 * y video opcional. Fotos con el permiso de galería: pantalla previa → diálogo del sistema →
 * negado con «Abrir Ajustes». En Android 13 o superior el selector del sistema no pide permiso.
 *
 * Variantes (`?variante=`): lleno, vacio, errores, hoja-categoria, hoja-no-rifar, hoja-agregar,
 * permiso-previa, permiso-dialogo, permiso-negado, acceso-limitado, subiendo, error-archivo, sin-cupo.
 */
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Image, Linking, Platform, Pressable, StyleSheet, View, type ScrollViewInstance, type TextInputInstance } from "react-native";
import { agruparMiles, formatearFecha, mesEnPalabras, type CategoriaPremio } from "@clover/datos-rifadores";
import { useCarga } from "@/datos/repositorio";
import { useBorrador } from "@/estado/borrador";
import { usePermiso } from "@/permisos";
import { Boton, BotonIcono, Campo, Cargando, Hoja, Icono, Tarjeta, Texto } from "@/locales";
import { claro, color, esquina, espacio } from "@/tema";
import { archivoLista, cambiarF5, leerF5, nuevoIdArchivo, reiniciarF5, simularSubida, useDatosF5, type ArchivoLocal } from "@/flujos/f5/almacen";
import {
  CampoSeleccion,
  Encabezado,
  Enlace,
  ErrorCampo,
  HojaOpciones,
  LineaIcono,
  MarcoPaso,
  PantallaPermiso,
  useIrAError,
} from "@/flujos/f5/componentes";
import { CATEGORIAS, LIMITES, MB, NO_SE_PUEDE_RIFAR, formatearDuracion, formatearTamano } from "@/flujos/f5/datos";
import { useParametrosF5, useSembrar } from "@/flujos/f5/variante";

type Errores = Partial<Record<"nombre" | "categoria" | "descripcion" | "valor" | "fotos" | "video", string>>;

/** El selector de fotos del sistema de Android 13 o superior no pide permiso. */
const sinPermisoDeGaleria = Platform.OS === "android" && typeof Platform.Version === "number" && Platform.Version >= 33;

export default function Premio() {
  const { variante, desde, foco } = useParametrosF5();
  const campoValor = useRef<TextInputInstance | null>(null);
  const { borrador, reglas, hoy, cambiar, guardar } = useBorrador();
  const f5 = useDatosF5();
  const permiso = usePermiso("fotos");
  const inicio = useCarga((repo) => repo.obtenerInicio(), []);
  const rifador = useCarga((repo) => repo.obtenerRifador(), []).datos;
  const scroll = useRef<ScrollViewInstance | null>(null);
  const { registrar, irA } = useIrAError(scroll);

  const [errores, setErrores] = useState<Errores>({});
  const [hoja, setHoja] = useState<null | "categoria" | "no-rifar" | "agregar">(null);
  const [agregando, setAgregando] = useState<"foto" | "video">("foto");
  const [previa, setPrevia] = useState(false);
  const [negadoForzado, setNegadoForzado] = useState(false);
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
        cambiarF5({ fotos: [archivoLista("foto-1.jpg", 2 * MB), archivoLista("foto-2.jpg", 2 * MB)] });
        setErrores({
          nombre: "Escribe el nombre del premio.",
          categoria: "Elige una categoría.",
          descripcion: "Escribe una descripción del premio.",
          valor: "Escribe el valor del premio.",
          fotos: "Sube al menos 3 fotos del premio. Llevas 2.",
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
        return setNegadoForzado(true);
      case "acceso-limitado":
        ejemplo();
        return cambiarF5({ accesoLimitado: true });
      case "subiendo":
        ejemplo();
        return cambiarF5((d) => ({ fotos: [...d.fotos, { ...archivoLista("foto-6.jpg", 3 * MB), estado: "subiendo", progreso: 62 }] }));
      case "error-archivo":
        ejemplo();
        cambiarF5((d) => ({ fotos: [...d.fotos, { ...archivoLista("foto-6.jpg", 14.2 * MB), estado: "error-tamano", progreso: 0 }] }));
        return setErrores({ fotos: "La foto pesa 14,2 MB. Súbela de hasta 10 MB." });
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

  if (!borrador || !reglas) {
    return (
      <MarcoPaso paso={1}>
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
  const negado = negadoForzado || (!sinPermisoDeGaleria && permiso.estado === "negado");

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

  const subir = (archivo: ArchivoLocal, tipo: "foto" | "video") => {
    const enLista = { ...archivo, estado: "subiendo" as const, progreso: 0 };
    if (tipo === "foto") cambiarF5((d) => ({ fotos: [...d.fotos, enLista] }));
    else cambiarF5({ video: enLista });
    simularSubida((progreso, fin) => {
      const nuevo = (x: ArchivoLocal): ArchivoLocal => ({ ...x, progreso, estado: fin ? "lista" : "subiendo" });
      if (tipo === "foto") cambiarF5((d) => ({ fotos: d.fotos.map((x) => (x.id === archivo.id ? nuevo(x) : x)) }));
      else cambiarF5((d) => ({ video: d.video && d.video.id === archivo.id ? nuevo(d.video) : d.video }));
    });
  };

  const elegirDeGaleria = async (tipo: "foto" | "video") => {
    setHoja(null);
    const libres = LIMITES.fotosMax - leerF5().fotos.length;
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: tipo === "foto" ? ["images"] : ["videos"],
      allowsMultipleSelection: tipo === "foto",
      selectionLimit: tipo === "foto" ? Math.max(1, libres) : 1,
      quality: 1,
    });
    if (r.canceled) return;
    for (const asset of r.assets.slice(0, tipo === "foto" ? libres : 1)) {
      const nombre = asset.fileName ?? asset.uri.split("/").pop() ?? (tipo === "foto" ? "foto.jpg" : "video.mp4");
      const bytes = asset.fileSize ?? 0;
      const base: ArchivoLocal = { id: nuevoIdArchivo(), nombre, bytes, uri: asset.uri, estado: "lista", progreso: 0 };
      if (tipo === "foto") {
        const esFoto = /image\/(jpe?g|png)/i.test(asset.mimeType ?? "") || /\.(jpe?g|png)$/i.test(nombre);
        if (!esFoto) {
          cambiarF5((d) => ({ fotos: [...d.fotos, { ...base, estado: "error-formato" }] }));
          setErrores((e) => ({ ...e, fotos: "Ese archivo no es una foto JPG o PNG." }));
          continue;
        }
        if (bytes > LIMITES.fotoMB * MB) {
          cambiarF5((d) => ({ fotos: [...d.fotos, { ...base, estado: "error-tamano" }] }));
          setErrores((e) => ({ ...e, fotos: `La foto pesa ${formatearTamano(bytes)}. Súbela de hasta ${LIMITES.fotoMB} MB.` }));
          continue;
        }
        setErrores((e) => ({ ...e, fotos: undefined }));
        subir(base, "foto");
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
        subir({ ...base, duracion: segundos }, "video");
      }
    }
  };

  const tocarAgregar = (tipo: "foto" | "video") => {
    setAgregando(tipo);
    if (negado) return;
    if (!sinPermisoDeGaleria && permiso.estado === "sin-pedir") return setPrevia(true);
    setHoja("agregar");
  };

  const continuarPermiso = async () => {
    const e = await permiso.pedir();
    setPrevia(false);
    if (e === "concedido") setHoja("agregar");
  };

  // ---- Siguiente
  const siguiente = () => {
    const e: Errores = {};
    if (!premio.nombre?.trim()) e.nombre = "Escribe el nombre del premio.";
    if (!premio.categoria) e.categoria = "Elige una categoría.";
    if (!premio.descripcion?.trim()) e.descripcion = "Escribe una descripción del premio.";
    if (!premio.valor) e.valor = "Escribe el valor del premio.";
    if (listas < LIMITES.fotosMin) e.fotos = `Sube al menos ${LIMITES.fotosMin} fotos del premio. Llevas ${listas}.`;
    setErrores(e);
    const primero = (["nombre", "categoria", "descripcion", "valor", "fotos"] as const).find((k) => e[k]);
    if (primero) return irA(primero);
    cambiar({ paso: Math.max(borrador.paso, 2), premio: { ...premio, fotos: listas, tieneVideo: conVideo } });
    void guardar();
    if (desde) router.back();
    else router.push("/crear-rifa/numeros");
  };

  return (
    <MarcoPaso paso={1} scrollRef={scroll} siguiente={{ texto: desde === "resumen" ? "Volver al resumen" : "Siguiente", onPress: siguiente }}>
      <Encabezado titulo="¿Qué vas a rifar?" bajada="Cuéntanos del premio. Así lo verán los compradores." />

      {sinCupo ? (
        <View style={estilos.avisoCupo} accessibilityRole="alert">
          <Icono nombre="fecha" tamano={20} />
          <View style={{ flex: 1, gap: espacio[1] }}>
            <Texto nivel="pie">
              Ya creaste <Texto nivel="pie" mono>{maximo}</Texto> rifas en {mes}. Podrás crear otra desde el{" "}
              <Texto nivel="pie" mono>{formatearFecha(proxima)}</Texto>.
            </Texto>
            <Texto nivel="pie" tono="secundario">
              Puedes dejarla lista como borrador y enviarla desde esa fecha.
            </Texto>
          </View>
        </View>
      ) : (
        <LineaIcono icono="fecha" texto={`Al enviarla a revisión, esta rifa usa 1 de tus ${maximo} rifas de ${mes}.`} />
      )}

      <Tarjeta variante="gris">
        <View style={{ flexDirection: "row", gap: espacio[3] }}>
          <View style={estilos.cajaIcono}>
            <Icono nombre="premio" tamano={24} />
          </View>
          <View style={{ flex: 1, gap: espacio[2] }}>
            <Texto nivel="cuerpoFuerte">Reglas del premio</Texto>
            {["Nuevo, sin uso.", `Con factura a nombre de ${rifador?.nombre ?? "tu empresa"}${rifador?.nombre.endsWith(".") ? "" : "."}`, "Nada de dinero, bienes usados, armas, alcohol ni tabaco."].map((t) => (
              <View key={t} style={{ flexDirection: "row", gap: espacio[2] }}>
                <Texto>•</Texto>
                <Texto style={{ flex: 1 }}>{t}</Texto>
              </View>
            ))}
            <Enlace texto="Qué no se puede rifar" onPress={() => setHoja("no-rifar")} />
          </View>
        </View>
      </Tarjeta>

      <View onLayout={registrar("nombre")}>
        <ConContador cuenta={`${premio.nombre?.length ?? 0}/${LIMITES.nombreMax}`}>
          <Campo
            etiqueta="Nombre del premio"
            value={premio.nombre ?? ""}
            onChangeText={(t) => cambiarPremio({ nombre: t.slice(0, LIMITES.nombreMax) })}
            maxLength={LIMITES.nombreMax}
            ayuda="Marca, modelo y año. Sin precios ni promesas."
            error={errores.nombre}
          />
        </ConContador>
      </View>

      <View onLayout={registrar("categoria")}>
        <CampoSeleccion etiqueta="Categoría" valor={categoriaTexto} vacio="Elige una categoría" error={errores.categoria} onPress={() => setHoja("categoria")} />
      </View>

      <View onLayout={registrar("descripcion")} style={{ gap: espacio[2] }}>
        <ConContador cuenta={`${premio.descripcion?.length ?? 0}/${LIMITES.descripcionMax}`}>
          <Campo
            etiqueta="Descripción"
            value={premio.descripcion ?? ""}
            onChangeText={(t) => cambiarPremio({ descripcion: t.slice(0, LIMITES.descripcionMax) })}
            maxLength={LIMITES.descripcionMax}
            multiline
            numberOfLines={5}
            ayuda="Qué incluye, color, garantía y dónde se entrega."
            error={errores.descripcion}
          />
        </ConContador>
        <Boton
          texto="Redactar con el asistente"
          icono="asistente"
          variante="texto"
          style={{ alignSelf: "flex-start" }}
          onPress={() => router.push({ pathname: "/mensajes/asistente", params: { contexto: "rifa" } })}
        />
        <Texto nivel="pie" tono="secundario">
          Asistente de Clover · Inteligencia artificial
        </Texto>
      </View>

      <View onLayout={registrar("valor")}>
        <Campo
          ref={campoValor}
          etiqueta="Valor del premio"
          prefijo="$"
          mono
          keyboardType="number-pad"
          inputMode="numeric"
          value={premio.valor ? agruparMiles(premio.valor) : ""}
          onChangeText={(t) => {
            const n = Number(t.replace(/\D/g, ""));
            cambiarPremio({ valor: n > 0 ? n : undefined });
          }}
          ayuda={"El valor de la factura, con IVA. Con él revisamos la regla del 40 % y calculamos la póliza."}
          error={errores.valor}
        />
      </View>

      <View onLayout={registrar("fotos")} style={{ gap: espacio[3] }}>
        <View style={estilos.tituloSeccion}>
          <Texto nivel="h3" style={{ flex: 1 }}>
            Fotos
          </Texto>
          <Texto nivel="pie" tono="secundario">
            <Texto nivel="pie" mono tono="secundario">{listas}</Texto> de <Texto nivel="pie" mono tono="secundario">{LIMITES.fotosMax}</Texto>
          </Texto>
        </View>
        <Texto nivel="pie" tono="secundario">
          Fotos reales del premio, sobre fondo limpio. Mínimo <Texto nivel="pie" mono tono="secundario">{LIMITES.fotosMin}</Texto>, máximo{" "}
          <Texto nivel="pie" mono tono="secundario">{LIMITES.fotosMax}</Texto>. JPG o PNG de hasta <Texto nivel="pie" mono tono="secundario">10 MB</Texto> cada una.
        </Texto>
        {f5.accesoLimitado && !negado ? (
          <View style={estilos.avisoGris}>
            <Texto nivel="pie" style={{ flex: 1 }}>
              Clover solo ve las fotos que elegiste.
            </Texto>
            <Enlace texto="Elegir más fotos" onPress={() => void elegirDeGaleria("foto")} />
          </View>
        ) : null}
        {negado ? (
          <View style={estilos.avisoNegado} accessibilityRole="alert">
            <Icono nombre="imagen" tamano={24} />
            <View style={{ flex: 1, gap: espacio[3] }}>
              <Texto nivel="pie">Clover no tiene acceso a tus fotos. Actívalo en Ajustes para subir las imágenes del premio.</Texto>
              <Boton texto={Platform.OS === "android" ? "Abrir configuración" : "Abrir Ajustes"} variante="secundario" onPress={() => void Linking.openSettings()} style={{ alignSelf: "flex-start" }} />
            </View>
          </View>
        ) : null}
        <RejillaFotos
          fotos={f5.fotos}
          inactiva={negado}
          moviendo={moviendo}
          onAgregar={() => tocarAgregar("foto")}
          onQuitar={quitarFoto}
          onMantener={(i) => setMoviendo(i)}
          onTocar={(i) => {
            if (moviendo !== null && moviendo !== i) moverFoto(moviendo, i);
            setMoviendo(null);
          }}
          onMover={moverFoto}
        />
        {errores.fotos ? <ErrorCampo texto={errores.fotos} /> : null}
        <Texto nivel="pie" tono="secundario">
          Mantén presionada una foto para moverla. La primera es la portada.
        </Texto>
      </View>

      <View style={{ gap: espacio[3] }}>
        <View style={estilos.tituloSeccion}>
          <Texto nivel="h3">Video</Texto>
          <View style={estilos.chipOpcional}>
            <Texto nivel="pie">Opcional</Texto>
          </View>
        </View>
        <Texto nivel="pie" tono="secundario">
          Uno, vertical, de hasta <Texto nivel="pie" mono tono="secundario">{LIMITES.videoSegundos}</Texto> segundos. MP4 o MOV.
        </Texto>
        <TarjetaVideo
          video={f5.video}
          inactiva={negado}
          onAgregar={() => tocarAgregar("video")}
          onQuitar={() => cambiarF5({ video: null })}
        />
        {errores.video ? <ErrorCampo texto={errores.video} /> : null}
        <Texto nivel="pie" tono="secundario">
          Este video va en la ficha de la rifa. Los videos para Descubrir se suben aparte, cuando la rifa esté en venta.
        </Texto>
      </View>

      <HojaOpciones
        visible={hoja === "categoria"}
        onCerrar={() => setHoja(null)}
        titulo="Categoría del premio"
        opciones={CATEGORIAS.map((c) => ({ valor: c.valor, texto: c.texto, clave: c.texto }))}
        elegida={categoriaTexto}
        onElegir={(o) => {
          cambiarF5({ categoriaTexto: o.texto });
          cambiarPremio({ categoria: o.valor as CategoriaPremio });
          setHoja(null);
        }}
        pie={<Enlace texto="Qué no se puede rifar" onPress={() => setHoja("no-rifar")} />}
      />

      <Hoja
        visible={hoja === "no-rifar"}
        onCerrar={() => setHoja(null)}
        titulo="No se puede rifar"
        accion={<Boton texto="Entendido" variante="secundario" bloque onPress={() => setHoja(null)} />}
      >
        <View style={{ gap: espacio[3] }}>
          {NO_SE_PUEDE_RIFAR.map((t) => (
            <View key={t} style={{ flexDirection: "row", gap: espacio[3], alignItems: "center" }}>
              <Icono nombre="bloquear" tamano={20} />
              <Texto style={{ flex: 1 }}>{t}</Texto>
            </View>
          ))}
        </View>
        <Texto nivel="pie" tono="secundario">
          Si tu premio no encaja en ninguna categoría, escríbenos antes de crear la rifa.
        </Texto>
        <Enlace
          texto="Escribir a soporte"
          onPress={() => {
            setHoja(null);
            router.push("/mensajes");
          }}
        />
      </Hoja>

      <Hoja visible={hoja === "agregar"} onCerrar={() => setHoja(null)} titulo={agregando === "foto" ? "Agregar fotos" : "Agregar video"}>
        <Boton texto="Elegir de la galería" icono="imagen" bloque onPress={() => void elegirDeGaleria(agregando)} />
        <Boton texto="Cancelar" variante="texto" bloque onPress={() => setHoja(null)} />
      </Hoja>

      <PantallaPermiso
        visible={previa}
        icono="imagen"
        titulo="Elige las fotos del premio"
        texto="Clover necesita acceso a tus fotos para subir las imágenes y el video del premio. Solo subimos lo que elijas."
        onContinuar={() => void continuarPermiso()}
        onAhoraNo={() => setPrevia(false)}
      >
        {permiso.dialogo}
      </PantallaPermiso>
      {previa ? null : permiso.dialogo}
    </MarcoPaso>
  );
}

/** Campo con contador «22/60» a la derecha de la etiqueta. */
function ConContador({ cuenta, children }: { cuenta: string; children: ReactNode }) {
  return (
    <View>
      {children}
      <Texto nivel="pie" mono tono="secundario" style={{ position: "absolute", right: 0, top: 0 }} accessibilityLabel={`${cuenta} caracteres`}>
        {cuenta}
      </Texto>
    </View>
  );
}

/** Rejilla de 4 × 2 espacios de 82 px con portada, quitar, mover y progreso por foto. */
function RejillaFotos({
  fotos,
  inactiva,
  moviendo,
  onAgregar,
  onQuitar,
  onMantener,
  onTocar,
  onMover,
}: {
  fotos: ArchivoLocal[];
  inactiva: boolean;
  moviendo: number | null;
  onAgregar: () => void;
  onQuitar: (id: string) => void;
  onMantener: (i: number) => void;
  onTocar: (i: number) => void;
  onMover: (de: number, a: number) => void;
}) {
  const espacios = Array.from({ length: LIMITES.fotosMax }, (_, i) => i);
  return (
    <View style={estilos.rejilla}>
      {espacios.map((i) => {
        const f = fotos[i];
        if (!f) {
          const esAgregar = i === fotos.length && !inactiva;
          return (
            <Pressable
              key={`v${i}`}
              disabled={!esAgregar}
              onPress={onAgregar}
              accessibilityRole={esAgregar ? "button" : undefined}
              accessibilityLabel={esAgregar ? (fotos.length === 0 ? "Agregar fotos" : "Agregar") : undefined}
              importantForAccessibility={esAgregar ? "yes" : "no"}
              style={[estilos.espacio, estilos.punteado, { borderColor: esAgregar ? color.neutro[400] : color.neutro[200] }]}
            >
              {esAgregar ? (
                <>
                  <Icono nombre="mas" tamano={20} />
                  <Texto nivel="pie" centrado>
                    {fotos.length === 0 ? "Agregar fotos" : "Agregar"}
                  </Texto>
                </>
              ) : null}
            </Pressable>
          );
        }
        const subiendo = f.estado === "subiendo";
        const conError = f.estado.startsWith("error");
        return (
          <Pressable
            key={f.id}
            onLongPress={() => onMantener(i)}
            onPress={() => onTocar(i)}
            accessibilityRole="imagebutton"
            accessibilityLabel={subiendo ? `Subiendo foto ${i + 1}, ${f.progreso} %` : `Foto ${i + 1}${i === 0 ? ", portada" : ""}${moviendo === i ? ", lista para mover" : ""}`}
            accessibilityHint="Mantén presionada para moverla."
            accessibilityActions={[
              { name: "antes", label: "Mover antes" },
              { name: "despues", label: "Mover después" },
            ]}
            onAccessibilityAction={(e) => onMover(i, e.nativeEvent.actionName === "antes" ? i - 1 : i + 1)}
            style={[
              estilos.espacio,
              { backgroundColor: color.neutro[100] },
              conError && { borderWidth: 2, borderColor: claro.error },
              moviendo === i && { borderWidth: 2, borderColor: color.tinta },
            ]}
          >
            {f.uri ? <Image source={{ uri: f.uri }} style={[StyleSheet.absoluteFill, estilos.imagen, subiendo && { opacity: 0.4 }]} /> : <Icono nombre="premio" tamano={24} color={color.neutro[400]} />}
            {subiendo ? (
              <View style={estilos.anillo}>
                <Texto nivel="pie" mono>
                  {f.progreso} %
                </Texto>
              </View>
            ) : null}
            {i === 0 && !subiendo && !conError ? (
              <View style={estilos.portada}>
                <Texto nivel="pie" tono="sobreTinta">
                  Portada
                </Texto>
              </View>
            ) : null}
            {!subiendo ? (
              <Pressable onPress={() => onQuitar(f.id)} accessibilityRole="button" accessibilityLabel={`Quitar foto ${i + 1}`} hitSlop={12} style={estilos.quitar}>
                <Icono nombre="cerrar" tamano={16} />
              </Pressable>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function TarjetaVideo({ video, inactiva, onAgregar, onQuitar }: { video: ArchivoLocal | null; inactiva: boolean; onAgregar: () => void; onQuitar: () => void }) {
  if (!video) {
    return (
      <Pressable
        onPress={onAgregar}
        disabled={inactiva}
        accessibilityRole="button"
        accessibilityLabel="Agregar video"
        accessibilityState={{ disabled: inactiva }}
        style={[estilos.videoVacio, estilos.punteado, { borderColor: color.neutro[400] }]}
      >
        <Icono nombre="mas" tamano={20} />
        <Texto nivel="pie" centrado>
          Agregar video
        </Texto>
      </Pressable>
    );
  }
  const subiendo = video.estado === "subiendo";
  return (
    <View style={estilos.tarjetaVideo}>
      <View style={estilos.miniatura}>
        <Icono nombre="reproducir" tamano={20} color={color.neutro[400]} />
      </View>
      <View style={{ flex: 1, gap: espacio[1] }}>
        <Texto numberOfLines={1}>{video.nombre}</Texto>
        {subiendo ? (
          <View style={{ gap: espacio[1] }} accessible accessibilityLabel={`Subiendo video, ${video.progreso} %`} accessibilityLiveRegion="polite">
            <View style={estilos.barra}>
              <View style={{ width: `${video.progreso}%`, height: "100%", backgroundColor: color.tinta }} />
            </View>
            <Texto nivel="pie" tono="secundario">
              Subiendo… <Texto nivel="pie" mono tono="secundario">{video.progreso} %</Texto>
            </Texto>
          </View>
        ) : (
          <>
            <Texto nivel="pie" mono tono="secundario">
              {formatearDuracion(video.duracion ?? 0)} · {formatearTamano(video.bytes)}
            </Texto>
            <Boton texto="Cambiar" variante="texto" onPress={onAgregar} style={{ alignSelf: "flex-start", paddingHorizontal: 0 }} etiqueta="Cambiar video" />
          </>
        )}
      </View>
      {!subiendo ? <BotonIcono icono="eliminar" etiqueta="Quitar video" onPress={onQuitar} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  avisoCupo: { ...esquina.m, flexDirection: "row", gap: espacio[3], padding: espacio[4], backgroundColor: claro.superficie, borderWidth: 1, borderColor: color.tinta },
  cajaIcono: { ...esquina.s, width: 40, height: 40, backgroundColor: color.papel, alignItems: "center", justifyContent: "center" },
  tituloSeccion: { flexDirection: "row", alignItems: "center", gap: espacio[2] },
  chipOpcional: { ...esquina.s, backgroundColor: claro.superficie2, paddingHorizontal: espacio[2], paddingVertical: 2 },
  avisoGris: { ...esquina.s, flexDirection: "row", alignItems: "center", gap: espacio[2], padding: espacio[3], backgroundColor: claro.superficie, flexWrap: "wrap" },
  avisoNegado: { ...esquina.m, flexDirection: "row", gap: espacio[3], padding: espacio[4], backgroundColor: claro.superficie, borderWidth: 1, borderColor: claro.linea },
  rejilla: { flexDirection: "row", flexWrap: "wrap", gap: 8, width: 352 },
  espacio: { ...esquina.s, width: 82, height: 82, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  punteado: { borderWidth: 1, borderStyle: "dashed", gap: 2 },
  imagen: { width: 82, height: 82 },
  anillo: { width: 48, height: 48, borderRadius: 24, borderWidth: 3, borderColor: color.tinta, backgroundColor: color.papel, alignItems: "center", justifyContent: "center" },
  portada: { ...esquina.s, position: "absolute", left: 4, bottom: 4, backgroundColor: color.tinta, paddingHorizontal: 6, paddingVertical: 1 },
  quitar: { position: "absolute", top: 4, right: 4, width: 24, height: 24, borderRadius: 12, backgroundColor: color.papel, alignItems: "center", justifyContent: "center" },
  videoVacio: { ...esquina.s, width: 82, height: 146, alignItems: "center", justifyContent: "center" },
  tarjetaVideo: { ...esquina.m, flexDirection: "row", alignItems: "center", gap: espacio[3], padding: espacio[3], borderWidth: 1, borderColor: claro.linea },
  miniatura: { ...esquina.s, width: 48, height: 85, backgroundColor: color.neutro[100], alignItems: "center", justifyContent: "center" },
  barra: { height: 4, borderRadius: 2, backgroundColor: claro.linea, overflow: "hidden" },
});
