/**
 * TR1 · Piezas de «¿Cómo se elige al ganador?» (amplía R9): la tarjeta de opción con radio (`s-opcion`), la lista
 * de puntos con ícono (`s-lista-puntos`), «Día y hora del sorteo» y «Lo que implica» del número aleatorio.
 * Los textos son los de `diseno/sorteo/p/TR1a…c.html`; tamaños, días y horas salen de las reglas.
 */
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { formatearPesos, type Pesos } from "@clover/datos-rifadores";
import { Campo, Icono, Texto, type NombreIcono } from "@/locales";
import { claro, color, esquina, espacio } from "@/tema";
import { IconoSorteo, type NombreIconoSorteo } from "@/flujos/f6/iconos-sorteo";
import { PasosIcono, SeccionTR } from "@/flujos/f6/transparencia";
import { Radio } from "./componentes";

// ---------------------------------------------------------------- Opción con radio

export interface PropsOpcionTipo {
  icono: NombreIcono;
  titulo: string;
  elegida: boolean;
  /** Se ve con fondo gris y borde discontinuo y no se puede elegir (`is-apagada`). */
  apagada?: boolean;
  /** «Pronto» en lugar del radio (TR1c). */
  pronto?: boolean;
  onPress: () => void;
  /** Lo que lee el lector de pantalla además del título. */
  leer: string;
  children?: ReactNode;
}

export function OpcionTipo({ icono, titulo, elegida, apagada, pronto, onPress, leer, children }: PropsOpcionTipo) {
  return (
    <Pressable
      onPress={apagada ? undefined : onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: elegida, disabled: Boolean(apagada) }}
      accessibilityLabel={`${titulo}. ${leer}`}
      style={({ pressed }) => [
        estilos.opcion,
        elegida && estilos.elegida,
        apagada && estilos.apagada,
        pressed && !apagada && { opacity: 0.85 },
      ]}
    >
      <View style={estilos.cabeza}>
        <View style={estilos.caja}>
          <Icono nombre={icono} tamano={24} color={apagada ? claro.texto2 : color.tinta} />
        </View>
        <Texto nivel="cuerpoFuerte" tono={apagada ? "secundario" : "primario"} style={{ flex: 1 }}>
          {titulo}
        </Texto>
        {pronto ? (
          <View style={estilos.pronto}>
            <Texto nivel="pie">Pronto</Texto>
          </View>
        ) : (
          <Radio marcado={elegida} />
        )}
      </View>
      {children}
    </Pressable>
  );
}

export interface Punto {
  icono: NombreIcono | { sorteo: NombreIconoSorteo };
  texto: string;
}

/** Puntos de 12/17 con ícono de 16 (`s-lista-puntos`). */
export function Puntos({ puntos }: { puntos: Punto[] }) {
  return (
    <View style={{ gap: 6 }}>
      {puntos.map((p) => (
        <View key={p.texto} style={estilos.punto}>
          <View style={{ marginTop: 1 }}>
            {typeof p.icono === "string" ? <Icono nombre={p.icono} tamano={16} /> : <IconoSorteo nombre={p.icono.sorteo} tamano={16} />}
          </View>
          <Texto nivel="pie" style={{ flex: 1 }}>
            {p.texto}
          </Texto>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- Día y hora del número aleatorio

export function DiaHoraAleatorio({
  fecha,
  hora,
  onFecha,
  onHora,
  errores,
  ventana,
  minimos,
  cierre,
}: {
  fecha: string;
  hora: string;
  onFecha: (t: string) => void;
  onHora: (t: string) => void;
  errores: { fecha?: string; hora?: string };
  ventana: { desde?: string; hasta?: string };
  minimos: number;
  /** «Las ventas cierran el 04/02/2027 · 20:00.» o la regla, si la API aún no da la fecha. */
  cierre: ReactNode;
}) {
  return (
    <SeccionTR titulo="Día y hora del sorteo">
      <View style={estilos.campos}>
        <Campo
          etiqueta="Fecha"
          value={fecha}
          onChangeText={onFecha}
          placeholder="dd/mm/aaaa"
          mono
          keyboardType="numbers-and-punctuation"
          maxLength={10}
          error={errores.fecha}
          style={{ flex: 1 }}
        />
        <Campo
          etiqueta="Hora"
          value={hora}
          onChangeText={onHora}
          placeholder="hh:mm"
          mono
          keyboardType="numbers-and-punctuation"
          maxLength={5}
          error={errores.hora}
          style={{ width: 120 }}
        />
      </View>
      <Texto nivel="pie" tono="secundario">
        {ventana.desde && ventana.hasta ? (
          <>
            Entre las <Texto nivel="pie" mono tono="secundario">{ventana.desde}</Texto> y las{" "}
            <Texto nivel="pie" mono tono="secundario">{ventana.hasta}</Texto>, a más de{" "}
          </>
        ) : (
          <>A más de </>
        )}
        <Texto nivel="pie" mono tono="secundario">{minimos}</Texto> días. {cierre}
      </Texto>
    </SeccionTR>
  );
}

/** «Lo que implica» el sorteo con número aleatorio. La fila del costo solo sale si las reglas lo traen. */
export function LoQueImplica({ costo }: { costo?: Pesos }) {
  return (
    <SeccionTR titulo="Lo que implica">
      <PasosIcono
        pasos={[
          {
            icono: { sorteo: "en-vivo" },
            titulo: "Transmisión en vivo, obligatoria",
            texto: "El sorteo debe verse en vivo en la fecha y hora de la autorización, en Clover y en al menos dos redes al mismo tiempo.",
          },
          { icono: "enlace", titulo: "Un enlace único para tu sorteo", texto: "Lo recibes cuando aprueben la rifa, para compartirlo." },
          ...(costo !== undefined ? [{ icono: "finanzas" as const, titulo: "Costo del sorteo", texto: `${formatearPesos(costo)} por sorteo.` }] : []),
          { icono: "fecha", titulo: "Si cae en un boleto sin vender", texto: "Pides una nueva fecha a la autoridad y se sortea otra vez, en vivo." },
        ]}
      />
    </SeccionTR>
  );
}

const estilos = StyleSheet.create({
  opcion: { ...esquina.m, borderWidth: 1, borderColor: claro.lineaControl, backgroundColor: color.papel, padding: espacio[4], gap: espacio[3] },
  elegida: { borderWidth: 2, borderColor: color.tinta, padding: espacio[4] - 1 },
  apagada: { backgroundColor: claro.superficie, borderStyle: "dashed" },
  cabeza: { flexDirection: "row", alignItems: "center", gap: espacio[3] },
  caja: { ...esquina.s, width: 40, height: 40, backgroundColor: claro.superficie, alignItems: "center", justifyContent: "center" },
  punto: { flexDirection: "row", gap: espacio[2] },
  pronto: { ...esquina.s, borderWidth: 1, borderColor: claro.lineaControl, backgroundColor: color.papel, paddingHorizontal: espacio[2], paddingVertical: 2 },
  campos: { flexDirection: "row", gap: espacio[3], alignItems: "flex-start" },
});
