/**
 * C3 · Garantías. Cada sello con su comprobante, en el orden fijo, y «Reportar esta rifa».
 * Verificación, no venta: sin botón de compra.
 */
import { router, useLocalSearchParams } from "expo-router";
import { RefreshControl, View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { Boton, Cabecera, Desplazable, Esqueleto, Estado, LineaResponsable, Pantalla, Texto, useTema } from "@/locales";
import { esquina, espacio } from "@/tema";
import { garantia, ORDEN_GARANTIAS } from "./comun/garantias";
import { IconoEnContenedor } from "./comun/piezas";
import { volverAtras } from "@/navegacion/volver";

export default function C3Garantias() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const carga = useCarga(
    async (r) => {
      const [{ rifa, rifador }, comprobantes] = await Promise.all([r.rifa(id), r.comprobantes(id)]);
      return { rifa, rifador, comprobantes };
    },
    [id],
  );

  return (
    <Pantalla sinZonaInferior testID="c3">
      <Cabecera titulo="Garantías" onAtras={() => volverAtras()} />
      {carga.estado === "error" ? (
        <Estado
          icono="alerta"
          titulo="No pudimos cargar las garantías"
          texto="Revisa tu conexión e inténtalo de nuevo."
          accion={{ texto: "Reintentar", onPress: carga.reintentar, variante: "secundario" }}
        />
      ) : (
        <Desplazable
          refreshControl={<RefreshControl refreshing={carga.actualizando} onRefresh={() => void carga.recargar()} />}
          contentContainerStyle={{ gap: espacio[5], paddingTop: espacio[2] }}
        >
          <View style={{ gap: espacio[1] }}>
            <Texto nivel="h2">Garantías de esta rifa</Texto>
            {carga.estado === "listo" ? (
              <Texto nivel="pie" tono="2">{`${carga.datos.rifa.nombre} · ${carga.datos.rifador.nombre}`}</Texto>
            ) : (
              <Esqueleto alto={14} ancho="70%" />
            )}
          </View>
          <Texto tono="2">Cada sello tiene su comprobante. Clover los revisa antes de publicar la rifa.</Texto>

          <View style={{ gap: 12 }}>
            {carga.estado === "listo"
              ? ORDEN_GARANTIAS.map((tipo) => {
                  const g = garantia(tipo, carga.datos.rifa, carga.datos.rifador);
                  const comprobante = carga.datos.comprobantes.find((c) => c.tipo === tipo);
                  return (
                    <FilaGarantia
                      key={tipo}
                      titulo={g.titulo}
                      insignia={tipo === "rifador"}
                      descripcion={g.descripcion}
                      dato={g.dato}
                      onVer={comprobante ? () => router.push(`/rifa/${id}/garantias/${comprobante.id}`) : undefined}
                    />
                  );
                })
              : Array.from({ length: 5 }, (_, i) => <Esqueleto key={i} alto={120} style={esquina.m} />)}
          </View>

          <View style={{ gap: espacio[1], alignItems: "flex-start" }}>
            <Texto nivel="pie" tono="2">
              ¿Ves algo que no cuadra?
            </Texto>
            <Boton variante="texto" style={{ paddingHorizontal: 0 }} onPress={() => router.push(`/reportar?tipo=rifa&id=${id}`)}>
              Reportar esta rifa
            </Boton>
          </View>
          <LineaResponsable />
        </Desplazable>
      )}
    </Pantalla>
  );
}

/** Fila de garantía (nuevo): tarjeta con ícono, título, descripción, dato del comprobante y enlace. */
function FilaGarantia({ titulo, descripcion, dato, onVer, insignia }: { titulo: string; descripcion: string; dato: string; onVer?: () => void; insignia?: boolean }) {
  const tema = useTema();
  return (
    <View style={{ flexDirection: "row", gap: espacio[3], padding: espacio[4], borderWidth: 1, borderColor: tema.linea, ...esquina.m }}>
      <IconoEnContenedor icono="verificado" insignia={insignia} />
      <View style={{ flex: 1, gap: espacio[1], alignItems: "flex-start" }}>
        <Texto nivel="cuerpoFuerte" accessibilityRole="header">
          {titulo}
        </Texto>
        <Texto tono="2">{descripcion}</Texto>
        <Texto nivel="dato">{dato}</Texto>
        {onVer ? (
          <Boton variante="texto" style={{ paddingHorizontal: 0 }} onPress={onVer} etiqueta={`Ver comprobante: ${titulo}`}>
            Ver comprobante
          </Boton>
        ) : null}
      </View>
    </View>
  );
}
