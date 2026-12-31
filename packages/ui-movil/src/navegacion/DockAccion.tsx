import { Children, Fragment, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Pressable } from "../base/nativo";
import { espacio, medida, radio, type ModoVidrio } from "@clover/tokens";
import { Boton, type BotonProps } from "../base/Boton";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTraduccion } from "../base/traduccion";
import { ProveedorTema, useTema, useTemaOscuro } from "../base/tema";
import { useReducirMovimiento } from "../base/movimiento";
import { estiloFoco, estiloPulsado, type EstadoPulsable } from "../base/interaccion";
import { estiloFamilia } from "../base/tipografia";
import { Vidrio } from "../base/Vidrio";

export interface FichaDock {
  clave: string;
  /** Lo que se ve: «0003». */
  texto: string;
  /** Nombre accesible del botón de quitar; por defecto, «Quitar el 0003». */
  etiqueta?: string;
}

export interface DockAccionProps {
  /**
   * El Boton de la pantalla. Con `total`, el botón no repite el precio.
   * Si son dos, van en fila y cada uno crece según su texto.
   */
  children: ReactNode;
  /** El total de la compra, a la izquierda del botón: «$ 10.000». */
  total?: string;
  /** Bajo el total: «5 boletos de $ 2.000». */
  detalle?: string;
  /** Lo elegido, como píldoras sólidas encima del botón. */
  fichas?: FichaDock[];
  /** Sin esta función las fichas no llevan botón de quitar. */
  alQuitarFicha?: (clave: string) => void;
  /** Una frase corta a la derecha de las fichas («Guardamos tus números 10 minutos»). Ni precios ni texto legal: van en `total` y en `legal`. */
  nota?: string;
  /** Algo que hay que ver antes de tocar el botón. Va sobre el total. */
  encima?: ReactNode;
  /** LineaResponsable u otro texto legal: queda fuera del vidrio, sobre fondo sólido. */
  legal?: ReactNode;
  /** Pegado abajo, de borde a borde, con el contenido pasando por debajo. Sin esto va en el flujo de la pantalla. */
  fijo?: boolean;
  /** Vidrio claro u oscuro; por defecto, según el tema donde está. */
  modo?: ModoVidrio;
  /** Margen inferior seguro (pásale `useSafeAreaInsets().bottom`, o `altoBarraPestanas(…)` si hay barra). */
  margenInferior?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Dock de acción (equivale a cl-dock): la única acción principal de la pantalla en una bandeja de vidrio.
 * El botón y las fichas son sólidos; el total va a la izquierda y lo legal, debajo y sin vidrio.
 */
export function DockAccion({
  children,
  total,
  detalle,
  fichas = [],
  alQuitarFicha,
  nota,
  encima,
  legal,
  fijo = false,
  modo: modoProp,
  margenInferior = 0,
  style,
  testID,
}: DockAccionProps) {
  const traducir = useTraduccion();
  const enOscuro = useTemaOscuro();
  const modo = modoProp ?? (enOscuro ? "oscuro" : "claro");
  const aire = fijo ? margenInferior : Math.max(margenInferior, medida.tabbarMargen);
  // Con la letra del sistema grande la nota y los botones pasan a su propia línea en vez de apretarse.
  const letraGrande = useWindowDimensions().fontScale > 1.3;
  const acciones = aplanar(children);
  const enFila = (acciones.length > 1 || Boolean(total)) && !letraGrande;
  return (
    <ProveedorTema nombre={modo === "oscuro" ? "negativo" : "claro"}>
      <View testID={testID} pointerEvents="box-none" style={[fijo ? estilos.fijo : null, style]}>
        <View pointerEvents="box-none" style={fijo ? null : [estilos.centro, { marginBottom: legal ? espacio[2] : aire }]}>
          <Vidrio
            modo={modo}
            forma={fijo ? "bandeja" : "dock"}
            style={fijo ? [estilos.bandeja, { paddingBottom: AIRE_BANDEJA + (legal ? 0 : aire) }] : estilos.dock}
          >
            {fichas.length > 0 || nota ? (
              <View style={letraGrande ? estilos.cabezaApilada : estilos.cabeza}>
                {fichas.length > 0 ? (
                  <ScrollView
                    horizontal
                    role="list"
                    accessibilityLabel="Elegidos"
                    showsHorizontalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    style={letraGrande ? estilos.carrilApilado : estilos.carril}
                    contentContainerStyle={estilos.fichas}
                  >
                    {fichas.map((f) => (
                      <Ficha key={f.clave} ficha={f} alQuitar={alQuitarFicha} />
                    ))}
                  </ScrollView>
                ) : null}
                {nota ? (
                  <Texto
                    nivel="metadato"
                    accessibilityLiveRegion="polite"
                    style={fichas.length === 0 ? estilos.notaSola : letraGrande ? null : estilos.nota}
                  >
                    {nota}
                  </Texto>
                ) : null}
              </View>
            ) : null}
            {encima}
            <View style={[estilos.accion, enFila ? estilos.accionFila : null]}>
              {total ? (
                <View accessible accessibilityLiveRegion="polite" style={enFila ? estilos.total : null}>
                  <Texto nivel="cuerpo" numberOfLines={traducir ? 2 : 1} style={[estiloFamilia(800, "marca"), estilos.totalCifra]}>
                    {total}
                  </Texto>
                  {detalle ? (
                    <Texto nivel="metadato" tono="verde">
                      {detalle}
                    </Texto>
                  ) : null}
                </View>
              ) : null}
              {acciones.map((a, i) =>
                esBoton(a) ? (
                  cloneElement(a, { key: i, style: [total && enFila ? null : estilos.crece, a.props.style] })
                ) : (
                  <Fragment key={i}>{a}</Fragment>
                ),
              )}
            </View>
          </Vidrio>
        </View>
        {legal ? <Legal aire={aire}>{legal}</Legal> : null}
      </View>
    </ProveedorTema>
  );
}

const esBoton = (n: ReactNode): n is ReactElement<BotonProps> => isValidElement(n) && n.type === Boton;

/** Los hijos en una sola lista, también los que vienen dentro de un fragmento. */
const aplanar = (n: ReactNode): ReactNode[] =>
  Children.toArray(n).flatMap((h) =>
    isValidElement<{ children?: ReactNode }>(h) && h.type === Fragment ? aplanar(h.props.children) : [h],
  );

function Legal({ aire, children }: { aire: number; children: ReactNode }) {
  const tema = useTema();
  return <View style={[estilos.legal, { backgroundColor: tema.fondo, paddingBottom: Math.max(aire, espacio[2]) }]}>{children}</View>;
}

function Ficha({ ficha, alQuitar }: { ficha: FichaDock; alQuitar?: (clave: string) => void }) {
  const tema = useTema();
  const reducir = useReducirMovimiento();
  return (
    <View role="listitem" style={estilos.ficha}>
      <View style={[estilos.pildora, { backgroundColor: tema.accion }]} />
      <Texto nivel="dato" style={[estilos.textoFicha, { color: tema.sobreAccion }]}>
        {ficha.texto}
      </Texto>
      {alQuitar ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ficha.etiqueta ?? `Quitar el ${ficha.texto}`}
          onPress={() => alQuitar(ficha.clave)}
          style={(e: EstadoPulsable) => [
            estilos.quitar,
            estiloPulsado(e, reducir),
            estiloFoco(e, { ...tema, foco: tema.sobreAccion }, -8),
          ]}
        >
          <Icono nombre="cerrar" tamano={16} color={tema.sobreAccion} />
        </Pressable>
      ) : (
        <View style={estilos.sinQuitar} />
      )}
    </View>
  );
}

