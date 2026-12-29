/**
 * «Tu código de entrega»: se le muestra a quien entrega el premio. Sale al pedirlo y también llega por correo; cada vez
 * que se pide otro, el anterior deja de servir. Estados: sin pedir, pedido, visible, usado, bloqueado y error.
 */
import { ErrorDatos, estadoDelCodigo, fecha, fechaHora, type Reclamo } from "@clover/datos-compradores";
import { useState } from "react";
import { View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { Boton, Icono, Tarjeta, Texto } from "@/locales";
import { color, esquina, espacio, mono } from "@/tema";
import { Fallo } from "../cuenta/piezas";

const SOLO_EN_TUS_MANOS = "Muéstralo solo cuando tengas el premio en tus manos.";

export function CodigoEntrega({ boletoId, codigo, suelto = false }: { boletoId: string; codigo: Reclamo["codigoEntrega"]; /** Dentro de una hoja: sin tarjeta ni título. */ suelto?: boolean }) {
  const repo = useRepositorio();
  const [c, setC] = useState(codigo);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /* Hubo uno antes: el que se muestra ahora lo reemplaza. */
  const [reemplaza, setReemplaza] = useState(false);
  const estado = estadoDelCodigo(c);

  const pedir = async () => {
    if (ocupado) return;
    setOcupado(true);
    setError(null);
    try {
      const nuevo = (await repo.pedirCodigoEntrega(boletoId)).codigoEntrega;
      setReemplaza(Boolean(c?.generadoEn));
      setC(nuevo);
    } catch (e) {
      setError(e instanceof ErrorDatos && e.message ? e.message : "No pudimos mostrar tu código. Intenta de nuevo.");
    } finally {
      setOcupado(false);
    }
  };

  const titulo = estado === "usado" ? "Ya usaste tu código de entrega" : estado === "bloqueado" ? "Tu código de entrega se bloqueó" : "Tu código de entrega";
  const texto = {
    "sin-pedir": SOLO_EN_TUS_MANOS,
    pedido: `Ya pediste uno el ${c?.generadoEn ? fecha(c.generadoEn) : ""} y está en tu correo. Si pides otro, el anterior ya no sirve.`,
    visible: SOLO_EN_TUS_MANOS,
    usado: `Lo mostraste el ${c?.validadoEn ? fechaHora(c.validadoEn) : ""}. Ya no necesitas otro.`,
    bloqueado: "Lo escribieron mal varias veces y lo bloqueamos. Pide uno nuevo y muéstralo tú.",
  }[estado];
  const boton = { "sin-pedir": "Ver mi código", pedido: "Ver un código nuevo", visible: "Pedir otro código", usado: null, bloqueado: "Pedir un código nuevo" }[estado];

  const contenido = (
    <View style={{ gap: espacio[4] }}>
      <View accessible style={{ flexDirection: "row", gap: 14 }}>
        <View style={[{ width: 44, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: estado === "bloqueado" ? color.reserva : color.energia }, esquina.celda]}>
          <Icono nombre={estado === "usado" ? "check" : "candado"} tamano={20} color={estado === "bloqueado" ? color.sobreReserva : color.sobreEnergia} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          {suelto && estado !== "usado" && estado !== "bloqueado" ? null : <Texto nivel="h3">{titulo}</Texto>}
          <Texto nivel="pie" tono="2">
            {texto}
          </Texto>
        </View>
      </View>
      {estado === "visible" && c?.codigo ? (
        <View accessibilityLiveRegion="polite" style={[{ alignItems: "center", gap: espacio[2], padding: espacio[5], backgroundColor: color.energia }, esquina.tarjeta]}>
          <Texto accessibilityLabel={`Tu código es ${c.codigo.split("").join(" ")}`} adjustsFontSizeToFit numberOfLines={1} style={{ ...mono, fontSize: 36, lineHeight: 44, letterSpacing: 2, color: color.sobreEnergia }} testID="codigo-entrega">
            {c.codigo}
          </Texto>
          <Texto nivel="pie" alineacion="center" style={{ color: color.sobreEnergia }}>
            {`${reemplaza ? "Este es tu código nuevo. El anterior ya no sirve." : "También te lo enviamos al correo."}${c.vence ? ` Sirve hasta el ${fechaHora(c.vence)}.` : ""}`}
          </Texto>
        </View>
      ) : null}
      {error ? <Fallo>{error}</Fallo> : null}
      {boton ? (
        <Boton bloque variante={estado === "visible" ? "secundario" : "principal"} cargando={ocupado} onPress={() => void pedir()}>
          {boton}
        </Boton>
      ) : null}
    </View>
  );
  return suelto ? contenido : <Tarjeta testID="tarjeta-codigo">{contenido}</Tarjeta>;
}
