/**
 * Simulador en vivo de «Números y precio»: la regla del premio mínimo, lo que queda en cada escenario, las
 * cuentas por grupos, la hoja «Cómo se calcula» y la barra sobre el teclado. Recibe las cuentas ya armadas
 * (`cuentasR8`). El `Simulador` de `@clover/ui-movil` no modela el adelanto, los ajustes ni la póliza.
 */
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Pressable, VistaConEtiqueta } from "@clover/ui-movil";
import { formatearPorcentaje, type ReglasRifa } from "@clover/datos-rifadores";
import { Bloque, Boton, Enlace, Hoja, Icono, Segmentado, Separador, Tarjeta, Texto } from "@/locales";
import { claro, color, espacio, radio, temas } from "@/tema";
import { FilaDesglose, Nota } from "./componentes";
import type { CuentasR8, FilaCuenta } from "./cuentas";

type Escenario = "todo" | "parcial";

const NOTA_PORCENTAJES = "Los boletos que no se vendan no participan. Son estimaciones.";

/** Total emitido y premio mínimo, con la barra que muestra si el premio alcanza. */
export function TarjetaRegla({ c, reglas, valorPremio, calculando, combo }: { c: CuentasR8; reglas: ReglasRifa; valorPremio?: number; calculando?: boolean; combo?: boolean }) {
  const pm = formatearPorcentaje(reglas.porcentajes.premioMinimo.valor);
  const minimo = c.r?.premioMinimo ?? 0;
  // La marca del mínimo va al 80 % de la barra: así se ve cuánto sobra o cuánto falta.
  const lleno = minimo > 0 && valorPremio ? Math.max(4, Math.min(98, (valorPremio / minimo) * 80)) : 0;
  const mal = !c.cumple && !calculando;
  const elPremio = combo ? "Tu combo" : "Tu premio";
  const estado = calculando
    ? "Calculando…"
    : c.cumple
      ? c.justo
        ? `Cumple. ${elPremio} está justo en el mínimo.`
        : `Cumple. ${elPremio} supera el mínimo.`
      : combo
        ? `No cumple. Faltan ${c.falta} en premios.`
        : `No cumple. Faltan ${c.falta} de valor en el premio.`;
  return (
    <Tarjeta style={{ padding: 18 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: espacio[3] }}>
        <VistaConEtiqueta accessible accessibilityLabel={`Total emitido, ${c.baseTotal}: ${c.totalEmitido}`}>
          <Texto nivel="rotulo" tono="secundario">
            Total emitido
          </Texto>
          <Texto nivel="h3" accessibilityRole="text">
            {c.totalEmitido}
          </Texto>
        </VistaConEtiqueta>
        <VistaConEtiqueta accessible accessibilityLabel={`Premio mínimo, ${pm} del total emitido: ${c.premioMinimo}`}>
          <Texto nivel="rotulo" tono="secundario">
            Premio mínimo, {pm}
          </Texto>
          <Texto nivel="h3" accessibilityRole="text">
            {c.premioMinimo}
          </Texto>
        </VistaConEtiqueta>
      </View>
      <View style={estilos.barra} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={{ width: `${lleno}%`, height: "100%", borderRadius: radio.pildora, backgroundColor: mal ? color.alerta : color.protagonista }} />
        <View style={estilos.marca} />
      </View>
      <View style={{ flexDirection: "row", gap: espacio[2] }} accessibilityLiveRegion="polite">
        <Icono nombre={calculando ? "reloj" : mal ? "alerta" : "check"} tamano={20} color={mal ? claro.alertaTexto : claro.textoSecundario} />
        <Texto nivel="pieFuerte" tono={mal ? "error" : "primario"} style={{ flex: 1, fontSize: 15 }}>
          {estado}
        </Texto>
      </View>
    </Tarjeta>
  );
}

