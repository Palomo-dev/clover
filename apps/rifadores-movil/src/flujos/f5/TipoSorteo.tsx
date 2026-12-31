/**
 * Piezas del paso «El sorteo»: la tarjeta de cada forma de sortear, la hoja que las compara, el bloque «Tu sorteo»
 * y «Así sale el ganador». Tamaños, días, horas y costos salen de las reglas.
 */
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Pressable, VistaConEtiqueta } from "@clover/ui-movil";
import { formatearBoleto, formatearCantidad, formatearPesos, textoAyudaSorteo, type CantidadBoletos, type FechaISO, type IdLoteria, type Pesos, type TamanoRifa } from "@clover/datos-rifadores";
import { Bloque, Boton, CajaIcono, Etiqueta, Hoja, Icono, Tarjeta, Texto, type NombreIcono } from "@/locales";
import { claro, color, esquina, espacio, sombra } from "@/tema";
import { Nota, Punto, Radio } from "./componentes";
import { nombreMesF5 } from "./datos";

// ---------------------------------------------------------------- Opción con radio

export interface PropsOpcionTipo {
  icono: NombreIcono;
  titulo: string;
  elegida: boolean;
  /** No se puede elegir con esta cantidad de boletos, o todavía no está lista. */
  apagada?: boolean;
  /** «Pronto» en lugar del radio. */
  pronto?: boolean;
  onPress: () => void;
  /** Lo que implica, con chulos: solo en la elegida. */
  puntos: string[];
  /** Una frase gris bajo el título (por qué no está disponible). */
  motivo?: string;
  /** Debajo, fuera del radio: enlace o botón propios. */
  children?: ReactNode;
}

export function OpcionTipo({ icono, titulo, elegida, apagada, pronto, onPress, puntos, motivo, children }: PropsOpcionTipo) {
  const detalle = motivo ?? puntos.map((p) => `${p}.`).join(" ");
  return (
    <View style={[estilos.opcion, elegida ? estilos.elegida : null, apagada && !pronto ? { opacity: 0.6 } : null]}>
      <Pressable
        onPress={onPress}
        disabled={apagada}
        accessibilityRole="radio"
        accessibilityState={{ checked: elegida, disabled: Boolean(apagada) }}
        accessibilityLabel={`${titulo}. ${pronto ? "Pronto. " : ""}${detalle}`}
        style={{ gap: espacio[3] }}
      >
        <View style={estilos.cabeza}>
          <CajaIcono icono={icono} style={elegida ? { backgroundColor: color.protagonista } : undefined}>
            {elegida ? <Icono nombre={icono} tamano={24} color={color.sobreProtagonista} /> : undefined}
          </CajaIcono>
          <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
            {titulo}
          </Texto>
          {pronto ? <Etiqueta texto="Pronto" /> : <Radio marcado={elegida} />}
        </View>
        {motivo ? (
          <Texto nivel="pie" tono="secundario">
            {motivo}
          </Texto>
        ) : null}
        {elegida ? (
          <View style={{ gap: 10, paddingLeft: 6 }}>
            {puntos.map((p) => (
              <Punto key={p} texto={p} />
            ))}
          </View>
        ) : null}
      </Pressable>
      {children}
    </View>
  );
}

// ---------------------------------------------------------------- Dos formas de sortear

/** Compara las dos formas. El costo del número al azar solo sale si las reglas lo traen. */
export function HojaDosFormas({
  visible,
  onCerrar,
  topeLoteria,
  topeAzar,
  minimos,
  costo,
}: {
  visible: boolean;
  onCerrar: () => void;
  topeLoteria?: CantidadBoletos;
  topeAzar?: CantidadBoletos;
  minimos: number;
  costo?: Pesos;
}) {
  const loteria = [...(topeLoteria ? [`Hasta ${formatearCantidad(topeLoteria)} boletos`] : []), "Fechas de esa lotería", "Clover registra el resultado", "Sin costo extra"];
  const azar = [
    ...(topeAzar ? [`Hasta ${formatearCantidad(topeAzar)} boletos`] : []),
    "El día que quieras",
    "Clover lo conduce y publica",
    "La prueba queda pública",
    ...(costo !== undefined ? [`${formatearPesos(costo)} por sorteo`] : []),
  ];
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo="Dos formas de sortear" accion={<Boton texto="Entendido" bloque onPress={onCerrar} />}>
      <View style={{ flexDirection: "row", gap: espacio[3] }}>
        <Columna icono="boleto" titulo="Lotería" puntos={loteria} />
        <Columna icono="azar" titulo="Al azar en vivo" puntos={azar} oscura />
      </View>
      <Nota
        tono="secundario"
        texto={`En las dos, el sorteo va a más de ${minimos} días. Al azar, la transmisión en vivo es obligatoria, en Clover y en al menos dos redes. Cuando aprobemos tu rifa te damos el enlace para compartirla.`}
      />
    </Hoja>
  );
}

