/**
 * Piezas del asistente (C30, C31): respuesta con el símbolo de Clover al lado, indicador de que está pensando, resumen
 * de compra con confirmación explícita, la pasarela de pagos y el boleto aprobado.
 * El formulario de pago es el mismo de C6: el número de la tarjeta nunca llega a Clover ni al asistente.
 */
import { MEDIOS_PAGO, fecha, fechaHora, hora, nivelDe, nombreLoteria, numeroBoleto, pesos, type CamposCobro, type Comprador, type FormularioCobro, type MedioPago, type Rifa, type Rifador } from "@clover/datos-compradores";
import { Boleto as BoletoBase, useReducirMovimiento } from "@clover/ui-movil";
import { useEffect, useState, type ReactNode } from "react";
import { Animated, View } from "react-native";
import { FormularioCobroPasarela, FormularioCodigo, type ComoSePaga, type PasoCodigo } from "@/adaptadores/cobro";
import { FormularioPasarela } from "@/adaptadores/pasarela";
import { FotoRifa } from "@/pantallas/comun/rifa";
import { FichaNumero } from "@/pantallas/f2/comun/componentes";
import { Aviso, Boton, CajaIcono, Icono, LineaResponsable, SelloGarantias, Tarjeta, Texto, useTema } from "@/locales";
import { color, esquina, espacio } from "@/tema";
import { AvatarAsistente } from "./piezas";

/** Respuesta sin burbuja: el símbolo de Clover a la izquierda y el contenido al lado. */
export function Respuesta({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", gap: espacio[2] }}>
      <AvatarAsistente tamano={32} />
      <View style={{ flex: 1, gap: espacio[3], paddingTop: 4 }}>{children}</View>
    </View>
  );
}

/** Tres puntos que laten; quietos con «reducir movimiento». */
export function Pensando() {
  const quieto = useReducirMovimiento();
  const [valores] = useState(() => [0, 1, 2].map(() => new Animated.Value(0.3)));
  useEffect(() => {
    if (quieto) return;
    const animacion = Animated.loop(
      Animated.stagger(
        180,
        valores.map((v) => Animated.sequence([Animated.timing(v, { toValue: 1, duration: 300, useNativeDriver: true }), Animated.timing(v, { toValue: 0.3, duration: 300, useNativeDriver: true })])),
      ),
    );
    animacion.start();
    return () => animacion.stop();
  }, [valores, quieto]);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }} accessibilityLiveRegion="polite" accessibilityLabel="Pensando…">
      <View style={{ flexDirection: "row", gap: 4 }}>
        {valores.map((v, i) => (
          <Animated.View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color.protagonista, opacity: v }} />
        ))}
      </View>
      <Texto tono="2">Pensando…</Texto>
    </View>
  );
}

/** Resumen de compra en el chat. Con `activo`, sus dos botones: nada se reserva sin tocar «Sí, reservar». */
export function ResumenCompra({
  rifa,
  rifador,
  numero,
  comprador,
  activo,
  reservando,
  pregunta,
  onReservar,
  onCambiar,
}: {
  rifa: Rifa;
  rifador: Rifador;
  numero: string;
  comprador: Comprador | null;
  activo: boolean;
  reservando: boolean;
  pregunta: string;
  onReservar: () => void;
  onCambiar: () => void;
}) {
  const tema = useTema();
  return (
    <Tarjeta style={{ gap: espacio[3] }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
        <FotoRifa rifa={rifa} proporcion="1:1" style={[{ width: 56 }, esquina.chica]} />
        <View style={{ flex: 1, gap: 1 }}>
          <Texto nivel="h3">{rifa.nombre}</Texto>
          <Texto nivel="pie" tono="2">
            {rifador.nombre}
          </Texto>
        </View>
        <FichaNumero numero={numeroBoleto(numero, rifa.cifras)} />
      </View>
      <View
        style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: 1, borderTopColor: tema.borde, paddingTop: espacio[3] }}
        accessible
        accessibilityLabel={`Total: ${pesos(rifa.precioBoleto, rifa.moneda)}`}
      >
        <Texto nivel="cuerpoFuerte">Total</Texto>
        <Texto nivel="h2">{pesos(rifa.precioBoleto, rifa.moneda)}</Texto>
      </View>
      <View style={{ gap: 2 }}>
        <Texto nivel="pie">{`${fechaHora(rifa.fechaSorteo)} · ${nombreLoteria(rifa.loteria)}`}</Texto>
        {comprador ? <Texto nivel="pie" tono="2">{`A nombre de ${comprador.nombre} ${comprador.apellido}, C.C. *${comprador.documentoTerminaEn}`}</Texto> : null}
      </View>
      <SelloGarantias nivel={nivelDe(rifa)} />
      {activo ? (
        <View style={{ gap: espacio[2] }}>
          <Texto>{pregunta}</Texto>
          <Boton bloque cargando={reservando} onPress={onReservar}>
            {reservando ? "Reservando…" : "Sí, reservar"}
          </Boton>
          <Boton bloque variante="secundario" deshabilitado={reservando} onPress={onCambiar}>
            Cambiar número
          </Boton>
        </View>
      ) : null}
      <LineaResponsable />
    </Tarjeta>
  );
}

