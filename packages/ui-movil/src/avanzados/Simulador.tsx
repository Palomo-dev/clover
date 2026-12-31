import { useState } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable, VistaConEtiqueta, Text } from "../base/nativo";
import { espacio, esquina, medida, radio, sombra } from "@clover/tokens";
import { Icono, useTema } from "../base";
import { Campo } from "../formularios/Campo";
import { Entrada } from "../formularios/Entrada";
import { Dato, formatoNumero, formatoPesos, mono, sans, sinCorte, titular } from "./_comun";

export interface CostoSimulador {
  etiqueta: string;
  /** Monto fijo en pesos, o una función de los ingresos del escenario (derechos del 14 %, comisión…). */
  valor: number | ((ingresos: number) => number);
  /** Base o regla en segunda línea: «14 % de lo vendido». */
  detalle?: string;
}

export interface CambioSimulador {
  precio: number;
  boletos: number;
}

export interface SimuladorProps {
  /** Precio de un boleto, en pesos. */
  precio: number;
  /** Cantidad de boletos emitidos. */
  boletos: number;
  costos: CostoSimulador[];
  /** Con `alCambiar`, el precio y la cantidad se escriben aquí mismo; sin él, solo se muestran. */
  alCambiar?: (cambio: CambioSimulador) => void;
  /** Cómo escribir dinero. Por defecto «$ 80.000». */
  formato?: (valor: number) => string;
  /** Escenarios de venta en %, por ejemplo `[100, 60]`. Por defecto solo `[100]`. */
  escenarios?: number[];
  /** Valor del premio. Si llega, se compara con el mínimo legal del total emitido. */
  premio?: number;
  /** Fracción mínima del total emitido que debe valer el premio: 0,3 es 30 %. Se cambia en el panel; sin él, no se revisa. */
  minimoPremio?: number;
  /** Título del bloque. Por defecto «Simulador». */
  titulo?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Cuentas del simulador, puras para poder probarlas. */
export const calcularSimulador = (precio: number, boletos: number, costos: readonly CostoSimulador[], porcentaje = 100) => {
  const vendidos = Math.round((boletos * porcentaje) / 100);
  const ingresos = precio * vendidos;
  const filas = costos.map((c) => ({ ...c, monto: typeof c.valor === "function" ? c.valor(ingresos) : c.valor }));
  const totalCostos = filas.reduce((s, c) => s + c.monto, 0);
  return { vendidos, ingresos, emision: precio * boletos, filas, totalCostos, utilidad: ingresos - totalCostos };
};

const textoEscenario = (p: number) => (p >= 100 ? "Si vende todo" : `Si vende el ${p} %`);
const soloCifras = (t: string): number => Number(t.replace(/\D/g, "").slice(0, 12) || "0");
const porcentajeTexto = (fraccion: number): string => {
  const v = fraccion * 100;
  return `${Number.isInteger(v) ? String(v) : v.toFixed(1).replace(".", ",")} %`;
};

/**
 * Simulador de una rifa (R8): ingresos (precio × boletos vendidos), costos y utilidad, en vivo.
 * Componente nuevo: el diseño proponía `cl-resumen` + `cl-aviso`. La pérdida se avisa en tinta con
 * ícono y palabra, nunca en rojo. Mismas props que en la web.
 */
export function Simulador({
  precio,
  boletos,
  costos,
  alCambiar,
  formato = formatoPesos,
  escenarios = [100],
  premio,
  minimoPremio = 0,
  titulo = "Simulador",
  style,
  testID,
}: SimuladorProps) {
  const tema = useTema();
  const [indice, setIndice] = useState(0);
  const porcentaje = escenarios[Math.min(indice, escenarios.length - 1)] ?? 100;
  const { vendidos, ingresos, emision, filas, utilidad } = calcularSimulador(precio, boletos, costos, porcentaje);
  const negativa = utilidad < 0;
  const proporcionPremio = premio !== undefined && emision > 0 ? premio / emision : null;
  const incumple = proporcionPremio !== null && proporcionPremio < minimoPremio;

  return (
    <View testID={testID} style={[{ gap: espacio[4] }, style]}>
      <Text accessibilityRole="header" style={[titular(800), { color: tema.texto }]}>
        {titulo}
      </Text>

      {alCambiar ? (
        <View style={{ gap: espacio[3] }}>
          <CampoNumero etiqueta="Precio del boleto" prefijo="$" valor={precio} alCambiar={(v) => alCambiar({ precio: v, boletos })} />
          <CampoNumero etiqueta="Cantidad de boletos" valor={boletos} alCambiar={(v) => alCambiar({ precio, boletos: v })} />
        </View>
      ) : null}

      {escenarios.length > 1 ? (
        <VistaConEtiqueta
          accessibilityRole="radiogroup"
          accessibilityLabel="Escenario de venta"
          style={[
            { flexDirection: "row", padding: 4, gap: 4, borderRadius: radio.pildora, backgroundColor: tema.superficieElevada },
            sombra.tarjeta,
          ]}
        >
          {escenarios.map((p, i) => {
            const activo = i === indice;
            return (
              <Pressable
                key={p}
                accessibilityRole="radio"
                accessibilityLabel={textoEscenario(p)}
                accessibilityState={{ checked: activo, selected: activo }}
                onPress={() => setIndice(i)}
                style={{
                  flex: 1,
                  minHeight: medida.chipAlto,
                  borderRadius: radio.pildora,
                  alignItems: "center",
                  justifyContent: "center",
                  paddingHorizontal: espacio[3],
                  backgroundColor: activo ? tema.accion : "transparent",
                }}
                hitSlop={{ top: 4, bottom: 4 }}
              >
                <Text
                  numberOfLines={1}
                  style={[sans("cuerpo", activo ? "seminegrita" : "medio"), { color: activo ? tema.sobreAccion : tema.texto }]}
                >
                  {textoEscenario(p)}
                </Text>
              </Pressable>
            );
          })}
        </VistaConEtiqueta>
      ) : null}

      <View style={{ gap: espacio[2] }}>
        <Fila
          etiqueta="Ingresos"
          detalle={`${formatoNumero(vendidos)} × ${formato(precio)}`}
          detalleMono
          valor={formato(ingresos)}
          testID="simulador-ingresos"
        />
        {filas.map((c, i) => (
          <Fila key={`${c.etiqueta}-${i}`} etiqueta={c.etiqueta} detalle={c.detalle} valor={formato(c.monto)} resta />
        ))}
        <VistaConEtiqueta
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={`${negativa ? "Pérdida" : "Utilidad"}: ${formato(utilidad)}`}
          style={{
            flexDirection: "row",
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: espacio[3],
            paddingTop: espacio[3],
            borderTopWidth: 1,
            borderTopColor: tema.borde,
          }}
        >
          <Text style={[sans("cuerpo", "seminegrita"), { color: tema.texto }]}>{negativa ? "Pérdida" : "Utilidad"}</Text>
          <Dato testID="simulador-utilidad" tamano={20} colorTexto={utilidad > 0 ? tema.textoSecundario : tema.texto}>
            {formato(utilidad)}
          </Dato>
        </VistaConEtiqueta>
        {proporcionPremio !== null ? (
          <Fila etiqueta="Premio / total emitido" valor={porcentajeTexto(proporcionPremio)} />
        ) : null}
      </View>

      {negativa ? (
        <View
          testID="simulador-aviso"
          accessible
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          style={{
            flexDirection: "row",
            gap: espacio[3],
            alignItems: "flex-start",
            paddingVertical: espacio[3],
            paddingHorizontal: espacio[4],
            ...esquina.chica,
            backgroundColor: tema.alertaSuave,
          }}
        >
          <Icono nombre="alerta" tamano={20} color={tema.alertaTexto} />
          <Text style={[sans("cuerpo"), { color: tema.alertaTexto, flex: 1 }]}>
            <Text style={sans("cuerpo", "seminegrita")}>
              Con estos números pierdes <Text style={mono(14)}>{sinCorte(formato(Math.abs(utilidad)))}</Text>.
            </Text>{" "}
            Sube el precio, vende más boletos o baja los costos.
          </Text>
        </View>
      ) : null}

      {incumple && premio !== undefined ? (
        <View
          testID="simulador-aviso-premio"
          accessible
          accessibilityRole="alert"
          style={{
            flexDirection: "row",
            gap: espacio[3],
            alignItems: "flex-start",
            paddingVertical: espacio[3],
            paddingHorizontal: espacio[4],
            ...esquina.chica,
            backgroundColor: tema.superficieHundida,
          }}
        >
          <Icono nombre="alerta" tamano={20} />
          <Text style={[sans("cuerpo"), { color: tema.texto, flex: 1 }]}>
            <Text style={sans("cuerpo", "seminegrita")}>
              El premio debe valer al menos el {sinCorte(porcentajeTexto(minimoPremio))} del total emitido.
            </Text>{" "}
            Con <Text style={mono(14)}>{sinCorte(formato(emision))}</Text> emitidos, el mínimo es{" "}
            <Text style={mono(14)}>{sinCorte(formato(Math.ceil(emision * minimoPremio)))}</Text>.
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function Fila({
  etiqueta,
  detalle,
  detalleMono = false,
  valor,
  resta = false,
  testID,
}: {
  etiqueta: string;
  detalle?: string;
  detalleMono?: boolean;
  valor: string;
  resta?: boolean;
  testID?: string;
}) {
  const tema = useTema();
  return (
    <VistaConEtiqueta
      accessible
      accessibilityLabel={`${etiqueta}${detalle ? `, ${detalle}` : ""}: ${resta ? "menos " : ""}${valor}`}
      style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: espacio[3] }}
    >
      <View style={{ flexShrink: 1 }}>
        <Text style={[sans("cuerpo"), { color: tema.textoTerciario }]}>{etiqueta}</Text>
        {detalle ? <Text style={[detalleMono ? mono(12) : sans("pie", "regular"), { color: tema.textoTerciario }]}>{detalle}</Text> : null}
      </View>
      <Dato testID={testID}>{`${resta ? "−" : ""}${valor}`}</Dato>
    </VistaConEtiqueta>
  );
}

function CampoNumero({
  etiqueta,
  prefijo,
  valor,
  alCambiar,
}: {
  etiqueta: string;
  prefijo?: string;
  valor: number;
  alCambiar: (v: number) => void;
}) {
  return (
    <Campo etiqueta={etiqueta}>
      <Entrada
        etiqueta={etiqueta}
        tipo="numero"
        mono
        prefijo={prefijo}
        autoComplete="off"
        valor={formatoNumero(valor)}
        alCambiar={(t) => alCambiar(soloCifras(t))}
      />
    </Campo>
  );
}