function Columna({ icono, titulo, puntos, oscura }: { icono: NombreIcono; titulo: string; puntos: string[]; oscura?: boolean }) {
  const tono = oscura ? "sobreTinta" : "verde";
  return (
    <Bloque tono={oscura ? "pino" : "menta"} style={{ flex: 1, padding: espacio[4], gap: 10 }}>
      <Icono nombre={icono} tamano={24} color={oscura ? color.lienzo : color.sobreEnergia} />
      <Texto nivel="h3" tono={tono} style={{ marginTop: 6 }}>
        {titulo}
      </Texto>
      {puntos.map((p) => (
        <Texto key={p} nivel="pie" tono={tono}>
          {p}
        </Texto>
      ))}
    </Bloque>
  );
}

// ---------------------------------------------------------------- Tu sorteo

/** «15 ene 2027». */
const fechaCorta = (f: FechaISO) => {
  const [a, m, d] = f.split("-").map(Number) as [number, number, number];
  return `${d} ${nombreMesF5(m).slice(0, 3)} ${a}`;
};

export function TuSorteo({ fecha, detalle, cierre }: { fecha: FechaISO; detalle: string; cierre: string }) {
  return (
    <Bloque tono="menta" style={{ gap: 6, padding: 20 }}>
      <Texto nivel="pieFuerte" tono="verde">
        Tu sorteo
      </Texto>
      <Texto nivel="display" tono="verde" adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: 44, lineHeight: 48 }}>
        {fechaCorta(fecha)}
      </Texto>
      <Texto nivel="pieFuerte" tono="verde">
        {detalle}
      </Texto>
      <View style={{ height: 1, marginVertical: espacio[2], backgroundColor: color.sobreEnergia, opacity: 0.2 }} />
      <Texto nivel="pieFuerte" tono="verde">
        {cierre}
      </Texto>
    </Bloque>
  );
}

// ---------------------------------------------------------------- Así sale el ganador

/** El ejemplo 5427 → 0427: en Trébol, las cifras del premio mayor que cuentan para este tamaño. */
export function AsiSaleElGanador({ tamano, loteria }: { tamano: TamanoRifa; loteria: IdLoteria | null }) {
  const r = tamano.regla;
  const ejemplo = "5427";
  const k = r.tipo === "ultimas-cifras" ? Math.min(r.cifras, ejemplo.length) : 0;
  const boleto = k ? formatearBoleto(Number(ejemplo.slice(-k)), tamano.cifras).replace(/^\D+/, "") : "";
  return (
    <Tarjeta style={{ gap: espacio[3] }}>
      <Texto nivel="h3">Así sale el ganador</Texto>
      {k ? (
        <>
          <VistaConEtiqueta style={estilos.cifras} accessible accessibilityLabel={`Si el premio mayor es ${ejemplo}, gana el boleto ${boleto}.`}>
            {[...ejemplo].map((c, i) => {
              const cuenta = i >= ejemplo.length - k;
              return (
                <View key={i} style={[estilos.cifra, { backgroundColor: cuenta ? color.protagonista : claro.superficieHundida }]}>
                  <Texto nivel="h3" tono={cuenta ? "primario" : "secundario"}>
                    {c}
                  </Texto>
                </View>
              );
            })}
            <Icono nombre="adelante" tamano={20} />
            <View style={[estilos.cifra, sombra.flotante, { width: 72, backgroundColor: color.estructura }]}>
              <Texto nivel="h3" tono="sobreTinta">
                {boleto}
              </Texto>
            </View>
          </VistaConEtiqueta>
          <Texto nivel="pie" tono="secundario">
            {k === ejemplo.length ? `Cuentan las ${k} cifras del premio mayor.` : `Cuentan las ${k} últimas cifras del premio mayor.`}
          </Texto>
        </>
      ) : (
        <Texto nivel="pie" tono="secundario">
          {textoAyudaSorteo(tamano, loteria ?? "medellin", "").replace(/ del (?=[.,]|$)/, "")}
        </Texto>
      )}
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  opcion: { ...esquina.tarjeta, ...sombra.tarjeta, backgroundColor: color.lienzo, padding: espacio[4], gap: espacio[3] },
  elegida: { boxShadow: `0 0 0 2px ${color.estructura}` },
  cabeza: { flexDirection: "row", alignItems: "center", gap: espacio[3] },
  cifras: { flexDirection: "row", alignItems: "center", gap: 6 },
  cifra: { ...esquina.celda, width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
