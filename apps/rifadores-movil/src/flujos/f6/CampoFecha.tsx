/** Fecha escrita («DD/MM/AAAA», las barras se ponen solas) o elegida en el calendario. */
import { useState } from "react";
import { Pressable, type StyleProp, type ViewStyle } from "react-native";
import { conBarras, formatearFecha, type FechaISO } from "@clover/datos-rifadores";
import { Calendario } from "@clover/ui-movil";
import { Campo, Hoja, Icono } from "@/locales";
import { leerFecha } from "./logica";

export function CampoFecha({ etiqueta, valor, onCambiar, error, ayuda, minimo, maximo, style }: { etiqueta: string; valor: string; onCambiar: (v: string) => void; error?: string; ayuda?: string; minimo?: FechaISO; maximo?: FechaISO; style?: StyleProp<ViewStyle> }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Campo
        etiqueta={etiqueta}
        value={valor}
        onChangeText={(t) => onCambiar(conBarras(t))}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={10}
        placeholder="DD/MM/AAAA"
        error={error}
        ayuda={ayuda}
        style={style}
        accesorio={
          <Pressable onPress={() => setAbierto(true)} accessibilityRole="button" accessibilityLabel={`Abrir el calendario: ${etiqueta}`} hitSlop={8} style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Icono nombre="fecha" tamano={20} />
          </Pressable>
        }
      />
      <Hoja visible={abierto} onCerrar={() => setAbierto(false)} titulo={etiqueta}>
        <Calendario
          valor={leerFecha(valor) ?? undefined}
          minimo={minimo}
          maximo={maximo}
          mesInicial={leerFecha(valor) ?? minimo ?? maximo}
          alElegir={(f: FechaISO) => {
            onCambiar(formatearFecha(f));
            setAbierto(false);
          }}
          style={{ maxWidth: undefined }}
        />
      </Hoja>
    </>
  );
}

/** «10:00»: los dos puntos se ponen solos. */
export const conDosPuntos = (t: string) => {
  const n = t.replace(/\D/g, "").slice(0, 4);
  return n.length > 2 ? `${n.slice(0, 2)}:${n.slice(2)}` : n;
};

export function CampoHora({ valor, onCambiar, error, style }: { valor: string; onCambiar: (v: string) => void; error?: string; style?: StyleProp<ViewStyle> }) {
  return <Campo etiqueta="Hora" value={valor} onChangeText={(t) => onCambiar(conDosPuntos(t))} keyboardType="number-pad" inputMode="numeric" maxLength={5} placeholder="HH:MM" error={error} accesorio={<Icono nombre="reloj" tamano={20} />} style={style} />;
}
