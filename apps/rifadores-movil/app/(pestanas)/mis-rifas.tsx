/**
 * Mis rifas (raíz de la pestaña, sin código de pantalla): las rifas del rifador agrupadas por
 * quién tiene la siguiente acción. Cada fila abre R13, R14, R15, R16 o R17 según el estado (COMUN.md, «Navegación»).
 * Variantes (`?variante=`): normal · vacio · estados (la rifa principal en cada estado del
 * cierre, para revisar la navegación) · aleatorio (suma la rifa de ejemplo con número aleatorio, RF-00231, que la
 * lista de ejemplo no trae) · cargando.
 * TR2: las rifas con número aleatorio dicen «Número aleatorio en vivo» en lugar de la lotería y, con las ventas
 * cerradas o ya sorteadas, abren el día del sorteo (`/rifa/[id]/sorteo`).
 */
import { formatearCantidad, formatearFecha, formatearPesos, loteria, type BorradorRifa, type EstadoRifa, type Rifa } from "@clover/datos-rifadores";
import { RIFA_TRACER } from "@clover/datos-rifadores/ejemplo";
import { textoPorcentaje } from "@clover/ui-movil";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { View } from "react-native";
import { useAlVolver } from "@/datos/alVolver";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, ErrorCarga, Esqueleto, Fila, Grupo, MiniaturaDePremio, Pantalla, PortadaPremio, type PremioConFoto, Progreso, SelloGarantias, Tarjeta, Texto, Vacio, type TonoMiniatura } from "@/locales";
import { claro, espacio, radio } from "@/tema";
import { elegirVariante, rutaDeRifa } from "@/flujos/f6/logica";
import { avanceDeBorrador } from "@/flujos/f5/pasos";

const VARIANTES = ["normal", "vacio", "estados", "aleatorio", "cargando"] as const;

/** Grupos de la lista, en orden: primero lo que espera algo de quien organiza. */
const GRUPOS: { titulo: string; estados: EstadoRifa[] }[] = [
  { titulo: "Te toca a ti", estados: ["Borrador", "Con observaciones", "Autorizada", "Aprobada", "Sorteada"] },
  { titulo: "En venta", estados: ["En venta"] },
  { titulo: "En revisión", estados: ["En revisión", "Radicada"] },
  { titulo: "Sorteo y entrega", estados: ["Ganador no vendido", "Ventas cerradas", "Premio entregado"] },
  { titulo: "Terminadas", estados: ["Liquidada", "Rechazada", "Cancelada"] },
];

/** Qué sigue en cada estado, y el color de su miniatura. */
const SIGUE: Partial<Record<EstadoRifa, { texto: string; tono: TonoMiniatura }>> = {
  "Con observaciones": { texto: "Corrige lo que te pedimos", tono: "menta" },
  Autorizada: { texto: "Ya la puedes publicar", tono: "menta" },
  Aprobada: { texto: "Ya la puedes publicar", tono: "menta" },
  Rechazada: { texto: "Mira el motivo", tono: "tinta" },
  Cancelada: { texto: "Mira el motivo", tono: "tinta" },
  Sorteada: { texto: "Coordina la entrega", tono: "tinta" },
  "Ganador no vendido": { texto: "Nadie tenía ese boleto, se sortea de nuevo", tono: "menta" },
  "En revisión": { texto: "Te avisamos cuando haya respuesta", tono: "pino" },
  Radicada: { texto: "Te avisamos cuando haya respuesta", tono: "pino" },
  "Premio entregado": { texto: "Sigue tu liquidación", tono: "trebol" },
  Liquidada: { texto: "Mira tu liquidación", tono: "trebol" },
};

const CIERRE: EstadoRifa[] = ["Ventas cerradas", "Sorteada", "Ganador no vendido", "Premio entregado", "Liquidada"];

