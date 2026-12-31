/** Historial · Documentos: los de tu empresa y los de tus rifas; ver uno, bajarlo y mandar un certificado nuevo. */
import { ErrorRepositorio, formatearFecha, type Documento } from "@clover/datos-rifadores";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { FilaArchivo, pesoArchivo } from "@/datos/adjuntos";
import { useBajar } from "@/datos/documentos";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { contenidoParaSubir } from "@/datos/subir";
import { AvisoBreve, Enlace, FilasEsqueleto, useAvisoBreve } from "@/flujos/f7/comun";
import { FilaRifa, tonoPremio } from "@/flujos/f7/perfil";
import { ahoraBogota } from "@/datos/reloj";
import { ESCENA } from "@/flujos/f6/complementos";
import { Boton, Datos, ErrorCarga, Fila, Grupo, Icono, Pantalla, Seccion, Tarjeta, Texto, TituloGrande, Vacio } from "@/locales";
import { color } from "@/tema";
import { validarArchivo } from "@clover/datos-rifadores";
import { abrir, cambiar, carpetasDe, detalleDocumento, esCertificado, esDeRifas, iconoDocumento, leerHistorial, nombreDocumento, porVencer, seRevisa, sesion, volverA, type DatosHistorial } from "./datos";
import { abrirArchivos } from "@/datos/selector";

const HOY_EJEMPLO = ESCENA.hoy;

export function SeccionDocumentos({ d }: { d: DatosHistorial }) {
  const certificado = d.documentos.find(esCertificado);
  const vence = porVencer(certificado, d.api ? ahoraBogota().slice(0, 10) : HOY_EJEMPLO);
  const enRevision = certificado ? seRevisa(certificado) : false;
  const devuelto = certificado?.renovacion?.estado === "devuelto" ? certificado.renovacion : undefined;
  const deEmpresa = d.documentos.filter((x) => !esDeRifas(x));
  const deRifas = d.documentos.filter(esDeRifas);
  const carpetas = carpetasDe(d);
  const fila = (x: Documento) => {
    const estado = seRevisa(x) ? "En revisión" : x.estado;
    return <Fila key={`${x.id}-${x.rifaId ?? ""}`} icono={iconoDocumento(x)} titulo={nombreDocumento(x)} detalle={detalleDocumento(x)} etiqueta={[nombreDocumento(x), detalleDocumento(x), estado].filter(Boolean).join(". ")} onPress={() => abrir("visor", { doc: x.id })} />;
  };
  return (
    <>
      {enRevision || devuelto || vence ? (
        <Tarjeta style={{ padding: 18, gap: 14 }}>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Icono nombre={enRevision ? "reloj" : "alerta"} tamano={24} color={enRevision ? color.autoridad : color.alertaTexto} />
            <View style={{ flex: 1 }}>
              <Texto nivel="h3">{enRevision ? "Estamos revisando tu certificado" : devuelto ? "Manda otra vez tu certificado" : `Tu certificado vence el ${formatearFecha(vence ?? "")}`}</Texto>
              <Texto nivel="pie" tono="secundario">
                {enRevision ? "Mientras tanto sigue vigente el anterior." : devuelto ? (devuelto.motivo ?? "El que mandaste no sirvió.") : "Súbelo de nuevo antes de crear tu próxima rifa."}
              </Texto>
            </View>
          </View>
          {enRevision ? null : <Boton texto="Subir el certificado" icono="subir" bloque onPress={() => abrir("subir")} />}
        </Tarjeta>
      ) : null}
      <Seccion titulo="De tu empresa">
        {deEmpresa.length ? (
          <Grupo>{deEmpresa.map(fila)}</Grupo>
        ) : (
          <Texto nivel="pie" tono="secundario">
            Aquí quedan los documentos con los que verificamos tu cuenta.
          </Texto>
        )}
      </Seccion>
      <Seccion titulo="De tus rifas">
        {deRifas.length || carpetas.length ? (
          <Grupo>
            {deRifas.map(fila)}
            {carpetas.map((c) => (
              <Fila key={c.titulo} icono={c.icono} titulo={c.titulo} detalle={c.detalle} onPress={() => abrir("carpeta", { tipo: c.titulo })} />
            ))}
          </Grupo>
        ) : (
          <Texto nivel="pie" tono="secundario">
            Aquí quedan las actas y las liquidaciones de lo que entregues.
          </Texto>
        )}
        <Texto nivel="pie" tono="secundario">
          Clover revisa cada documento nuevo antes de aceptarlo.
        </Texto>
      </Seccion>
    </>
  );
}

