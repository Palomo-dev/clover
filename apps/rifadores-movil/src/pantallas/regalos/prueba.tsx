/**
 * La prueba de entrega de un regalo: elegirla (captura, foto, video o archivo), leerla y guardarla, y ver la que ya se guardó.
 * Tableros: RegaloSubir, RegaloLeyendo, RegaloLeida, RegaloNoCoincide.
 */
import { formatearPesos, validarArchivo, type DetalleRegalo, type GanadorRegalo, type LecturaPrueba, type PruebaRegalo } from "@clover/datos-rifadores";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { Image, View } from "react-native";
import { adjuntoDe, type Adjunto } from "@/datos/adjuntos";
import { entregar, aDataUrl } from "@/datos/documentos";
import { mensajeServidor } from "@/datos/errores";
import { useRepositorio } from "@/datos/repositorio";
import { subirAlServidor } from "@/datos/subir";
import { elegirDocumento } from "@/flujos/f6/archivos";
import { FilasDato } from "@/flujos/f6/partes";
import { Boton, Esqueleto, Fila, Hoja, Icono, InterruptorSolo, Lista, Pantalla, Progreso, Tarjeta, Texto } from "@/locales";
import { usePermiso } from "@/permisos";
import { claro, espacio, esquina } from "@/tema";
import { BloqueAviso, NotaRegalo } from "./comun";
import { fechaYHora } from "./logica";

export interface PruebaElegida {
  archivo: Adjunto;
  archivoRef: string;
  lectura: LecturaPrueba;
}

/** RegaloSubir: de dónde sale la prueba. */
export function HojaSubir({ visible, onCerrar, onElegir }: { visible: boolean; onCerrar: () => void; onElegir: (a: Adjunto) => void }) {
  const camara = usePermiso("camara");
  const [error, setError] = useState<string | null>(null);
  const recibir = (a: Adjunto) => {
    const mal = validarArchivo("prueba_regalo", { nombre: a.nombre, ...(a.tipo ? { tipo: a.tipo } : {}), tamano: a.bytes });
    setError(mal?.mensaje ?? null);
    if (!mal) onElegir(a);
  };
  const conMedios = async (que: "captura" | "foto" | "video") => {
    setError(null);
    try {
      if (que !== "captura" && (await camara.pedir()) !== "concedido") return setError("La cámara está desactivada. Actívala en Ajustes o elige una captura.");
      const r = que === "captura" ? await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 }) : await ImagePicker.launchCameraAsync({ mediaTypes: que === "foto" ? ["images"] : ["videos"], quality: 0.9, videoMaxDuration: 60 });
      const a = r.canceled ? undefined : r.assets[0];
      if (a) recibir({ ...adjuntoDe(a), ...(que === "video" && !a.fileName ? { nombre: "entrega.mp4" } : {}) });
    } catch {
      setError("No pudimos abrirlo. Vuelve a intentar.");
    }
  };
  const documento = async () => {
    setError(null);
    try {
      const d = await elegirDocumento("prueba_regalo");
      if (!d) return;
      if ("error" in d) return setError(d.error);
      onElegir({ uri: d.uri, nombre: d.nombre, tipo: d.tipo ?? null, bytes: 1 });
    } catch {
      setError("No pudimos abrir tus archivos. Vuelve a intentar.");
    }
  };
  return (
    <Hoja visible={visible} onCerrar={() => (setError(null), onCerrar())} titulo="Sube la prueba">
      <Lista suelta>
        <Fila icono="imagen" titulo="Elegir una captura" detalle="Lo más fácil si pagaste desde el celular" onPress={() => void conMedios("captura")} />
        <Fila icono="camara" titulo="Tomar una foto" onPress={() => void conMedios("foto")} />
        <Fila icono="video" titulo="Grabar un video" detalle="Entregándolo en persona" onPress={() => void conMedios("video")} />
        <Fila icono="documento" titulo="Buscar un archivo" detalle="PDF o imagen" onPress={() => void documento()} />
      </Lista>
      {error ? (
        <Texto nivel="pie" tono="error" accessibilityLiveRegion="polite">
          {error}
        </Texto>
      ) : null}
      <NotaRegalo>Tapamos solos los números de cuenta antes de guardarla.</NotaRegalo>
      {camara.dialogo}
    </Hoja>
  );
}

