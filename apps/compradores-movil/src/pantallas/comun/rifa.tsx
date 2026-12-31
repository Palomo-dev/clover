/** Cómo se cuenta una rifa en toda la app: su tarjeta, su foto, su sello y sus textos cortos. */
import { alcance, faltan, fecha, hora, nivelDe, nombreLoteria, numeroBoleto, pesos, textoMinimo, type Categoria, type Rifa } from "@clover/datos-compradores";
import type { NombreCategoria } from "@clover/tokens/categorias";
import { Bloque, BotonIcono, FotoPremio, SelloGarantias, TarjetaRifa, type FotoPremioProps } from "@clover/ui-movil";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Icono, Tarjeta, Texto } from "@/locales";
import { claro, color, espacio, esquina, mono } from "@/tema";
import { dibujoDe, DibujoPremio, MosaicoCombo } from "../compra2026/dibujos";

/** Dibujo y nombre corto de cada categoría de premio. */
export const CATEGORIA: Record<Categoria, { dibujo: NombreCategoria; texto: string }> = {
  Motos: { dibujo: "motos", texto: "Motos" },
  Carros: { dibujo: "carros", texto: "Carros" },
  Tecnología: { dibujo: "tecnologia", texto: "Tecnología" },
  Hogar: { dibujo: "hogar", texto: "Hogar" },
  Electrodomésticos: { dibujo: "electrodomesticos", texto: "Electrodomésticos" },
  Viajes: { dibujo: "viajes", texto: "Viajes" },
  "Deportes y bicicletas": { dibujo: "deportes", texto: "Deportes y bicis" },
  Videojuegos: { dibujo: "videojuegos", texto: "Videojuegos" },
  "Instrumentos musicales": { dibujo: "musica", texto: "Música" },
  Herramientas: { dibujo: "herramientas", texto: "Herramientas" },
};

/** Dibujo del marcador cuando el rifador no ha subido fotos. */
export const dibujoCategoria = (rifa: Pick<Rifa, "categoria">): NombreCategoria => CATEGORIA[rifa.categoria].dibujo;

const RAZON = { "4:3": 4 / 3, "1:1": 1, "16:9": 16 / 9, "16:10": 16 / 10 } as const;

/** El mosaico si es un combo; el dibujo del premio si no hay foto y lo tenemos. */
function dibujoRifa(rifa: Pick<Rifa, "nombre"> & Partial<Pick<Rifa, "esCombo" | "premios">>, imagen: string | undefined, chico?: boolean, aire?: number): ReactNode {
  if (rifa.esCombo && (rifa.premios?.length ?? 0) > 1) return <MosaicoCombo rifa={rifa} chico={chico} />;
  const clave = imagen ? undefined : dibujoDe(rifa.nombre);
  return clave ? <DibujoPremio clave={clave} aire={aire} /> : null;
}

/** Si hay foto, mosaico de combo o dibujo del premio; si no, solo queda el dibujo de la categoría. */
export const tieneImagen = (rifa: Pick<Rifa, "nombre" | "portada" | "esCombo" | "premios">): boolean => Boolean(rifa.portada) || dibujoRifa(rifa, undefined) !== null;

/** Foto real del premio o, si no hay, su dibujo o el marcador de Clover. Nunca una foto de archivo. */
export function FotoRifa({ rifa, imagen = rifa.portada, aire, ...resto }: { /** Cuánto del cuadro ocupa el dibujo, si no hay foto. */ aire?: number; rifa: Pick<Rifa, "categoria" | "nombre" | "portada"> & Partial<Pick<Rifa, "esCombo" | "premios">> } & Omit<FotoPremioProps, "alt" | "categoria">) {
  const dibujo = dibujoRifa(rifa, imagen, true, aire);
  if (dibujo) return <View testID={resto.testID} style={[esquina.celda, { aspectRatio: RAZON[resto.proporcion ?? "1:1"], overflow: "hidden" }, resto.style]}>{dibujo}</View>;
  return <FotoPremio imagen={imagen} alt={`Foto de ${rifa.nombre}`} categoria={dibujoCategoria(rifa)} {...resto} />;
}

/** Número de autorización, solo en una rifa con las cinco garantías. */
export const autorizacionDe = (rifa: Pick<Rifa, "garantias" | "nivel">): string | undefined => (nivelDe(rifa) === "cinco" ? rifa.garantias.autorizacion || undefined : undefined);

/** «5 garantías» o «Verificada por Clover». */
export const textoNivel = (rifa: Pick<Rifa, "garantias" | "nivel">): string => (nivelDe(rifa) === "cinco" ? "5 garantías" : "Verificada por Clover");

