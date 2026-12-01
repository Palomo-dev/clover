/**
 * Piezas del asistente (C30, C31): autoría con «IA», indicador de pensando, resumen de compra con
 * confirmación explícita, temporizador de reserva, contenedor de la pasarela de pagos y boleto aprobado.
 * El formulario de pago lo pinta `FormularioPasarela` (de la pasarela): la app nunca ve datos de tarjeta.
 */
import { MEDIOS_PAGO, fecha, fechaHora, hora, nombreLoteria, numeroBoleto, pesos, reservaPorVencer, temporizador, temporizadorHablado, type Comprador, type MedioPago, type Rifa, type Rifador } from "@clover/datos-compradores";
import { useEffect, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, View } from "react-native";
import { FormularioPasarela } from "@/adaptadores/pasarela";
import { TEXTOS } from "@/config";
import { Aviso, Boton, Etiqueta, Icono, LineaResponsable, Qr, Texto, useTema } from "@/locales";
import { color, esquina, espacio, fuente } from "@/tema";

/** Autoría de la primera burbuja: «Asistente de Clover · IA». */
export function AutoriaAsistente() {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[1] }} accessible accessibilityLabel="Asistente de Clover, inteligencia artificial">
      <Icono nombre="asistente" tamano={16} />
      <Texto nivel="pieFuerte">{TEXTOS.asistente}</Texto>
    </View>
  );
}

/** Tres puntos animados con «Pensando…» (se quedan quietos con «reducir movimiento»). */
export function Pensando() {
  const [valores] = useState(() => [0, 1, 2].map(() => new Animated.Value(0.3)));
  useEffect(() => {
    let animacion: Animated.CompositeAnimation | null = null;
    let vivo = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reducido) => {
      if (!vivo || reducido) return;
      animacion = Animated.loop(
        Animated.stagger(
          180,
          valores.map((v) => Animated.sequence([Animated.timing(v, { toValue: 1, duration: 300, useNativeDriver: true }), Animated.timing(v, { toValue: 0.3, duration: 300, useNativeDriver: true })])),
        ),
      );
      animacion.start();
    });
    return () => {
      vivo = false;
      animacion?.stop();
    };
  }, [valores]);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }} accessibilityLiveRegion="polite" accessibilityLabel="Pensando…">
      <View style={{ flexDirection: "row", gap: 4 }}>
        {valores.map((v, i) => (
          <Animated.View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color.tinta, opacity: v }} />
        ))}
      </View>
      <Texto tono="2">Pensando…</Texto>
    </View>
  );
}

/** Celda de número en estado «Tuyo»: negra con el número en mono blanco. */
export function CeldaTuyo({ numero }: { numero: string }) {
  return (
    <View style={{ backgroundColor: color.tinta, paddingHorizontal: espacio[3], paddingVertical: espacio[1], ...esquina.s }} accessible accessibilityLabel={`Número ${numero}, tuyo`}>
      <Texto nivel="dato" style={{ color: color.papel }}>
        {numero}
      </Texto>
    </View>
  );
}

function FilaDato({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: espacio[3], minHeight: 32 }}>
      <Texto tono="2">{rotulo}</Texto>
      <View style={{ alignItems: "flex-end", flexShrink: 1 }}>{children}</View>
    </View>
  );
}