function Vista({ archivo }: { archivo: { uri?: string; tipo?: string | null; nombre: string } }) {
  const imagen = archivo.uri && /^image\//.test(archivo.tipo ?? "") ? archivo.uri : undefined;
  return (
    <View style={[{ height: 200, backgroundColor: claro.superficieHundida, alignItems: "center", justifyContent: "center", gap: espacio[2], overflow: "hidden", padding: imagen ? espacio[3] : espacio[5] }, esquina.bloque]}>
      {imagen ? (
        <Image source={{ uri: imagen }} accessible accessibilityLabel={`Prueba: ${archivo.nombre}`} accessibilityIgnoresInvertColors resizeMode="contain" style={{ width: "100%", height: "100%" }} />
      ) : (
        <>
          <Icono nombre={/^video\//.test(archivo.tipo ?? "") ? "video" : "documento"} tamano={32} />
          <Texto nivel="pieFuerte" centrado numberOfLines={2}>
            {archivo.nombre}
          </Texto>
        </>
      )}
    </View>
  );
}

function Chequeos({ de }: { de: PruebaRegalo["chequeos"] }) {
  return (
    <Tarjeta style={{ gap: espacio[3] }}>
      {de.map((c) => (
        <View key={c.codigo} accessible accessibilityLabel={`${c.texto}, ${c.cumplido ? "bien" : "no coincide"}`} style={{ flexDirection: "row", gap: 10 }}>
          <Icono nombre={c.cumplido ? "check" : "alerta"} tamano={20} color={c.cumplido ? claro.textoSecundario : claro.alertaTexto} />
          <Texto nivel="pie" style={{ flex: 1 }}>
            {c.texto}
          </Texto>
        </View>
      ))}
    </Tarjeta>
  );
}

/** «Tu prueba»: sube y lee el archivo, y según lo leído ofrece guardarla o cambiarla. */
export function TuPrueba({ r, g, archivo, previa, onSubirOtra, onSalir, onGuardada }: { r: DetalleRegalo; g: GanadorRegalo; archivo: Adjunto; previa?: LecturaPrueba; onSubirOtra: () => void; onSalir: () => void; onGuardada: (d: DetalleRegalo, coincide: boolean) => void }) {
  const repo = useRepositorio();
  const [prueba, setPrueba] = useState<PruebaElegida | null>(previa ? { archivo, archivoRef: "ARC-EJEMPLO", lectura: previa } : null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [enCanal, setEnCanal] = useState(true);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (previa) return;
    let vivo = true;
    void (async () => {
      try {
        const archivoRef = await subirAlServidor(repo, "prueba_regalo", archivo);
        const lectura = await repo.leerPruebaRegalo(r.codigo, g.id, archivoRef);
        if (vivo) setPrueba({ archivo, archivoRef, lectura });
      } catch (e) {
        if (vivo) setFallo(mensajeServidor(e) ?? "No pudimos subir la prueba. Revisa tu conexión e intenta de nuevo.");
      }
    })();
    return () => {
      vivo = false;
    };
  }, [repo, r.codigo, g.id, archivo, previa, vuelta]);

  const guardar = async (mostrarEnCanal: boolean) => {
    if (!prueba) return;
    setGuardando(true);
    setFallo(null);
    try {
      onGuardada(await repo.guardarPruebaRegalo(r.codigo, g.id, { archivoRef: prueba.archivoRef, mostrarEnCanal }), prueba.lectura.coincide);
    } catch (e) {
      setGuardando(false);
      setFallo(mensajeServidor(e) ?? "No pudimos guardar la prueba. Intenta de nuevo.");
    }
  };
  const l = prueba?.lectura;
  const otroValor = l && l.valor !== undefined && l.valor !== r.valor;
  const filas = l ? [...(l.valor !== undefined ? [{ concepto: "Valor", valor: formatearPesos(l.valor) }] : []), ...(l.fecha ? [{ concepto: "Fecha", valor: fechaYHora(l.fecha) }] : []), ...(l.destino ? [{ concepto: "Llegó a", valor: l.destino }] : [])] : [];
  const accion = !l ? (
    fallo ? (
      <>
        <Boton bloque texto="Intentar de nuevo" onPress={() => (setFallo(null), setVuelta(vuelta + 1))} />
        <Boton bloque variante="secundario" texto="Elegir otro archivo" onPress={onSubirOtra} />
      </>
    ) : undefined
  ) : l.coincide ? (
    <>
      <Boton bloque variante="compra" cargando={guardando} texto="Guardar la prueba" onPress={() => void guardar(enCanal)} />
      <Boton bloque variante="secundario" deshabilitado={guardando} texto="Cambiar el archivo" onPress={onSubirOtra} />
    </>
  ) : (
    <>
      <Boton bloque texto="Subir otra" deshabilitado={guardando} onPress={onSubirOtra} />
      <Boton bloque variante="secundario" cargando={guardando} texto="Guardarla igual" onPress={() => void guardar(false)} />
    </>
  );

  return (
    <Pantalla cabecera={{ titulo: "Tu prueba", atras: onSalir }} accion={accion}>
      <Vista archivo={archivo} />
      {!l && !fallo ? (
        <Tarjeta style={{ gap: espacio[2] }}>
          <View accessibilityLiveRegion="polite">
            <Texto nivel="h3">Leyendo el comprobante…</Texto>
          </View>
          <Progreso valor={60} texto="Tarda unos segundos." etiqueta="Leyendo el comprobante" />
        </Tarjeta>
      ) : null}
      {l?.coincide ? (
        <View style={{ gap: 10 }}>
          <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
            <Icono nombre="check" tamano={20} color={claro.textoSecundario} />
            <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>{`Coincide con el regalo de ${g.alias}`}</Texto>
          </View>
          {filas.length ? (
            <Tarjeta style={{ paddingVertical: 6 }}>
              <FilasDato filas={filas} />
            </Tarjeta>
          ) : (
            <Chequeos de={l.chequeos} />
          )}
          <Tarjeta style={{ paddingVertical: 4 }}>
            <Fila titulo="Mostrarla en el canal" detalle="Sin cuentas ni nombres completos" derecha={<InterruptorSolo etiqueta="Mostrarla en el canal" activo={enCanal} onCambiar={setEnCanal} />} />
          </Tarjeta>
        </View>
      ) : null}
      {l && !l.coincide ? (
        <View style={{ gap: espacio[3] }}>
          <BloqueAviso>
            <View accessibilityLiveRegion="polite">
              <Texto nivel="h3">{otroValor ? "El valor no coincide" : "Esta prueba no coincide"}</Texto>
              {otroValor ? <Texto nivel="pie">{`Leímos ${formatearPesos(l.valor ?? 0)} y el regalo es de ${formatearPesos(r.valor)}.`}</Texto> : null}
            </View>
          </BloqueAviso>
          {otroValor ? null : <Chequeos de={l.chequeos} />}
          <NotaRegalo>{`Si lo leímos mal, guárdala igual: ${g.alias} confirma si le llegó completo.`}</NotaRegalo>
        </View>
      ) : null}
      {fallo ? (
        <Texto nivel="pie" tono="error" accessibilityLiveRegion="assertive">
          {fallo}
        </Texto>
      ) : null}
    </Pantalla>
  );
}

