/**
 * Simulador en vivo de R8: tarjeta de la regla del 40 %, tarjeta negra «Pagas por adelantado»,
 * escenarios lado a lado, hoja «Cómo se calcula» y barra de resultado sobre el teclado.
 * Recibe las cuentas ya armadas (`cuentasR8`), así se puede probar sin pantalla.
 */
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { formatearPorcentaje, type ReglasRifa } from "@clover/datos-rifadores";
import { Boton, Icono, Segmentado, Tarjeta, Texto, Hoja } from "@/locales";
import { claro, color, esquina, espacio } from "@/tema";
import { ChipOrigenF5, Enlace, Esqueleto, FilaDesglose } from "./componentes";
import type { CuentasR8 } from "./cuentas";

const NOTA_PORCENTAJES = "Porcentajes de ejemplo. Los valores finales los confirma Clover.";

function Cifra({ valor, nivel = "cuerpo", calculando, sobreTinta }: { valor: string; nivel?: "cuerpo" | "h3" | "h2"; calculando?: boolean; sobreTinta?: boolean }) {
  if (calculando) return <Esqueleto ancho={nivel === "h2" ? 180 : 112} alto={nivel === "h2" ? 28 : 18} style={sobreTinta ? { backgroundColor: color.neutro[700] } : undefined} />;
  return (
    <Texto nivel={nivel} mono tono={sobreTinta ? "sobreTinta" : "primario"}>
      {valor}
    </Texto>
  );
}

/** Tarjeta «Regla del 40 %». */
export function TarjetaRegla({ c, reglas, calculando }: { c: CuentasR8; reglas: ReglasRifa; calculando?: boolean }) {
  const pm = reglas.porcentajes.premioMinimo;
  const estado = calculando
    ? "Calculando…"
    : !c.listas
      ? null
      : c.cumple
        ? c.justo
          ? "Cumple. Tu premio está justo en el mínimo."
          : "Cumple. Tu premio supera el mínimo."
        : `No cumple. Faltan ${c.falta} de valor de premio.`;
  return (
    <Tarjeta>
      <View style={estilos.fila} accessible accessibilityLabel={`Total emitido, ${c.baseTotal}: ${c.totalEmitido}`}>
        <View style={{ flex: 1, gap: 2 }}>
          <Texto>Total emitido</Texto>
          <Texto nivel="pie" tono="secundario" mono>
            {c.baseTotal}
          </Texto>
        </View>
        <Cifra valor={c.totalEmitido} calculando={calculando} />
      </View>
      <View style={[estilos.fila, estilos.lineaArriba]} accessible accessibilityLabel={`Premio mínimo, ${formatearPorcentaje(pm.valor)} del total emitido: ${c.premioMinimo}`}>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={estilos.envolver}>
            <Texto>Premio mínimo</Texto>
            <ChipOrigenF5 origen={pm.origen} />
          </View>
          <Texto nivel="pie" tono="secundario">
            {formatearPorcentaje(pm.valor)} del total emitido
          </Texto>
        </View>
        <Cifra valor={c.premioMinimo} calculando={calculando} />
      </View>
      {estado ? (
        <View style={[estilos.envolver, estilos.lineaArriba, { flexWrap: "nowrap", alignItems: "flex-start" }]} accessibilityLiveRegion="polite">
          {calculando ? null : (
            <Icono nombre={c.cumple ? "check-circulo" : "alerta"} tamano={20} color={c.cumple ? color.verdeTrebol : color.tinta} />
          )}
          <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
            {estado}
          </Texto>
        </View>
      ) : null}
      {c.listas && c.cumple && !calculando ? (
        <Texto nivel="pie" tono="secundario">
          Si subes el precio o la cantidad, el premio ya no alcanza.
        </Texto>
      ) : null}
    </Tarjeta>
  );
}

