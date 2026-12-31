import { useMemo } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable, VistaConEtiqueta, Text } from "../base/nativo";
import Svg, { Path, Rect } from "react-native-svg";
import { color, espacio, esquina, sombra } from "@clover/tokens";
import { Icono, useTema } from "../base";
import { Dato, formatoNumero, mono, sans } from "./_comun";

export type EstadoMapa = "vendido" | "reservado" | "ganador";
type EstadoCelda = EstadoMapa | "libre";

export interface MapaNumerosProps {
  /** Cuántos números tiene la rifa (de 100 a 1.000). */
  total: number;
  /** Estado de los números que no están libres, por número («0427» o «427»). */
  estados: Record<string, EstadoMapa>;
  /** Nombre del mapa: «Mapa de números de Moto Yamaha MT-03 2027». */
  etiqueta: string;
  /** Si llega, cada bloque de 100 es un botón para abrir sus números en detalle. */
  alElegirBloque?: (desde: string, hasta: string) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export interface ConteoMapa {
  vendido: number;
  reservado: number;
  ganador: number;
  libre: number;
}

const vacia = (): ConteoMapa => ({ vendido: 0, reservado: 0, ganador: 0, libre: 0 });
const plural = (n: number, uno: string, varios: string) => `${formatoNumero(n)} ${n === 1 ? uno : varios}`;

/** «640 vendidos, 12 reservados, 348 libres» (y «1 ganador» si lo hay). Igual que en la web. */
export function resumenMapa(c: ConteoMapa): string {
  const partes = [plural(c.vendido, "vendido", "vendidos"), plural(c.reservado, "reservado", "reservados")];
  if (c.ganador) partes.push(plural(c.ganador, "ganador", "ganadores"));
  partes.push(plural(c.libre, "libre", "libres"));
  return partes.join(", ");
}

/** Cuenta por estado. Ignora claves fuera de rango; el ganador cuenta aparte. */
export function contarMapa(total: number, estados: Record<string, EstadoMapa>): { general: ConteoMapa; porNumero: Map<number, EstadoMapa> } {
  const porNumero = new Map<number, EstadoMapa>();
  for (const [clave, estado] of Object.entries(estados)) {
    const n = Number.parseInt(clave, 10);
    if (Number.isInteger(n) && n >= 0 && n < total) porNumero.set(n, estado);
  }
  const general = vacia();
  for (const e of porNumero.values()) general[e] += 1;
  general.libre = Math.max(0, total - porNumero.size);
  return { general, porNumero };
}

const CELDA = 8;
const HUECO = 1;
const LADO_BLOQUE = 10 * CELDA + 9 * HUECO; // 89

/** Una celda como subtrayecto de un Path. */
const celda = (x: number, y: number) => `M${x + 0.5} ${y + 0.5}h${CELDA - 1}v${CELDA - 1}h${-(CELDA - 1)}Z`;

/**
 * Mapa mini y denso de números (R14), en bloques de 100 como el de la web. Componente nuevo: `cl-numeros`
 * está hecho para tocar (48 por celda); este es para mirar. Las celdas no se tocan una por una: el resumen
 * textual y la leyenda dicen lo mismo que el dibujo. Rinde con 1.000 números: un SVG por bloque con un
 * trayecto por estado (como mucho 40 trayectos), nunca 1.000 vistas.
 */
export function MapaNumeros({ total, estados, etiqueta, alElegirBloque, style, testID }: MapaNumerosProps) {
  const tema = useTema();
  const cifras = Math.max(4, String(Math.max(0, total - 1)).length);
  const aTexto = (n: number) => String(n).padStart(cifras, "0");

  const { general, bloques } = useMemo(() => {
    const { general: g, porNumero } = contarMapa(total, estados);
    const lista = Array.from({ length: Math.ceil(total / 100) }, (_, b) => {
      const desde = b * 100;
      const hasta = Math.min(total, desde + 100) - 1;
      const cuenta = vacia();
      const trayectos: Record<EstadoCelda, string[]> = { libre: [], vendido: [], reservado: [], ganador: [] };
      for (let n = desde; n <= hasta; n++) {
        const e: EstadoCelda = porNumero.get(n) ?? "libre";
        cuenta[e] += 1;
        const i = n - desde;
        trayectos[e].push(celda((i % 10) * (CELDA + HUECO), Math.floor(i / 10) * (CELDA + HUECO)));
      }
      return {
        desde,
        hasta,
        cuenta,
        d: {
          libre: trayectos.libre.join(""),
          vendido: trayectos.vendido.join(""),
          reservado: trayectos.reservado.join(""),
          ganador: trayectos.ganador.join(""),
        },
      };
    });
    return { general: g, bloques: lista };
  }, [total, estados]);

  const resumen = resumenMapa(general);

  return (
    <View testID={testID} style={[{ gap: espacio[3] }, style]}>
      <Text
        testID="mapa-resumen"
        accessibilityLabel={`${etiqueta}: ${resumen}`}
        style={[mono(14), { color: tema.texto }]}
      >
        {resumen}
      </Text>

      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ flexDirection: "row", flexWrap: "wrap", columnGap: espacio[4], rowGap: espacio[2] }}
      >
        <Muestra estado="vendido" texto="Vendido" cifra={general.vendido} />
        <Muestra estado="reservado" texto="Reservado" cifra={general.reservado} />
        {general.ganador > 0 ? <Muestra estado="ganador" texto="Ganador" cifra={general.ganador} /> : null}
        <Muestra estado="libre" texto="Libre" cifra={general.libre} />
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
        {bloques.map((b) => {
          const desde = aTexto(b.desde);
          const hasta = aTexto(b.hasta);
          const nombre = `Números ${desde} a ${hasta}: ${resumenMapa(b.cuenta)}`;
          const dibujo = (
            <>
              <Dato tamano={12}>{`${desde}–${hasta}`}</Dato>
              <Svg width={LADO_BLOQUE} height={LADO_BLOQUE}>
                <Celdas d={b.d} />
              </Svg>
            </>
          );
          const caja = {
            gap: 6,
            padding: espacio[2],
            ...sombra.tarjeta,
            ...esquina.chica,
            backgroundColor: tema.superficieElevada,
          };
          return alElegirBloque ? (
            <Pressable
              key={b.desde}
              testID={`mapa-bloque-${desde}`}
              accessibilityRole="button"
              accessibilityLabel={nombre}
              onPress={() => alElegirBloque(desde, hasta)}
              style={({ pressed }) => [caja, pressed ? { backgroundColor: tema.superficieHundida } : null]}
            >
              <View style={{ position: "absolute", top: 8, right: 6 }}>
                <Icono nombre="adelante" tamano={16} color={tema.textoTerciario} />
              </View>
              {dibujo}
            </Pressable>
          ) : (
            <VistaConEtiqueta key={b.desde} testID={`mapa-bloque-${desde}`} accessible accessibilityLabel={nombre} style={caja}>
              {dibujo}
            </VistaConEtiqueta>
          );
        })}
      </View>
    </View>
  );
}