export default function MisRifas() {
  const params = useLocalSearchParams<{ variante?: string }>();
  const variante = elegirVariante(params.variante, VARIANTES, "normal");
  const { abrirHojaCrear } = useApp();
  const datos = useCarga(async (repo) => {
    const [rifas, rifador, borrador] = await Promise.all([repo.listarRifas(), repo.obtenerRifador(), repo.obtenerBorrador()]);
    return { rifas, rifador, borrador };
  });
  // Al salir del asistente, el borrador dice el paso en el que quedó.
  useAlVolver(datos.recargar);
  const cabecera = { titulo: "Mis rifas", grande: true };

  if (datos.estado === "error") {
    return (
      <Pantalla cabecera={cabecera}>
        <ErrorCarga titulo="No pudimos cargar tus rifas" mensaje="Siguen igual. Revisa tu conexión e intenta de nuevo." onReintentar={datos.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || datos.estado === "cargando") {
    return (
      <Pantalla cabecera={cabecera}>
        <View accessible accessibilityLabel="Cargando tus rifas" style={{ gap: espacio[4] }}>
          <Esqueleto alto={190} />
          <Esqueleto alto={24} ancho={158} style={{ marginTop: espacio[3] }} />
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <Esqueleto alto={52} ancho={52} />
              <View style={{ flex: 1, gap: espacio[2] }}>
                <Esqueleto ancho="80%" />
                <Esqueleto ancho="50%" alto={12} />
              </View>
            </View>
          ))}
        </View>
      </Pantalla>
    );
  }

  const { rifador, borrador } = datos.datos;
  let rifas: Rifa[] = variante === "vacio" ? [] : datos.datos.rifas;
  if (variante === "estados" && rifas[0]) {
    const base = rifas[0];
    rifas = [base, ...CIERRE.map((estado) => ({ ...base, estado }))];
  }
  // Solo para revisar TR2 con los datos de ejemplo: la rifa con número aleatorio no está en `listarRifas`.
  if (variante === "aleatorio" && !rifas.some((r) => r.id === RIFA_TRACER.id)) rifas = [...rifas, RIFA_TRACER];
  // El borrador va con su propia fila, que dice en qué paso quedó y vuelve ahí. El asistente retoma uno solo.
  const suelto = variante === "vacio" ? null : borrador;
  rifas = rifas.filter((r) => r.estado !== "Borrador");

  if (rifas.length === 0 && !suelto) {
    return (
      <Pantalla cabecera={cabecera}>
        <Vacio
          icono="regalo"
          titulo="Aún no tienes rifas"
          texto="Crea la primera. Te acompañamos paso a paso."
          accion={<Boton texto="Crear una rifa" variante="compra" bloque onPress={abrirHojaCrear} />}
        />
      </Pantalla>
    );
  }

  return (
    <Pantalla cabecera={cabecera} onActualizar={datos.recargar} actualizando={datos.actualizando} contenidoStyle={{ gap: 28, paddingTop: espacio[3] }}>
      {GRUPOS.map((g, n) => {
        const lista = rifas.filter((r) => g.estados.includes(r.estado));
        const conBorrador = n === 0 ? suelto : null;
        const cuantas = lista.length + (conBorrador ? 1 : 0);
        if (cuantas === 0) return null;
        return (
          <View key={g.titulo} style={{ gap: espacio[3] }}>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: espacio[2] }}>
              <Texto nivel="h2">{g.titulo}</Texto>
              <Texto nivel="h3" accessibilityRole="text" tono="secundario">
                {formatearCantidad(cuantas)}
              </Texto>
            </View>
            {g.titulo === "En venta" ? (
              lista.map((r) => <TarjetaEnVenta key={r.id} rifa={r} />)
            ) : (
              <Grupo>
                {conBorrador ? <FilaBorrador borrador={conBorrador} /> : null}
                {lista.map((r, i) => (
                  <FilaRifa key={`${r.id}-${r.estado}-${i}`} rifa={r} />
                ))}
              </Grupo>
            )}
          </View>
        );
      })}
      {rifador.rifasRealizadas > 0 ? (
        <Grupo>
          <Fila
            icono="historial"
            titulo="Historial"
            detalle={`${formatearCantidad(rifador.rifasRealizadas)} ${rifador.rifasRealizadas === 1 ? "rifa realizada" : "rifas realizadas"} · ${formatearCantidad(rifador.premiosEntregados)} ${rifador.premiosEntregados === 1 ? "premio entregado" : "premios entregados"}`}
            onPress={() => router.push("/cuenta/historial")}
          />
        </Grupo>
      ) : null}
    </Pantalla>
  );
}

const comoSortea = (rifa: Rifa) => (rifa.tipoSorteo === "aleatorio" ? `En vivo, ${rifa.horaSorteo}` : loteria(rifa.loteria).nombre);

