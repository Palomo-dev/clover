/**
 * C8 · Pago fallido o reserva vencida (`?motivo=pago|vencida`; `sin_confirmar` cuando la pasarela no dio
 * respuesta clara). Dice si hubo cobro, libera los números y muestra su estado en vivo. «Volver a elegir» abre C4
 * con los que sigan libres ya marcados. Sin gesto de volver: se sale con cerrar.
 */
import { fecha, type EstadoNumero, type Numero } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { ScrollView, View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { Boton, Cabecera, Esqueleto, Estado, Etiqueta, LineaResponsable, Pantalla, Texto, useAtrasAndroid, useTema } from "@/locales";
import { esquina, espacio, fuente, margen } from "@/tema";
import { compra, RESERVA_PENDIENTE } from "./comun/compra";
import { IconoEnContenedor, listaConY } from "./comun/piezas";

type Motivo = "pago" | "vencida" | "sin_confirmar";

const ETIQUETA: Record<EstadoNumero, string> = { disponible: "Disponible", reservado: "Reservado", vendido: "Vendido", tuyo: "Reservado" };

export default function C8Fallo() {
  const { reserva: reservaId, motivo: motivoParam } = useLocalSearchParams<{ reserva: string; motivo?: string }>();
  const motivo: Motivo = motivoParam === "vencida" ? "vencida" : motivoParam === "sin_confirmar" ? "sin_confirmar" : "pago";
  const carga = useCarga(
    async (r) => {
      const enCurso = compra.enCursoPara(reservaId);
      const base = enCurso ?? (reservaId !== RESERVA_PENDIENTE ? await r.reserva(reservaId) : null);
      if (!base) throw new Error("Sin reserva");
      /* Al fallar el pago, los números se liberan aunque quede tiempo de reserva. */
      if (motivo !== "vencida" && reservaId !== RESERVA_PENDIENTE) await r.liberarReserva(reservaId).catch(() => undefined);
      const numeros: Numero[] = await Promise.all(base.numeros.map((n) => r.buscarNumero(base.rifaId, n)));
      return { rifaId: base.rifaId, numeros };
    },
    [reservaId, motivo],
  );

  useEffect(() => {
    if (carga.estado === "listo") compra.setEnCurso(null);
  }, [carga.estado]);

  const cerrar = () => {
    if (router.canDismiss()) router.dismissAll();
    else router.replace("/descubrir");
  };
  useAtrasAndroid(() => {
    cerrar();
    return true;
  });

  const datos = carga.estado === "listo" ? carga.datos : null;
  const libres = datos?.numeros.filter((n) => n.estado === "disponible").map((n) => n.numero) ?? [];
  const tomados = datos?.numeros.filter((n) => n.estado !== "disponible").map((n) => n.numero) ?? [];

  const volverAElegir = () => {
    if (!datos) return;
    router.replace(libres.length > 0 ? `/numeros/${datos.rifaId}?numeros=${libres.join(",")}` : `/numeros/${datos.rifaId}`);
  };
  const reclamo = (
    <Boton variante="texto" onPress={() => router.push("/reclamo/nuevo")}>
      ¿Ves un cobro en tu cuenta? Abre un reclamo
    </Boton>
  );

  const titulo = motivo === "vencida" ? "Tu reserva venció" : "El pago no se completó";
  const cuerpo1 =
    motivo === "vencida"
      ? "Pasaron los 10 minutos y no recibimos el pago. No se hizo ningún cobro."
      : motivo === "sin_confirmar"
        ? "No sabemos aún si se hizo el cobro. Si se hizo y no hay boleto, te lo devolvemos completo."
        : "La pasarela de pagos rechazó el pago. No se hizo ningún cobro.";
  const cuerpo2 = motivo === "vencida" ? "Tus números quedaron libres para otras personas." : "Tus números quedaron libres. Si quieres, puedes volver a elegirlos.";

  return (
    <Pantalla testID="c8">
      <Cabecera iconoAtras="cerrar" etiquetaAtras="Cerrar" onAtras={cerrar} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: margen, paddingBottom: espacio[6], gap: espacio[4] }}>
        <IconoEnContenedor icono="alerta" tono="gris2" />
        <View style={{ gap: espacio[2] }} accessibilityLiveRegion="polite">
          <Texto nivel="h2">{titulo}</Texto>
          <Texto>{cuerpo1}</Texto>
          <Texto>{cuerpo2}</Texto>
        </View>

        {carga.estado === "error" ? (
          <Estado
            icono="alerta"
            titulo="No pudimos cargar tus números"
            texto="Revisa tu conexión e inténtalo de nuevo."
            accion={{ texto: "Reintentar", onPress: carga.reintentar, variante: "secundario" }}
          />
        ) : (
          <TarjetaNumeros numeros={datos?.numeros ?? null} />
        )}
        {tomados.length > 0 ? (
          <Texto nivel="pie" tono="2">{`El ${listaConY(tomados)} ya no está disponible. Puedes elegir otro.`}</Texto>
        ) : null}

        {motivo === "pago" ? <Texto nivel="datoPie" tono="2">{`Referencia del intento: 000000 · ${fecha(new Date())}`}</Texto> : null}

        {motivo === "sin_confirmar" ? reclamo : null}
        <Boton bloque onPress={volverAElegir} deshabilitado={!datos}>
          Volver a elegir
        </Boton>
        {motivo === "pago" ? reclamo : null}
        <LineaResponsable style={{ marginTop: espacio[3] }} />
      </ScrollView>
    </Pantalla>
  );
}

/** Tarjeta de números liberados, con el estado actual en vivo de cada uno. */
function TarjetaNumeros({ numeros }: { numeros: Numero[] | null }) {
  const tema = useTema();
  return (
    <View style={{ borderWidth: 1, borderColor: tema.linea, padding: espacio[4], gap: espacio[3], ...esquina.m }}>
      <Texto nivel="pie" tono="2">
        Tus números
      </Texto>
      {numeros
        ? numeros.map((n) => (
            <View key={n.numero} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }} accessible accessibilityLabel={`${n.numero}, ${ETIQUETA[n.estado]}`}>
              <Texto style={{ fontFamily: fuente.mono, fontWeight: "500", fontSize: 20, lineHeight: 25 }}>{n.numero}</Texto>
              <Etiqueta tono={n.estado === "disponible" ? "neutra" : "pendiente"}>{ETIQUETA[n.estado]}</Etiqueta>
            </View>
          ))
        : [0, 1].map((i) => <Esqueleto key={i} alto={24} />)}
    </View>
  );
}
