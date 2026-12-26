/**
 * Dibujo de cada premio cuando el rifador no ha subido la foto, y el mosaico de los combos: el premio principal
 * a la izquierda y los otros dos apilados a la derecha.
 */
import type { PremioRifa, Rifa } from "@clover/datos-compradores";
import { FotoPremio } from "@clover/ui-movil";
import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { color, esquina } from "@/tema";

type Tono = "menta" | "trebol" | "pino" | "negro";
export type ClaveDibujo = "nevera" | "televisor" | "celular" | "carro" | "moto" | "apartamento";

const T = color.protagonista;
const M = color.energia;
const P = color.autoridad;
const N = color.estructura;
const B = color.lienzo;
const FONDO: Record<Tono, string> = { menta: M, trebol: T, pino: P, negro: N };

const DIBUJOS: Record<ClaveDibujo, [Tono, ReactNode]> = {
  nevera: [
    "menta",
    <>
      <Rect x="40" y="8" width="40" height="74" rx="6" fill={B} />
      <Path d="M40 34h40" stroke={P} strokeWidth="2.5" />
      <Path d="M47 17v9M47 43v16" stroke={P} strokeWidth="3.5" strokeLinecap="round" />
      <Path d="M46 82v3M74 82v3" stroke={P} strokeWidth="4" />
    </>,
  ],
  televisor: [
    "pino",
    <>
      <Rect x="16" y="14" width="88" height="54" rx="5" fill={N} />
      <Rect x="20" y="18" width="80" height="46" rx="2" fill={T} />
      <Path d="M20 64l28-26 18 16 14-12 20 18v4z" fill={M} />
      <Path d="M44 78h32M60 68v10" stroke={B} strokeWidth="4" strokeLinecap="round" />
    </>,
  ],
  celular: [
    "negro",
    <>
      <Rect x="42" y="8" width="38" height="76" rx="9" fill={M} />
      <Rect x="46" y="12" width="21" height="22" rx="7" fill={P} />
      <Circle cx="52.5" cy="18.5" r="3.5" fill={N} />
      <Circle cx="52.5" cy="27.5" r="3.5" fill={N} />
      <Circle cx="60.5" cy="23" r="3.5" fill={N} />
    </>,
  ],
  carro: [
    "trebol",
    <>
      <Path d="M10 58c0-8 4-13 13-14l12-14c3-4 7-6 12-6h22c6 0 10 2 14 6l11 13c12 1 17 6 17 15v5a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3z" fill={N} />
      <Path d="M41 42l9-10h13v10zM68 32h7c3 0 5 1 7 3l6 7H68z" fill={M} />
      <Circle cx="34" cy="66" r="10" fill={B} stroke={N} strokeWidth="5" />
      <Circle cx="88" cy="66" r="10" fill={B} stroke={N} strokeWidth="5" />
    </>,
  ],
  moto: [
    "menta",
    <>
      <Circle cx="32" cy="62" r="15" fill="none" stroke={P} strokeWidth="6" />
      <Circle cx="90" cy="62" r="15" fill="none" stroke={P} strokeWidth="6" />
      <Path d="M32 62l16-22h26l16 22M48 40l10 22h14l4-22" fill="none" stroke={N} strokeWidth="6" strokeLinejoin="round" />
      <Path d="M44 36c8-8 22-8 30 0z" fill={T} />
      <Path d="M28 34h18M74 24l-6 10" stroke={N} strokeWidth="6" strokeLinecap="round" />
    </>,
  ],
  apartamento: [
    "pino",
    <>
      <Rect x="30" y="8" width="42" height="78" rx="4" fill={B} />
      <Rect x="72" y="32" width="24" height="54" rx="4" fill={T} />
      <Path d="M38 18h9v9h-9zM55 18h9v9h-9zM38 35h9v9h-9zM55 35h9v9h-9zM38 52h9v9h-9zM55 52h9v9h-9z" fill={T} />
      <Path d="M79 41h10v7H79zM79 55h10v7H79zM79 69h10v7H79z" fill={M} />
      <Rect x="45" y="70" width="12" height="16" rx="2" fill={N} />
    </>,
  ],
};

