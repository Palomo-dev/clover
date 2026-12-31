import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable, VistaConEtiqueta } from "../base/nativo";
import Svg, { Path, SvgXml } from "react-native-svg";
import { color, espacio, esquina, radio, temas, type NombreTema } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Boton } from "../base/Boton";
import { CifraMonumental } from "../base/CifraMonumental";
import { LineaPunteada } from "../base/LineaPunteada";
import { conLuz } from "../base/luz";
import { Texto } from "../base/Texto";
import { ProveedorTema } from "../base/tema";
import { Etiqueta, type TonoEtiqueta } from "./Etiqueta";
import { SelloGarantias, type NivelGarantias } from "./SelloGarantias";
import { QR_MARCADOR } from "./datosQr";

export type EstadoBoleto = "vigente" | "por-confirmar" | "ganador" | "no-ganador" | "vencido";

export interface BoletoProps {
  /** Vertical en el celular; horizontal para compartir. */
  orientacion?: "vertical" | "horizontal";
  /** Todas sus cifras: "0427". */
  numero: string;
  rifa: string;
  /** Quién la organiza: «Motos del Valle S.A.S.». */
  rifador?: string;
  /** «15/01/2027», con hora si hace falta. */
  sorteo: string;
  /** La fecha de antes, tachada, si el sorteo pasó a otro día. */
  sorteoAntes?: string;
  /** "$ 80.000". Se lee siempre y se ve en el horizontal. */
  valor: string;
  /** Se lee siempre y se ve en el horizontal. */
  titular: string;
  /** Con qué se sortea, completo: "Lotería de Medellín", "Número aleatorio". */
  loteria: string;
  /** "CLV-7F3K-0427". */
  codigo?: string;
  /** El sello de la rifa, arriba a la derecha. Sin él no se muestra ninguno. */
  nivel?: NivelGarantias;
  /** QR real; por defecto, un QR de marcador (no funcional). */
  qr?: ReactNode;
  /** Al tocar el QR, para verlo grande. */
  alAbrirQr?: () => void;
  /** Botón «Copiar» bajo el código. */
  alCopiar?: () => void;
  estado?: EstadoBoleto;
  /** Botones al pie, en la parte blanca («Compartir boleto», «Ver acta»). Responden aparte del boleto. */
  acciones?: ReactNode;
  /** Línea al pie del talón. La de juego responsable la pone la pantalla. */
  legal?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Radio de la muesca. */
const MUESCA = 10;

interface Cabecera {
  tema: NombreTema;
  fondo: string;
  luz?: "trebol" | "negro";
  tono: TonoEtiqueta;
  icono?: NombreIcono;
  texto: string;
  leido: string;
}

const PAPEL_APAGADO = temas.claro.superficieHundida;

/** Verde Trébol mientras juega, negro si ganó y gris cuando ya se sorteó. El estado va siempre con palabra. */
const CABECERA: Record<EstadoBoleto, Cabecera> = {
  vigente: { tema: "trebol", fondo: temas.trebol.fondo, luz: "trebol", tono: "activa", icono: "check", texto: "Pagado", leido: "" },
  "por-confirmar": { tema: "trebol", fondo: temas.trebol.fondo, luz: "trebol", tono: "activa", icono: "reloj", texto: "Por confirmar", leido: " Resultado por confirmar." },
  ganador: { tema: "negativo", fondo: temas.negativo.fondo, luz: "negro", tono: "ganador", icono: "ganador", texto: "Ganador", leido: " Ganador." },
  "no-ganador": { tema: "claro", fondo: PAPEL_APAGADO, tono: "activa", texto: "Sorteado", leido: " No ganador." },
  vencido: { tema: "claro", fondo: PAPEL_APAGADO, tono: "activa", texto: "Vencido", leido: " Vencido." },
};

type Esquina = "arriba-izquierda" | "arriba-derecha" | "abajo-izquierda" | "abajo-derecha";

/** El cuadro de una esquina con su cuarto de círculo recortado: lo que falta es transparente, no pintado. */
const RECORTE: Record<Esquina, string> = {
  "arriba-izquierda": "M10 0H11V11H0V10A10 10 0 0 0 10 0Z",
  "arriba-derecha": "M1 0H0V11H11V10A10 10 0 0 1 1 0Z",
  "abajo-izquierda": "M10 11H11V0H0V1A10 10 0 0 1 10 11Z",
  "abajo-derecha": "M1 11H0V0H11V1A10 10 0 0 0 1 11Z",
};

function EsquinaCortada({ donde, relleno }: { donde: Esquina; relleno: string }) {
  return (
    // 11 en vez de 10: monta un punto sobre lo de al lado para que no quede una rendija entre las dos piezas.
    <Svg width={MUESCA + 1} height={MUESCA + 1} viewBox="0 0 11 11">
      <Path d={RECORTE[donde]} fill={relleno} />
    </Svg>
  );
}

/** Franja del troquel: dos esquinas recortadas y papel en el medio. El fondo de la página se ve por el corte. */
function Franja({ lado, relleno, vertical }: { lado: "antes" | "despues"; relleno: string; vertical: boolean }) {
  const [una, otra]: [Esquina, Esquina] = vertical
    ? lado === "antes"
      ? ["abajo-izquierda", "abajo-derecha"]
      : ["arriba-izquierda", "arriba-derecha"]
    : lado === "antes"
      ? ["arriba-derecha", "abajo-derecha"]
      : ["arriba-izquierda", "abajo-izquierda"];
  const monta = lado === "antes" ? (vertical ? { marginTop: -1 } : { marginLeft: -1 }) : vertical ? { marginBottom: -1 } : { marginRight: -1 };
  return (
    <View pointerEvents="none" style={[{ flexDirection: vertical ? "row" : "column" }, monta]}>
      <EsquinaCortada donde={una} relleno={relleno} />
      <View style={[{ flex: 1, backgroundColor: relleno }, vertical ? { marginHorizontal: -1 } : { marginVertical: -1 }]} />
      <EsquinaCortada donde={otra} relleno={relleno} />
    </View>
  );
}

/**
 * Boleto digital (equivale a cl-boleto): arriba, a color pleno, el estado, el sello, el número monumental, la rifa y el
 * sorteo; troquel con dos muescas recortadas de verdad; abajo, en blanco, el código para verificarlo y el QR.
 */
export function Boleto({
  orientacion = "vertical",
  numero,
  rifa,
  rifador,
  sorteo,
  sorteoAntes,
  valor,
  titular,
  loteria,
  codigo,
  nivel,
  qr,
  alAbrirQr,
  alCopiar,
  estado = "vigente",
  acciones,
  legal,
  style,
  testID,
}: BoletoProps) {
  const vertical = orientacion === "vertical";
  const cabecera = CABECERA[estado];
  const apagado = cabecera.tema === "claro";
  const nombre = `Boleto N.º ${numero}. ${rifa}.${rifador ? ` ${rifador}.` : ""} Sorteo ${sorteo}.${sorteoAntes ? ` Antes: ${sorteoAntes}.` : ""} Valor ${valor}. Titular ${titular}. ${loteria}.${
    cabecera.leido
  }${codigo ? ` Código de verificación ${codigo}.` : ""}`;
  const numeral = <CifraMonumental tamano="numero" valor={numero} style={estilos.numero} />;
  const caja = <View style={estilos.qr}>{qr ?? <SvgXml xml={QR_MARCADOR} width="100%" height="100%" />}</View>;

  return (
    <View testID={testID} style={[vertical ? estilos.vertical : estilos.horizontal, style]}>
      {/* La sombra solo cae debajo del talón: en los lados mancharía las muescas. */}
      <View pointerEvents="none" style={estilos.sombra} />
      <ProveedorTema nombre={cabecera.tema}>
        <VistaConEtiqueta accessible accessibilityLabel={nombre} style={vertical ? null : estilos.ladoH}>
          <View style={[estilos.cabecera, vertical ? estilos.cabeceraV : estilos.cabeceraH, { backgroundColor: cabecera.fondo }, cabecera.luz ? conLuz(cabecera.luz) : null]}>
            <View style={estilos.firma}>
              <Etiqueta tono={cabecera.tono} icono={cabecera.icono} style={estilos.estado}>
                {cabecera.texto}
              </Etiqueta>
              {nivel && !apagado ? <SelloGarantias nivel={nivel} style={estilos.sello} /> : null}
            </View>
            {estado === "ganador" || apagado ? (
              <ProveedorTema nombre={cabecera.tema} ajuste={{ texto: apagado ? temas.claro.textoTerciario : color.protagonista }}>
                {numeral}
              </ProveedorTema>
            ) : (
              numeral
            )}
            <View>
              <Texto nivel="h2" style={estilos.rifa}>
                {rifa}
              </Texto>
              {rifador ? (
                <Texto nivel="compacto" tono="secundario" numberOfLines={1} style={estilos.fuerte}>
                  {rifador}
                </Texto>
              ) : null}
            </View>
            <View style={[estilos.datos, { borderTopColor: apagado ? temas.claro.bordeControl : temas[cabecera.tema].borde }]}>
              <Texto nivel="metadato" tono="secundario" numberOfLines={1} style={{ flexShrink: 1 }}>
                {loteria}
              </Texto>
              <View style={{ alignItems: "flex-end" }}>
                <Texto nivel="metadato" tono="secundario" numberOfLines={1}>
                  {sorteo}
                </Texto>
                {sorteoAntes ? (
                  <Texto nivel="metadato" tono="secundario" numberOfLines={1} style={{ textDecorationLine: "line-through" }}>
                    {sorteoAntes}
                  </Texto>
                ) : null}
              </View>
            </View>
            {vertical ? null : (
              <View style={estilos.persona}>
                <Texto nivel="metadato" tono="secundario" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {titular}
                </Texto>
                <Texto nivel="metadato" tono="secundario">
                  {valor}
                </Texto>
              </View>
            )}
          </View>
          <Franja lado="antes" relleno={cabecera.fondo} vertical={vertical} />
        </VistaConEtiqueta>
      </ProveedorTema>

      <ProveedorTema nombre="claro">
        <View style={vertical ? null : estilos.talonLado}>
          <Franja lado="despues" relleno={color.lienzo} vertical={vertical} />
          <View style={[estilos.talon, vertical ? estilos.talonV : estilos.talonH]}>
            <View style={vertical ? estilos.pruebaV : estilos.pruebaH}>
              {vertical ? (
                <View style={estilos.columna}>
                  {codigo ? (
                    <View>
                      <Texto nivel="metadato" tono="secundario">
                        Código verificable
                      </Texto>
                      <Texto nivel="h3" numberOfLines={1} adjustsFontSizeToFit style={estilos.codigo}>
                        {codigo}
                      </Texto>
                    </View>
                  ) : null}
                  {alCopiar ? (
                    <Boton variante="secundario" compacto icono="copiar" etiqueta="Copiar el código" onPress={alCopiar} style={estilos.copiar}>
                      Copiar
                    </Boton>
                  ) : null}
                </View>
              ) : null}
              {alAbrirQr ? (
                <Pressable onPress={alAbrirQr} accessibilityRole="button" accessibilityLabel={`Código QR del boleto ${numero}. Toca para ampliarlo`}>
                  {caja}
                </Pressable>
              ) : (
                caja
              )}
              {vertical ? null : (
                <Texto nivel="metadato" tono="secundario">
                  Escanéalo para verificar
                </Texto>
              )}
            </View>
            {legal ? (
              <Texto nivel="metadato" tono="secundario" centrado={!vertical}>
                {legal}
              </Texto>
            ) : null}
            {acciones ? <View style={estilos.acciones}>{acciones}</View> : null}
          </View>
          <LineaPunteada orientacion={vertical ? "horizontal" : "vertical"} color="#C4CFC9" grosor={2} style={vertical ? estilos.troquelV : estilos.troquelH} />
        </View>
      </ProveedorTema>
    </View>
  );
}

const estilos = StyleSheet.create({
  vertical: { width: "100%", maxWidth: 358, alignSelf: "center" },
  horizontal: { width: 680, maxWidth: 680, flexDirection: "row" },
  ladoH: { flex: 1, flexDirection: "row" },
  sombra: { position: "absolute", left: 26, right: 26, bottom: 2, height: 64, borderRadius: radio.bloque, boxShadow: "0px 14px 26px 6px rgba(6,61,39,0.20)" },
  cabecera: { gap: 14, paddingHorizontal: espacio[5], paddingTop: 18 },
  cabeceraV: { paddingBottom: 6, borderTopLeftRadius: esquina.bloque.borderTopLeftRadius },
  cabeceraH: { flex: 1, paddingBottom: 18, borderTopLeftRadius: esquina.bloque.borderTopLeftRadius, borderBottomLeftRadius: esquina.bloque.borderBottomLeftRadius },
  firma: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[2] },
  estado: { minHeight: 28, paddingHorizontal: 12, flexShrink: 0 },
  sello: { minHeight: 28, paddingRight: 12, flexShrink: 1 },
  numero: { marginLeft: -4, marginVertical: -4 },
  rifa: { fontWeight: "800" },
  fuerte: { fontWeight: "600" },
  datos: { flexDirection: "row", justifyContent: "space-between", gap: espacio[3], paddingTop: espacio[3], borderTopWidth: 1 },
  persona: { flexDirection: "row", justifyContent: "space-between", gap: espacio[3], marginTop: -8 },
  talonLado: { width: 220, flexDirection: "row" },
  talon: { gap: espacio[4], backgroundColor: color.lienzo },
  talonV: {
    paddingTop: 12,
    paddingHorizontal: espacio[5],
    paddingBottom: espacio[5],
    borderBottomLeftRadius: esquina.bloque.borderBottomLeftRadius,
    borderBottomRightRadius: esquina.bloque.borderBottomRightRadius,
  },
  talonH: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: espacio[4], paddingRight: espacio[4], paddingLeft: 6, borderBottomRightRadius: esquina.bloque.borderBottomRightRadius },
  pruebaV: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[4] },
  pruebaH: { alignItems: "center", gap: espacio[2] },
  columna: { flex: 1, minWidth: 0, gap: espacio[3] },
  codigo: { fontSize: 19, lineHeight: 26, letterSpacing: -0.57 },
  copiar: { alignSelf: "flex-start" },
  qr: { width: 120, height: 120, padding: 12, borderRadius: 18, backgroundColor: color.lienzo, boxShadow: "0px 0px 0px 1px rgba(6,61,39,0.09)" },
  acciones: { flexDirection: "row", flexWrap: "wrap", gap: espacio[2] },
  troquelV: { position: "absolute", top: -1, left: MUESCA * 2, right: MUESCA * 2 },
  troquelH: { position: "absolute", left: -1, top: MUESCA * 2, bottom: MUESCA * 2 },
});