/** Un tipo de documento, rifa por rifa. */
export function Carpeta() {
  const { tipo = "Actas de entrega" } = useLocalSearchParams<{ tipo?: string }>();
  const datos = useCarga(leerHistorial);
  const cabecera = { titulo: tipo, atras: () => volverA("documentos") };
  if (datos.estado !== "listo")
    return (
      <Pantalla cabecera={cabecera}>
        {datos.estado === "error" ? <ErrorCarga titulo="No pudimos cargar tus documentos" mensaje="Revisa tu conexión y vuelve a intentar." onReintentar={datos.reintentar} /> : <FilasEsqueleto filas={4} etiqueta="Cargando tus documentos" />}
      </Pantalla>
    );
  const c = carpetasDe(datos.datos).find((x) => x.titulo === tipo);
  return (
    <Pantalla cabecera={cabecera}>
      {c ? (
        <Grupo>
          {c.rifas.map((r, i) => (
            <FilaRifa key={r.id} titulo={r.titulo} detalle={r.detalle} dato={`${c.suelto} · PDF`} premio={{ categoria: r.categoria }} tono={tonoPremio(i)} lado={64} linea={i > 0} onPress={() => abrir("visor", { tipo, rifa: r.id })} />
          ))}
        </Grupo>
      ) : (
        <Vacio icono="documento" titulo="Todavía no hay documentos" texto="Los guardamos aquí cuando entregues el premio de tu primera rifa." />
      )}
    </Pantalla>
  );
}

const RENGLONES = [60, 95, 88, 92, 40, 0, 90, 96, 84, 93, 55, 0, 88, 70] as const;
/** Los que arma el servidor. La póliza y la resolución las guarda el equipo: se piden a Soporte. */
const SE_BAJA: Record<string, "acta_entrega" | "liquidacion"> = { "Actas de entrega": "acta_entrega", Liquidaciones: "liquidacion" };

/** El documento en grande, sobre negro. */
export function Visor() {
  const { doc, tipo = "", rifa = "" } = useLocalSearchParams<{ doc?: string; tipo?: string; rifa?: string }>();
  const repo = useRepositorio();
  const datos = useCarga(leerHistorial);
  const { bajando, bajar } = useBajar();
  const toast = useAvisoBreve();
  const cerrar = () => volverA("documentos");
  if (datos.estado !== "listo")
    return (
      <Pantalla cabecera={{ cerrar }}>
        {datos.estado === "error" ? <ErrorCarga titulo="No pudimos abrir el documento" mensaje="Revisa tu conexión y vuelve a intentar." onReintentar={datos.reintentar} /> : <FilasEsqueleto bloque={372} filas={1} etiqueta="Cargando el documento" />}
      </Pantalla>
    );
  const d = datos.datos;
  const documento = doc ? d.documentos.find((x) => x.id === doc) : undefined;
  const carpeta = carpetasDe(d).find((c) => c.titulo === tipo);
  const suya = carpeta?.rifas.find((r) => r.id === rifa);
  const nombre = documento ? nombreDocumento(documento) : carpeta && suya ? `${carpeta.suelto} · ${suya.titulo}` : "Documento";
  const clave = SE_BAJA[tipo];
  const estado = documento && seRevisa(documento) ? "En revisión" : documento?.estado;
  const pares = documento
    ? [
        ...(documento.detalle ? [{ rotulo: "Detalle", valor: documento.detalle }] : []),
        ...(documento.fecha ? [{ rotulo: "Actualizado", valor: formatearFecha(documento.fecha) }] : []),
        ...(documento.vence ? [{ rotulo: "Vence", valor: formatearFecha(documento.vence) }] : []),
        ...(estado ? [{ rotulo: "Estado", valor: estado }] : []),
      ]
    : suya
      ? [{ rotulo: "Rifa", valor: suya.titulo }, { rotulo: carpeta?.suelto ?? "Documento", valor: suya.detalle }]
      : [];
  const descargar = async () => {
    if (!clave) return;
    const mal = await bajar(clave, () => repo.descargarDocumento({ clave, rifaId: rifa }));
    toast.mostrar(mal ?? "Documento descargado.");
  };
  return (
    <Pantalla sobreTinta cabecera={{ titulo: nombre, cerrar }} encima={<AvisoBreve icono="info" texto={toast.aviso?.texto ?? ""} visible={Boolean(toast.aviso)} onCerrar={toast.cerrar} />}>
      <View style={{ alignItems: "center" }}>
        <View accessible accessibilityRole="image" accessibilityLabel={`Dibujo del documento ${nombre}`} style={{ width: 270, minHeight: 330, backgroundColor: color.superficie, borderRadius: 6, paddingVertical: 26, paddingHorizontal: 22, gap: 11 }}>
          <Texto nivel="h3" accessibilityRole="text" style={{ fontSize: 15, lineHeight: 19, color: color.texto }}>
            {nombre}
          </Texto>
          {RENGLONES.map((ancho, i) => (
            <View key={i} style={{ height: 7, width: `${ancho}%`, borderRadius: 4, backgroundColor: color.borde }} />
          ))}
        </View>
      </View>
      {pares.length ? <Datos pares={pares} /> : null}
      {clave ? (
        <Boton texto="Descargar" icono="descargar" variante="secundario" bloque cargando={bajando !== null} onPress={() => void descargar()} />
      ) : (
        <>
          <Texto nivel="pie" tono="secundario" centrado>
            Si necesitas una copia, pídesela a Soporte.
          </Texto>
          <Boton texto="Escribir a Soporte" variante="secundario" bloque onPress={() => abrir("escribir", { tema: "Mis documentos" })} />
        </>
      )}
      {documento && esCertificado(documento) && !seRevisa(documento) ? <Boton texto="Subir otra" icono="subir" variante="secundario" bloque onPress={() => cambiar("subir")} /> : null}
    </Pantalla>
  );
}