/** Bloque Menta «Te quedan», con los dos escenarios. */
export function TeQuedan({ c, escenario, onEscenario, calculando }: { c: CuentasR8; escenario: Escenario; onEscenario: (e: Escenario) => void; calculando?: boolean }) {
  const e = c[escenario];
  const otro = c[escenario === "todo" ? "parcial" : "todo"];
  return (
    <Bloque tono="menta" style={{ padding: 20 }}>
      <VistaConEtiqueta style={estilos.riel} accessibilityRole="radiogroup" accessibilityLabel="Escenario">
        {(["todo", "parcial"] as const).map((k) => {
          const activa = k === escenario;
          return (
            <Pressable
              key={k}
              onPress={() => onEscenario(k)}
              accessibilityRole="radio"
              accessibilityLabel={c[k].titulo}
              accessibilityState={{ checked: activa }}
              hitSlop={{ top: 4, bottom: 4 }}
              style={[estilos.opcion, activa ? { backgroundColor: color.sobreEnergia } : null]}
            >
              <Texto nivel="pieFuerte" tono={activa ? "sobreTinta" : "verde"}>
                {c[k].titulo}
              </Texto>
            </Pressable>
          );
        })}
      </VistaConEtiqueta>
      <VistaConEtiqueta style={calculando ? { opacity: 0.45 } : null} accessible accessibilityLabel={`${e.titulo}: ${e.base}. Te quedan ${e.teQuedan}. Ganancia estimada ${e.ganancia}, después del premio.`}>
        <Texto nivel="pieFuerte" tono="verde">
          Te quedan
        </Texto>
        <Texto nivel="display" accessibilityRole="text" tono="verde" numberOfLines={1} adjustsFontSizeToFit style={estilos.monumental}>
          {e.teQuedan}
        </Texto>
        <Texto nivel="pieFuerte" tono="verde">
          {c.despuesDe ?? e.base}
        </Texto>
        <View style={estilos.linea} />
        <Texto nivel="pie" tono="verde">
          {otro.titulo}, te quedan {otro.teQuedan}
        </Texto>
        {c.despuesDe ? null : (
        <Texto nivel="pie" tono="verde">
          Ganancia estimada{" "}
          <Texto nivel="pie" mono tono="verde">
            {e.ganancia}
          </Texto>
          , después del premio
        </Texto>
        )}
      </VistaConEtiqueta>
    </Bloque>
  );
}

function GrupoCuentas({ titulo, filas }: { titulo: string; filas: FilaCuenta[] }) {
  if (filas.length === 0) return null;
  return (
    <View style={{ gap: espacio[3] }}>
      <Texto nivel="rotulo" tono="verde">
        {titulo}
      </Texto>
      {filas.map((f, i) => (
        <View key={f.concepto} style={{ gap: espacio[3] }}>
          {i > 0 ? <Separador /> : null}
          <FilaDesglose fila={f} />
        </View>
      ))}
    </View>
  );
}

/** «Las cuentas»: lo que pagas ahora, lo que entra, lo que sale y con cuánto te quedas. */
function LasCuentas({ c, escenario, onVerCalculo }: { c: CuentasR8; escenario: Escenario; onVerCalculo: () => void }) {
  const filas = c[escenario].filas;
  const cierre = filas.filter((f) => f.grupo === "cierre");
  return (
    <View style={{ gap: espacio[4], marginTop: espacio[2] }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Texto nivel="h2">Las cuentas</Texto>
        <Enlace onPress={onVerCalculo}>Cómo se calcula</Enlace>
      </View>
      <Tarjeta style={{ gap: espacio[5] }}>
        {c.filasAdelanto.length > 0 ? <GrupoCuentas titulo="Pagas ahora" filas={c.filasAdelanto} /> : null}
        <GrupoCuentas titulo="Entra" filas={filas.filter((f) => f.grupo === "entra")} />
        <View style={{ gap: espacio[3] }}>
          <GrupoCuentas titulo="Sale" filas={filas.filter((f) => f.grupo === "sale")} />
          {cierre.map((f) => (
            <View key={f.concepto} style={{ gap: espacio[3] }}>
              <Separador />
              <VistaConEtiqueta style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3] }} accessible accessibilityLabel={`${f.concepto}: ${f.valor}`}>
                <Texto nivel={f.total ? "cuerpoFuerte" : "cuerpo"}>{f.concepto}</Texto>
                <Texto nivel={f.total ? "h2" : "dato"} accessibilityRole="text" style={f.total ? { fontSize: 20 } : null}>
                  {f.valor}
                </Texto>
              </VistaConEtiqueta>
            </View>
          ))}
        </View>
      </Tarjeta>
      <Texto nivel="pie" tono="secundario">
        {c.notaAjuste} {NOTA_PORCENTAJES}
      </Texto>
    </View>
  );
}

