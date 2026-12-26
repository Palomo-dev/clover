/** C3 · Garantías: qué revisó Clover, con su comprobante, y qué falta. Verificación, no venta: sin botón de compra. */
import { cuantosPremios, esCombo, nivelDe } from "@clover/datos-compradores";
import { Bloque, FRASE_SIN_AUTORIZACION, InsigniaVerificado } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { RefreshControl, View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { Cabecera, CajaIcono, Desplazable, Enlace, ErrorCarga, Esqueleto, Grupo, LineaResponsable, Pantalla, Texto, useTema } from "@/locales";
import { volverAtras } from "@/navegacion/volver";
import { color, esquina, espacio } from "@/tema";
import { garantiasDe, type Garantia } from "./comun/garantias";

export default function C3Garantias() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const carga = useCarga(
    async (r) => {
      const [{ rifa, rifador }, comprobantes] = await Promise.all([r.rifa(id), r.comprobantes(id)]);
      return { rifa, rifador, comprobantes };
    },
    [id],
  );

  const datos = carga.estado === "listo" ? carga.datos : null;
  const cinco = datos ? nivelDe(datos.rifa) === "cinco" : false;

  return (
    <Pantalla sinZonaInferior testID="c3">
      <Cabecera titulo="Garantías" subtitulo={datos?.rifa.nombre} onAtras={() => volverAtras()} />
      <Desplazable refreshControl={<RefreshControl refreshing={carga.actualizando} onRefresh={() => void carga.recargar()} />} contentContainerStyle={{ gap: espacio[4] }}>
        {carga.estado === "error" ? (
          <ErrorCarga onReintentar={carga.reintentar} />
        ) : !datos ? (
          <>
            <Esqueleto alto={128} />
            {Array.from({ length: 4 }, (_, i) => (
              <Esqueleto key={i} alto={120} />
            ))}
          </>
        ) : (
          <>
            <Bloque tono={cinco ? "trebol" : "pino"} style={{ gap: 6 }}>
              <View style={{ marginBottom: espacio[3] }}>
                <InsigniaVerificado tamano={40} decorativo />
              </View>
              <Texto nivel="h1" style={{ fontSize: 30, lineHeight: 34 }}>
                {cinco ? "5 garantías" : "Verificada por Clover"}
              </Texto>
              <Texto tono="2">
                {esCombo(datos.rifa)
                  ? `Los ${cuantosPremios(datos.rifa)} premios se revisan y se respaldan por aparte.${cinco ? "" : ` ${FRASE_SIN_AUTORIZACION}`}`
                  : cinco ? "Cada una tiene su comprobante. Clover los revisa antes de publicar la rifa." : `Revisamos a quien rifa y el premio. ${FRASE_SIN_AUTORIZACION}`}
              </Texto>
            </Bloque>
            <Grupo>
              {garantiasDe(datos.rifa, datos.rifador, datos.comprobantes).map((g, i, todas) => {
              const comprobante = g.cumplida ? datos.comprobantes.find((c) => c.tipo === g.tipo) : undefined;
              return <FilaGarantia key={g.tipo} g={g} linea={i < todas.length - 1} onVer={comprobante ? () => router.push(`/rifa/${id}/garantias/${comprobante.id}`) : undefined} />;
              })}
            </Grupo>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: espacio[2] }}>
              <Texto nivel="pie" tono="2">
                ¿Ves algo que no cuadra?
              </Texto>
              <Enlace etiqueta="Reportar esta rifa" onPress={() => router.push(`/reportar?tipo=rifa&id=${id}`)}>
                Reportar
              </Enlace>
            </View>
            <LineaResponsable />
          </>
        )}
      </Desplazable>
    </Pantalla>
  );
}

function FilaGarantia({ g, linea, onVer }: { g: Garantia; linea: boolean; onVer?: () => void }) {
  const tema = useTema();
  return (
    <View style={{ flexDirection: "row", gap: 14, paddingVertical: espacio[4], borderBottomWidth: linea ? 1 : 0, borderBottomColor: tema.borde }}>
      {g.tipo === "rifador" && g.cumplida ? (
        <View style={[{ width: 44, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: color.energia }, esquina.celda]}>
          <InsigniaVerificado tamano={24} decorativo />
        </View>
      ) : (
        <CajaIcono icono={g.cumplida ? g.icono : "reloj"} tono={g.cumplida ? "verde" : "gris"} />
      )}
      <View style={{ flex: 1, gap: 4 }}>
        <Texto nivel="cuerpoFuerte" accessibilityRole="header">
          {g.titulo}
        </Texto>
        <Texto nivel="pie" tono="2">
          {g.descripcion}
        </Texto>
        {g.dato ? <Texto nivel="datoPie">{g.dato}</Texto> : null}
        {onVer ? (
          <View style={{ marginTop: 6 }}>
            <Enlace onPress={onVer} etiqueta={`Ver comprobante: ${g.titulo}`}>
              Ver comprobante
            </Enlace>
          </View>
        ) : null}
      </View>
    </View>
  );
}