/** Tarjeta negra «Pagas por adelantado»: la cifra más grande de la pantalla. */
export function TarjetaAdelanto({ c, calculando }: { c: CuentasR8; calculando?: boolean }) {
  return (
    <Tarjeta variante="tinta">
      <Texto nivel="rotulo" mono tono="sobreTinta2">
        PAGAS POR ADELANTADO
      </Texto>
      <Cifra valor={c.adelanto} nivel="h2" calculando={calculando} sobreTinta />
      <View style={{ gap: espacio[3] }}>
        {c.filasAdelanto.map((f) =>
          calculando ? (
            <View key={f.concepto} style={estilos.fila}>
              <Texto tono="sobreTinta" style={{ flex: 1 }}>
                {f.concepto}
              </Texto>
              <Cifra valor={f.valor} calculando sobreTinta />
            </View>
          ) : (
            <FilaDesglose key={f.concepto} fila={f} sobreTinta />
          ),
        )}
      </View>
      <Texto nivel="pie" style={{ color: color.neutro[300] }}>
        Derechos y comisión se ajustan a lo que vendas al cerrar. La póliza no se devuelve.
      </Texto>
    </Tarjeta>
  );
}

function TarjetaEscenario({ e, calculando }: { e: CuentasR8["todo"]; calculando?: boolean }) {
  return (
    <View style={estilos.escenario} accessible accessibilityLabel={`${e.titulo}: ${e.base}. Te quedan ${e.teQuedan}. Ganancia estimada ${e.ganancia}.`}>
      <Texto nivel="cuerpoFuerte">{e.titulo}</Texto>
      <Texto nivel="pie" mono tono="secundario">
        {e.base.split("$ ").join("$\u00A0")}
      </Texto>
      <View style={{ gap: 2, marginTop: espacio[2] }}>
        <Texto nivel="pie" tono="secundario">
          Te quedan
        </Texto>
        <Cifra valor={e.teQuedan} nivel="h3" calculando={calculando} />
      </View>
      <View style={{ gap: 2 }}>
        <Texto nivel="pie" tono="secundario">
          Ganancia estimada
        </Texto>
        <Cifra valor={e.ganancia} calculando={calculando} />
      </View>
      <Texto nivel="pie" tono="secundario">
        Después de restar el premio
      </Texto>
    </View>
  );
}

/** Bloque «Lo que te queda» con los dos escenarios lado a lado. */
export function Escenarios({ c, calculando, onVerCalculo }: { c: CuentasR8; calculando?: boolean; onVerCalculo: () => void }) {
  return (
    <View style={{ gap: espacio[3] }}>
      <Texto nivel="h3">Lo que te queda</Texto>
      <Texto nivel="pie" tono="secundario">
        Lo que te desembolsamos, menos lo que pagaste por adelantado. Son estimaciones: lo que vendas depende de tu rifa.
      </Texto>
      <View style={{ flexDirection: "row", gap: espacio[2] }}>
        <TarjetaEscenario e={c.todo} calculando={calculando} />
        <TarjetaEscenario e={c.parcial} calculando={calculando} />
      </View>
      <Enlace texto="Ver el cálculo completo" onPress={onVerCalculo} />
    </View>
  );
}

/** Nota común de porcentajes y pasarela. */
export function NotaPorcentajes({ reglas }: { reglas: ReglasRifa }) {
  const pas = reglas.porcentajes.pasarela;
  return (
    <View style={estilos.nota}>
      <Icono nombre="info" tamano={20} />
      <View style={{ flex: 1, gap: espacio[2] }}>
        <Texto nivel="pie">{NOTA_PORCENTAJES}</Texto>
        <View style={estilos.envolver}>
          <Texto nivel="pie">
            Pasarela de pagos: <Texto nivel="pie" mono>{formatearPorcentaje(pas.valor)}</Texto> de lo vendido.
          </Texto>
          <ChipOrigenF5 origen={pas.origen} />
        </View>
      </View>
    </View>
  );
}