/** La pasarela ya cerrada (pago aprobado o reserva vencida): una línea. */
export function FranjaPasarela({ texto }: { texto: string }) {
  return (
    <Tarjeta gris style={{ flexDirection: "row", gap: espacio[2], padding: espacio[3] }}>
      <Icono nombre="candado" tamano={16} />
      <View style={{ flex: 1 }}>
        <Texto nivel="pieFuerte">Pasarela de pagos</Texto>
        <Texto nivel="pie">{texto}</Texto>
      </View>
    </Tarjeta>
  );
}

export const textoAprobado = (total: number, cuando: Date, moneda?: string, referencia?: string) =>
  `Pago aprobado · ${pesos(total, moneda)} · ${fecha(cuando)} · ${hora(cuando)}${referencia ? ` · Ref. ${referencia}` : ""}`;

/** La pasarela dentro del hilo: el medio elegido, sus campos y el botón con el total. */
export function PasarelaChat({
  total,
  moneda,
  medio,
  pagando,
  sinConfirmar,
  como,
  error,
  paso,
  onCambiarMedio,
  onPagar,
}: {
  total: number;
  moneda?: string;
  medio: MedioPago;
  pagando: boolean;
  /** Falló la conexión al pagar: la reserva sigue y se puede intentar otra vez. */
  sinConfirmar: boolean;
  onCambiarMedio: () => void;
  /** Aquí mismo, en la página de la pasarela o con la simulada. */
  como: ComoSePaga;
  error?: string | null;
  /** Daviplata: ya pidió el código y falta escribirlo. */
  paso?: PasoCodigo | null;
  onPagar: (pago: { rechaza?: boolean; cobro?: CamposCobro; formulario?: FormularioCobro }) => void;
}) {
  const textoBoton = sinConfirmar ? "Intentar otra vez" : "Confirmar y pagar";
  return (
    <Tarjeta testID="pasarela-chat" style={{ gap: espacio[4] }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
        <CajaIcono icono={medio === "pse" ? "banco" : medio === "tarjeta" ? "tarjeta" : "celular"} />
        <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
          {MEDIOS_PAGO[medio]}
        </Texto>
        <Boton compacto variante="secundario" onPress={onCambiarMedio} deshabilitado={pagando} etiqueta="Cambiar el medio de pago">
          Cambiar
        </Boton>
      </View>
      {sinConfirmar ? (
        <Aviso tono="alerta" titulo="No pudimos confirmar el pago">
          Tu número sigue reservado. Revisa tu conexión e inténtalo otra vez.
        </Aviso>
      ) : null}
      <View pointerEvents={pagando ? "none" : "auto"}>
        {paso ? (
          <FormularioCodigo breve paso={paso} total={pesos(total, moneda)} textoBoton="Confirmar y pagar" />
        ) : como.estado === "dentro" ? (
          <FormularioCobroPasarela key={medio} breve formulario={como.formulario} medio={medio} total={pesos(total, moneda)} pagando={pagando} error={error} onCobrar={(cobro) => onPagar({ cobro, formulario: como.formulario })} textoBoton={textoBoton} />
        ) : como.estado === "simulado" ? (
          <FormularioPasarela medio={medio} total={pesos(total, moneda)} pagando={pagando} onPagar={(rechaza) => onPagar({ rechaza })} textoBoton={textoBoton} />
        ) : (
          <Boton variante="compra" bloque cargando={pagando || como.estado === "cargando"} onPress={() => onPagar({})} dato={pesos(total, moneda)} etiqueta={`${textoBoton} ${pesos(total, moneda)}`}>
            {textoBoton}
          </Boton>
        )}
      </View>
      {sinConfirmar ? (
        <Boton bloque variante="secundario" onPress={onCambiarMedio}>
          Usar otro medio
        </Boton>
      ) : null}
      {pagando ? (
        <Texto nivel="pieFuerte" alineacion="center" accessibilityLiveRegion="assertive">
          No cierres esta pantalla.
        </Texto>
      ) : null}
      <Texto nivel="pie" tono="2" alineacion="center">
        Formulario de la pasarela de pagos. El asistente no ve tus datos.
      </Texto>
    </Tarjeta>
  );
}

/** El boleto recién pagado: el mismo de Boletos. */
export function BoletoAprobado({ rifa, numero, titular, codigo, rifador, alCopiar }: { rifa: Rifa; numero: string; titular: string; codigo: string; rifador?: string; alCopiar?: () => void }) {
  return (
    <BoletoBase
      numero={numeroBoleto(numero, rifa.cifras)}
      rifa={rifa.nombre}
      rifador={rifador}
      nivel={nivelDe(rifa)}
      sorteo={fecha(rifa.fechaSorteo)}
      valor={pesos(rifa.precioBoleto, rifa.moneda)}
      titular={titular}
      loteria={nombreLoteria(rifa.loteria)}
      codigo={codigo}
      estado="vigente"
      alCopiar={alCopiar}
    />
  );
}