/** La prueba que ya se guardó y lo que leyó el sistema. */
export function HojaVerPrueba({ r, g, onCerrar, onSubir }: { r: DetalleRegalo; g: GanadorRegalo; onCerrar: () => void; onSubir: () => void }) {
  const repo = useRepositorio();
  const p = g.pruebas[0];
  const [archivo, setArchivo] = useState<{ blob?: Blob; uri?: string } | "cargando" | "error">("cargando");
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    let vivo = true;
    repo
      .archivoRegalo(r.codigo, g.id, "prueba")
      .then(async (b) => (b ? { blob: b, uri: await aDataUrl(b) } : {}))
      .then(
        (a) => vivo && setArchivo(a),
        () => vivo && setArchivo("error"),
      );
    return () => {
      vivo = false;
    };
  }, [repo, r.codigo, g.id]);
  if (!p) return null;
  const listo = typeof archivo === "object" ? archivo : null;
  const abrir = () => {
    const b = listo?.blob;
    if (!b) return;
    const ext = /pdf/.test(b.type) ? "pdf" : /mp4|quicktime/.test(b.type) ? "mp4" : /png/.test(b.type) ? "png" : "jpg";
    entregar({ nombre: `prueba-${r.codigo}.${ext}`, tipo: b.type, contenido: b }).catch(() => setFallo(true));
  };
  return (
    <Hoja
      visible
      onCerrar={onCerrar}
      titulo={`Prueba de ${g.alias}`}
      accion={
        <>
          {listo?.blob ? <Boton bloque icono="descargar" texto="Guardar el archivo" onPress={abrir} /> : <Boton bloque texto="Entendido" onPress={onCerrar} />}
          {g.puede.subirPrueba ? <Boton bloque variante="secundario" texto="Subir otra" onPress={onSubir} /> : null}
        </>
      }
    >
      {archivo === "cargando" ? <Esqueleto alto={200} tarjeta /> : <Vista archivo={{ uri: listo?.uri, tipo: listo?.blob?.type, nombre: archivo === "error" ? "No se pudo abrir" : listo?.blob ? "Archivo guardado" : "Archivo de ejemplo" }} />}
      <FilasDato filas={[{ concepto: "La subiste", valor: fechaYHora(p.subida) }, ...(g.cerrado ? [{ concepto: "Confirmó", valor: fechaYHora(g.cerrado) }] : [])]} />
      <Chequeos de={p.chequeos} />
      {g.decision ? <NotaRegalo>{g.decision}</NotaRegalo> : null}
      {fallo ? (
        <Texto nivel="pie" tono="error">
          No pudimos guardar el archivo. Intenta de nuevo.
        </Texto>
      ) : null}
    </Hoja>
  );
}