const PISTAS: [RegExp, ClaveDibujo][] = [
  [/nevera|nevec[oó]n/i, "nevera"],
  [/televisor|smart tv/i, "televisor"],
  [/iphone|celular/i, "celular"],
  [/\b(apartamentos?|casas?|vivienda|lote)\b/i, "apartamento"],
  [/moto\b|motos/i, "moto"],
  [/carro|camioneta|autom[oó]vil|renault|chevrolet|mazda|kia/i, "carro"],
];

/** El dibujo que le toca a un premio por su nombre o su categoría; nada si no hay uno propio. */
export function dibujoDe(nombre: string, categoria = ""): ClaveDibujo | undefined {
  return (PISTAS.find(([p]) => p.test(nombre)) ?? PISTAS.find(([p]) => p.test(categoria)))?.[1];
}

/** Llena su caja. `aire`: cuánto se acerca el dibujo a los bordes (1 = del todo). `alza`: cuánto sube del centro. */
export function DibujoPremio({ clave, aire = 0.72, alza = 0 }: { clave: ClaveDibujo; aire?: number; alza?: number }) {
  const [tono, trazos] = DIBUJOS[clave];
  const lado = `${Math.round(aire * 100)}%` as const;
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", backgroundColor: FONDO[tono] }]}>
      <View style={{ width: lado, height: lado, transform: [{ translateY: -alza }] }}>
        <Svg width="100%" height="100%" viewBox="0 0 120 90">
          {trazos}
        </Svg>
      </View>
    </View>
  );
}

type PremioConFoto = Pick<PremioRifa, "nombre"> & Partial<Pick<PremioRifa, "categoria" | "portada" | "fotos">>;
const LLENA: ViewStyle = { width: "100%", height: "100%", aspectRatio: undefined, borderRadius: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 };

/** Foto de un premio, o su dibujo. Llena la caja que la contiene. */
export function FotoDePremio({ premio, alt, aire, alza }: { premio: PremioConFoto; alt?: string; aire?: number; alza?: number }) {
  const foto = premio.portada ?? premio.fotos?.[0];
  const clave = foto ? undefined : dibujoDe(premio.nombre, premio.categoria);
  if (clave) return <DibujoPremio clave={clave} aire={aire} alza={alza} />;
  return (
    <View style={StyleSheet.absoluteFill}>
      <FotoPremio imagen={foto} alt={foto ? alt : undefined} categoria="premio" style={LLENA} />
    </View>
  );
}

/** La foto de un premio en una caja con Esquina Ganadora: 64 en las filas, 56 en las listas cortas. */
export function CajaPremio({ premio, lado = 64 }: { premio: PremioConFoto; lado?: number }) {
  return (
    <View style={[{ width: lado, height: lado, overflow: "hidden" }, esquina.chica]}>
      <FotoDePremio premio={premio} aire={0.66} />
    </View>
  );
}

/** Los premios de un combo juntos. Con cuatro o más, se ven los tres primeros y la ficha los lista todos. */
export function MosaicoCombo({ rifa, chico, style }: { rifa: Pick<Rifa, "premios">; chico?: boolean; style?: StyleProp<ViewStyle> }) {
  const [primero, ...otros] = (rifa.premios ?? []).slice(0, 3);
  if (!primero) return null;
  const raya = chico ? 2 : 4;
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[StyleSheet.absoluteFill, { flexDirection: "row", gap: raya, backgroundColor: color.lienzo, overflow: "hidden" }, style]}>
      <View style={{ flex: otros.length > 0 ? 3 : 1 }}>
        <FotoDePremio premio={primero} aire={chico ? 0.8 : 0.62} />
      </View>
      {otros.length > 0 ? (
        <View style={{ flex: 2, gap: raya }}>
          {otros.map((p) => (
            <View key={p.id} style={{ flex: 1 }}>
              <FotoDePremio premio={p} aire={chico ? 0.8 : 0.62} />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
