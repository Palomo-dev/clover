/**
 * El resultado en R15: el boleto ganador en grande sobre su color, las cifras del premio mayor (en Trébol y subrayadas
 * las que cuentan, en gris las demás), cómo se formó el número con la serie y la hoja «Cómo se elige al ganador».
 */
import { numeroBoleto, textoAyudaSorteo, type IdLoteria, type TamanoRifa } from "@clover/datos-rifadores";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Bloque, Boton, CifraMonumental, Hoja, Icono, Texto } from "@/locales";
import { claro, color, conLuz, espacio, esquina } from "@/tema";
import { partirPremioMayor, type CifrasResultado } from "./logica";

const deletrear = (s: string) => s.split("").join(", ");

// ---------------------------------------------------------------- El boleto ganador

/** Menta mientras se verifica a quien ganó; Trébol cuando ya es definitivo. */
export function BloqueGanador({ boleto, definitivo, nombre, detalle }: { boleto: string; definitivo: boolean; nombre: string; detalle?: string }) {
  const rotulo = definitivo ? "Ganó el boleto" : "Boleto ganador";
  return (
    <Bloque tono={definitivo ? "trebol" : "menta"} style={{ gap: 0 }} accessible accessibilityLabel={`${rotulo} ${boleto}. ${nombre}${detalle ? `. ${detalle}` : ""}`}>
      <Texto nivel="pieFuerte">{rotulo}</Texto>
      <CifraMonumental valor={boleto} tamano="numero" tono={definitivo ? "normal" : "verde"} />
      <Texto nivel="h2" tono={definitivo ? "primario" : "verde"} style={{ marginTop: espacio[1] }}>
        {nombre}
      </Texto>
      {detalle ? (
        <Texto nivel="pieFuerte" tono={definitivo ? "primario" : "verde"} style={{ fontSize: 15, lineHeight: 21 }}>
          {detalle}
        </Texto>
      ) : null}
    </Bloque>
  );
}

/** El número en grande sobre la página, cuando no hay nada que celebrar todavía. */
export function NumeroSuelto({ rotulo, numero, titulo, children }: { rotulo: string; numero: string; titulo: string; children: ReactNode }) {
  return (
    <View>
      <Texto nivel="pieFuerte" tono="secundario">
        {rotulo}
      </Texto>
      <CifraMonumental valor={numero} tamano="numero" style={{ maxWidth: 230 }} />
      <Texto nivel="h1" style={{ marginTop: espacio[2] }}>
        {titulo}
      </Texto>
      <Texto tono="secundario" style={{ marginTop: espacio[2] }}>
        {children}
      </Texto>
    </View>
  );
}

// ---------------------------------------------------------------- Cifras

function Cifra({ c, cuenta }: { c: string; cuenta: boolean }) {
  return (
    <View style={[esquina.celda, estilos.cifra, { backgroundColor: cuenta ? color.protagonista : claro.superficieHundida }]}>
      <Texto nivel="h2" accessibilityRole="text" style={[{ fontSize: 24, lineHeight: 30 }, cuenta ? { color: color.sobreProtagonista, textDecorationLine: "underline" } : { color: claro.textoTerciario }]}>
        {c}
      </Texto>
    </View>
  );
}

/** Cada cifra del premio mayor en su casilla. */
export function CifrasPremio({ numero, partes }: { numero: string; partes: CifrasResultado }) {
  return (
    <View style={{ flexDirection: "row", gap: 6 }} accessible accessibilityLabel={`Premio mayor ${numero}. Cuentan: ${deletrear(partes.cuentan)}.`}>
      {partes.gris.split("").map((c, i) => (
        <Cifra key={`g${i}`} c={c} cuenta={false} />
      ))}
      {partes.cuentan.split("").map((c, i) => (
        <Cifra key={`c${i}`} c={c} cuenta />
      ))}
    </View>
  );
}