/** Todas las cuentas de R8 (o la tarjeta gris si no cumple el 40 %). */
export function CuentasR8Vista({ c, reglas, calculando, onVerCalculo }: { c: CuentasR8; reglas: ReglasRifa; calculando?: boolean; onVerCalculo: () => void }) {
  return (
    <>
      <TarjetaRegla c={c} reglas={reglas} calculando={calculando} />
      {c.listas && !c.cumple ? (
        <Tarjeta variante="gris">
          <Texto>
            Las cuentas aparecen cuando la rifa cumpla la regla del <Texto mono>{formatearPorcentaje(reglas.porcentajes.premioMinimo.valor)}</Texto>.
          </Texto>
        </Tarjeta>
      ) : (
        <>
          <TarjetaAdelanto c={c} calculando={calculando} />
          <Escenarios c={c} calculando={calculando} onVerCalculo={onVerCalculo} />
        </>
      )}
      <NotaPorcentajes reglas={reglas} />
    </>
  );
}

/** Hoja «Cómo se calcula» con pestañas «Si vendes todo» / «Si vendes el 60 %». */
export function HojaCalculo({ visible, onCerrar, c, inicial = "todo" }: { visible: boolean; onCerrar: () => void; c: CuentasR8; inicial?: "todo" | "parcial" }) {
  const [pestana, setPestana] = useState<"todo" | "parcial">(inicial);
  const e = pestana === "todo" ? c.todo : c.parcial;
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo="Cómo se calcula" alta accion={<Boton texto="Cerrar" variante="secundario" bloque onPress={onCerrar} />}>
      <Segmentado
        etiqueta="Escenario"
        valor={pestana}
        onCambiar={setPestana}
        opciones={[
          { valor: "todo", texto: c.todo.titulo },
          { valor: "parcial", texto: c.parcial.titulo },
        ]}
      />
      <View style={{ gap: espacio[3] }}>
        {e.filas.map((f) => (
          <FilaDesglose key={f.concepto} fila={f} />
        ))}
      </View>
      <View style={{ gap: espacio[1] }}>
        <Texto nivel="pie" tono="secundario">
          {NOTA_PORCENTAJES}
        </Texto>
        <Texto nivel="pie" tono="secundario">
          Los boletos que no se vendan no participan en el sorteo.
        </Texto>
      </View>
    </Hoja>
  );
}

/** Barra de resultado de 56 px pegada encima del teclado mientras se escribe el precio. */
export function BarraResultado({ c, reglas, onListo }: { c: CuentasR8; reglas: ReglasRifa; onListo: () => void }) {
  const pm = formatearPorcentaje(reglas.porcentajes.premioMinimo.valor);
  return (
    <View style={estilos.resultado} accessibilityLiveRegion="polite">
      <View style={{ flex: 1 }}>
        <Texto nivel="pie" tono="secundario">
          {c.cumple ? "Pagas ahora" : "Premio mínimo"}
        </Texto>
        <Texto mono>{c.cumple ? c.adelanto : c.premioMinimo}</Texto>
      </View>
      <View style={[estilos.envolver, { flexWrap: "nowrap" }]}>
        <Icono nombre={c.cumple ? "check-circulo" : "alerta"} tamano={20} color={c.cumple ? color.verdeTrebol : color.tinta} />
        <Texto nivel="cuerpoFuerte">
          {c.cumple ? "Cumple el " : "No cumple el "}
          <Texto nivel="cuerpoFuerte" mono>
            {pm}
          </Texto>
        </Texto>
      </View>
      <Boton texto="Listo" variante="texto" onPress={onListo} />
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: "row", alignItems: "flex-start", gap: espacio[3] },
  lineaArriba: { borderTopWidth: 1, borderTopColor: claro.linea, paddingTop: espacio[3] },
  envolver: { flexDirection: "row", alignItems: "center", gap: espacio[2], flexWrap: "wrap" },
  escenario: { ...esquina.m, flex: 1, borderWidth: 1, borderColor: claro.linea, padding: espacio[3], gap: 4 },
  nota: { ...esquina.m, flexDirection: "row", gap: espacio[3], padding: espacio[4], backgroundColor: claro.superficie },
  resultado: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: espacio[3] },
});
