/**
 * R9 · ¿Cuándo se sortea? Los días en que juega la lotería, como los da el servidor: si el de siempre es festivo, sale
 * el que juega de verdad, con el porqué. Cada tarjeta dice hasta cuándo se vende.
 */
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Pressable, VistaConEtiqueta } from "@clover/ui-movil";
import { diaLargo, textoCierreDeFecha, textoFestivo, type FechaDeLoteria, type FechaISO } from "@clover/datos-rifadores";
import { Boton, Esqueleto, Icono, Texto } from "@/locales";
import { claro, color, esquina, espacio } from "@/tema";
import { Radio } from "./componentes";

/** Cuántas se ven al abrir y cuántas suma «Ver más fechas». */
const TANDA = 6;

export function FechasLoteria({ fechas, elegida, error, alElegir }: { fechas: readonly FechaDeLoteria[]; elegida: FechaISO | null; error?: boolean; alElegir: (fecha: FechaISO) => void }) {
  const [tandas, setTandas] = useState(1);
  const visibles = Math.max(tandas * TANDA, fechas.findIndex((f) => f.fecha === elegida) + 1);
  return (
    <View style={{ gap: espacio[3] }}>
      <VistaConEtiqueta style={{ gap: espacio[3] }} accessibilityRole="radiogroup" accessibilityLabel="¿Cuándo se sortea?">
        {fechas.slice(0, visibles).map((f) => {
          const marcada = f.fecha === elegida;
          const [dia, cierre, festivo] = [diaLargo(f.fecha), textoCierreDeFecha(f), textoFestivo(f)];
          return (
            <Pressable
              key={f.fecha}
              onPress={() => alElegir(f.fecha)}
              accessibilityRole="radio"
              accessibilityState={{ checked: marcada }}
              accessibilityLabel={[dia, cierre, festivo].filter(Boolean).join(". ")}
              style={[estilos.dia, error ? { borderColor: color.alerta } : null, marcada ? estilos.marcada : null]}
            >
              <Radio marcado={marcada} />
              <View style={{ flex: 1 }}>
                <Texto nivel="h3">{dia}</Texto>
                <Texto nivel="pie" tono="secundario">
                  {cierre}
                </Texto>
                {festivo ? (
                  <View style={estilos.festivo}>
                    <Icono nombre="fecha" tamano={20} color={color.sobreEnergia} />
                    <Texto nivel="pieFuerte" style={{ flex: 1, color: color.sobreEnergia }}>
                      {festivo}
                    </Texto>
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </VistaConEtiqueta>
      {visibles < fechas.length ? <Boton variante="secundario" compacto texto="Ver más fechas" onPress={() => setTandas(Math.floor(visibles / TANDA) + 1)} style={{ alignSelf: "flex-start" }} /> : null}
    </View>
  );
}

export function FechasCargando() {
  return (
    <VistaConEtiqueta style={{ gap: espacio[3] }} accessible accessibilityLabel="Cargando las fechas">
      {[0, 1, 2, 3].map((n) => (
        <Esqueleto key={n} alto={76} />
      ))}
    </VistaConEtiqueta>
  );
}

const estilos = StyleSheet.create({
  dia: { ...esquina.tarjeta, flexDirection: "row", alignItems: "flex-start", gap: espacio[3], padding: espacio[4], borderWidth: 1, borderColor: claro.borde, backgroundColor: color.lienzo },
  marcada: { borderColor: claro.accion, boxShadow: `inset 0 0 0 1px ${claro.accion}` },
  festivo: { ...esquina.celda, flexDirection: "row", alignItems: "flex-start", gap: 10, marginTop: 10, paddingVertical: 10, paddingHorizontal: espacio[3], backgroundColor: color.energia },
});