/** Aire arriba y abajo de la bandeja pegada al borde. */
const AIRE_BANDEJA = 14;

const estilos = StyleSheet.create({
  fijo: { position: "absolute", left: 0, right: 0, bottom: 0 },
  bandeja: { paddingTop: AIRE_BANDEJA, paddingHorizontal: medida.margenMovil, gap: espacio[2] },
  centro: { alignItems: "center", paddingHorizontal: medida.tabbarMargen },
  dock: { width: "100%", maxWidth: 560, padding: espacio[3], gap: espacio[2] },
  cabeza: { flexDirection: "row", alignItems: "center", gap: espacio[3] },
  cabezaApilada: { gap: espacio[1] },
  carril: { flex: 1 },
  carrilApilado: { flexGrow: 0 },
  fichas: { gap: espacio[2] },
  // Dos líneas de 108: a 390 de ancho dejan ver completas dos fichas con su botón de quitar.
  nota: { width: 108, letterSpacing: 0 },
  notaSola: { flex: 1, textAlign: "center" },
  accion: { gap: espacio[2] },
  accionFila: { flexDirection: "row", alignItems: "center" },
  total: { flex: 1, minWidth: 0, paddingLeft: 2 },
  totalCifra: { fontSize: 17, lineHeight: 21, letterSpacing: -0.34 },
  crece: { flexGrow: 1, flexShrink: 1, flexBasis: "auto", alignSelf: "stretch" },
  // El área táctil mide 48 y la píldora que se ve, 40: por eso el fondo va aparte y más bajo.
  ficha: { flexDirection: "row", alignItems: "center", minHeight: medida.areaTactil },
  pildora: { position: "absolute", top: 4, right: 0, bottom: 4, left: 0, borderRadius: radio.pildora },
  textoFicha: { paddingLeft: espacio[4], paddingVertical: espacio[2] },
  quitar: {
    width: medida.areaTactil,
    height: medida.areaTactil,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radio.pildora,
  },
  sinQuitar: { width: espacio[4] },
  legal: { paddingTop: espacio[2], paddingHorizontal: medida.margenMovil },
});
