/**
 * Calendario de marca (R9 y «Vigente hasta» de R11): un mes a la vez, flechas para cambiar de
 * mes, días disponibles con borde negro, elegida en negro y no disponibles en gris, cada uno
 * con su motivo en la etiqueta accesible. No depende del color: borde, relleno y texto cambian.
 */
import { Pressable, StyleSheet, View } from "react-native";
import type { FechaISO } from "@clover/datos-rifadores";
import { BotonIcono, Texto } from "@/locales";
import { color, esquina, espacio } from "@/tema";
import { fechaEnPalabras, nombreMesF5 } from "./datos";
import { Esqueleto } from "./componentes";

export interface Mes {
  anio: number;
  mes: number;
}

export interface EstadoDia {
  disponible: boolean;
  /** Motivo accesible si no está disponible: «a menos de N días de hoy» (N sale de las reglas). */
  motivo?: string;
}

export const mesDe = (fecha: FechaISO): Mes => {
  const [anio, mes] = fecha.split("-").map(Number) as [number, number];
  return { anio, mes };
};
export const sumarMes = (m: Mes, n: number): Mes => {
  const t = m.anio * 12 + (m.mes - 1) + n;
  return { anio: Math.floor(t / 12), mes: (t % 12) + 1 };
};
export const compararMes = (a: Mes, b: Mes) => a.anio * 12 + a.mes - (b.anio * 12 + b.mes);
const fechaISO = (m: Mes, d: number) => `${m.anio}-${String(m.mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

const SEMANA = ["lu", "ma", "mi", "ju", "vi", "sá", "do"] as const;

/** Celdas del mes empezando en lunes: `null` para los huecos. */
export function celdasMes(m: Mes): (FechaISO | null)[] {
  const primero = new Date(Date.UTC(m.anio, m.mes - 1, 1)).getUTCDay();
  const huecos = (primero + 6) % 7;
  const dias = new Date(Date.UTC(m.anio, m.mes, 0)).getUTCDate();
  return [...Array.from({ length: huecos }, () => null), ...Array.from({ length: dias }, (_, i) => fechaISO(m, i + 1))];
}

export function Calendario({
  mes,
  onCambiarMes,
  estadoDia,
  elegida,
  onElegir,
  onTocarApagada,
  minimo,
  maximo,
  cargando,
}: {
  mes: Mes;
  onCambiarMes: (m: Mes) => void;
  estadoDia: (fecha: FechaISO) => EstadoDia;
  elegida: FechaISO | null;
  onElegir: (fecha: FechaISO) => void;
  onTocarApagada?: (fecha: FechaISO) => void;
  minimo?: Mes;
  maximo?: Mes;
  cargando?: boolean;
}) {
  const celdas = celdasMes(mes);
  const filas: (FechaISO | null)[][] = [];
  for (let i = 0; i < celdas.length; i += 7) filas.push(celdas.slice(i, i + 7));
  const ultima = filas[filas.length - 1];
  if (ultima) while (ultima.length < 7) ultima.push(null);
  const sinAnterior = minimo ? compararMes(mes, minimo) <= 0 : false;
  const sinSiguiente = maximo ? compararMes(mes, maximo) >= 0 : false;
  const titulo = `${nombreMesF5(mes.mes).replace(/^./, (c) => c.toUpperCase())} ${mes.anio}`;

  return (
    <View style={{ gap: espacio[2], alignSelf: "center" }}>
      <View style={estilos.cabeza}>
        <BotonIcono icono="atras" etiqueta="Mes anterior" deshabilitado={sinAnterior} onPress={() => onCambiarMes(sumarMes(mes, -1))} />
        <Texto nivel="cuerpoFuerte" accessibilityRole="header" accessibilityLiveRegion="polite">
          {titulo}
        </Texto>
        <BotonIcono icono="adelante" etiqueta="Mes siguiente" deshabilitado={sinSiguiente} onPress={() => onCambiarMes(sumarMes(mes, 1))} />
      </View>
      <View style={estilos.fila} importantForAccessibility="no-hide-descendants">
        {SEMANA.map((d) => (
          <View key={d} style={estilos.celdaSemana}>
            <Texto nivel="pie" tono="secundario">
              {d}
            </Texto>
          </View>
        ))}
      </View>
      {filas.map((fila, i) => (
        <View key={i} style={estilos.fila}>
          {fila.map((f, j) => {
            if (!f) return <View key={`v${j}`} style={estilos.celda} />;
            if (cargando)
              return (
                <View key={f} style={estilos.celda}>
                  <Esqueleto ancho={32} alto={24} />
                </View>
              );
            const e = estadoDia(f);
            const esElegida = f === elegida;
            const dia = String(Number(f.slice(8)));
            const etiqueta = esElegida
              ? `${fechaEnPalabras(f)}, elegida`
              : e.disponible
                ? `${fechaEnPalabras(f)}, disponible`
                : `${fechaEnPalabras(f)}, no disponible${e.motivo ? `: ${e.motivo}` : ""}`;
            return (
              <Pressable
                key={f}
                onPress={() => (e.disponible ? onElegir(f) : onTocarApagada?.(f))}
                accessibilityRole="button"
                accessibilityLabel={etiqueta}
                accessibilityState={{ selected: esElegida, disabled: !e.disponible }}
                style={estilos.celda}
              >
                <View style={[estilos.dia, e.disponible && estilos.disponible, esElegida && estilos.elegida]}>
                  <Texto
                    nivel="dato"
                    style={{ color: esElegida ? color.papel : e.disponible ? color.tinta : color.neutro[400] }}
                  >
                    {dia.padStart(2, "0")}
                  </Texto>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Leyenda bajo el calendario: tres muestras de 20 px. */
export function LeyendaCalendario() {
  const muestras = [
    { texto: "Disponible", estilo: estilos.disponible, tinta: color.tinta },
    { texto: "Elegida", estilo: estilos.elegida, tinta: color.papel },
    { texto: "No disponible", estilo: null, tinta: color.neutro[400] },
  ];
  return (
    <View style={{ flexDirection: "row", gap: espacio[4], flexWrap: "wrap" }}>
      {muestras.map((m) => (
        <View key={m.texto} style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
          <View style={[estilos.muestra, m.estilo]} />
          <Texto nivel="pie">{m.texto}</Texto>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  cabeza: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", width: 336 },
  fila: { flexDirection: "row" },
  celdaSemana: { width: 48, height: 28, alignItems: "center", justifyContent: "center" },
  celda: { width: 48, height: 44, alignItems: "center", justifyContent: "center" },
  dia: { ...esquina.s, width: 40, height: 36, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "transparent" },
  disponible: { borderColor: color.tinta },
  elegida: { backgroundColor: color.tinta, borderColor: color.tinta },
  muestra: { ...esquina.s, width: 20, height: 20, borderWidth: 1, borderColor: "transparent", backgroundColor: color.papel },
});
