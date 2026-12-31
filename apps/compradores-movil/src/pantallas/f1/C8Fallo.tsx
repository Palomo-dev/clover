/**
 * C8 · Pago fallido o reserva vencida (`?motivo=pago|vencida`; `sin_confirmar` cuando la pasarela no dio
 * respuesta clara). Dice si hubo cobro. Tras un pago rechazado la reserva sigue hasta que venza: «Intentar de nuevo»
 * vuelve al pago con ella. Si ya no sirve, suelta los números, muestra su estado en vivo y «Volver a elegir» abre C4
 * con los que sigan libres ya marcados. Sin gesto de volver: se sale con cerrar.
 */
import { fecha, type EstadoNumero, type Numero } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { Boton, Cabecera, Desplazable, Dock, Enlace, ErrorCarga, Esqueleto, Etiqueta, Grupo, Icono, LineaResponsable, Pantalla, Seccion, Texto, TituloGrande, useAtrasAndroid, useTema } from "@/locales";
import { color, esquina, espacio, mono } from "@/tema";
import { compra, RESERVA_PENDIENTE } from "./comun/compra";
import { listaConY } from "./comun/piezas";

type Motivo = "pago" | "vencida" | "sin_confirmar";

const ETIQUETA: Record<EstadoNumero, string> = { disponible: "Disponible", reservado: "Ya lo reservaron", vendido: "Ya se vendió", tuyo: "En revisión" };

export default function C8Fallo() {
  const { reserva: reservaId, motivo: motivoParam, referencia } = useLocalSearchParams<{ reserva: string; motivo?: string; referencia?: string }>();
  const motivo: Motivo = motivoParam === "vencida" ? "vencida" : motivoParam === "sin_confirmar" ? "sin_confirmar" : "pago";
  const carga = useCarga(
    async (r) => {
      const enCurso = compra.enCursoPara(reservaId);
      const base = enCurso ?? (reservaId !== RESERVA_PENDIENTE ? await r.reserva(reservaId) : null);
      if (!base) throw new Error("Sin reserva");
      const reserva = motivo === "pago" && reservaId !== RESERVA_PENDIENTE ? await r.reserva(reservaId).catch(() => null) : null;
      const viva = reserva !== null && reserva.vigente !== false && Date.parse(reserva.vence) > Date.now();
      if (!viva && motivo !== "vencida" && reservaId !== RESERVA_PENDIENTE) await r.liberarReserva(reservaId).catch(() => undefined);
      const numeros: Numero[] = await Promise.all(base.numeros.map((n) => r.buscarNumero(base.rifaId, n)));
      return { rifaId: base.rifaId, numeros, viva };
    },
    [reservaId, motivo],
  );

  const viva = carga.estado === "listo" && carga.datos.viva;
  useEffect(() => {
    if (carga.estado === "listo" && !viva) compra.setEnCurso(null);
  }, [carga.estado, viva]);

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
  const tomados = viva ? [] : datos?.numeros.filter((n) => n.estado !== "disponible").map((n) => n.numero) ?? [];

  const seguir = () => {
    if (!datos) return;
    if (viva) return router.replace(`/compra/${reservaId}`);
    router.replace(libres.length > 0 ? `/numeros/${datos.rifaId}?numeros=${libres.join(",")}` : `/numeros/${datos.rifaId}`);
  };
  const duda = motivo === "sin_confirmar";
  const titulo = motivo === "vencida" ? "Se acabó el tiempo" : duda ? "Estamos revisando el cobro" : "El pago no pasó";
  const cuerpo =
    motivo === "vencida"
      ? "Pasaron los 10 minutos sin recibir el pago. No se hizo ningún cobro."
      : duda
        ? "Aún no sabemos si se hizo. Si se hizo y no hay boleto, te devolvemos todo."
        : `La pasarela lo rechazó. No se hizo ningún cobro.${viva ? ` ${datos?.numeros.length === 1 ? "Tu número sigue reservado" : "Tus números siguen reservados"} mientras se acaba el tiempo.` : ""}`;

  return (
    <Pantalla sinZonaInferior testID="c8">
      <Cabecera iconoAtras="cerrar" etiquetaAtras="Cerrar" onAtras={cerrar} />
      <Desplazable contentContainerStyle={{ gap: espacio[5] }}>
        <View style={[{ width: 72, height: 72, alignItems: "center", justifyContent: "center", backgroundColor: color.reserva }, esquina.tarjeta]}>
          <Icono nombre={motivo === "pago" ? "alerta" : "reloj"} tamano={32} color={color.estructura} />
        </View>
        <View accessibilityLiveRegion="polite">
          <TituloGrande detalle={cuerpo}>{titulo}</TituloGrande>
        </View>

        <Seccion titulo="Tus números">
          {carga.estado === "error" ? <ErrorCarga onReintentar={carga.reintentar} /> : <ListaDeNumeros numeros={datos?.numeros ?? null} viva={viva} />}
          {tomados.length > 0 ? <Texto nivel="pie" tono="2">{`El ${listaConY(tomados)} ya no está disponible. Puedes elegir otro.`}</Texto> : null}
        </Seccion>

        {motivo === "vencida" ? null : <Enlace onPress={() => router.push("/reclamo/nuevo")}>{duda ? "Abrir un reclamo" : "¿Ves un cobro en tu cuenta? Abre un reclamo"}</Enlace>}
        {motivo === "pago" && referencia ? <Texto nivel="datoPie" tono="2">{`Referencia del intento: ${referencia} · ${fecha(new Date())}`}</Texto> : null}
        <LineaResponsable />
      </Desplazable>
      <Dock>
        <Boton onPress={seguir} deshabilitado={!datos}>
          {viva ? "Intentar de nuevo" : "Volver a elegir"}
        </Boton>
      </Dock>
    </Pantalla>
  );
}

/** Los números de la reserva con su estado de ahora. */
function ListaDeNumeros({ numeros, viva }: { numeros: Numero[] | null; viva: boolean }) {
  const tema = useTema();
  if (!numeros) return <Esqueleto alto={112} />;
  const etiqueta = (n: Numero) => (viva ? "Reservado para ti" : ETIQUETA[n.estado]);
  return (
    <Grupo>
      {numeros.map((n, i) => (
        <View
          key={n.numero}
          accessible
          accessibilityLabel={`${n.numero}, ${etiqueta(n)}`}
          style={{ minHeight: 60, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: i < numeros.length - 1 ? 1 : 0, borderBottomColor: tema.borde }}
        >
          <Texto style={{ ...mono, fontSize: 24, lineHeight: 30 }}>{n.numero}</Texto>
          <Etiqueta tono={viva || n.estado === "disponible" ? "exito" : "neutra"}>{etiqueta(n)}</Etiqueta>
        </View>
      ))}
    </Grupo>
  );
}
