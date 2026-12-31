import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable, VistaConEtiqueta } from "../base/nativo";
import { esquina, espacio, sombra } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { CajaIcono } from "../base/CajaIcono";
import { Icono } from "../base/Icono";
import { InsigniaVerificado } from "../base/InsigniaVerificado";
import { Texto } from "../base/Texto";
import { useTema, useTemaOscuro } from "../base/tema";
import { estiloFoco, estiloPulsado, type EstadoPulsable } from "../base/interaccion";
import { useReducirMovimiento } from "../base/movimiento";
import { Aviso } from "../estados/Aviso";
import { Etiqueta } from "./Etiqueta";
import { FRASE_SIN_AUTORIZACION, SelloGarantias, type NivelGarantias } from "./SelloGarantias";

/** Las cinco, en su orden: rifador y premio verificados, autorización, entrega respaldada y derechos pagados. */
export type ClaveGarantia = "rifador" | "premio" | "autorizacion" | "entrega" | "derechos";

export interface ItemGarantia {
  clave: ClaveGarantia | (string & {});
  titulo: string;
  /** El dato que la prueba: «Factura revisada», «Hasta $ 32.000.000». */
  detalle: string;
  /** Texto del comprobante; si hay alVer, se lee como «Ver comprobante». */
  comprobante?: string;
  alVer?: () => void;
  /** «listo» (por defecto) o «pendiente». */
  estado?: "listo" | "pendiente";
  /** Solo si la clave no es una de las cinco. La fila «rifador» usa siempre la insignia de verificado. */
  icono?: NombreIcono;
}

export interface GarantiasProps {
  items: ItemGarantia[];
  /**
   * Lo que ve quien compra: el sello del nivel y, en «verificada», la frase de que aún no hay autorización.
   * Sin nivel es la vista de revisión del rifador: dice cuántas faltan.
   */
  nivel?: NivelGarantias;
  /** Título del bloque. Por defecto «Garantías». */
  titulo?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const ICONOS: Record<ClaveGarantia, NombreIcono> = {
  rifador: "verificado",
  premio: "premio",
  autorizacion: "autorizacion",
  entrega: "poliza",
  derechos: "derechos-pagados",
};

/** Garantías de una rifa (equivale a cl-garantias): cada una con su estado y su comprobante. */
export function Garantias({ items, nivel, titulo = "Garantías", style, testID }: GarantiasProps) {
  const tema = useTema();
  const oscuro = useTemaOscuro();
  const reducir = useReducirMovimiento();
  const faltan = items.filter((i) => i.estado === "pendiente").length;
  return (
    <View testID={testID} style={[estilos.bloque, style]}>
      <View style={estilos.cabeza}>
        <Texto nivel="h2" style={{ flexShrink: 1 }}>
          {titulo}
        </Texto>
        {nivel ? (
          <SelloGarantias nivel={nivel} />
        ) : (
          <Etiqueta tono={faltan ? "pendiente" : "exito"} icono={faltan ? "reloj" : "check"}>
            {faltan === 0 ? "Completas" : faltan === 1 ? "Falta 1" : `Faltan ${faltan}`}
          </Etiqueta>
        )}
      </View>
      <View style={[estilos.lista, esquina.tarjeta, sombra.tarjeta, { backgroundColor: tema.superficieElevada }]}>
        {items.map((g, i) => {
          const pendiente = g.estado === "pendiente";
          const contenido = (
            <>
              {g.clave === "rifador" ? (
                <CajaIcono icono="verificado" tono={pendiente ? "gris" : "verde"}>
                  <InsigniaVerificado tamano={24} decorativo />
                </CajaIcono>
              ) : (
                <CajaIcono
                  icono={g.icono ?? ICONOS[g.clave as ClaveGarantia] ?? "check-circulo"}
                  tono={pendiente ? "gris" : "verde"}
                />
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Texto nivel="cuerpo-fuerte">{g.titulo}</Texto>
                <Texto nivel="compacto" tono="secundario">
                  {g.detalle}
                </Texto>
              </View>
              <Icono
                nombre={pendiente ? "reloj" : "check"}
                tamano={20}
                color={pendiente ? tema.textoTerciario : oscuro ? tema.textoSecundario : CUMPLIDA}
              />
            </>
          );
          const nombre = `${g.titulo}: ${g.detalle}${/[.!?]$/.test(g.detalle) ? "" : "."} ${pendiente ? "Pendiente" : "Cumplida"}`;
          const raya = i > 0 ? { borderTopWidth: 1, borderTopColor: tema.borde } : null;
          return g.alVer ? (
            <Pressable
              key={g.clave}
              onPress={g.alVer}
              accessibilityRole="button"
              accessibilityLabel={nombre}
              accessibilityHint={g.comprobante ?? "Ver comprobante"}
              style={(e: EstadoPulsable) => [
                estilos.item,
                raya,
                e.pressed || e.hovered ? { backgroundColor: tema.pagina } : null,
                estiloPulsado(e, reducir),
                estiloFoco(e, tema, -2),
              ]}
            >
              {contenido}
            </Pressable>
          ) : (
            <VistaConEtiqueta key={g.clave} accessible accessibilityLabel={nombre} style={[estilos.item, raya]}>
              {contenido}
            </VistaConEtiqueta>
          );
        })}
      </View>
      {nivel === "verificada" ? <Aviso>{FRASE_SIN_AUTORIZACION}</Aviso> : null}
    </View>
  );
}

/** Trébol oscuro del chulo: se ve sobre blanco (4,5:1), donde el Trébol pleno no llega. */
const CUMPLIDA = "#00794A";

const estilos = StyleSheet.create({
  bloque: { gap: 10 },
  cabeza: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: espacio[3],
    rowGap: espacio[2],
  },
  lista: { overflow: "hidden" },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 64,
    paddingVertical: 10,
    paddingHorizontal: espacio[4],
  },
});
