/**
 * C3 · Vista del comprobante. Filas de dato, visor paginado (pellizcar para ampliar), «Guardar PDF»
 * con la hoja de compartir del sistema y cómo verificarlo por tu cuenta.
 */
import { esCombo, palabraPremio } from "@clover/datos-compradores";
import { Vidrio } from "@clover/ui-movil";
import * as Linking from "expo-linking";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Share, View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, BotonIcono, Cabecera, Datos, Desplazable, ErrorCarga, Esqueleto, Etiqueta, Icono, LineaResponsable, Pantalla, Seccion, Segmentado, Tarjeta, Texto, useTema } from "@/locales";
import { color, esquina, espacio, sombra } from "@/tema";
import { conComprobante, estadoGarantia, garantia, garantiaDePremio } from "./comun/garantias";
import { volverAtras } from "@/navegacion/volver";

const PAGINAS = 3;

export default function C3Comprobante() {
  const { id, comprobante } = useLocalSearchParams<{ id: string; comprobante: string }>();
  const { avisar } = useApp();
  const carga = useCarga(
    async (r) => {
      const [{ rifa, rifador }, comprobantes] = await Promise.all([r.rifa(id), r.comprobantes(id)]);
      const c = comprobantes.find((x) => x.id === comprobante);
      return { rifa, rifador, comprobante: c ?? null, ejemplo: r.modo !== "api" };
    },
    [id, comprobante],
  );
  const [pagina, setPagina] = useState(1);
  const [reintentos, setReintentos] = useState(0);

  const datos = carga.estado === "listo" ? carga.datos : null;
  const general = datos?.comprobante ? conComprobante(garantia(datos.comprobante.tipo, datos.rifa, datos.rifador), [datos.comprobante]) : null;
  /* En un combo, cada premio tiene sus papeles. */
  const premios = datos && general?.tipo === "premio" && esCombo(datos.rifa) ? (datos.rifa.premios ?? []) : [];
  const [premioId, setPremioId] = useState<string | null>(null);
  const premio = premios.find((p) => p.id === premioId) ?? premios[0];
  const g = general && premio ? garantiaDePremio(general, premio) : general;
  const documento = datos?.comprobante?.documento;

  const compartir = async () => {
    if (!datos?.comprobante || !g) return;
    const enlace = documento ? Linking.createURL(documento) : Linking.createURL(`/rifa/${id}/garantias/${comprobante}`);
    try {
      await Share.share({ title: g.titulo, message: `${g.titulo} · ${datos.rifa.nombre}. ${enlace}`, url: enlace });
    } catch {
      avisar("No pudimos abrir el comprobante.", "falla");
    }
  };

  return (
    <Pantalla sinZonaInferior testID="c3-comprobante">
      <Cabecera
        titulo="Comprobante"
        onAtras={() => volverAtras()}
        acciones={g ? <BotonIcono variante="relleno" icono="compartir" etiqueta="Compartir" onPress={() => void compartir()} /> : undefined}
      />
      <Desplazable contentContainerStyle={{ gap: espacio[5] }}>
        {carga.estado === "error" || (datos && !datos.comprobante) ? (
          <ErrorCarga onReintentar={carga.reintentar} />
        ) : !g || !datos ? (
          <>
            <Esqueleto alto={32} ancho="70%" />
            <Esqueleto alto={360} />
            <Esqueleto alto={110} />
          </>
        ) : (
          <>
            <View style={{ gap: espacio[2], alignItems: "flex-start" }}>
              <Etiqueta tono="exito" icono="check">
                {estadoGarantia(g.tipo)}
              </Etiqueta>
              <Texto nivel="h1" style={{ fontSize: 30, lineHeight: 34 }}>
                {g.titulo}
              </Texto>
              <Texto nivel="pie" tono="2">
                {datos.rifa.nombre}
              </Texto>
            </View>
            {premio ? <Segmentado etiqueta="Premio" opciones={premios.map((p) => ({ valor: p.id, texto: palabraPremio(p) }))} valor={premio.id} onCambio={setPremioId} /> : null}
            {/* El servidor da los datos del comprobante, no el documento: sin documento no hay visor. */}
            {datos.ejemplo ? <Visor documento={documento} pagina={pagina} onPagina={setPagina} reintentos={reintentos} onReintentar={() => setReintentos((n) => n + 1)} /> : null}
            <Tarjeta>
              <Datos pares={g.filas} />
            </Tarjeta>
            <Seccion titulo={g.verificar ? "Verifícalo por tu cuenta" : undefined}>
              {g.verificar ? <Texto tono="2">{g.verificar}</Texto> : null}
              <Texto nivel="pie" tono="2">
                {documento || datos.ejemplo ? "Ocultamos los datos personales del documento." : "No publicamos el documento porque trae datos personales."}
              </Texto>
            </Seccion>
            {documento || datos.ejemplo ? (
              <Boton variante="secundario" icono="descargar" bloque onPress={() => void compartir()} deshabilitado={!documento}>
                Guardar PDF
              </Boton>
            ) : null}
            <LineaResponsable />
          </>
        )}
      </Desplazable>
    </Pantalla>
  );
}

/** Vista previa paginada con zoom. Sin documento: «No pudimos abrir el comprobante.» */
function Visor({ documento, pagina, onPagina, reintentos, onReintentar }: { documento?: string; pagina: number; onPagina: (p: number) => void; reintentos: number; onReintentar: () => void }) {
  const tema = useTema();
  const caja = { height: 400, backgroundColor: tema.superficieHundida, ...esquina.tarjeta, overflow: "hidden" as const };
  if (!documento) {
    return (
      <View style={[caja, { height: 220, alignItems: "center", justifyContent: "center", gap: espacio[3], padding: espacio[5] }]} accessibilityLiveRegion="polite" key={reintentos}>
        <Icono nombre="alerta" tamano={32} />
        <Texto alineacion="center">No pudimos abrir el comprobante.</Texto>
        <Boton variante="secundario" compacto onPress={onReintentar}>
          Reintentar
        </Boton>
      </View>
    );
  }
  return (
    <View style={caja}>
      <ScrollView maximumZoomScale={3} minimumZoomScale={1} centerContent contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "center", paddingBottom: 56, paddingTop: espacio[4] }}>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Vista previa, página ${pagina} de ${PAGINAS}`}
          style={[{ width: 224, height: 300, backgroundColor: color.lienzo, padding: espacio[5], gap: 10 }, esquina.celda, sombra.tarjeta]}
        >
          <Texto nivel="datoPie" tono="2">
            Documento de ejemplo
          </Texto>
          {[60, 100, 80, 100, 100, 60, 100, 90].map((a, i) => (
            <View key={i} style={{ height: 6, width: `${a}%`, backgroundColor: tema.superficieHundida, borderRadius: 3 }} />
          ))}
        </View>
      </ScrollView>
      <Pressable
        onPress={() => onPagina(pagina >= PAGINAS ? 1 : pagina + 1)}
        accessibilityRole="button"
        accessibilityLabel={`Página ${pagina} de ${PAGINAS}. Siguiente página`}
        hitSlop={8}
        style={{ position: "absolute", bottom: 14, alignSelf: "center" }}
      >
        <Vidrio modo="oscuro" forma="pildora" style={{ height: 36, justifyContent: "center", paddingHorizontal: 14 }}>
          <Texto nivel="pieFuerte" style={{ color: color.lienzo }}>{`Página ${pagina} de ${PAGINAS}`}</Texto>
        </Vidrio>
      </Pressable>
    </View>
  );
}
