/**
 * C3 · Vista del comprobante. Filas de dato, visor paginado (pellizcar para ampliar), «Guardar PDF»
 * con la hoja de compartir del sistema y cómo verificarlo por tu cuenta.
 */
import * as Linking from "expo-linking";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Share, View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, BotonIcono, Cabecera, Desplazable, Esqueleto, Estado, Etiqueta, Icono, LineaResponsable, Pantalla, Texto, useTema } from "@/locales";
import { color, esquina, espacio } from "@/tema";
import { estadoGarantia, garantia } from "./comun/garantias";
import { alfa, FilaDato } from "./comun/piezas";
import { volverAtras } from "@/navegacion/volver";

const PAGINAS = 3;

export default function C3Comprobante() {
  const { id, comprobante } = useLocalSearchParams<{ id: string; comprobante: string }>();
  const { avisar } = useApp();
  const carga = useCarga(
    async (r) => {
      const [{ rifa, rifador }, comprobantes] = await Promise.all([r.rifa(id), r.comprobantes(id)]);
      const c = comprobantes.find((x) => x.id === comprobante);
      return { rifa, rifador, comprobante: c ?? null };
    },
    [id, comprobante],
  );
  const [pagina, setPagina] = useState(1);
  const [reintentos, setReintentos] = useState(0);

  const datos = carga.estado === "listo" ? carga.datos : null;
  const g = datos?.comprobante ? garantia(datos.comprobante.tipo, datos.rifa, datos.rifador) : null;
  const documento = datos?.comprobante?.documento;

  const compartir = async () => {
    if (!datos?.comprobante || !g) return;
    const enlace = documento ? Linking.createURL(documento) : Linking.createURL(`/rifa/${id}/garantias/${comprobante}`);
    try {
      await Share.share({ title: g.titulo, message: `${g.titulo} · ${datos.rifa.nombre}. ${enlace}`, url: enlace });
    } catch {
      avisar("No pudimos abrir el comprobante.");
    }
  };

  return (
    <Pantalla sinZonaInferior testID="c3-comprobante">
      <Cabecera
        titulo={g?.titulo ?? "Comprobante"}
        onAtras={() => volverAtras()}
        acciones={g ? <BotonIcono icono="compartir" etiqueta="Compartir" onPress={() => void compartir()} /> : undefined}
      />
      {carga.estado === "error" || (datos && !datos.comprobante) ? (
        <Estado
          icono="alerta"
          titulo="No pudimos cargar las garantías"
          texto="Revisa tu conexión e inténtalo de nuevo."
          accion={{ texto: "Reintentar", onPress: carga.reintentar, variante: "secundario" }}
        />
      ) : !g ? (
        <View style={{ padding: espacio[4], gap: espacio[4] }}>
          <Esqueleto alto={24} ancho={88} />
          {Array.from({ length: 4 }, (_, i) => (
            <Esqueleto key={i} alto={20} />
          ))}
          <Esqueleto alto={360} style={esquina.m} />
        </View>
      ) : (
        <Desplazable contentContainerStyle={{ gap: espacio[5], paddingTop: espacio[1] }}>
          <Etiqueta tono="exito" icono="check">
            {estadoGarantia(g.tipo)}
          </Etiqueta>
          <View>
            {g.filas.map((f) => (
              <FilaDato key={f.rotulo} rotulo={f.rotulo} valor={f.valor} />
            ))}
          </View>

          <Visor documento={documento} pagina={pagina} onPagina={setPagina} reintentos={reintentos} onReintentar={() => setReintentos((n) => n + 1)} />

          <Boton variante="secundario" icono="descargar" bloque onPress={() => void compartir()} deshabilitado={!documento}>
            Guardar PDF
          </Boton>

          <View style={{ gap: espacio[2] }}>
            <Texto nivel="h3" accessibilityRole="header">
              Verifícalo por tu cuenta
            </Texto>
            <Texto>{g.verificar}</Texto>
          </View>
          <Texto nivel="pie" tono="2">
            Ocultamos los datos personales que no hacen falta para verificar.
          </Texto>
          <LineaResponsable />
        </Desplazable>
      )}
    </Pantalla>
  );
}

/** Visor de comprobante (nuevo): vista previa paginada con zoom. Sin documento: «No pudimos abrir el comprobante.» */
function Visor({ documento, pagina, onPagina, reintentos, onReintentar }: { documento?: string; pagina: number; onPagina: (p: number) => void; reintentos: number; onReintentar: () => void }) {
  const tema = useTema();
  const caja = { height: 460, backgroundColor: tema.superficie, ...esquina.m, overflow: "hidden" as const };
  if (!documento) {
    return (
      <View style={[caja, { alignItems: "center", justifyContent: "center", gap: espacio[3], padding: espacio[5] }]} accessibilityLiveRegion="polite" key={reintentos}>
        <Icono nombre="alerta" tamano={32} />
        <Texto alineacion="center">No pudimos abrir el comprobante.</Texto>
        <Boton variante="texto" onPress={onReintentar}>
          Reintentar
        </Boton>
      </View>
    );
  }
  return (
    <View style={caja}>
      <ScrollView maximumZoomScale={3} minimumZoomScale={1} centerContent contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "center", gap: espacio[3], padding: espacio[5] }}>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Vista previa, página ${pagina} de ${PAGINAS}`}
          style={{ width: 208, height: 280, backgroundColor: color.papel, borderWidth: 1, borderColor: tema.linea, padding: espacio[5], gap: 10 }}
        >
          <View style={{ height: 10, width: "50%", backgroundColor: tema.superficie2, borderRadius: 2 }} />
          {[100, 100, 80, 100, 100, 60, 100, 100, 100].map((a, i) => (
            <View key={i} style={{ height: 6, width: `${a}%`, backgroundColor: tema.superficie2, borderRadius: 2 }} />
          ))}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icono nombre="documento" tamano={16} color={tema.texto2} />
          <Texto nivel="pie" tono="2">{`Vista previa · página ${pagina} de ${PAGINAS}`}</Texto>
        </View>
      </ScrollView>
      <Pressable
        onPress={() => onPagina(pagina >= PAGINAS ? 1 : pagina + 1)}
        accessibilityRole="button"
        accessibilityLabel={`Página ${pagina} de ${PAGINAS}. Siguiente página`}
        hitSlop={10}
        style={{ position: "absolute", bottom: 12, alignSelf: "center", minHeight: 28, paddingHorizontal: 12, justifyContent: "center", borderRadius: 999, backgroundColor: alfa(color.tinta, 0.6) }}
      >
        <Texto nivel="datoPie" style={{ color: color.papel }}>{`${pagina} / ${PAGINAS}`}</Texto>
      </Pressable>
    </View>
  );
}
