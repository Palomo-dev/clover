/** Lo que Descubrir agrega a un combo y a una rifa con compra mínima (tableros DescubrirCombo y DescubrirMinimo). */
import { esCombo, minimoDe, palabraPremio, pesos, type PremioRifa, type Rifa } from "@clover/datos-compradores";
import { Pressable, StyleSheet, View } from "react-native";
import { Texto } from "@/locales";
import { color, espacio, radio } from "@/tema";
import { disponiblesDe } from "../f1/comun/piezas";
import { dibujoDe, FotoDePremio } from "./dibujos";

const minimo = (rifa: Rifa) => minimoDe(rifa, disponiblesDe(rifa));

/** «Elegir número $ 50.000» o «Elegir 5 números $ 10.000». */
export function compraVideo(rifa: Rifa): { texto: string; precio: string; etiqueta: string } {
  const n = minimo(rifa);
  if (n > 1) {
    const total = rifa.pagoMinimo ?? n * rifa.precioBoleto;
    return { texto: `Elegir ${n} números`, precio: pesos(total, rifa.moneda), etiqueta: `Elegir ${n} números, ${pesos(total, rifa.moneda)} en total` };
  }
  const texto = esCombo(rifa) && rifa.cantidadBoletos > 1000 ? "Elegir número" : "Elegir números";
  return { texto, precio: pesos(rifa.precioBoleto, rifa.moneda), etiqueta: `${texto}, ${pesos(rifa.precioBoleto, rifa.moneda)} por boleto` };
}

/** Sin video, el dibujo del premio (el elegido, si es un combo) en vez del marcador. */
export function FondoVideo({ rifa, cual }: { rifa: Rifa; cual: number }) {
  const premio = esCombo(rifa) ? rifa.premios?.[cual] : rifa;
  if (!premio || (!premio.portada && !dibujoDe(premio.nombre))) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {/* Sube para que el nombre y los botones no lo tapen. */}
      <FotoDePremio premio={premio} aire={0.74} alza={112} />
    </View>
  );
}

const pastilla = (activa: boolean) => [estilos.pastilla, activa ? { backgroundColor: color.lienzo, borderColor: color.lienzo } : null];

/** Sobre el video: qué premio se ve, o cuánto cuesta y desde cuántos se compra. */
export function ChipsVideo({ rifa, cual, onCambiar, sePulsa = () => true }: { rifa: Rifa; cual: number; onCambiar: (i: number) => void; sePulsa?: (p: PremioRifa) => boolean }) {
  if (esCombo(rifa))
    return (
      <View accessibilityRole="tablist" accessibilityLabel="Premios del combo" style={estilos.fila}>
        {(rifa.premios ?? []).map((p, i) => sePulsa(p) ? (
          <Pressable key={p.id} onPress={() => onCambiar(i)} hitSlop={6} accessibilityRole="tab" accessibilityLabel={p.nombre} accessibilityState={{ selected: i === cual }} style={pastilla(i === cual)}>
            <Texto nivel="pieFuerte" style={{ color: i === cual ? color.estructura : color.lienzo }}>
              {palabraPremio(p)}
            </Texto>
          </Pressable>
        ) : (
          <View key={p.id} accessible accessibilityLabel={p.nombre} style={pastilla(false)}>
            <Texto nivel="pieFuerte" style={{ color: color.lienzo }}>
              {palabraPremio(p)}
            </Texto>
          </View>
        ))}
      </View>
    );
  const n = minimo(rifa);
  if (n <= 1) return null;
  return (
    <View accessible accessibilityLabel={`${pesos(rifa.precioBoleto, rifa.moneda)} cada boleto. Mínimo ${n}`} style={estilos.fila}>
      <View style={pastilla(false)}>
        <Texto nivel="pieFuerte" style={{ color: color.lienzo }}>{`${pesos(rifa.precioBoleto, rifa.moneda)} cada boleto`}</Texto>
      </View>
      <View style={pastilla(true)}>
        <Texto nivel="pieFuerte" style={{ color: color.estructura }}>{`Mínimo ${n}`}</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: "row", flexWrap: "wrap", gap: espacio[2], marginTop: 10 },
  pastilla: { minHeight: 36, justifyContent: "center", paddingHorizontal: 14, borderRadius: radio.pildora, borderWidth: 1, borderColor: "rgba(255,255,255,0.35)", backgroundColor: "rgba(0,0,0,0.45)" },
});