interface Archivo {
  uri: string;
  nombre: string;
  tipo?: string;
  bytes: number;
}

export function SubirCertificado() {
  const { variante } = useLocalSearchParams<{ variante?: string }>();
  const repo = useRepositorio();
  const [archivo, setArchivo] = useState<Archivo | null>(variante === "elegido" ? { uri: "", nombre: "certificado-diciembre.pdf", bytes: 410 * 1024 } : null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const elegir = async () => {
    setError(null);
    try {
      const r = await abrirArchivos({ type: ["application/pdf", "image/jpeg", "image/png"] });
      const a = r.canceled ? undefined : r.assets[0];
      if (!a) return;
      const mal = validarArchivo("certificado_camara", { nombre: a.name, ...(a.mimeType ? { tipo: a.mimeType } : {}), tamano: a.size ?? 1 });
      if (mal) return setError(mal.mensaje);
      setArchivo({ uri: a.uri, nombre: a.name, bytes: a.size ?? 0, ...(a.mimeType ? { tipo: a.mimeType } : {}) });
    } catch {
      setError("No pudimos abrir tus archivos. Vuelve a intentar.");
    }
  };
  const enviar = async () => {
    if (!archivo || enviando) return;
    setError(null);
    setEnviando(true);
    try {
      if (repo.origen === "api") await repo.renovarCertificado(await contenidoParaSubir(archivo), archivo.nombre);
      else {
        const certificado = (await leerHistorial(repo)).documentos.find(esCertificado);
        if (certificado) sesion.enRevision.push(certificado.id);
      }
      cambiar("revision");
    } catch (e) {
      setError(e instanceof ErrorRepositorio && e.codigo !== "red" ? e.message : "No pudimos enviarlo. Revisa tu conexión y vuelve a intentar.");
    } finally {
      setEnviando(false);
    }
  };
  return (
    <Pantalla cabecera={{ atras: () => volverA("documentos") }} accion={<Boton texto="Enviar a revisión" variante="compra" deshabilitado={!archivo} cargando={enviando} bloque onPress={() => void enviar()} />}>
      <TituloGrande detalle="Debe tener menos de 30 días y verse completo.">Certificado de existencia</TituloGrande>
      <FilaArchivo
        listo={archivo !== null}
        nombre={archivo?.nombre ?? "Elige el certificado"}
        detalle={archivo ? (archivo.bytes ? pesoArchivo(archivo.bytes) : "Listo") : "PDF, JPG o PNG hasta 10 MB"}
        accion={<Enlace texto={archivo ? "Cambiar" : "Elegir"} onPress={() => void elegir()} />}
      />
      {error ? (
        <Texto nivel="pie" tono="error" accessibilityLiveRegion="polite">
          {error}
        </Texto>
      ) : null}
      <Texto nivel="pie" tono="secundario">
        Mientras lo revisamos sigue vigente el anterior.
      </Texto>
    </Pantalla>
  );
}

export function CertificadoEnRevision() {
  const volver = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/cuenta/historial", params: { segmento: "documentos" } }));
  return (
    <Pantalla cabecera={{ atras: volver }}>
      <Vacio icono="reloj" titulo="Estamos revisando tu certificado" texto="Te avisamos en menos de 1 día hábil. Tus rifas en venta siguen igual." accion={<Boton texto="Volver a documentos" onPress={volver} bloque />} />
    </Pantalla>
  );
}