/** «Sortea en 23 días». */
export const textoFaltan = (rifa: Pick<Rifa, "fechaSorteo" | "estado">, ahora = new Date()): string =>
  rifa.estado === "en_venta" && Date.parse(rifa.fechaSorteo) > ahora.getTime() ? `Sortea en ${faltan(ahora, rifa.fechaSorteo)}` : `Sorteo ${fecha(rifa.fechaSorteo)}`;

/** La foto de la tarjeta: el mosaico si es un combo; sin foto, el dibujo del premio si lo hay. */
const FotoDeTarjeta = ({ rifa }: { rifa: Rifa }) => dibujoRifa(rifa, rifa.portada) ?? <FotoRifa rifa={rifa} />;

export interface PropsTarjetaDeRifa {
  rifa: Rifa;
  rifador?: { nombre: string; verificado: boolean };
  formato?: "vertical" | "fila";
  /** La tarjeta Trébol: una por pantalla. */
  destacada?: boolean;
  guardada?: boolean;
  onGuardar?: () => void;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function TarjetaDeRifa({ rifa, rifador, formato = "vertical", destacada, guardada, onGuardar, onPress, style, testID }: PropsTarjetaDeRifa) {
  return (
    <TarjetaRifa
      testID={testID}
      titulo={rifa.nombre}
      precio={pesos(rifa.precioBoleto, rifa.moneda)}
      fechaSorteo={fecha(rifa.fechaSorteo)}
      faltan={textoFaltan(rifa)}
      loteria={formato === "vertical" ? nombreLoteria(rifa.loteria) : undefined}
      rifador={rifador?.nombre ?? rifa.rifadorNombre}
      verificado={rifador?.verificado ?? rifa.rifadorVerificado}
      vendidos={rifa.vendidos}
      disponibles={Math.max(0, rifa.cantidadBoletos - rifa.vendidos - rifa.reservados)}
      total={rifa.cantidadBoletos}
      formato={formato}
      destacada={destacada}
      foto={<FotoDeTarjeta rifa={rifa} />}
      minimo={rifa.estado === "en_venta" ? textoMinimo(rifa) : undefined}
      alcance={formato === "vertical" && rifa.lugar ? alcance(rifa.lugar) : undefined}
      sello={<SelloGarantias nivel={nivelDe(rifa)} />}
      guardar={
        onGuardar ? (
          <BotonIcono
            variante="sobre-video"
            icono="guardar"
            presionado={guardada}
            etiqueta={guardada ? "Guardada. Quitar de guardadas" : `Guardar ${rifa.nombre}`}
            onPress={onGuardar}
          />
        ) : undefined
      }
      onPress={onPress ?? (() => router.push(`/rifa/${rifa.id}`))}
      style={style}
    />
  );
}

/** La rifa en una fila blanca: foto chica, nombre y quién rifa. Con `onPress` abre la ficha u otra cosa. */
export function FilaDeRifa({
  rifa,
  detalle,
  derecha,
  onPress,
  children,
}: {
  rifa: Pick<Rifa, "categoria" | "nombre" | "portada"> & Partial<Pick<Rifa, "esCombo" | "premios">>;
  detalle: string;
  derecha?: ReactNode;
  onPress?: () => void;
  children?: ReactNode;
}) {
  return (
    <Tarjeta onPress={onPress} etiqueta={onPress ? `${rifa.nombre}. ${detalle}` : undefined}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <FotoRifa rifa={rifa} proporcion="1:1" style={[{ width: 56 }, esquina.chica]} />
        <View style={{ flex: 1, gap: 2 }}>
          <Texto nivel="h3">{rifa.nombre}</Texto>
          <Texto nivel="pie" tono="2">
            {detalle}
          </Texto>
        </View>
        {derecha ? <View style={{ alignSelf: "center" }}>{derecha}</View> : (onPress ? <Icono nombre="adelante" tamano={20} /> : null)}
      </View>
      {children ? <View style={{ marginTop: espacio[4] }}>{children}</View> : null}
    </Tarjeta>
  );
}

/* ---------- Cómo sale el ganador ---------- */

/** Rifas de 100.000: una cifra de la serie y las cuatro del premio mayor. */
const conSerie = (rifa: Rifa): boolean => Boolean(rifa.loteria && rifa.reglaSorteo.usaSerie) && rifa.reglaSorteo.cifrasQueCuentan === 5;

/** «Cuentan las 3 últimas cifras del premio mayor de la Lotería de Medellín.» */
export function textoCuentan(rifa: Rifa): string {
  const n = rifa.reglaSorteo.cifrasQueCuentan;
  if (!rifa.loteria) return `${n === 1 ? "Cuenta la última cifra" : `Cuentan las ${n} últimas cifras`} del número al azar.`;
  if (conSerie(rifa)) return `Cuentan la última cifra de la serie y las 4 del premio mayor de la ${nombreLoteria(rifa.loteria)}.`;
  if (rifa.reglaSorteo.usaSerie) return rifa.reglaSorteo.descripcion;
  return `${n === 1 ? "Cuenta la última cifra" : `Cuentan las ${n} últimas cifras`} del premio mayor de la ${nombreLoteria(rifa.loteria)}.`;
}

/** Un número de muestra de esa rifa: sus cifras y cuántas cuentan. «Si termina en 427, gana el 0427.» */
export function ejemploSorteo(rifa: Rifa): { cifras: string[]; cuentan: number; frase: string } {
  const cuentan = rifa.reglaSorteo.cifrasQueCuentan;
  if (conSerie(rifa)) return { cifras: [..."35427"], cuentan, frase: "En este ejemplo gana el 35427." };
  if (cuentan === 4) return { cifras: [..."4427"], cuentan, frase: `Si sale 4427, gana el ${numeroBoleto("4427", rifa.cifras)}.` };
  const muestra = "00427".padStart(cuentan, "0");
  const termina = muestra.slice(-cuentan);
  const gana = numeroBoleto(termina, rifa.cifras);
  // Lo que no cuenta se pinta apagado: en la muestra, la primera cifra del premio mayor.
  const cifras = [...(cuentan < 4 ? "4".repeat(4 - cuentan) : ""), ...termina];
  return { cifras, cuentan, frase: `Si termina en ${termina}, gana el ${gana}.` };
}

/** Las cifras del premio mayor en fichas; las que cuentan, en Trébol. */
export function CifrasPremio({ cifras, cuentan, chicas, oscuro, serie, etiqueta }: { cifras: string[]; cuentan: number; /** La primera cifra es de la serie: va en Menta. */ serie?: boolean; chicas?: boolean; oscuro?: boolean; etiqueta: string }) {
  const apagado = oscuro ? { fondo: "rgba(255,255,255,.14)", tinta: color.lienzo } : { fondo: claro.superficieHundida, tinta: claro.textoTerciario };
  return (
    <View style={{ flexDirection: "row", gap: chicas ? 4 : 6 }} accessible accessibilityLabel={etiqueta}>
      {cifras.map((c, i) => {
        const cuenta = i >= cifras.length - cuentan;
        return (
          <View
            key={i}
            style={[{ width: chicas ? 32 : 48, height: chicas ? 36 : 56, alignItems: "center", justifyContent: "center", backgroundColor: serie && i === 0 ? color.energia : cuenta ? color.protagonista : apagado.fondo }, esquina.celda]}
          >
            <Texto style={{ ...mono, fontSize: chicas ? 17 : 26, lineHeight: chicas ? 22 : 32, color: cuenta ? color.sobreProtagonista : apagado.tinta }}>{c}</Texto>
          </View>
        );
      })}
    </View>
  );
}

/** «Así sale el ganador»: qué cifras cuentan y un ejemplo con un número de esa rifa. */
export function AsiSaleElGanador({ rifa, cierre }: { rifa: Rifa; cierre?: boolean }) {
  const { cifras, cuentan, frase } = ejemploSorteo(rifa);
  return (
    <Bloque tono="pino" style={{ paddingHorizontal: espacio[4] }}>
      <Texto nivel="h2">Así sale el ganador</Texto>
      <Texto nivel="pie" tono="2" style={{ fontSize: 15, lineHeight: 22 }}>
        {textoCuentan(rifa)}
      </Texto>
      <CifrasPremio cifras={cifras} cuentan={cuentan} oscuro serie={conSerie(rifa)} etiqueta={`Ejemplo, premio mayor ${cifras.join(" ")}. Cuentan las ${cuentan} últimas.`} />
      {conSerie(rifa) ? (
        <View style={{ flexDirection: "row", gap: 6 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Texto nivel="rotulo" tono="2" alineacion="center" style={{ width: 48 }}>
            Serie
          </Texto>
          <Texto nivel="rotulo" tono="2">
            Premio mayor
          </Texto>
        </View>
      ) : null}
      <Texto nivel="cuerpoFuerte">{frase}</Texto>
      {cierre ? <Texto nivel="pie" tono="2">{`Las ventas cierran el ${fecha(rifa.cierreVentas)} a las ${hora(rifa.cierreVentas)}.`}</Texto> : null}
    </Bloque>
  );
}

/** Varios enlaces en una línea, con aire entre ellos. */
export function Enlaces({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: espacio[5], rowGap: espacio[4] }}>{children}</View>;
}