/** Los cuatro estados se distinguen sin color: libre con borde, reservado con borde discontinuo, vendido lleno, ganador Trébol. */
function Celdas({ d }: { d: Record<EstadoCelda, string> }) {
  const tema = useTema();
  return (
    <>
      {d.libre ? <Path testID="mapa-libre" d={d.libre} fill={tema.superficieElevada} stroke={tema.bordeCampo} strokeWidth={0.5} /> : null}
      {d.reservado ? (
        <Path testID="mapa-reservado" d={d.reservado} fill={tema.superficieHundida} stroke={tema.texto} strokeWidth={1} strokeDasharray="2 1" />
      ) : null}
      {d.vendido ? <Path testID="mapa-vendido" d={d.vendido} fill={tema.textoSecundario} stroke={tema.textoSecundario} strokeWidth={1} /> : null}
      {d.ganador ? <Path testID="mapa-ganador" d={d.ganador} fill={color.protagonista} stroke={tema.accion} strokeWidth={1} /> : null}
    </>
  );
}

function Muestra({ estado, texto, cifra }: { estado: EstadoCelda; texto: string; cifra: number }) {
  const tema = useTema();
  const relleno = estado === "vendido" ? tema.textoSecundario : estado === "ganador" ? color.protagonista : estado === "reservado" ? tema.superficieHundida : tema.superficieElevada;
  const borde = estado === "libre" ? tema.bordeCampo : estado === "vendido" ? tema.textoSecundario : estado === "ganador" ? tema.accion : tema.texto;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Svg width={16} height={16}>
        <Rect x={0.5} y={0.5} width={15} height={15} fill={relleno} stroke={borde} strokeWidth={1} strokeDasharray={estado === "reservado" ? "3 2" : undefined} />
      </Svg>
      <Text style={[sans("pie", "medio"), { color: tema.textoTerciario }]}>{texto}</Text>
      <Dato tamano={12}>{formatoNumero(cifra)}</Dato>
    </View>
  );
}