function FichaNumero({ texto, tono }: { texto: string; tono: "tinta" | "trebol" }) {
  return (
    <View style={[esquina.celda, estilos.ficha, { backgroundColor: tono === "tinta" ? color.estructura : color.protagonista }, tono === "tinta" ? conLuz("numeroElegido") : null]}>
      <Texto nivel="h2" accessibilityRole="text" style={{ color: tono === "tinta" ? color.lienzo : color.sobreProtagonista }}>
        {texto}
      </Texto>
    </View>
  );
}

/** «3 (última cifra de la serie) + 5427 (premio mayor)». Solo cuando la regla usa la serie. */
export function FormaNumero({ numero, serie, partes }: { numero: string; serie: string; partes: CifrasResultado }) {
  if (!partes.serie) return null;
  const varias = partes.serie.cuentan.length > 1;
  return (
    <View
      style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: espacio[2] }}
      accessible
      accessibilityLabel={`Serie ${serie}. Cuenta: ${deletrear(partes.serie.cuentan)}. Premio mayor ${numero}. Cuentan: ${deletrear(partes.cuentan)}.`}
    >
      <FichaNumero texto={partes.serie.cuentan} tono="tinta" />
      <Texto nivel="pie" tono="secundario">
        {varias ? `últimas cifras\nde la serie ${serie}` : `última cifra\nde la serie ${serie}`}
      </Texto>
      <Icono nombre="mas" tamano={16} />
      <FichaNumero texto={partes.cuentan} tono="trebol" />
      <Texto nivel="pie" tono="secundario">
        {"premio\nmayor"}
      </Texto>
    </View>
  );
}

// ---------------------------------------------------------------- Cómo se elige

/** Número de ejemplo mientras no hay resultado. */
const EJEMPLO = { numero: "5427", serie: "123" };

export function HojaComoSeElige({
  visible,
  onCerrar,
  tamano,
  loteria,
  fecha,
  operador,
  resultado,
}: {
  visible: boolean;
  onCerrar: () => void;
  tamano: TamanoRifa;
  loteria: IdLoteria;
  /** Fecha del sorteo, ya escrita: «15/01/2027». */
  fecha: string;
  /** La rifa tiene operador autorizado: a él se le pide la nueva fecha. */
  operador: boolean;
  resultado?: { numero: string; serie?: string };
}) {
  const r = resultado ?? EJEMPLO;
  const partes = partirPremioMayor(r.numero, r.serie, tamano);
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo="Cómo se elige al ganador" accion={<Boton texto="Entendido" bloque onPress={onCerrar} />}>
      <View style={{ gap: espacio[3] }}>
        <Texto>{textoAyudaSorteo(tamano, loteria, fecha)}</Texto>
        {resultado ? null : (
          <Texto nivel="pie" tono="secundario">
            Por ejemplo, si sale el {EJEMPLO.numero}
            {partes.serie ? ` con la serie ${EJEMPLO.serie}` : ""}:
          </Texto>
        )}
        {partes.serie ? <FormaNumero numero={r.numero} serie={r.serie ?? ""} partes={partes} /> : <CifrasPremio numero={r.numero} partes={partes} />}
        <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
          <Icono nombre="adelante" tamano={20} />
          <FichaNumero texto={numeroBoleto(Number(partes.ganador), tamano.cifras)} tono="tinta" />
          <Texto nivel="pieFuerte" style={{ flex: 1, fontSize: 15 }}>
            es el boleto ganador
          </Texto>
        </View>
        <Texto nivel="pie" tono="secundario">
          Si el número ganador no se vendió, la rifa queda «Próximo a reprogramar»: {operador ? "Clover le pide al operador una nueva fecha" : "Clover fija una nueva fecha"} de sorteo para los boletos vendidos.
        </Texto>
      </View>
    </Hoja>
  );
}

const estilos = StyleSheet.create({
  cifra: { width: 48, height: 54, alignItems: "center", justifyContent: "center" },
  ficha: { minHeight: 48, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
});