/** Resumen de compra en chat. Con `activo`, la pregunta «¿Lo reservo?» y sus botones. */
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
  const num = numeroBoleto(numero, rifa.cifras);
  return (
    <View style={{ borderWidth: 1, borderColor: tema.linea, backgroundColor: tema.fondo, padding: espacio[4], gap: espacio[2], ...esquina.m }}>
      <View>
        <Texto nivel="cuerpoFuerte">{rifa.nombre}</Texto>
        <Texto nivel="pie" tono="2">
          {rifador.nombre}
        </Texto>
      </View>
      <FilaDato rotulo="Número">
        <CeldaTuyo numero={num} />
      </FilaDato>
      <FilaDato rotulo="Precio del boleto">
        <Texto nivel="dato">{pesos(rifa.precioBoleto)}</Texto>
      </FilaDato>
      <FilaDato rotulo="Cantidad">
        <Texto nivel="dato">1 boleto</Texto>
      </FilaDato>
      <FilaDato rotulo="Sorteo">
        <Texto nivel="datoPie" alineacion="right">
          {fechaHora(rifa.fechaSorteo)}
        </Texto>
        <Texto nivel="datoPie" alineacion="right">
          {nombreLoteria(rifa.loteria)}
        </Texto>
      </FilaDato>
      {comprador ? (
        <FilaDato rotulo="A nombre de">
          <Texto nivel="datoPie" alineacion="right">{`${comprador.nombre} ${comprador.apellido}`}</Texto>
          <Texto nivel="datoPie" alineacion="right">{`C.C. terminada en ${comprador.documentoTerminaEn}`}</Texto>
        </FilaDato>
      ) : null}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", borderTopWidth: 1, borderTopColor: tema.linea, paddingTop: espacio[3] }} accessible accessibilityLabel={`Total: ${pesos(rifa.precioBoleto)}`}>
        <Texto nivel="cuerpoFuerte">Total</Texto>
        <Texto style={{ fontFamily: fuente.mono, fontWeight: "500", fontSize: 20, lineHeight: 25, color: tema.texto }}>{pesos(rifa.precioBoleto)}</Texto>
      </View>
      {activo ? (
        <View style={{ gap: espacio[2], paddingTop: espacio[2] }}>
          <Texto>{pregunta}</Texto>
          <Boton bloque cargando={reservando} onPress={onReservar}>
            {reservando ? "Reservando…" : "Sí, reservar"}
          </Boton>
          <Boton bloque variante="secundario" deshabilitado={reservando} onPress={onCambiar}>
            Cambiar número
          </Boton>
        </View>
      ) : null}
      <LineaResponsable style={{ paddingTop: espacio[2] }} />
    </View>
  );
}

/** «Tu reserva vence en 09:42» en mono; en el último minuto, con ícono de alerta en Tinta (nunca rojo). */
export function Temporizador({ segundos }: { segundos: number }) {
  const porVencer = reservaPorVencer(segundos);
  return (
    <View
      accessible
      accessibilityRole="timer"
      accessibilityLabel={`Tu reserva vence en ${temporizadorHablado(segundos)}`}
      style={{ flexDirection: "row", alignItems: "center", gap: espacio[2], backgroundColor: color.neutro[100], padding: espacio[3], ...esquina.s }}
    >
      <Icono nombre={porVencer ? "alerta" : "reloj"} tamano={20} />
      <Texto>
        Tu reserva vence en{" "}
        <Texto nivel="dato" style={{ fontFamily: fuente.mono }}>
          {temporizador(segundos)}
        </Texto>
      </Texto>
    </View>
  );
}

/** Franja de la pasarela plegada (pago aprobado o reserva vencida). */
export function FranjaPasarela({ texto }: { texto: string }) {
  return (
    <View style={{ borderWidth: 1, borderColor: color.neutro[200], borderRadius: 12, backgroundColor: color.neutro[100], padding: espacio[3], flexDirection: "row", gap: espacio[2], alignItems: "flex-start" }} accessible accessibilityLabel={`Pasarela de pagos. ${texto}`}>
      <Icono nombre="candado" tamano={16} />
      <View style={{ flex: 1 }}>
        <Texto nivel="pieFuerte">Pasarela de pagos</Texto>
        <Texto nivel="datoPie">{texto}</Texto>
      </View>
    </View>
  );
}

export const textoAprobado = (total: number, cuando: Date) => `Pago aprobado · ${pesos(total)} · ${fecha(cuando)} · ${hora(cuando)} · Ref. 000000`;

/**
 * Contenedor de la pasarela dentro del hilo: borde gris de 1 px, esquinas iguales de 12 (sin esquina
 * ganadora: no es de Clover), franja con candado y aviso. Adentro, el formulario de la pasarela.
 */