/** Todo lo que va bajo el precio: la regla y, si se cumple, el bloque Menta con las cuentas. */
export function CuentasR8Vista({ c, reglas, valorPremio, calculando, onVerCalculo, combo, bajoRegla }: { combo?: boolean; /** Compra mínima o «Cómo lo arreglas», entre la regla y las cuentas. */ bajoRegla?: ReactNode; c: CuentasR8; reglas: ReglasRifa; valorPremio?: number; calculando?: boolean; onVerCalculo: (e: Escenario) => void }) {
  const [escenario, setEscenario] = useState<Escenario>("todo");
  if (!c.listas) return null;
  return (
    <>
      <TarjetaRegla c={c} reglas={reglas} valorPremio={valorPremio} calculando={calculando} combo={combo} />
      {bajoRegla}
      {!c.cumple && combo ? null : !c.cumple ? (
        <Tarjeta style={{ alignItems: "center", gap: 4, paddingVertical: 20 }}>
          <Texto nivel="h3" centrado>
            Las cuentas aparecen cuando cumplas la regla del {formatearPorcentaje(reglas.porcentajes.premioMinimo.valor)}
          </Texto>
          <Texto nivel="pie" tono="secundario" centrado>
            Ajusta el precio, la cantidad o el premio para seguir.
          </Texto>
        </Tarjeta>
      ) : (
        <>
          <TeQuedan c={c} escenario={escenario} onEscenario={setEscenario} calculando={calculando} />
          {calculando ? null : (
            <>
              <LasCuentas c={c} escenario={escenario} onVerCalculo={() => onVerCalculo(escenario)} />
              <Nota texto="Esta rifa no tiene todavía autorización de operador. Clover revisa tu identidad y el premio, y la aprueba a mano." />
            </>
          )}
        </>
      )}
    </>
  );
}

/** Hoja «Cómo se calcula»: cada fila con su base y de dónde sale el porcentaje. */
export function HojaCalculo({ visible, onCerrar, c, reglas, inicial = "todo" }: { visible: boolean; onCerrar: () => void; c: CuentasR8; reglas: ReglasRifa; inicial?: Escenario }) {
  const [pestana, setPestana] = useState<Escenario>(inicial);
  const e = c[pestana];
  const pm = reglas.porcentajes.premioMinimo;
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo="Cómo se calcula" accion={<Boton texto="Entendido" bloque onPress={onCerrar} />}>
      <View style={{ gap: espacio[4] }}>
        <Segmentado
          etiqueta="Escenario"
          valor={pestana}
          onCambiar={setPestana}
          opciones={[
            { valor: "todo", texto: c.todo.titulo },
            { valor: "parcial", texto: c.parcial.titulo },
          ]}
        />
        <Texto nivel="rotulo" tono="verde">
          La regla
        </Texto>
        <FilaDesglose conOrigen fila={{ concepto: "Premio mínimo", base: `${formatearPorcentaje(pm.valor)} del total emitido`, valor: c.premioMinimo, origen: pm.origen }} />
        {c.filasAdelanto.length > 0 ? (
          <Texto nivel="rotulo" tono="verde">
            Pagas ahora
          </Texto>
        ) : null}
        {c.filasAdelanto.map((f) => (
          <FilaDesglose key={f.concepto} fila={f} conOrigen />
        ))}
        <Texto nivel="rotulo" tono="verde">
          Al cerrar las ventas
        </Texto>
        {e.filas.map((f) => (
          <FilaDesglose key={f.concepto} fila={f} conOrigen />
        ))}
        <Texto nivel="pie" tono="secundario">
          {c.notaAjuste} {NOTA_PORCENTAJES} Los valores finales los confirma Clover.
        </Texto>
      </View>
    </Hoja>
  );
}

/** Lo que va encima del teclado mientras se escribe el precio. */
export function BarraResultado({ c, reglas, onListo }: { c: CuentasR8; reglas: ReglasRifa; onListo: () => void }) {
  const pm = formatearPorcentaje(reglas.porcentajes.premioMinimo.valor);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
      <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
        <Texto nivel="cuerpoFuerte">
          {!c.cumple ? "Premio mínimo" : reglas.porcentajes.sinPagoPrevio ? "Te quedan si vendes todo" : "Pagas ahora"} <Texto nivel="cuerpoFuerte" mono>{!c.cumple ? c.premioMinimo : reglas.porcentajes.sinPagoPrevio ? c.todo.teQuedan : c.adelanto}</Texto>
        </Texto>
        {c.listas ? (
          <Texto nivel="rotulo" tono={c.cumple ? "secundario" : "error"}>
            {c.cumple ? `Cumple el ${pm}` : `No cumple el ${pm}`}
          </Texto>
        ) : null}
      </View>
      <Boton texto="Listo" compacto onPress={onListo} />
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: { height: 12, borderRadius: radio.pildora, backgroundColor: claro.superficieHundida, marginVertical: 5 },
  marca: { position: "absolute", left: "80%", top: -5, width: 3, height: 22, borderRadius: 2, backgroundColor: claro.texto },
  riel: { flexDirection: "row", padding: 4, borderRadius: radio.pildora, backgroundColor: temas.menta.superficieHundida },
  opcion: { flex: 1, minHeight: 40, borderRadius: radio.pildora, alignItems: "center", justifyContent: "center", paddingHorizontal: espacio[2] },
  monumental: { fontSize: 50, lineHeight: 54 },
  linea: { height: 1, backgroundColor: temas.menta.borde, marginVertical: espacio[3] },
});
