/**
 * Mis rifas (raíz de la pestaña, sin código de pantalla): las rifas del rifador agrupadas por
 * estado. Cada fila abre R13, R14, R15, R16 o R17 según el estado (COMUN.md, «Navegación»).
 * Variantes (`?variante=`): normal · vacio · estados (la rifa principal en cada estado del
 * cierre, para revisar la navegación) · aleatorio (suma la rifa de ejemplo con número aleatorio, RF-00231, que la
 * lista de ejemplo no trae) · cargando.
 * TR2: las rifas con número aleatorio dicen «Número aleatorio en vivo» en lugar de la lotería y, con las ventas
 * cerradas o ya sorteadas, abren el día del sorteo (`/rifa/[id]/sorteo`).
 */
import { formatearCantidad, formatearFecha, loteria, type EstadoRifa, type Rifa } from "@clover/datos-rifadores";
import { RIFA_TRACER } from "@clover/datos-rifadores/ejemplo";
import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, ErrorCarga, Pantalla, Progreso, Tarjeta, Texto, Vacio } from "@/locales";
import { espacio } from "@/tema";
import { ChipEstado, Esqueleto, HuesosFilas } from "@/flujos/f6/componentes";
import { elegirVariante, porcentajeVendido, rutaDeRifa } from "@/flujos/f6/logica";

const VARIANTES = ["normal", "vacio", "estados", "aleatorio", "cargando"] as const;

/** Grupos de la lista, en orden. */
const GRUPOS: { titulo: string; estados: EstadoRifa[] }[] = [
  { titulo: "En venta", estados: ["En venta"] },
  { titulo: "En revisión", estados: ["Borrador", "En revisión", "Con observaciones", "Radicada", "Autorizada"] },
  { titulo: "Sorteo y entrega", estados: ["Ventas cerradas", "Sorteada", "Premio entregado"] },
  { titulo: "Terminadas", estados: ["Liquidada"] },
];

const CIERRE: EstadoRifa[] = ["Ventas cerradas", "Sorteada", "Premio entregado", "Liquidada"];

export default function MisRifas() {
  const params = useLocalSearchParams<{ variante?: string }>();
  const variante = elegirVariante(params.variante, VARIANTES, "normal");
  const { abrirHojaCrear } = useApp();
  const datos = useCarga(async (repo) => {
    const [rifas, rifador] = await Promise.all([repo.listarRifas(), repo.obtenerRifador()]);
    return { rifas, rifador };
  });
  const cabecera = { titulo: "Mis rifas", atras: false };

  if (datos.estado === "error") {
    return (
      <Pantalla cabecera={cabecera} conPestanas>
        <ErrorCarga mensaje={datos.error} onReintentar={datos.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || datos.estado === "cargando") {
    return (
      <Pantalla cabecera={cabecera} conPestanas>
        <Esqueleto>
          <HuesosFilas n={3} alto={120} />
        </Esqueleto>
      </Pantalla>
    );
  }

  const { rifador } = datos.datos;
  let rifas: Rifa[] = variante === "vacio" ? [] : datos.datos.rifas;
  if (variante === "estados" && rifas[0]) {
    const base = rifas[0];
    rifas = [base, ...CIERRE.map((estado) => ({ ...base, estado }))];
  }
  // Solo para revisar TR2 con los datos de ejemplo: la rifa con número aleatorio no está en `listarRifas`.
  if (variante === "aleatorio" && !rifas.some((r) => r.id === RIFA_TRACER.id)) rifas = [...rifas, RIFA_TRACER];

  return (
    <Pantalla cabecera={cabecera} conPestanas onActualizar={datos.recargar} actualizando={datos.actualizando}>
      {rifas.length === 0 ? (
        <Vacio
          icono="rifas"
          titulo="Aún no tienes rifas"
          texto="Crea tu primera rifa: te guiamos paso a paso y Clover la revisa antes de ponerla en venta."
          accion={<Boton texto="Crear una rifa" icono="mas" onPress={abrirHojaCrear} />}
        />
      ) : (
        GRUPOS.map((g) => {
          const lista = rifas.filter((r) => g.estados.includes(r.estado));
          if (lista.length === 0) return null;
          return (
            <View key={g.titulo} style={{ gap: espacio[3] }}>
              <View style={estilos.grupo}>
                <Texto nivel="cuerpoFuerte" accessibilityRole="header">
                  {g.titulo}
                </Texto>
                <Texto nivel="dato">{formatearCantidad(lista.length)}</Texto>
              </View>
              {lista.map((r, i) => (
                <FilaRifa key={`${r.id}-${r.estado}-${i}`} rifa={r} />
              ))}
            </View>
          );
        })
      )}
      {variante !== "vacio" && rifador.rifasRealizadas > 0 ? (
        <Tarjeta variante="gris">
          <Texto nivel="cuerpoFuerte">Historial</Texto>
          <Texto tono="secundario">
            <Texto mono tono="secundario">{formatearCantidad(rifador.rifasRealizadas)}</Texto> rifas realizadas ·{" "}
            <Texto mono tono="secundario">{formatearCantidad(rifador.premiosEntregados)}</Texto> premios entregados
          </Texto>
          <Boton texto="Ver el historial" variante="texto" iconoFinal="adelante" onPress={() => router.push("/cuenta/historial")} style={{ alignSelf: "flex-start", marginLeft: -espacio[2] }} />
        </Tarjeta>
      ) : null}
    </Pantalla>
  );
}

function FilaRifa({ rifa }: { rifa: Rifa }) {
  const enVenta = rifa.estado === "En venta";
  const pct = porcentajeVendido(rifa.vendidos, rifa.boletos);
  const aleatorio = rifa.tipoSorteo === "aleatorio";
  const lot = aleatorio ? "Número aleatorio en vivo" : loteria(rifa.loteria).nombre;
  const ruta = aleatorio && (rifa.estado === "Ventas cerradas" || rifa.estado === "Sorteada") ? `/rifa/${rifa.id}/sorteo` : rutaDeRifa(rifa.id, rifa.estado);
  const verde = rifa.estado === "Premio entregado";
  return (
    <Tarjeta
      onPress={() => router.push(ruta)}
      etiqueta={`${rifa.titulo}, ${rifa.estado}. ${enVenta ? `${formatearCantidad(rifa.vendidos)} de ${formatearCantidad(rifa.boletos)} vendidos. ` : ""}Sorteo ${formatearFecha(rifa.fechaSorteo)}, ${lot}`}
      style={{ gap: espacio[2] }}
    >
      <View style={estilos.titulo}>
        <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
          {rifa.titulo}
        </Texto>
        <ChipEstado texto={rifa.estado} tipo={verde ? "verde" : "contorno"} />
      </View>
      {enVenta ? (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
            <View style={{ flex: 1 }}>
              <Progreso valor={pct} />
            </View>
            <Texto nivel="pie" mono>
              {pct} %
            </Texto>
          </View>
          <Texto nivel="pie" mono tono="secundario">
            {formatearCantidad(rifa.vendidos)} de {formatearCantidad(rifa.boletos)} vendidos
          </Texto>
        </>
      ) : null}
      <Texto nivel="pie" tono="secundario">
        Sorteo <Texto nivel="pie" mono tono="secundario">{formatearFecha(rifa.fechaSorteo)} · {rifa.horaSorteo}</Texto> · {lot}
      </Texto>
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  grupo: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  titulo: { flexDirection: "row", alignItems: "flex-start", gap: espacio[2], flexWrap: "wrap" },
});