/** La rifa que está vendiendo: la foto y el recaudo mandan. */
function TarjetaEnVenta({ rifa }: { rifa: Rifa }) {
  const vendidos = `${formatearCantidad(rifa.vendidos)} de ${formatearCantidad(rifa.boletos)} vendidos`;
  return (
    <Tarjeta
      onPress={() => router.push(rutaDeRifa(rifa.id, rifa.estado) as Href)}
      etiqueta={`${rifa.titulo}, ${rifa.estado}. ${formatearPesos(rifa.vendidos * rifa.precio)}, ${vendidos}. Sorteo ${formatearFecha(rifa.fechaSorteo)}, ${comoSortea(rifa)}`}
      style={{ padding: 0, gap: 0 }}
    >
      <PortadaPremio premio={rifa.premio} style={{ height: 150, aspectRatio: undefined, borderTopLeftRadius: radio.tarjeta, borderTopRightRadius: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }} />
      <View style={{ padding: espacio[4] }}>
        <Texto nivel="h2" accessibilityRole="text">
          {rifa.titulo}
        </Texto>
        <SelloGarantias transparente nivel={rifa.autorizacion ? "cinco" : "verificada"} resolucion={rifa.autorizacion} style={{ marginTop: 2 }} />
        <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: espacio[3], marginTop: espacio[3] }}>
          <Texto nivel="h1" accessibilityRole="text" numberOfLines={1} adjustsFontSizeToFit style={{ flexShrink: 1, fontSize: 30, lineHeight: 34 }}>
            {formatearPesos(rifa.vendidos * rifa.precio)}
          </Texto>
          <Texto nivel="h3" accessibilityRole="text">
            {textoPorcentaje(rifa.vendidos, rifa.boletos)}
          </Texto>
        </View>
        <View style={{ marginTop: espacio[2] }}>
          <Progreso valor={(rifa.vendidos * 100) / rifa.boletos} />
        </View>
        <Texto nivel="pieFuerte" style={{ marginTop: espacio[2] }}>
          {vendidos}
        </Texto>
        <Texto nivel="pie" tono="secundario">
          Sortea el {formatearFecha(rifa.fechaSorteo)} · {comoSortea(rifa)}
        </Texto>
      </View>
    </Tarjeta>
  );
}

function FilaRifa({ rifa }: { rifa: Rifa }) {
  const aleatorio = rifa.tipoSorteo === "aleatorio";
  const ruta = aleatorio && (rifa.estado === "Ventas cerradas" || rifa.estado === "Sorteada" || rifa.estado === "Ganador no vendido") ? `/rifa/${rifa.id}/sorteo` : rutaDeRifa(rifa.id, rifa.estado);
  const sigue = SIGUE[rifa.estado];
  const cuando = () => (aleatorio ? `En vivo el ${formatearFecha(rifa.fechaSorteo)} a las ${rifa.horaSorteo}` : `Sortea el ${formatearFecha(rifa.fechaSorteo)} a las ${rifa.horaSorteo}`);
  return (
    <FilaPremio
      titulo={rifa.titulo}
      estado={rifa.estado}
      detalle={sigue?.texto ?? cuando()}
      tono={sigue?.tono ?? "menta"}
      premio={rifa.premio}
      onPress={() => router.push(ruta as Href)}
    />
  );
}

function FilaBorrador({ borrador }: { borrador: BorradorRifa }) {
  const avance = avanceDeBorrador(borrador);
  return (
    <FilaPremio
      titulo={borrador.premio.nombre || "Tu rifa"}
      estado="Borrador"
      detalle={`Sigue en el paso ${avance.numero} de ${avance.total}`}
      tono="menta"
      premio={borrador.premio}
      onPress={() => router.push(avance.ruta)}
    />
  );
}

function FilaPremio({ titulo, estado, detalle, tono, premio, onPress }: { titulo: string; estado: string; detalle: string; tono: TonoMiniatura; premio: PremioConFoto; onPress: () => void }) {
  return (
    <Fila
      izquierda={<MiniaturaDePremio premio={premio} tono={tono} />}
      marca
      titulo={titulo}
      etiqueta={`${titulo}, ${estado}. ${detalle}`}
      detalle={
        <>
          <Texto nivel="pieFuerte" style={{ color: claro.texto }}>
            {estado}
          </Texto>
          {`\n${detalle}`}
        </>
      }
      onPress={onPress}
    />
  );
}