export function PasarelaChat({
  rifa,
  numero,
  total,
  medio,
  pagando,
  rechazado,
  onCambiarMedio,
  onPagar,
}: {
  rifa: Rifa;
  numero: string;
  total: number;
  medio: MedioPago;
  pagando: boolean;
  rechazado: boolean;
  onCambiarMedio: () => void;
  onPagar: () => void;
}) {
  return (
    <View testID="pasarela-chat" accessibilityLabel="Pasarela de pagos" style={{ borderWidth: 1, borderColor: color.neutro[200], borderRadius: 12, backgroundColor: color.papel, overflow: "hidden" }}>
      <View style={{ backgroundColor: color.neutro[100], padding: espacio[3], gap: espacio[1] }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
          <Icono nombre="candado" tamano={20} />
          <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
            Pasarela de pagos
          </Texto>
          <Texto nivel="pie" tono="2">
            Pago seguro
          </Texto>
        </View>
        <Texto nivel="pie">Este formulario es de la pasarela de pagos. El Asistente de Clover no ve ni guarda los datos de tu tarjeta.</Texto>
      </View>
      <View style={{ padding: espacio[4], gap: espacio[3] }}>
        <View style={{ gap: 2, borderBottomWidth: 1, borderBottomColor: color.neutro[200], paddingBottom: espacio[3] }}>
          <Texto nivel="datoPie" tono="2">{`Boleto ${numeroBoleto(numero, rifa.cifras)} · ${rifa.nombre}`}</Texto>
          <Texto style={{ fontFamily: fuente.mono, fontWeight: "500", fontSize: 20, lineHeight: 25, color: color.tinta }}>{`Total ${pesos(total)}`}</Texto>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], borderWidth: 1, borderColor: color.neutro[200], borderRadius: 8, paddingLeft: espacio[3] }}>
          <Icono nombre="tarjeta" tamano={20} />
          <View style={{ flex: 1 }}>
            <Texto nivel="pie" tono="2">
              Medio de pago
            </Texto>
            <Texto>{MEDIOS_PAGO[medio]}</Texto>
          </View>
          <Boton variante="texto" onPress={onCambiarMedio} deshabilitado={pagando} etiqueta="Cambiar el medio de pago">
            Cambiar
          </Boton>
        </View>
        {rechazado ? (
          <Aviso tono="alerta">La pasarela rechazó el pago. No se cobró nada. Tu reserva sigue activa.</Aviso>
        ) : null}
        <View pointerEvents={pagando ? "none" : "auto"}>
          <FormularioPasarela medio={medio} total={pesos(total)} pagando={pagando} onPagar={onPagar} textoBoton="Confirmar y pagar" totalEnBoton={false} />
        </View>
        {rechazado ? (
          <Boton variante="texto" onPress={onCambiarMedio} style={{ alignSelf: "center" }}>
            Usar otro medio
          </Boton>
        ) : null}
        {pagando ? (
          <Texto nivel="pieFuerte" alineacion="center" accessibilityLiveRegion="assertive">
            No cierres esta pantalla.
          </Texto>
        ) : null}
        <Texto nivel="pie" tono="2" alineacion="center">
          Al pagar aceptas los términos de la pasarela de pagos.
        </Texto>
      </View>
    </View>
  );
}

/** Boleto compacto grande del pago aprobado (C31): número 28/32, datos, código y QR pequeño. */
export function BoletoAprobado({ rifa, numero, titular, codigo }: { rifa: Rifa; numero: string; titular: string; codigo: string }) {
  const tema = useTema();
  const num = numeroBoleto(numero, rifa.cifras);
  return (
    <View style={{ borderWidth: 1, borderColor: tema.linea, padding: espacio[4], gap: espacio[2], backgroundColor: tema.fondo, ...esquina.m }} accessible accessibilityLabel={`Boleto ${num} de ${rifa.nombre}, a nombre de ${titular}. Código ${codigo}`}>
      <View style={{ flexDirection: "row", gap: espacio[3] }}>
        <View style={{ flex: 1, gap: espacio[1] }}>
          <Texto style={{ fontFamily: fuente.mono, fontWeight: "500", fontSize: 28, lineHeight: 32, color: tema.texto }}>{num}</Texto>
          <Texto nivel="cuerpoFuerte">{rifa.nombre}</Texto>
          <Texto nivel="datoPie" tono="2">{`Sorteo ${fechaHora(rifa.fechaSorteo)} · ${nombreLoteria(rifa.loteria)}`}</Texto>
          <Texto nivel="pie">{titular}</Texto>
          <Etiqueta tono="activa">En venta</Etiqueta>
        </View>
        <Qr tamano={72} etiqueta={`Código QR del boleto ${num}`} />
      </View>
      <Texto nivel="dato">{codigo}</Texto>
    </View>
  );
}
