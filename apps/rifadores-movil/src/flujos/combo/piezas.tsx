/** Lo que se repite en los combos: el dibujo y el color de cada premio, el mosaico y las listas con su valor. */
import type { ReactNode } from "react";
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable, VistaConEtiqueta } from "@clover/ui-movil";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { detalleDe, formatearPesos, nombreCorto, resumenPapeles, tonoPremio, type PlanPremios, type PremioCombo } from "@clover/datos-rifadores";
import { Ilustracion } from "@clover/ui-movil";
import { useFotoPremio } from "@/datos/fotos";
import { CajaIcono, Etiqueta, Icono, Separador, Tarjeta, Texto, dibujoCategoria, type NombreIcono } from "@/locales";
import { Radio } from "@/flujos/f5/componentes";
import { claro, color, espacio, esquina, radio, sombra } from "@/tema";

const PINO = color.sobreEnergia;
const MENTA = color.energia;
const TREBOL = color.protagonista;
const TINTA = color.estructura;
const BLANCO = color.lienzo;
const FONDO = { pino: PINO, trebol: TREBOL, tinta: TINTA, menta: MENTA } as const;

export type PremioVisto = Pick<PremioCombo, "nombre" | "categoria" | "tipo"> & { fotosRef?: readonly string[] };

/** Dibujos grandes de los tableros de combos. Lo que no tiene dibujo propio usa el de su categoría. */
const DIBUJOS: Record<string, ReactNode> = {
  apartamento: (
    <>
      <Rect x="30" y="8" width="42" height="78" rx="4" fill={BLANCO} />
      <Rect x="72" y="32" width="24" height="54" rx="4" fill={TREBOL} />
      <Path d="M38 18h9v9h-9zM55 18h9v9h-9zM38 35h9v9h-9zM55 35h9v9h-9zM38 52h9v9h-9zM55 52h9v9h-9z" fill={TREBOL} />
      <Path d="M79 41h10v7H79zM79 55h10v7H79zM79 69h10v7H79z" fill={MENTA} />
      <Rect x="45" y="70" width="12" height="16" rx="2" fill={TINTA} />
    </>
  ),
  carro: (
    <>
      <Path d="M10 58c0-8 4-13 13-14l12-14c3-4 7-6 12-6h22c6 0 10 2 14 6l11 13c12 1 17 6 17 15v5a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3z" fill={TINTA} />
      <Path d="M41 42l9-10h13v10zM68 32h7c3 0 5 1 7 3l6 7H68z" fill={MENTA} />
      <Circle cx="34" cy="66" r="10" fill={BLANCO} stroke={TINTA} strokeWidth="5" />
      <Circle cx="88" cy="66" r="10" fill={BLANCO} stroke={TINTA} strokeWidth="5" />
    </>
  ),
  moto: (
    <>
      <Circle cx="32" cy="62" r="15" fill="none" stroke={PINO} strokeWidth="6" />
      <Circle cx="90" cy="62" r="15" fill="none" stroke={PINO} strokeWidth="6" />
      <Path d="M32 62l16-22h26l16 22M48 40l10 22h14l4-22" fill="none" stroke={TINTA} strokeWidth="6" strokeLinejoin="round" />
      <Path d="M44 36c8-8 22-8 30 0z" fill={TREBOL} />
      <Path d="M28 34h18M74 24l-6 10" stroke={TINTA} strokeWidth="6" strokeLinecap="round" />
    </>
  ),
  nevera: (
    <>
      <Rect x="40" y="8" width="40" height="74" rx="6" fill={BLANCO} />
      <Path d="M40 34h40" stroke={PINO} strokeWidth="2.5" />
      <Path d="M47 17v9M47 43v16" stroke={PINO} strokeWidth="3.5" strokeLinecap="round" />
      <Path d="M46 82v3M74 82v3" stroke={PINO} strokeWidth="4" />
    </>
  ),
  televisor: (
    <>
      <Rect x="16" y="14" width="88" height="54" rx="5" fill={TINTA} />
      <Rect x="20" y="18" width="80" height="46" rx="2" fill={TREBOL} />
      <Path d="M20 64l28-26 18 16 14-12 20 18v4z" fill={MENTA} />
      <Path d="M44 78h32M60 68v10" stroke={BLANCO} strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  celular: (
    <>
      <Rect x="42" y="8" width="38" height="76" rx="9" fill={MENTA} />
      <Rect x="46" y="12" width="21" height="22" rx="7" fill={PINO} />
      <Circle cx="52.5" cy="18.5" r="3.5" fill={TINTA} />
      <Circle cx="52.5" cy="27.5" r="3.5" fill={TINTA} />
      <Circle cx="60.5" cy="23" r="3.5" fill={TINTA} />
    </>
  ),
};

/** La foto del premio; sin fotos, su dibujo sobre su color. Llena la caja que le dé `style`; `alto` es el de la caja, para la escala del dibujo. */
export function DibujoPremio({ premio, foto, alto = 72, style }: { premio: PremioVisto; foto?: string; alto?: number; style?: StyleProp<ViewStyle> }) {
  const tono = tonoPremio(premio);
  const suya = useFotoPremio(foto ? null : premio, alto);
  const uri = foto ?? suya.uri;
  const dibujo = DIBUJOS[premio.tipo === "vivienda" ? "apartamento" : nombreCorto(premio)];
  const categoria = dibujoCategoria(premio.categoria);
  const oscuro = tono === "pino" || tono === "tinta";
  return (
    <View style={[estilos.dibujo, { backgroundColor: FONDO[tono], height: alto }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {uri ? (
        <Image source={{ uri }} resizeMode="cover" style={StyleSheet.absoluteFill} />
      ) : suya.cargando ? null : dibujo ? (
        <Svg viewBox="0 0 120 90" width={(alto * 0.62 * 120) / 90} height={alto * 0.62} style={{ maxWidth: "88%" }}>
          {dibujo}
        </Svg>
      ) : categoria ? (
        <Ilustracion categoria={categoria} tamano={Math.round(alto * 0.62)} sobreOscuro={oscuro} sobreTrebol={tono === "trebol"} />
      ) : (
        <Icono nombre="premio" tamano={alto > 56 ? 32 : 20} color={oscuro ? MENTA : PINO} />
      )}
    </View>
  );
}

/** Los premios en un mosaico: la portada grande y los demás al lado. */
export function MosaicoCombo({ premios, alto = 196, style }: { premios: readonly PremioVisto[]; alto?: number; style?: StyleProp<ViewStyle> }) {
  const chico = alto < 90;
  const hueco = chico ? 2 : 4;
  const [portada, ...otros] = premios.slice(0, 5);
  // De 4 en adelante, la columna de la derecha se parte en dos.
  const columnas = otros.length > 2 ? [otros.slice(0, Math.ceil(otros.length / 2)), otros.slice(Math.ceil(otros.length / 2))] : [otros];
  if (!portada) return null;
  return (
    <VistaConEtiqueta
      style={[chico ? esquina.celda : esquina.tarjeta, { height: alto, flexDirection: "row", gap: hueco, overflow: "hidden" }, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={premios.length === 1 ? "El premio" : `Los ${premios.length} premios del combo`}
    >
      <DibujoPremio premio={portada} alto={alto} style={{ flex: 3 }} />
      {otros.length ? (
        <View style={{ flex: 2, flexDirection: "row", gap: hueco }}>
          {columnas.map((c, i) => (
            <View key={i} style={{ flex: 1, gap: hueco }}>
              {c.map((p, k) => (
                <DibujoPremio key={`${p.nombre}-${k}`} premio={p} alto={(alto - hueco * (c.length - 1)) / c.length} />
              ))}
            </View>
          ))}
        </View>
      ) : null}
    </VistaConEtiqueta>
  );
}

/** Los del ejemplo que explica qué es un combo. */
export const COMBO_DE_MUESTRA: readonly PremioVisto[] = [
  { nombre: "Apartamento", categoria: "Vivienda", tipo: "vivienda" },
  { nombre: "Carro", categoria: "Carros", tipo: "vehiculo" },
  { nombre: "Moto", categoria: "Motos", tipo: "vehiculo" },
];

/** El dibujo del premio en la caja chica de una fila. */
export const MiniPremio = ({ premio, lado = 48, foto }: { premio: PremioVisto; lado?: number; foto?: string }) => <DibujoPremio premio={premio} alto={lado} foto={foto} style={[esquina.celda, { width: lado }]} />;

/** «Los 3 premios suman $ 220.000.000», con el mosaico chico y «Cambiar». */
export function FilaSuma({ plan, derecha }: { plan: PlanPremios; derecha?: ReactNode }) {
  const n = plan.premios.length;
  return (
    <View style={estilos.suma}>
      <MosaicoCombo premios={plan.premios} alto={56} style={{ width: 56 }} />
      <View style={{ flex: 1 }}>
        <Texto nivel="pie" tono="secundario">
          {n === 1 ? "El premio vale" : `Los ${n} premios suman`}
        </Texto>
        <Texto nivel="h3" accessibilityRole="text">
          {formatearPesos(plan.suma)}
        </Texto>
      </View>
      {derecha}
    </View>
  );
}

/** Cada premio con su detalle y lo que va a la derecha (su valor, si no se dice otra cosa). */
export function ListaPremios({ premios, detalle = detalleDe, derecha, onPremio, etiquetaAccion }: { premios: readonly PremioCombo[]; detalle?: (p: PremioCombo) => string; derecha?: (p: PremioCombo) => ReactNode; onPremio?: (p: PremioCombo) => void; etiquetaAccion?: string }) {
  return (
    <Tarjeta style={{ paddingVertical: 4, gap: 0 }}>
      {premios.map((p, i) => {
        const cuerpo = (
          <>
            <MiniPremio premio={p} />
            <View style={{ flex: 1 }}>
              <Texto nivel="cuerpoFuerte">{p.nombre || "Sin nombre"}</Texto>
              <Texto nivel="pie" tono="secundario">
                {detalle(p)}
              </Texto>
            </View>
            {derecha ? derecha(p) : <Texto nivel="dato">{p.valor ? formatearPesos(p.valor) : "Sin valor"}</Texto>}
            {onPremio ? <Icono nombre="adelante" tamano={20} color={claro.textoTerciario} /> : null}
          </>
        );
        return (
          <View key={p.id}>
            {i > 0 ? <Separador /> : null}
            {onPremio ? (
              <Pressable onPress={() => onPremio(p)} accessibilityRole="button" accessibilityLabel={`${etiquetaAccion ?? "Ver"} ${p.nombre || "el premio"}, ${detalle(p)}`} style={estilos.fila}>
                {cuerpo}
              </Pressable>
            ) : (
              <View style={estilos.fila}>{cuerpo}</View>
            )}
          </View>
        );
      })}
    </Tarjeta>
  );
}

/** Cada premio con sus papeles y una etiqueta debajo: en Evidencias y en la revisión. */
export function PremiosConEstado<P extends PremioVisto & { id: string }>({ premios, detalle, etiqueta, onPremio }: { premios: readonly P[]; detalle: (p: P) => string; etiqueta: (p: P) => ReactNode; onPremio: (p: P) => void }) {
  return (
    <Tarjeta style={{ paddingVertical: 4, gap: 0 }}>
      {premios.map((p, i) => (
        <View key={p.id}>
          {i > 0 ? <Separador /> : null}
          <Pressable onPress={() => onPremio(p)} accessibilityRole="button" accessibilityLabel={`${p.nombre || "Premio sin nombre"}. ${detalle(p)}`} style={[estilos.fila, { gap: espacio[3], paddingVertical: espacio[4] }]}>
            <MiniPremio premio={p} lado={64} />
            <View style={{ flex: 1, gap: 2 }}>
              <Texto nivel="cuerpoFuerte">{p.nombre || "Premio sin nombre"}</Texto>
              <Texto nivel="pie" tono="secundario">
                {detalle(p)}
              </Texto>
              <View style={{ alignSelf: "flex-start", marginTop: 4 }}>{etiqueta(p)}</View>
            </View>
            <Icono nombre="adelante" tamano={20} color={claro.textoTerciario} />
          </Pressable>
        </View>
      ))}
    </Tarjeta>
  );
}

/** En la revisión: cada premio con lo que dijo Clover. Los devueltos se abren para corregirlos. */
export function PremiosRevisados({ plan, onPremio }: { plan: PlanPremios; onPremio: (p: PremioCombo) => void }) {
  return (
    <PremiosConEstado
      premios={plan.premios}
      onPremio={onPremio}
      detalle={(p) => (p.estado === "devuelto" ? (p.observacion ?? "Te pedimos un cambio") : p.estado === "aprobado" ? `${resumenPapeles(p)} en orden` : "Lo estamos revisando")}
      etiqueta={(p) =>
        p.estado === "aprobado" ? <Etiqueta tipo="exito" icono="check" texto="Aprobado" /> : p.estado === "devuelto" ? <Etiqueta tipo="alerta" texto="Corrige esto" /> : <Etiqueta tipo="pendiente" texto="En revisión" />
      }
    />
  );
}

/** Tarjeta de radio con su caja de ícono: «Un solo premio» o «Un combo», «Los pago yo». */
export function TarjetaRadio({ icono, tono = "menta", titulo, detalle, marcado, mal, onPress }: { icono: NombreIcono; tono?: "menta" | "trebol"; titulo: string; detalle: string; marcado: boolean; mal?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: marcado }}
      accessibilityLabel={`${titulo}, ${detalle}`}
      style={[estilos.radio, sombra.tarjeta, marcado ? { borderColor: claro.accion } : mal ? { borderColor: color.alerta } : null]}
    >
      <CajaIcono icono={icono} style={[{ width: 56, height: 56 }, tono === "trebol" ? { backgroundColor: TREBOL } : null]} />
      <View style={{ flex: 1 }}>
        <Texto nivel="h3">{titulo}</Texto>
        <Texto nivel="pie" tono="secundario">
          {detalle}
        </Texto>
      </View>
      <Radio marcado={marcado} />
    </Pressable>
  );
}

/** La misma tarjeta, sin ícono: «Los pago yo». */
export function OpcionRadio({ titulo, detalle, marcado, mal, onPress }: { titulo: string; detalle: string; marcado: boolean; mal?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: marcado }}
      accessibilityLabel={`${titulo}, ${detalle}`}
      style={[estilos.radio, sombra.tarjeta, { paddingVertical: 14, paddingHorizontal: espacio[4] }, marcado ? { borderColor: claro.accion } : mal ? { borderColor: color.alerta } : null]}
    >
      <View style={{ flex: 1 }}>
        <Texto nivel="cuerpoFuerte">{titulo}</Texto>
        <Texto nivel="pie" tono="secundario">
          {detalle}
        </Texto>
      </View>
      <Radio marcado={marcado} />
    </Pressable>
  );
}

/** Caja punteada para agregar un premio. */
export function CajaAgregar({ texto, onPress }: { texto: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={texto} style={estilos.agregar}>
      <Icono nombre="mas" tamano={24} color={PINO} />
      <Texto nivel="cuerpoFuerte" tono="verde">
        {texto}
      </Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  dibujo: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  suma: { flexDirection: "row", alignItems: "center", gap: espacio[3] },
  fila: { flexDirection: "row", alignItems: "center", gap: espacio[3], paddingVertical: espacio[3], minHeight: 64 },
  radio: { ...esquina.tarjeta, flexDirection: "row", alignItems: "center", gap: 14, padding: 18, backgroundColor: color.lienzo, borderWidth: 2, borderColor: "transparent" },
  agregar: { minHeight: 76, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: espacio[3], borderWidth: 2, borderStyle: "dashed", borderColor: claro.bordeControl, borderRadius: radio.tarjeta },
});
