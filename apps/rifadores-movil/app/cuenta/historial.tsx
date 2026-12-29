/**
 * R18 · Historial y documentos: quién eres, tu reputación hecha de hechos, tus rifas, tus documentos y Soporte.
 * `?segmento=rifas|documentos|soporte`. Variantes (`?variante=`): normal · nuevo (sin rifas anteriores) · sin-casos ·
 * cargando · error · ayuda · detalle.
 * Adentro, por `?vista=`: todas · carpeta (`tipo`) · visor (`doc`, o `tipo` y `rifa`) · subir (`variante=elegido`) ·
 * revision · escribir (`tema`, `rifa`, `variante=lleno`) · enviado · caso (`caso`).
 */
import type { RifaPasada } from "@clover/datos-rifadores";
import { InsigniaVerificado } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useAlVolver } from "@/datos/alVolver";
import { useFotoPerfil } from "@/datos/fotos";
import { useCarga } from "@/datos/repositorio";
import { elegirVariante, mesAnio } from "@/flujos/f6/logica";
import { Esqueleto, FilasEsqueleto } from "@/flujos/f7/comun";
import { paraAvatar } from "@/flujos/f7/perfil";
import { Avatar, Boton, ErrorCarga, Pantalla, Segmentado, Texto } from "@/locales";
import { abrir, leerHistorial, RESPUESTAS, SEGMENTOS, type Respuesta, type Segmento, type Vista } from "@/pantallas/historial/datos";
import { Carpeta, CertificadoEnRevision, SeccionDocumentos, SubirCertificado, Visor } from "@/pantallas/historial/documentos";
import { HojaRifa, SeccionRifas, TodasLasRifas } from "@/pantallas/historial/rifas";
import { CasoDeSoporte, EscribirASoporte, HojaRespuesta, MensajeEnviado, SeccionSoporte } from "@/pantallas/historial/soporte";
import { espacio } from "@/tema";

const VARIANTES = ["normal", "nuevo", "sin-casos", "cargando", "error", "ayuda", "detalle"] as const;

export default function HistorialCuenta() {
  const { vista } = useLocalSearchParams<{ vista?: Vista }>();
  switch (vista) {
    case "todas":
      return <TodasLasRifas />;
    case "carpeta":
      return <Carpeta />;
    case "visor":
      return <Visor />;
    case "subir":
      return <SubirCertificado />;
    case "revision":
      return <CertificadoEnRevision />;
    case "escribir":
      return <EscribirASoporte />;
    case "enviado":
      return <MensajeEnviado />;
    case "caso":
      return <CasoDeSoporte />;
    default:
      return <Historial />;
  }
}

function Historial() {
  const params = useLocalSearchParams<{ segmento?: string; variante?: string }>();
  const variante = elegirVariante(params.variante, VARIANTES, "normal");
  const [segmento, setSegmento] = useState<Segmento>(elegirVariante(params.segmento, SEGMENTOS, "rifas"));
  const [respuesta, setRespuesta] = useState<Respuesta | null>(variante === "ayuda" ? (RESPUESTAS[0] ?? null) : null);
  const [detalle, setDetalle] = useState<RifaPasada | null | undefined>(undefined);
  const datos = useCarga(async (repo) => {
    const d = await leerHistorial(repo);
    if (variante === "nuevo") return { ...d, rifas: [], anteriores: [], casos: [], rifador: { ...d.rifador, rifasRealizadas: 0, premiosEntregados: 0 } };
    return variante === "sin-casos" ? { ...d, casos: [] } : d;
  });
  // Al volver de escribir o de subir un documento, se ve lo nuevo.
  useAlVolver(datos.recargar);
  const foto = useFotoPerfil(datos.estado === "listo" ? datos.datos.rifador.fotoRef : undefined);

  const cabecera = { titulo: "Historial y documentos" };
  const selector = (
    <Segmentado
      etiqueta="Secciones del historial"
      opciones={[
        { valor: "rifas", texto: "Rifas" },
        { valor: "documentos", texto: "Documentos" },
        { valor: "soporte", texto: "Soporte" },
      ]}
      valor={segmento}
      onCambiar={setSegmento}
    />
  );
  const accion = segmento === "soporte" ? <Boton texto="Escribir a Soporte" onPress={() => abrir("escribir")} bloque /> : undefined;

  if (variante === "error" || datos.estado === "error")
    return (
      <Pantalla cabecera={cabecera} accion={accion}>
        {selector}
        <ErrorCarga titulo="No pudimos cargar tu historial" mensaje="Tus datos están a salvo. Revisa tu conexión y vuelve a intentar." onReintentar={datos.reintentar} />
      </Pantalla>
    );
  if (variante === "cargando" || datos.estado === "cargando")
    return (
      <Pantalla cabecera={cabecera}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
          <Esqueleto ancho={52} alto={52} />
          <View style={{ flex: 1, gap: 10 }}>
            <Esqueleto ancho="70%" alto={18} />
            <Esqueleto ancho="90%" alto={12} />
          </View>
        </View>
        {selector}
        <FilasEsqueleto bloque={212} filas={4} etiqueta="Cargando tu historial" />
      </Pantalla>
    );

  const d = datos.datos;
  const { rifador } = d;
  const abierta = detalle === undefined ? (variante === "detalle" ? (d.anteriores[0] ?? null) : null) : detalle;
  return (
    <Pantalla cabecera={cabecera} onActualizar={datos.recargar} actualizando={datos.actualizando} accion={accion}>
      <Pressable
        onPress={() => router.push("/cuenta/perfil-publico")}
        accessibilityRole="button"
        accessibilityLabel={`${rifador.nombre}. Ver mi perfil público`}
        style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: espacio[3] }, pressed ? { opacity: 0.7 } : null]}
      >
        <Avatar nombre={paraAvatar(rifador.nombre)} tamano={52} {...(foto ? { uri: foto } : {})} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Texto nivel="h3" accessibilityRole="text" style={{ flexShrink: 1 }}>
              {rifador.nombre}
            </Texto>
            {rifador.verificado ? <InsigniaVerificado tamano={18} /> : null}
          </View>
          <Texto nivel="pie" tono="secundario">
            {rifador.nit ? `NIT ${rifador.nit} · ` : ""}En Clover desde {mesAnio(rifador.enCloverDesde)}
          </Texto>
        </View>
      </Pressable>
      {selector}
      {segmento === "rifas" ? <SeccionRifas d={d} alAbrir={setDetalle} /> : segmento === "documentos" ? <SeccionDocumentos d={d} /> : <SeccionSoporte d={d} alPreguntar={setRespuesta} />}
      <HojaRespuesta respuesta={respuesta} onCerrar={() => setRespuesta(null)} />
      <HojaRifa rifa={abierta} reglas={d.reglas} onCerrar={() => setDetalle(null)} />
    </Pantalla>
  );
}
